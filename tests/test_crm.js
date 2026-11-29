'use strict';
/* ==========================================================================
   Customer-crm 단위·통합 테스트 (QuickJS)
   실행: python3 tests/run_tests.py
   · core.js · points.js · ops.js 를 그대로 불러 계산·연동 로직을 검증합니다.
   ========================================================================== */

var __results = [];
function check(label, fn) {
  try { fn(); __results.push({ label: label, ok: true }); }
  catch (e) { __results.push({ label: label, ok: false, error: String((e && e.message) || e) }); }
}
function eq(actual, expected, msg) {
  if (String(actual) !== String(expected)) {
    throw new Error((msg ? msg + ' · ' : '') + '기대 ' + expected + ' / 실제 ' + actual);
  }
}
function near(actual, expected, msg) {
  if (Math.abs(Number(actual) - Number(expected)) > 1e-9) {
    throw new Error((msg ? msg + ' · ' : '') + '기대 ' + expected + ' / 실제 ' + actual);
  }
}
function ok(v, msg) { if (!v) throw new Error(msg || '참이어야 합니다'); }
function fakeFD(obj) {
  return {
    get: function (k) {
      if (!Object.prototype.hasOwnProperty.call(obj, k)) return null;
      return obj[k] == null ? null : String(obj[k]);
    },
    getAll: function (k) { return obj[k] == null ? [] : (Array.isArray(obj[k]) ? obj[k] : [obj[k]]); }
  };
}

/* ------------------------------ 1. 도매 정책 제외 ------------------------------ */
check('시드 정책에 도매(MBA) 정책이 없다', function () {
  var db = seedData();
  var wholesale = db.policies.filter(function (p) {
    return p.channel === '도매' || /^MB[A-Z]?-/.test(String(p.code));
  });
  eq(wholesale.length, 0, '도매 정책');
  var wholesaleUnits = db.unitPrices.filter(function (r) { return /^MB[A-Z]?-/.test(String(r.code)); });
  eq(wholesaleUnits.length, 0, '도매 단가행');
  ok(db.policies.length > 0, '소매 정책은 남아야 합니다');
  ok(db.policies.every(function (p) { return p.channel === '소매' || p.channel === '온라인'; }), '정책 채널은 소매 기준');
});

check('기존 브라우저 자료(migrate)에서 도매 예시 정책·단가를 정리한다', function () {
  var legacy = seedData();
  legacy.policies.push({ id: 'p-mba', code: 'MBA-02-01', name: '도매 기본 정책', channel: '도매', demo: true });
  legacy.policies.push({ id: 'p-mba2', code: 'MBA-99-01', name: '도매 기타', channel: '도매', demo: true });
  legacy.policies.push({ id: 'p-keep', code: 'MBA-04-01', name: '추가지원금 (소매)', channel: '소매', demo: true });
  legacy.unitPrices.push({ id: 'u-mba', month: monthKey(todayISO()), code: 'MBA-02-01', segment: '90K', model: 'SM-S942N', p010: 1, mnp: 1, change: 1, demo: true });
  var m = migrate(legacy);
  eq(m.policies.filter(function (p) { return p.channel === '도매'; }).length, 0, '도매 정책');
  eq(m.unitPrices.filter(function (r) { return r.code === 'MBA-02-01'; }).length, 0, '도매 단가');
  ok(m.policies.some(function (p) { return p.code === 'MRA-03'; }), '소매 정책은 유지');
  ok(m.policies.some(function (p) { return p.code === 'MBA-04-01'; }), '채널이 소매인 정책은 유지');
});

/* ------------------------------ 2. 단말기 '펫네임 (모델명)' ------------------------------ */
check("단말기 '펫네임 (모델명)' 파싱", function () {
  var a = parseDeviceLabel('갤럭시 S25 (SM-S931N)');
  eq(a.petname, '갤럭시 S25');
  eq(a.model, 'SM-S931N');
  eq(a.label, '갤럭시 S25 (SM-S931N)');
  var b = parseDeviceLabel('SM-S731N');
  eq(b.model, 'SM-S731N');
  eq(b.petname, '');
  var c = parseDeviceLabel('아이폰 16e');
  eq(c.petname, '아이폰 16e');
  eq(c.model, '');
  eq(deviceLabel('갤럭시 S26', 'SM-S942N'), '갤럭시 S26 (SM-S942N)');
});

