/**
 * ============================================================================
 *  Customer-crm 매장 백업 · Google Apps Script
 * ----------------------------------------------------------------------------
 *  쓰는 방법
 *   1) 백업용 구글 스프레드시트를 엽니다. (제목: Customer-crm 매장 백업)
 *   2) 확장 프로그램 → Apps Script 를 누릅니다.
 *   3) 기본으로 들어 있는 코드를 모두 지우고 이 파일 내용을 그대로 붙여넣습니다.
 *   4) (권장) 아래 CONFIG.BACKUP_SECRET 에 앱에 입력할 보안 키를 적습니다.
 *   5) 저장(💾) → 배포 → 새 배포 → 유형 '웹 앱'
 *        · 설명: Customer-crm 백업
 *        · 다음 사용자로 실행: 나
 *        · 액세스 권한: 모든 사용자
 *      → 배포 → 권한 승인(구글 계정 선택 → 고급 → 이동 → 허용)
 *   6) 나오는 '웹 앱 URL'(…/exec)을 CRM 앱의 [백업·설정] → 구글 시트 자동 백업에 붙여넣습니다.
 *
 *  동작
 *   · POST  : CRM 앱이 보낸 전체 JSON 을 받아 11개 표 탭(고객·개통·변경대납·악세사리·
 *             제휴중고폰·상담이력·방문예약·달력일정·정책·정책단가·모델마스터)을 최신 내용으로 다시 쓰고,
 *             원본JSON 탭에 전체 JSON 을 저장합니다. (복원용)
 *             공용정보 탭에 마지막 저장 시각·저장자·버전을 남깁니다.
 *   · GET   : ?action=restore → 원본JSON 의 가장 최근 JSON 을 돌려줍니다.
 *             ?action=meta    → 마지막 저장 시각·저장자·버전·건수(가벼운 확인용)
 *             ?action=ping    → 연결 확인(시트 목록·마지막 백업 시각)
 *             callback=함수명 을 붙이면 JSONP 로도 응답합니다.
 *
 *  여러 직원이 같은 자료를 보는 '공용 모드'
 *   · 앱이 시작할 때 GET restore 로 최신 자료를 받아 화면에 반영합니다.
 *   · 고친 내용은 기존 자동 백업(1.5초 뒤 POST)으로 그대로 시트에 저장됩니다.
 *   · 동시에 고치면 마지막에 저장한 사람의 내용이 남습니다(마지막 저장이 이김).
 *     앱이 보낸 baseVersion 보다 시트 버전이 크면 응답에 conflict:true 를 담아 알려 줍니다.
 * ============================================================================
 */

var CONFIG = {
  // 비워 두면 이 스크립트가 붙어 있는 스프레드시트를 사용합니다.
  // 다른 스프레드시트에 저장하려면 그 문서 ID 를 적으세요.
  SPREADSHEET_ID: '',

  // 앱의 '보안 키'와 같은 값을 적으면 그 키를 아는 사람만 백업/복원할 수 있습니다.
  // 비워 두면 URL 을 아는 사람은 누구나 접근할 수 있으니 꼭 채워 두세요.
  BACKUP_SECRET: '',

  // 최근 백업 몇 개를 원본JSON 탭에 남길지
  KEEP_SNAPSHOTS: 30,

  // 셀 하나에 들어갈 수 있는 글자 수 제한(50,000)보다 작게
  CHUNK_SIZE: 45000,

  HEADER_BG: '#1f3a8a',
  HEADER_FG: '#ffffff'
};