check('단말기 목록(단가표)에 펫네임 (모델명) 형식으로 나온다', function () {
  DB = seedData();
  var list = deviceCatalog();
  ok(list.length >= 6, '단말기 목록');
  var hit = list.filter(function (d) { return d.model === 'SM-S931N'; })[0];
  ok(hit, 'SM-S931N 이 목록에 있어야 합니다');
  eq(hit.label, '갤럭시 S25 (SM-S931N)');
});

check("'펫네임 (모델명)' 라벨로 단가표·정책을 찾는다", function () {
  DB = seedData();
  var month = monthKey(todayISO());
  var row = unitRowFor(month, 'MRA-03', '90K', '갤럭시 S25 (SM-S931N)');
  ok(row, '단가 행을 찾아야 합니다');
  eq(row.model, 'SM-S931N');
  var row2 = unitRowFor(month, 'MRA-03', '90K', '갤럭시 S25');
  ok(row2 && row2.model === 'SM-S931N', '펫네임만으로도 찾기');
  var recos = recommendPolicies(month, '90K', '기변', '갤럭시 S25 (SM-S931N)');
  ok(recos.length > 0, '정책 추천');
  ok(recos.every(function (r) { return r.row.model === 'SM-S931N'; }), '모델 일치');
});

/* ------------------------------ 3. 요금제 유지/변경 · 기준일 ------------------------------ */
check('개통일 + 124일 / 184일 계산', function () {
  eq(planChangeDate('2026-11-29', 124), '2027-04-02');
  eq(planChangeDate('2026-11-29', 184), '2027-06-01');
  eq(planChangeDate('2026-12-31', 124), '2027-05-04');
  eq(planChangeDate('2026-11-29', 100), '');
  var info = planChangeInfo({ date: '2026-11-29', planKeep: '변경', planBasis: '184' });
  eq(info.keep, '변경');
  eq(info.basis, 184);
  eq(info.date, '2027-06-01');
  var keepInfo = planChangeInfo({ date: '2026-11-29', planKeep: '유지', planBasis: '124' });
  eq(keepInfo.keep, '유지');
  eq(keepInfo.date, '');
});

/* ------------------------------ 4. 세금·마진 공식 ------------------------------ */
check('대납: (최초단가 − 대납) × 13.3%', function () {
  DB = seedData();
  DB.settings = { taxRate: 0.133 };
  var s = calcSettlement({
    rebates: [300000, 200000], usimFee: 7700, extraSupport: 0, storeExtraInstallment: 0,
    payKind: '대납', payAmount: 200000
  });
  eq(s.rebateSum, 500000);
  eq(s.taxBase, 300000);
  eq(s.tax, 39900);
  eq(s.marginBeforeTax, 292300);
  eq(s.margin, 252400);
});
check('송금: 최초단가 전체 × 13.3%', function () {
  DB = seedData(); DB.settings = { taxRate: 0.133 };
  var s = calcSettlement({ rebates: [300000, 200000], usimFee: 7700, payKind: '송금', payAmount: 200000 });
  eq(s.taxBase, 500000);
  eq(s.tax, 66500);
  eq(s.marginBeforeTax, 292300);
  eq(s.margin, 225800);
});
check('미대납(없음): 최초단가 × 13.3% · 대납금액 차감 없음', function () {
  DB = seedData(); DB.settings = { taxRate: 0.133 };
  var s = calcSettlement({ rebates: [300000, 200000], usimFee: 7700, payKind: '없음', payAmount: 200000 });
  eq(s.tax, 66500);
  eq(s.marginBeforeTax, 492300);
  eq(s.margin, 425800);
});
check('대납금액이 최초단가보다 크면 세금 0', function () {
  DB = seedData(); DB.settings = { taxRate: 0.133 };
  var s = calcSettlement({ rebates: [200000], payKind: '대납', payAmount: 350000 });
  eq(s.taxBase, 0);
  eq(s.tax, 0);
  eq(s.marginBeforeTax, -150000);
});
check('추가지원금은 세금이 아니라 마진에서 뺀다', function () {
  DB = seedData(); DB.settings = { taxRate: 0.133 };
  var s = calcSettlement({ rebates: [500000], extraSupport: 100000, usimFee: 0, payKind: '없음' });
  eq(s.tax, 66500);
  eq(s.marginBeforeTax, 400000);
  eq(s.margin, 333500);
});
check('예전 자료(추가대납만 있던 건)는 대납으로 계산', function () {
  DB = seedData(); DB.settings = { taxRate: 0.133 };
  var s = calcSettlement({ rebates: [500000], extraDaenap: 100000 });
  eq(s.payKind, '대납');
  eq(s.payAmount, 100000);
  eq(s.tax, Math.round(400000 * 0.133));
  eq(s.marginBeforeTax, 400000);
});