var SHEETS = {
  '고객': ['ID', '고객명', '전화번호', '이전통신사', '현통신사', '가입유형', '개통횟수', '기고객·가족관계', '상태', '성향태그', '성향메모', '최근단말기', '가입일', '생년월일', '주소'],
  '개통': [
    'ID', '구분', '고객ID', '고객명', '단말기/상품', '요금제', '번호', '개통일', '상태', '메모',
    '모델명', '펫네임', '가입유형', '지원금유형', '요금제구간', '출고가', '공통지원금', '추가지원금', '고객결제',
    '할부금매장추가지원', '할부원금', '유심비', '추가대납', '리베합계', '세금', '세전마진', '총마진', '판매자', '점수', '정책',
    '요금제유지/변경', '요금제기준일', '요금제변경가능일', '변경예정요금제', '대납송금구분', '대납송금금액',
    '연동중고폰모델', '연동중고폰매입', '연동중고폰매출', '연동중고폰차액', '기본점수', '가점', '개통마진(세후)', '합산총마진', '개통유형',
    '실적구분', '부가서비스', '보험', '제휴카드완료', '제휴카드완료일',
    /* v16 — 유선 개통 전용 열 (인터넷·TV·STB·유선리베·사은품·현금입금 등) */
    '동시판매고객', '연결가족', '접수일', '가설일', '접속번호', '인터넷', 'WIFI', '패밀리여부', 'TV', 'STB',
    'TV추가단말1', 'TV추가단말2', 'TV추가단말3', 'STB추가단말1', 'STB추가단말2', 'STB추가단말3',
    '약정기간', '약정만료일', '변경날짜', '변경상품',
    '유선리베1', '유선리베2', '유선리베3', '유선리베4', '유선리베5', '유선점수',
    '사은품', '사은품금액', '사은품돌려받기', '현금입금', '위약금지원'
  ],
  '변경대납': ['ID', '구분', '고객ID', '고객명', '제목', '금액', '예정일', '상태', '완료일', '메모'],
  '악세사리': ['ID', '고객ID', '고객명', '품목', '금액', '주문일', '상태', '메모'],
  '제휴중고폰': ['ID', '구분', '고객ID', '고객명', '제목', '모델', '기준일', '매입단가', '정산방식', '수납·송금금액', '상태', '메모', '연동개통ID'],
  '상담이력': ['ID', '고객ID', '고객명', '상담일', '채널', '내용', '다음조치'],
  '방문예약': ['ID', '고객ID', '고객명', '예약일', '시간', '목적', '상태', '메모'],
  '달력일정': ['ID', '날짜', '시간', '제목', '구분', '고객명', '메모'],
  '정책': ['정책코드', '정책명', '적용시작', '적용종료', '가입유형', '채널', '약정', '지원금유형', '요금제한정', '확인조건', '지급기준', '상태'],
  '정책단가': ['적용월', '정책코드', '요금제구간', '모델명', '펫네임', '010', 'MNP', '기변', '미운영', '비고'],
  '모델마스터': ['모델명', '펫네임', '출고가', '출고가출처', '비고'],
  '원본JSON': ['저장시각', '매장명', 'JSON'],
  '공용정보': ['항목', '값']
};

var SHEET_ORDER = ['고객', '개통', '변경대납', '악세사리', '제휴중고폰', '상담이력', '방문예약', '달력일정', '정책', '정책단가', '모델마스터', '원본JSON', '공용정보'];

/* 여러 직원이 함께 쓰는 '공용 자료' 모드에서 마지막 저장 정보를 담는 탭 */
var META_SHEET = '공용정보';
var META_KEYS = ['savedAt', 'savedBy', 'version', 'storeName'];

// 처음 표를 만들 때만 적용하는 열 너비(픽셀). 긴 글 열만 넓게 잡습니다.
var COLUMN_WIDTHS = {
  '고객': { base: 115, wide: { 8: 180, 11: 340, 12: 210 } },
  '개통': { base: 105, wide: { 5: 190, 10: 200, 29: 220, 35: 170 } },
  '변경대납': { base: 110, wide: { 5: 230, 10: 240 } },
  '악세사리': { base: 110, wide: { 4: 230, 8: 220 } },
  '제휴중고폰': { base: 110, wide: { 5: 240, 11: 220 } },
  '상담이력': { base: 110, wide: { 6: 420, 7: 240 } },
  '방문예약': { base: 105, wide: { 6: 190, 8: 200 } },
  '달력일정': { base: 105, wide: { 4: 230, 7: 220 } },
  '정책': { base: 110, wide: { 2: 240, 11: 380 } },
  '정책단가': { base: 100, wide: { 4: 160, 5: 160 } },
  '모델마스터': { base: 130, wide: { 3: 340, 4: 260 } },
  '원본JSON': { base: 130, wide: { 1: 200, 3: 600 } }
};

/* ---------------------------------------------------------------------------
 *  웹 앱 진입점
 * ------------------------------------------------------------------------- */