/* ------------------------------ 5. 중고폰 연동(비과세) ------------------------------ */
check('중고폰 차액은 세금 없이 합산 마진에 더한다', function () {
  DB = seedData(); DB.settings = { taxRate: 0.133 };
  var a = { rebates: [500000], payKind: '송금', payAmount: 0, usedPhoneModel: '아이폰 13', usedPhoneBuy: 300000, usedPhoneSell: 380000 };
  var s = calcSettlement(a);
  var u = activationUsedPhone(a);
  eq(u.diff, 80000);
  eq(s.tax, 66500);
  ok(!('usedPhoneDiff' in s), '세금에는 중고폰이 섞이지 않습니다');
  var totals = actTotals([a]);
  eq(totals.margin, s.margin);
  eq(totals.usedDiff, 80000);
  eq(totals.totalMargin, s.margin + 80000);
});

check('개통 저장 시 중고폰이 제휴카드·중고폰 목록에 연결된다', function () {
  DB = blankDB();
  DB.customers = [{ id: 'c1', name: '테스트', phone: '010-1111-2222', status: '정상' }];
  var seed = seedData();
  DB.policies = seed.policies;
  DB.unitPrices = seed.unitPrices;
  DB.settings = { taxRate: 0.133 };
  var fd = fakeFD({
    customerId: 'c1', device: '갤럭시 S25 FE (SM-S731N)', plan: '베이직 30GB', joinType: '기변',
    date: '2026-11-29', status: '개통완료', planKeep: '변경', planBasis: '124',
    payKind: '대납', payAmount: '100000', rebate0: '200000', policy0: 'MRA-03',
    usedPhoneModel: '아이폰 13', usedPhoneBuy: '300000', usedPhoneSell: '380000'
  });
  var payload = activationPayloadOf(fd, '무선');
  eq(payload.model, 'SM-S731N', '모델명 자동');
  eq(payload.petname, '갤럭시 S25 FE', '펫네임 자동');
  eq(payload.planChangeDate, '2027-04-02');
  eq(payload.payKind, '대납');
  eq(payload.tax, Math.round(100000 * 0.133));
  eq(payload.score, 1.8, 'S25 FE · 61K · 기변 = 1.8점');
  var rec = saveActivationRecord(payload, '');
  ok(rec && rec.id, '저장');
  eq(DB.activations.length, 1);
  eq(DB.cards.length, 1, '중고폰 카드');
  var card = DB.cards[0];
  eq(card.kind, '중고폰');
  eq(card.customerId, 'c1');
  eq(card.linkedActivationId, rec.id);
  eq(card.buyPrice, 300000);
  eq(card.settleAmount, 380000);
  eq(usedPhoneTotals().diff, 80000);
  eq(actTotalScore(rec), 1.8);
});

check('개통 수정 시 중고폰 카드도 수정되고, 비우면 삭제된다', function () {
  var rec = DB.activations[0];
  var fd = fakeFD({
    customerId: 'c1', device: '갤럭시 S25 FE (SM-S731N)', plan: '베이직 30GB', joinType: '기변',
    date: '2026-11-29', status: '개통완료', planKeep: '유지',
    payKind: '없음', payAmount: '0', rebate0: '200000', policy0: 'MRA-03',
    usedPhoneModel: '아이폰 13', usedPhoneBuy: '300000', usedPhoneSell: '420000'
  });
  saveActivationRecord(activationPayloadOf(fd, '무선'), rec.id);
  eq(DB.cards.length, 1, '카드 1건 유지');
  eq(DB.cards[0].settleAmount, 420000, '매출 수정');
  eq(DB.cards[0].linkedActivationId, rec.id);

  var fd2 = fakeFD({
    customerId: 'c1', device: '갤럭시 S25 FE (SM-S731N)', plan: '베이직 30GB', joinType: '기변',
    date: '2026-11-29', planKeep: '유지', payKind: '없음', rebate0: '200000', policy0: 'MRA-03',
    usedPhoneModel: '', usedPhoneBuy: '', usedPhoneSell: ''
  });
  saveActivationRecord(activationPayloadOf(fd2, '무선'), rec.id);
  eq(DB.cards.length, 0, '중고폰을 비우면 카드도 삭제');
});

check('개통 삭제 시 연결된 중고폰 카드도 삭제된다', function () {
  DB.activations = [];
  DB.cards = [];
  var fd = fakeFD({
    customerId: 'c1', device: '갤럭시 S25 (SM-S931N)', plan: '베이직 30GB', joinType: '기변',
    date: '2026-11-29', planKeep: '유지', payKind: '없음',
    usedPhoneModel: '갤럭시 S22', usedPhoneBuy: '100000', usedPhoneSell: '150000'
  });
  var rec = saveActivationRecord(activationPayloadOf(fd, '무선'), '');
  eq(DB.cards.length, 1);
  deleteActivationRecord(rec.id);
  eq(DB.activations.length, 0);
  eq(DB.cards.length, 0, '개통 삭제 → 카드 삭제');
});

/* ------------------------------ 6. MRA 포인트 ------------------------------ */
function pts(rec) { return mraPoints(rec).total; }
check('구간별 기본 포인트 (5단계)', function () {
  eq(pts({ device: 'SM-A166N', segment: '120K' }), 2.0);
  eq(pts({ device: 'SM-A166N', segment: '110K' }), 1.5);
  eq(pts({ device: 'SM-A166N', segment: '90K' }), 1.2);
  eq(pts({ device: 'SM-A166N', segment: '69K' }), 0.8);
  eq(pts({ device: 'SM-A166N', segment: '61K' }), 0.8);
  eq(pts({ device: 'SM-A166N', segment: '55K' }), 0.5);
  eq(pts({ device: 'SM-A166N', segment: '37K' }), 0.5);
  eq(pts({ device: 'SM-A166N', segment: '' }), 0);
});
check('요금제 이름으로 구간을 잡는다 (69K·55K 포함)', function () {
  eq(planSegment('베이직 30GB'), '61K');
  eq(planSegment('베이직 80'), '69K');
  eq(planSegment('베이직 110GB'), '69K');
  eq(planSegment('초이스 더블'), '120K');
  eq(planSegment('초이스 110'), '110K');
  eq(planSegment('웰컴 3'), '55K');
  eq(planSegment('베이직 21GB(이월)'), '55K');
  eq(pts({ plan: '베이직 30GB', device: 'SM-S731N', joinType: '기변' }), 1.8);
  eq(pts({ plan: '베이직 80', device: 'SM-S731N', joinType: '기변' }), 1.8);
  eq(pts({ plan: '베이직 80', device: 'SM-S942N', joinType: '010' }), 0.8, '69K 는 S26 가점(110K) 미만');
  ok(planOutOfTarget('베이직 1.4GB'), '1.4GB 는 대상 외');
  eq(pts({ plan: '베이직 1.4GB', joinType: '010', school: true }), 0);
});
check('MNP +1.0 (iPhone Air 제외) · 스쿨덤 +1.0', function () {
  eq(pts({ device: 'SM-A166N', segment: '90K', joinType: 'MNP' }), 2.2);
  eq(pts({ device: 'SM-A166N', segment: '37K', joinType: 'MNP' }), 1.5);
  eq(pts({ device: 'SM-A166N', segment: '37K', joinType: '기변' }), 0.5);
  eq(pts({ device: 'SM-A166N', segment: '61K', joinType: '010', school: true }), 1.8);
  eq(pts({ device: 'SM-A166N', segment: '37K', joinType: 'MNP', school: true }), 2.5);
});
check('모델 가점 (위에서 먼저 맞는 1개)', function () {
  eq(pts({ device: 'SM-S942', segment: '120K', joinType: '010' }), 3.0);
  eq(pts({ device: 'SM-S942', segment: '120K', joinType: 'MNP' }), 3.0);
  eq(pts({ device: 'SM-S942', segment: '120K', joinType: '기변' }), 3.0);
  eq(pts({ device: 'SM-S942', segment: '110K', joinType: '010' }), 2.5);
  eq(pts({ device: 'SM-S942', segment: '90K', joinType: '010' }), 1.2);
  eq(pts({ device: 'SM-S942', segment: '69K', joinType: '010' }), 0.8);
  eq(pts({ device: '갤럭시 S25 FE (SM-S731N)', segment: '61K', joinType: '기변' }), 1.8);
  eq(pts({ device: '갤럭시 S25 FE (SM-S731N)', segment: '61K', joinType: '기변', school: true }), 2.8);
  eq(pts({ device: '갤럭시 S25 FE (SM-S731N)', segment: '55K', joinType: '기변' }), 0.5, '55K 는 37K 구간');
  eq(pts({ device: '아이폰 17 프로 (AIP17P)', segment: '90K', joinType: '기변' }), 1.7);
  eq(pts({ device: '아이폰 17 프로 (AIP17P)', segment: '90K', joinType: '010' }), 1.2);
  eq(pts({ device: '아이폰 16 프로 맥스 (AIP16PM)', segment: '120K', joinType: '기변' }), 2.0, '그 외 모델은 가점 없음');
});
check('iPhone Air: MNP 가점 빠지고 모델 가점 2.0', function () {
  eq(pts({ device: '아이폰 에어 (AIP-AIR)', segment: '90K', joinType: '010' }), 1.2);
  eq(pts({ device: '아이폰 에어 (AIP-AIR)', segment: '90K', joinType: 'MNP' }), 3.2);
  eq(pts({ device: '아이폰 에어 (AIP-AIR)', segment: '90K', joinType: '기변' }), 3.2);
  eq(pts({ device: 'IPHONE AIR', segment: '110K', joinType: '010' }), 1.5);
});
check('시나모롤 키즈폰 · 레드미/엣지 가점', function () {
  eq(pts({ device: '시나모롤 키즈폰 (AT-M130K)', segment: '37K', joinType: '010' }), 2.0);
  eq(pts({ device: '시나모롤 키즈폰 (AT-M130K)', segment: '37K', joinType: 'MNP' }), 2.0);
  eq(pts({ device: '시나모롤 키즈폰 (AT-M130K)', segment: '37K', joinType: '기변' }), 2.0);
  eq(pts({ device: '레드미 노트 14 (MI-RMN14)', segment: '37K', joinType: '010' }), 1.5);
  eq(pts({ device: '레드미 노트 14 (MI-RMN14)', segment: '37K', joinType: 'MNP' }), 1.5);
  eq(pts({ device: '갤럭시 A16 (SM-A166N)', segment: '37K', joinType: '010' }), 0.5);
});
check('2nd Device 는 010 만 0.2점', function () {
  eq(pts({ deviceKind: '2nd', segment: '120K', joinType: '010' }), 0.2);
  eq(pts({ deviceKind: '2nd', segment: '120K', joinType: 'MNP' }), 0);
  eq(pts({ device: '갤럭시 워치7', segment: '61K', joinType: '010' }), 0.2, '워치 이름으로도 2nd 판정');
  eq(pts({ plan: '스마트워치 요금제', segment: '37K', joinType: '기변' }), 0);
});
check('점수 상세 문구가 기본/가점을 나눠 보여 준다', function () {
  var p = mraPoints({ device: '갤럭시 S25 FE (SM-S731N)', segment: '61K', joinType: '기변', school: true });
  eq(p.base, 0.8);
  eq(p.bonus, 2);
  eq(p.total, 2.8);
  ok(p.detail.join(' ').indexOf('기본 0.8') !== -1, p.detail.join(' / '));
  ok(p.detail.join(' ').indexOf('S25 FE') !== -1, p.detail.join(' / '));
  ok(p.summary.indexOf('2.8점') !== -1, p.summary);
});