function doPost(e) {
  try {
    var body = parseBody_(e);
    if (!secretOk_(body.secret || param_(e, 'secret'))) {
      return jsonOut_({ ok: false, error: '보안 키가 일치하지 않습니다. 앱의 보안 키와 Code.gs의 BACKUP_SECRET 을 확인해 주세요.' });
    }
    var db = body.data || body.db || body;
    if (!db || !isArray_(db.customers)) {
      return jsonOut_({ ok: false, error: '백업 데이터 형식이 올바르지 않습니다. (customers 목록이 없습니다)' });
    }
    var savedAt = String(body.savedAt || new Date().toISOString());
    var storeName = String(body.storeName || db.storeName || '내 매장');
    var savedBy = String(body.savedBy || '').slice(0, 30);
    return jsonOut_(saveDb_(db, savedAt, storeName, savedBy, body.baseVersion));
  } catch (err) {
    return jsonOut_({ ok: false, error: errText_(err) });
  }
}

function doGet(e) {
  var callback = param_(e, 'callback');
  var out;
  try {
    if (!secretOk_(param_(e, 'secret'))) {
      out = { ok: false, error: '보안 키가 일치하지 않습니다.' };
    } else {
      var action = String(param_(e, 'action') || 'ping').toLowerCase();
      if (action === 'restore' || action === 'load') out = restore_();
      else if (action === 'meta') out = metaInfo_();
      else if (action === 'backup') out = runBackupRequest_(e);
      else out = ping_();
    }
  } catch (err) {
    out = { ok: false, error: errText_(err) };
  }
  return jsonOut_(out, callback);
}

/*
 * 저장 한 번의 공통 처리. 마지막 저장이 이기는 단순 정책입니다.
 * body.baseVersion 을 보내면 그 뒤에 다른 직원이 저장했는지(conflict)를 응답에 담아 알려 줍니다.
 * (충돌이어도 저장은 그대로 하고, 앱이 화면에 안내만 합니다.)
 */
function saveDb_(db, savedAt, storeName, savedBy, baseVersion) {
  var before = readMeta_();
  var prevVersion = Number(before.version || 0) || 0;
  var conflict = false;
  if (baseVersion !== undefined && baseVersion !== null && baseVersion !== '') {
    var base = Number(baseVersion);
    if (!isNaN(base) && prevVersion > base) conflict = true;
  }

  var result = writeBackup_(db, savedAt, storeName);
  var version = prevVersion + 1;
  writeMeta_({ savedAt: savedAt, savedBy: savedBy, version: version, storeName: storeName });

  return {
    ok: true,
    savedAt: savedAt,
    version: version,
    savedBy: savedBy,
    prevVersion: prevVersion,
    conflict: conflict,
    previousSavedBy: conflict ? String(before.savedBy || '') : '',
    previousSavedAt: conflict ? String(before.savedAt || '') : '',
    storeName: storeName,
    counts: result.counts,
    spreadsheetUrl: result.url,
    message: conflict
      ? '저장했습니다. 그 사이 다른 직원이 저장한 내용이 있어 [새로고침]으로 최신 내용을 확인해 주세요.'
      : '저장 완료'
  };
}

/* 시트 편집기에서 직접 실행해 연결을 확인할 때 사용 */
function 연결확인() {
  var info = ping_();
  Logger.log(JSON.stringify(info, null, 2));
  return info;
}

/* ---------------------------------------------------------------------------
 *  백업 쓰기
 * ------------------------------------------------------------------------- */