/* ------------------------------ 7. 기존 로직 회귀 ------------------------------ */
check('회귀: segmentLabel · planSegment · amountNum', function () {
  eq(segmentLabel('61K'), '61K 이상');
  eq(segmentLabel(''), '—');
  eq(amountNum('1,250,000원'), 1250000);
  eq(planSegment('5G 시그니처'), '');
  eq(planSegment('130000'), '120K');
});
check('회귀: 중고폰 매입·매출 합계', function () {
  DB = blankDB();
  DB.cards = [
    { id: 'c1', kind: '중고폰', buyPrice: 100000, settleAmount: 150000, settleMethod: '송금', status: '완료' },
    { id: 'c2', kind: '중고폰', buyPrice: 200000, settleAmount: 250000, settleMethod: '할부수납', status: '완료' },
    { id: 'c3', kind: '제휴카드', buyPrice: 0, settleAmount: 0 }
  ];
  var t = usedPhoneTotals();
  eq(t.count, 2);
  eq(t.buy, 300000);
  eq(t.settle, 400000);
  eq(t.diff, 100000);
  eq(t.send, 150000);
  eq(t.install, 250000);
});
check('회귀: actTotals 점수·마진 합계', function () {
  DB = blankDB(); DB.settings = { taxRate: 0.133 };
  var list = [
    { id: 'a1', type: '무선', score: 3, baseScore: 2, bonusScore: 1, rebates: [500000], payKind: '없음' },
    { id: 'a2', type: '무선', score: 1.8, baseScore: 0.8, bonusScore: 1, rebates: [200000], payKind: '대납', payAmount: 100000, usedPhoneBuy: 100000, usedPhoneSell: 150000 }
  ];
  var t = actTotals(list);
  eq(t.count, 2);
  eq(t.score, 4.8);
  eq(t.baseScore, 2.8);
  eq(t.bonusScore, 2);
  eq(t.rebate, 700000);
  eq(t.tax, Math.round(500000 * 0.133) + Math.round(100000 * 0.133));
  eq(t.usedDiff, 50000);
  eq(t.totalMargin, t.margin + 50000);
});
check('회귀: 세율 설정을 읽는다 (기본 13.3%)', function () {
  DB = blankDB();
  eq(taxRatePct(), 13.3);
  DB.settings = { taxRate: 0.1 };
  eq(taxRatePct(), 10);
});