function writeBackup_(db, savedAt, storeName) {
  var ss = openSS_();
  var customers = isArray_(db.customers) ? db.customers : [];
  var activations = isArray_(db.activations) ? db.activations : [];
  var changes = isArray_(db.changes) ? db.changes : [];
  var accessories = isArray_(db.accessories) ? db.accessories : [];
  var cards = isArray_(db.cards) ? db.cards : [];
  var consults = isArray_(db.consultations) ? db.consultations : [];
  var reservations = isArray_(db.reservations) ? db.reservations : [];
  var events = isArray_(db.events) ? db.events : [];
  var policies = isArray_(db.policies) ? db.policies : [];
  var unitPrices = isArray_(db.unitPrices) ? db.unitPrices : [];
  var modelMaster = isArray_(db.modelMaster) ? db.modelMaster : [];

  var nameById = {};
  customers.forEach(function (c) { if (c && c.id) nameById[c.id] = c.name || ''; });
  var actCountById = {};
  activations.forEach(function (a) {
    if (a && a.customerId) actCountById[a.customerId] = (actCountById[a.customerId] || 0) + 1;
  });
  var nameOf = function (id) { return id ? (nameById[id] || '고객 미지정') : '고객 미지정'; };
  var familyById = {};
  customers.forEach(function (c) { if (c && c.id) familyById[c.id] = c.family || ''; });
  var customerFamily_ = function (id) { return id ? (familyById[id] || '') : ''; };
  var s = function (v) { return v == null ? '' : String(v); };
  var n = function (v) { return v === '' || v == null || isNaN(Number(v)) ? '' : Number(v); };
  /* 유선 리베 1~5 — 새 자료는 wiredRebates, 예전 자료는 rebates 앞 5칸을 씀 */
  var wiredRebate_ = function (a, i) {
    var list = isArray_(a.wiredRebates) ? a.wiredRebates : (isArray_(a.rebates) ? a.rebates : []);
    return list[i];
  };

  var lastDevice = function (c) {
    var list = activations.filter(function (a) { return a && a.customerId === c.id; })
      .sort(function (a, b) { return s(b.date).localeCompare(s(a.date)); });
    if (list.length) {
      return s(list[0].device) + (list[0].date ? ' (' + s(list[0].date) + ')' : '');
    }
    return c.deviceName ? s(c.deviceName) + (c.deviceDate ? ' (' + s(c.deviceDate) + ')' : '') : '';
  };

  var rows = {};

  rows['고객'] = customers
    .slice()
    .sort(function (a, b) { return s(a.name).localeCompare(s(b.name), 'ko'); })
    .map(function (c) {
      return [
        s(c.id), s(c.name), s(c.phone),
        s(c.prevCarrier), s(c.currentCarrier || c.carrier), s(c.joinType),
        actCountById[c.id] || 0, s(c.family), s(c.status),
        isArray_(c.tags) ? c.tags.join(' / ') : s(c.tags),
        s(c.memo), lastDevice(c), s(c.joinDate), s(c.birth), s(c.address)
      ];
    });

  rows['개통'] = activations
    .slice()
    .sort(function (a, b) { return s(b.date).localeCompare(s(a.date)); })
    .map(function (a) {
      var codes = isArray_(a.policyCodes) ? a.policyCodes : [];
      var names = codes.map(function (code) {
        if (!code) return '';
        var pol = null;
        for (var i = 0; i < policies.length; i++) { if (policies[i] && policies[i].code === code) { pol = policies[i]; break; } }
        return code + (pol && pol.name ? ' ' + pol.name : '');
      }).filter(function (v) { return !!v; });
      return [
        s(a.id), s(a.type), s(a.customerId), s(a.wiredCustomerName) || nameOf(a.customerId),
        s(a.device), s(a.plan), s(a.number), s(a.date), s(a.status), s(a.memo),
        s(a.model), s(a.petname), s(a.joinType), s(a.supportType), s(a.segment),
        n(a.listPrice), n(a.commonSupport), n(a.extraSupport), n(a.customerPay),
        n(a.storeExtraInstallment), n(a.principal), n(a.usimFee), n(a.extraDaenap),
        n(a.rebateSum), n(a.tax), n(a.marginBeforeTax), n(a.margin), s(a.seller), n(a.score),
        names.join(' / '),
        a.planKeep === '변경' ? '변경' : '유지', s(a.planBasis),
        s(a.planChangeDate), s(a.planChangePlan), s(a.payKind), n(a.payAmount),
        s(a.usedPhoneModel), n(a.usedPhoneBuy), n(a.usedPhoneSell),
        n((Number(a.usedPhoneSell) || 0) - (Number(a.usedPhoneBuy) || 0)),
        n(a.baseScore), n(a.bonusScore),
        n(a.margin),
        n((Number(a.margin) || 0) + ((Number(a.usedPhoneSell) || 0) - (Number(a.usedPhoneBuy) || 0))),
        a.deviceKind === '2nd' ? '2nd Device' : '단말',
        s(a.bizType || '휴대폰'),
        isArray_(a.addons) ? a.addons.join(' / ') : s(a.addons),
        s(a.insurance),
        a.cardDone ? '완료' : '',
        s(a.cardDoneDate),
        /* v16 — 유선 전용 열 */
        s(a.simulCustomerName), s(customerFamily_(a.customerId)),
        s(a.receivedDate), s(a.installDate), s(a.accessNo), s(a.internet), s(a.wifi), s(a.family),
        s(a.tv), s(a.stb), s(a.tvAdd1), s(a.tvAdd2), s(a.tvAdd3), s(a.stbAdd1), s(a.stbAdd2), s(a.stbAdd3),
        a.type === '유선' ? '36개월 (3년)' : '', s(a.contractEnd), s(a.changeDate), s(a.changeProduct),
        n(wiredRebate_(a, 0)), n(wiredRebate_(a, 1)), n(wiredRebate_(a, 2)), n(wiredRebate_(a, 3)), n(wiredRebate_(a, 4)),
        a.type === '유선' ? n(a.score) : '',
        s(a.giftName), n(a.giftAmount), n(a.giftBack), n(a.cashIn), n(a.penaltySupport)
      ];
    });

  rows['정책'] = policies
    .slice()
    .sort(function (a, b) { return (Number(a.order) || 0) - (Number(b.order) || 0); })
    .map(function (p) {
      return [
        s(p.code), s(p.name), s(p.startDate), s(p.endDate),
        isArray_(p.joinTypes) ? p.joinTypes.join(' · ') : s(p.joinTypes),
        s(p.channel), s(p.contract),
        isArray_(p.supportTypes) ? p.supportTypes.join('/') : s(p.supportTypes),
        s(p.planLimit), s(p.confirmCondition), s(p.guide),
        p.endDate && p.endDate < new Date().toISOString().slice(0, 10) ? '종료' : '사용'
      ];
    });

  rows['정책단가'] = unitPrices
    .slice()
    .sort(function (a, b) {
      return (s(b.month) + s(a.code) + s(a.segment)).localeCompare(s(a.month) + s(b.code) + s(b.segment));
    })
    .map(function (r) {
      return [
        s(r.month), s(r.code), s(r.segment), s(r.model), s(r.petname),
        n(r.p010), n(r.mnp), n(r.change), r.disabled ? '미운영' : '', s(r.memo)
      ];
    });

  rows['변경대납'] = changes
    .slice()
    .sort(function (a, b) { return s(b.dueDate).localeCompare(s(a.dueDate)); })
    .map(function (c) {
      return [
        s(c.id), s(c.kind), s(c.customerId), nameOf(c.customerId), s(c.title),
        n(c.amount), s(c.dueDate), s(c.status), s(c.doneAt || (c.status === '완료' ? c.dueDate : '')), s(c.memo)
      ];
    });

  rows['악세사리'] = accessories
    .slice()
    .sort(function (a, b) { return s(b.orderDate).localeCompare(s(a.orderDate)); })
    .map(function (x) {
      return [
        s(x.id), s(x.customerId), nameOf(x.customerId), s(x.item),
        n(x.price), s(x.orderDate), s(x.status), s(x.memo)
      ];
    });

  rows['제휴중고폰'] = cards
    .slice()
    .sort(function (a, b) { return s(b.date).localeCompare(s(a.date)); })
    .map(function (x) {
      return [
        s(x.id), s(x.kind), s(x.customerId), nameOf(x.customerId),
        s(x.title), s(x.model), s(x.date),
        n(x.buyPrice), s(x.settleMethod), n(x.settleAmount),
        s(x.status), s(x.memo), s(x.linkedActivationId)
      ];
    });

  rows['상담이력'] = consults
    .slice()
    .sort(function (a, b) { return s(b.date).localeCompare(s(a.date)); })
    .map(function (x) {
      return [
        s(x.id), s(x.customerId), nameOf(x.customerId), s(x.date),
        s(x.channel), s(x.content), s(x.nextAction)
      ];
    });

  rows['방문예약'] = reservations
    .slice()
    .sort(function (a, b) { return (s(b.date) + s(b.time)).localeCompare(s(a.date) + s(a.time)); })
    .map(function (x) {
      return [
        s(x.id), s(x.customerId), nameOf(x.customerId), s(x.date),
        s(x.time), s(x.purpose), s(x.status), s(x.memo)
      ];
    });

  rows['달력일정'] = events
    .slice()
    .sort(function (a, b) { return (s(b.date) + s(b.time)).localeCompare(s(a.date) + s(a.time)); })
    .map(function (x) {
      return [
        s(x.id), s(x.date), s(x.time), s(x.title), s(x.type),
        x.customerId ? nameOf(x.customerId) : '', s(x.memo)
      ];
    });

  rows['모델마스터'] = modelMaster
    .slice()
    .sort(function (a, b) { return s(a.petname).localeCompare(s(b.petname), 'ko'); })
    .map(function (m) {
      return [
        s(m.model), s(m.petname), n(m.listPrice), s(m.priceSource),
        m.listPrice ? '' : '출고가 미확인'
      ];
    });

  Object.keys(rows).forEach(function (name) {
    writeTable_(ss, name, rows[name]);
  });

  writeSnapshot_(ss, db, savedAt, storeName);

  return {
    url: ss.getUrl(),
    counts: {
      '고객': rows['고객'].length,
      '개통': rows['개통'].length,
      '변경대납': rows['변경대납'].length,
      '악세사리': rows['악세사리'].length,
      '제휴중고폰': rows['제휴중고폰'].length,
      '상담이력': rows['상담이력'].length,
      '방문예약': rows['방문예약'].length,
      '달력일정': rows['달력일정'].length,
      '정책': rows['정책'].length,
      '정책단가': rows['정책단가'].length,
      '모델마스터': rows['모델마스터'].length
    }
  };
}

function writeTable_(ss, name, dataRows) {
  var sheet = ensureSheet_(ss, name);
  var header = SHEETS[name];
  var width = header.length;

  sheet.clearContents();

  var need = dataRows.length + 1;
  if (sheet.getMaxRows() < need) sheet.insertRowsAfter(sheet.getMaxRows(), need - sheet.getMaxRows());
  if (sheet.getMaxColumns() < width) sheet.insertColumnsAfter(sheet.getMaxColumns(), width - sheet.getMaxColumns());

  var values = [header].concat(dataRows.map(function (r) {
    var row = r.slice(0, width);
    while (row.length < width) row.push('');
    return row;
  }));

  sheet.getRange(1, 1, values.length, width).setValues(values);
}

function writeSnapshot_(ss, db, savedAt, storeName) {
  var sheet = ensureSheet_(ss, '원본JSON');
  var json = JSON.stringify(db);
  var chunks = [];
  for (var i = 0; i < json.length; i += CONFIG.CHUNK_SIZE) {
    chunks.push(json.slice(i, i + CONFIG.CHUNK_SIZE));
  }
  if (!chunks.length) chunks.push('');

  // 같은 시각의 백업이 이미 있으면(재전송·재시도) 지우고 다시 씁니다.
  removeSnapshotRows_(sheet, savedAt);

  var start = Math.max(sheet.getLastRow() + 1, 2);
  if (sheet.getMaxRows() < start + chunks.length - 1) {
    sheet.insertRowsAfter(sheet.getMaxRows(), start + chunks.length - 1 - sheet.getMaxRows());
  }
  var values = chunks.map(function (chunk) { return [savedAt, storeName, chunk]; });
  sheet.getRange(start, 1, values.length, 3).setValues(values);

  pruneSnapshots_(sheet, savedAt);
}