/* ------------------------------ 8. 화면 HTML 스모크 ------------------------------ */
check('개통 목록 화면이 렌더된다', function () {
  DB = seedData();
  App.opsTab = '무선 개통';
  App.opsStatus = '전체';
  App.opsKind = '전체';
  App.opsQuery = '';
  var html = renderOps({ tab: '무선 개통' });
  ok(html.indexOf('무선 개통') !== -1, '탭');
  ok(html.indexOf('합산 총 마진') !== -1, '요약 카드');
  ok(html.indexOf('요금제 유지') !== -1, '유지 표시');
});

check('개통 등록 모달 HTML에 새 입력칸이 모두 있다', function () {
  DB = seedData();
  var host = { open: false, className: '', innerHTML: '', showModal: function () { this.open = true; }, close: function () {}, querySelector: function () { return null; } };
  var prevGet = document.getElementById;
  var prevQuery = document.querySelector;
  document.getElementById = function (id) { return id === 'modal' ? host : null; };
  document.querySelector = function () { return null; };
  try {
    openActivationForm(null, '무선');
  } finally {
    document.getElementById = prevGet;
    document.querySelector = prevQuery;
  }
  var html = host.innerHTML;
  ok(html.indexOf('act-device-list') !== -1, '단말기 datalist');
  ok(html.indexOf('data-change="act-device-pick"') !== -1, '단말기 빠른 선택');
  ok(html.indexOf('name="planKeep"') !== -1, '요금제 유지/변경');
  ok(html.indexOf('name="planBasis"') !== -1, '기준일 124/184');
  ok(html.indexOf('act-change-date') !== -1, '변경 가능일');
  ok(html.indexOf('name="payKind"') !== -1, '대납/송금');
  ok(html.indexOf('name="payAmount"') !== -1, '대납/송금 금액');
  ok(html.indexOf('name="usedPhoneModel"') !== -1, '중고폰 모델');
  ok(html.indexOf('name="usedPhoneBuy"') !== -1, '중고폰 매입');
  ok(html.indexOf('name="usedPhoneSell"') !== -1, '중고폰 매출');
  ok(html.indexOf('name="baseScore"') !== -1, '기본 점수');
  ok(html.indexOf('name="bonusScore"') !== -1, '가점');
  ok(html.indexOf('act-recalc-points') !== -1, '자동점수 다시 계산');
  ok(html.indexOf('act-total') !== -1, '합산 총 마진');
  ok(html.indexOf('data-plan-basis hidden') !== -1, '유지일 때 기준일 숨김');
});

check('정책 화면에 도매 정책이 보이지 않는다', function () {
  DB = seedData();
  App.polMonth = null; App.polCode = null; App.polSegment = null; App.polQuery = '';
  var html = renderPolicies({});
  ok(html.indexOf('MBA-') === -1, '도매 정책 코드');
  ok(html.indexOf('도매') === -1, '도매 글자');
});