/* 같은 저장시각의 행을 지우고·아래에서부터 지워 행 이동을 안전하게 합니다. */
function removeSnapshotRows_(sheet, savedAt) {
  var last = sheet.getLastRow();
  if (last < 2) return;
  var col = sheet.getRange(2, 1, last - 1, 1).getValues();
  for (var i = col.length - 1; i >= 0; i--) {
    if (String(col[i][0] || '') === String(savedAt)) sheet.deleteRows(i + 2, 1);
  }
}

/* 오래된 백업은 KEEP_SNAPSHOTS 개까지만 남깁니다. */
function pruneSnapshots_(sheet, savedAt) {
  var last = sheet.getLastRow();
  if (last <= 2) return;
  var col = sheet.getRange(2, 1, last - 1, 1).getValues();
  var order = [];
  for (var i = 0; i < col.length; i++) {
    var t = String(col[i][0] || '');
    if (!t) continue;
    if (order.indexOf(t) === -1) order.push(t);
  }
  if (order.length <= CONFIG.KEEP_SNAPSHOTS) return;

  var keepFrom = order[order.length - CONFIG.KEEP_SNAPSHOTS];
  var cut = 0;
  for (var j = 0; j < col.length; j++) {
    if (String(col[j][0] || '') === keepFrom) { cut = j; break; }
  }
  if (cut > 0) sheet.deleteRows(2, cut);
}

/* ---------------------------------------------------------------------------
 *  복원 / 연결 확인
 * ------------------------------------------------------------------------- */
function restore_() {
  var ss = openSS_();
  var sheet = ss.getSheetByName('원본JSON');
  if (!sheet || sheet.getLastRow() < 2) {
    return { ok: false, error: '아직 저장된 백업이 없습니다. 앱에서 [지금 시트로 백업]을 먼저 눌러 주세요.' };
  }
  var last = sheet.getLastRow();
  var values = sheet.getRange(2, 1, last - 1, 3).getValues();

  var latest = '';
  values.forEach(function (r) {
    var t = String(r[0] || '');
    if (t && t > latest) latest = t;
  });
  if (!latest) return { ok: false, error: '원본JSON 탭에 저장된 백업이 없습니다.' };

  var parts = [];
  values.forEach(function (r) {
    if (String(r[0] || '') === latest) parts.push(String(r[2] || ''));
  });

  var raw = parts.join('');
  var db;
  try {
    db = JSON.parse(raw);
  } catch (e) {
    return { ok: false, error: '저장된 JSON 을 읽지 못했습니다. (백업이 손상되었을 수 있습니다)' };
  }
  if (!db || !isArray_(db.customers)) {
    return { ok: false, error: '저장된 백업에 고객 목록이 없습니다.' };
  }
  var meta = readMeta_();
  return {
    ok: true,
    savedAt: latest,
    savedBy: String(meta.savedBy || ''),
    version: Number(meta.version || 0) || 0,
    storeName: String(values.filter(function (r) { return String(r[0] || '') === latest; })[0][1] || db.storeName || ''),
    data: db
  };
}

/* 공용 자료 모드에서 '마지막 저장이 언제·누구에 의해 있었는지'만 가볍게 확인 */
function metaInfo_() {
  var ss = openSS_();
  var meta = readMeta_();
  var counts = {};
  ['고객', '개통', '변경대납', '악세사리', '제휴중고폰', '상담이력', '방문예약', '달력일정', '정책', '정책단가', '모델마스터'].forEach(function (name) {
    var sh = ss.getSheetByName(name);
    counts[name] = sh ? Math.max(0, sh.getLastRow() - 1) : 0;
  });
  var savedAt = String(meta.savedAt || '');
  if (!savedAt) {
    var snap = ss.getSheetByName('원본JSON');
    if (snap && snap.getLastRow() > 1) {
      snap.getRange(2, 1, snap.getLastRow() - 1, 1).getValues().forEach(function (r) {
        var t = String(r[0] || '');
        if (t > savedAt) savedAt = t;
      });
    }
  }
  return {
    ok: true,
    app: 'Customer-crm 공용 자료',
    savedAt: savedAt || '',
    lastBackupAt: savedAt || null,
    savedBy: String(meta.savedBy || ''),
    version: Number(meta.version || 0) || 0,
    storeName: String(meta.storeName || ''),
    counts: counts,
    customerCount: counts['고객'] || 0,
    sheetTitle: ss.getName(),
    spreadsheetUrl: ss.getUrl(),
    secretRequired: !!CONFIG.BACKUP_SECRET,
    time: new Date().toISOString()
  };
}

function ping_() {
  var ss = openSS_();
  ensureAllSheets_(ss);
  var last = '';
  var sheet = ss.getSheetByName('원본JSON');
  if (sheet && sheet.getLastRow() > 1) {
    var col = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
    col.forEach(function (r) {
      var t = String(r[0] || '');
      if (t > last) last = t;
    });
  }
  var meta = readMeta_();
  return {
    ok: true,
    app: 'Customer-crm 백업',
    version: 1,
    sheetTitle: ss.getName(),
    spreadsheetUrl: ss.getUrl(),
    lastBackupAt: last || null,
    savedBy: String(meta.savedBy || ''),
    sharedVersion: Number(meta.version || 0) || 0,
    secretRequired: !!CONFIG.BACKUP_SECRET,
    time: new Date().toISOString()
  };
}

/* GET ?action=backup&data=<JSON> 으로도 백업할 수 있게 (URL 길이 한계로 보통은 POST 사용) */
function runBackupRequest_(e) {
  var raw = param_(e, 'data');
  if (!raw) return { ok: false, error: 'data 파라미터가 없습니다.' };
  var db = JSON.parse(raw);
  if (!db || !isArray_(db.customers)) return { ok: false, error: '백업 데이터 형식이 올바르지 않습니다.' };
  var savedAt = String(param_(e, 'savedAt') || new Date().toISOString());
  var storeName = String(param_(e, 'storeName') || db.storeName || '내 매장');
  return saveDb_(db, savedAt, storeName, String(param_(e, 'savedBy') || '').slice(0, 30), param_(e, 'baseVersion'));
}

/* ---------------------------------------------------------------------------
 *  공용 정보 탭 (마지막 저장 시각·저장자·버전)
 * ------------------------------------------------------------------------- */
function readMeta_() {
  var ss = openSS_();
  var sheet = ensureSheet_(ss, META_SHEET);
  var out = { savedAt: '', savedBy: '', version: 0, storeName: '' };
  var last = sheet.getLastRow();
  if (last < 2) return out;
  var rows = sheet.getRange(2, 1, last - 1, 2).getValues();
  for (var i = 0; i < rows.length; i++) {
    var key = String(rows[i][0] || '');
    if (!key || META_KEYS.indexOf(key) === -1) continue;
    if (key === 'version') out.version = Number(rows[i][1]) || 0;
    else out[key] = String(rows[i][1] == null ? '' : rows[i][1]);
  }
  return out;
}

function writeMeta_(meta) {
  var ss = openSS_();
  var sheet = ensureSheet_(ss, META_SHEET);
  var values = META_KEYS.map(function (k) { return [k, meta[k] == null ? '' : meta[k]]; });
  var need = values.length + 1;
  if (sheet.getMaxRows() < need) sheet.insertRowsAfter(sheet.getMaxRows(), need - sheet.getMaxRows());
  sheet.getRange(2, 1, values.length, 2).setValues(values);
}

/* ---------------------------------------------------------------------------
 *  공통 도우미
 * ------------------------------------------------------------------------- */
function openSS_() {
  if (CONFIG.SPREADSHEET_ID) return SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  throw new Error('스프레드시트를 찾지 못했습니다. Code.gs 의 CONFIG.SPREADSHEET_ID 에 문서 ID 를 적어 주세요.');
}

function ensureSheet_(ss, name) {
  var sheet = ss.getSheetByName(name);
  var created = false;
  if (!sheet) {
    sheet = ss.insertSheet(name);
    created = true;
  }
  var header = SHEETS[name];
  var first = sheet.getRange(1, 1, 1, header.length).getValues()[0];
  var empty = first.every(function (v) { return String(v || '') === ''; });
  var same = !empty && first.every(function (v, i) { return String(v || '') === header[i]; });
  if (empty || !same) {
    // 새 열이 늘어난 경우(정산 열·정책 탭)에도 머리글을 최신으로 맞춥니다. (기존 열 순서는 그대로)
    if (sheet.getMaxColumns() < header.length) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), header.length - sheet.getMaxColumns());
    }
    sheet.getRange(1, 1, 1, header.length).setValues([header]);
    styleHeader_(sheet, header.length);
    created = true;
  }
  if (created) applyWidths_(sheet, name);
  return sheet;
}

/* 머리글 서식·고정은 표를 처음 만들 때만 손봅니다(백업마다 건드리지 않음). */
function styleHeader_(sheet, width) {
  var head = sheet.getRange(1, 1, 1, width);
  head.setFontWeight('bold').setBackground(CONFIG.HEADER_BG).setFontColor(CONFIG.HEADER_FG);
  head.setVerticalAlignment('middle');
  sheet.setFrozenRows(1);
  sheet.setRowHeight(1, 30);
}

function applyWidths_(sheet, name) {
  var spec = COLUMN_WIDTHS[name];
  if (!spec) return;
  try {
    if (typeof sheet.setColumnWidths === 'function') {
      sheet.setColumnWidths(1, SHEETS[name].length, spec.base);
    }
    Object.keys(spec.wide).forEach(function (col) {
      sheet.setColumnWidth(Number(col), spec.wide[col]);
    });
  } catch (e) { /* 너비 조정은 실패해도 백업에는 영향 없음 */ }
}

function ensureAllSheets_(ss) {
  for (var i = 0; i < SHEET_ORDER.length; i++) ensureSheet_(ss, SHEET_ORDER[i]);
}

function parseBody_(e) {
  var raw = '';
  try {
    if (e && e.postData && e.postData.contents) raw = e.postData.contents;
  } catch (err) { raw = ''; }
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch (err) {
    return {};
  }
}

function param_(e, key) {
  try {
    return e && e.parameter ? e.parameter[key] : undefined;
  } catch (err) {
    return undefined;
  }
}

function secretOk_(given) {
  var expected = String(CONFIG.BACKUP_SECRET || '');
  if (!expected) return true;
  return String(given || '') === expected;
}

function jsonOut_(obj, callback) {
  var body = JSON.stringify(obj);
  if (callback) {
    var safe = String(callback).replace(/[^A-Za-z0-9_$.]/g, '');
    return ContentService.createTextOutput(safe + '(' + body + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}

function isArray_(v) {
  return Object.prototype.toString.call(v) === '[object Array]';
}

function errText_(err) {
  if (!err) return '알 수 없는 오류';
  return String(err.message || err);
}
