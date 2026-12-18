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

/* 예시(데모) 자료 — 앱 코드는 더 이상 만들지 않습니다. 테스트에서만 씁니다. */
function demoFixture() {
  const t = todayISO();
  const d = function (n) { return addDays(t, n); };
  const now = new Date().toISOString();

  const customers = [
    {
      id: 'c1', name: '김민수', phone: '010-2345-6789', carrier: 'SKT', currentCarrier: 'SKT', prevCarrier: 'SKT', joinType: '기변',
      family: '이서연 고객 배우자', status: '정상',
      tags: ['VIP', '단골', '기계변경 잦음'],
      memo: '삼성 제품을 선호하시고, 기기 변경 때 사은품(케이스·필름)을 꼭 챙겨달라고 하세요.\n전화 상담을 편하게 여기시고, 급한 건은 문자보다 전화가 빠릅니다.',
      joinDate: '2019-03-12', birth: '1982-07-08', address: '서울 마포구',
      deviceName: '갤럭시 S24 울트라', deviceDate: d(-25),
      createdAt: now, updatedAt: now, demo: true
    },
    {
      id: 'c2', name: '이서연', phone: '010-8877-1234', carrier: 'KT', currentCarrier: 'KT', prevCarrier: '', joinType: '010',
      family: '김민수 고객 배우자', status: '정상',
      tags: ['신규', '요금제 상담'],
      memo: '가족 결합 할인을 알아보는 중이에요. 문자 안내를 선호하고, 연락은 저녁 7시 이후가 좋습니다.',
      joinDate: d(0), birth: '1995-01-21', address: '서울 서대문구',
      deviceName: '아이폰 16', deviceDate: d(0),
      createdAt: now, updatedAt: now, demo: true
    },
    {
      id: 'c3', name: '박준호', phone: '010-5555-4321', carrier: 'LG U+', currentCarrier: 'LG U+', prevCarrier: 'LG U+', joinType: '기변',
      family: '', status: '이탈',
      tags: ['장기고객', '해지방어'],
      memo: '위약금에 민감합니다. 해지 상담 전 반드시 본인 확인 후 위약금을 다시 계산해 안내해 주세요.',
      joinDate: '2015-08-03', birth: '1979-11-02', address: '서울 은평구',
      deviceName: '갤럭시 Z 플립5', deviceDate: '2024-06-21',
      createdAt: now, updatedAt: now, demo: true
    },
    {
      id: 'c4', name: '최영희', phone: '010-2233-9876', carrier: 'SKT', currentCarrier: 'SKT', prevCarrier: 'KT', joinType: 'MNP',
      family: '보호자(딸) 최하늘', status: '정상',
      tags: ['어르신', '보호자 연락'],
      memo: '요금제는 낮은 상품을 선호하세요. 중요한 안내는 보호자(딸)에게 함께 전달드립니다.',
      joinDate: '2021-11-19', birth: '1954-04-17', address: '서울 강서구',
      deviceName: '갤럭시 A54', deviceDate: d(-40),
      createdAt: now, updatedAt: now, demo: true
    },
    {
      id: 'c5', name: '정다은', phone: '010-3690-1470', carrier: 'KT', currentCarrier: 'KT', prevCarrier: 'LG U+', joinType: 'MNP',
      family: '', status: '보관',
      tags: ['자녀', '중고폰'],
      memo: '중고폰은 상태가 좋은 것만 구매하세요. 예산은 30만원 이하로 생각하고 있습니다.',
      joinDate: '2023-05-30', birth: '2001-09-14', address: '서울 용산구',
      deviceName: '아이폰 13 미니', deviceDate: '2023-05-30',
      createdAt: now, updatedAt: now, demo: true
    },
    {
      id: 'c6', name: '한지훈', phone: '010-7777-8888', carrier: 'LG U+', currentCarrier: 'LG U+', prevCarrier: 'SKT', joinType: '기변',
      family: '법인 담당 김도윤', status: '정상',
      tags: ['법인', '제휴카드'],
      memo: '법인 명의라 세금계산서가 필요합니다. 담당자와는 단체 채팅방으로 소통합니다.',
      joinDate: '2022-01-10', birth: '1988-12-05', address: '서울 영등포구',
      deviceName: '갤럭시 S23', deviceDate: d(-70),
      createdAt: now, updatedAt: now, demo: true
    }
  ];

  const activations = [
    { id: 'a1', customerId: 'c1', type: '무선', device: '갤럭시 S24 울트라', plan: '5G 시그니처', number: '010-2345-6789', date: d(-25), status: '개통완료', memo: '기기변경 · 케이스 사은품 약속', demo: true },
    { id: 'a2', customerId: 'c2', type: '무선', device: '아이폰 16', plan: '5G 슬림', number: '010-8877-1234', date: d(0), status: '개통완료', memo: '신규 개통 · 가족결합 상담 예정', demo: true },
    {
      id: 'a3', customerId: 'c6', type: '유선', wiredCustomerName: '한지훈', number: '02-777-8888', birth: '1988-12-05',
      receivedDate: d(-12), installDate: d(-10), date: d(-8), installTime: '', accessNo: 'KT-7778888',
      internet: '에센스 신규', wifi: 'GWH', family: '패밀리', tv: 'OTV 에센스', stb: '기가지니4',
      contractMonths: 36, contractEnd: '', wiredRebates: [200000, 50000, 0, 0, 0], rebates: [200000, 50000, 0, 0, 0],
      score: 5, baseScore: 5, bonusScore: 0, giftName: '상품권 5만원', giftAmount: 50000, giftBack: 0,
      cashIn: 30000, penaltySupport: 20000, seller: '김유진', status: '개통완료',
      device: '에센스 신규 + OTV 에센스 + 기가지니4', memo: '법인 명의 · 세금계산서 발행 · TV 결합 동판', demo: true
    },
    {
      id: 'a4', customerId: 'c4', type: '유선', wiredCustomerName: '최영희', number: '02-223-9876', birth: '1954-04-17',
      receivedDate: d(-18), installDate: d(-16), date: d(-15), accessNo: 'KT-2239876',
      internet: '베이직 신규', wifi: '7D', family: '', tv: '', stb: '',
      contractMonths: 36, contractEnd: '', wiredRebates: [100000, 0, 0, 0, 0], rebates: [100000, 0, 0, 0, 0],
      score: 3, baseScore: 3, bonusScore: 0, giftName: '현금 3만원', giftAmount: 30000, giftBack: 30000,
      cashIn: 0, penaltySupport: 0, seller: '김유진', status: '개통완료',
      device: '베이직 신규', memo: '보호자 동의 후 개통', demo: true
    },
    {
      id: 'a8', customerId: 'c2', type: '유선', wiredCustomerName: '이서연', number: '010-8877-1234', birth: '1995-01-21',
      receivedDate: d(-1120), installDate: d(-1110), date: addYearsISO(t, -3), accessNo: 'KT-8877123',
      internet: '베이직 약정갱신', wifi: 'BUDDY', family: '패밀리', tv: 'OTV 베이직 약정갱신', stb: '기가지니3',
      contractMonths: 36, contractEnd: addDays(t, 45), wiredRebates: [150000, 0, 0, 0, 0], rebates: [150000, 0, 0, 0, 0],
      score: 4, baseScore: 4, bonusScore: 0, giftName: '', giftAmount: 0, giftBack: 0,
      cashIn: 0, penaltySupport: 0, seller: '김유진', status: '개통완료',
      device: '베이직 약정갱신 + OTV 베이직 약정갱신 + 기가지니3', memo: '3년 약정 만료 임박 · 갱신 안내 필요', demo: true
    },
    {
      id: 'a9', customerId: '', type: '유선', wiredCustomerName: '윤서연', number: '010-4444-7777', birth: '1990-12-03',
      receivedDate: d(-2), installDate: d(2), date: '', accessNo: 'KT-4444777',
      internet: '베이직 신규', wifi: '7D', family: '', tv: 'OTV 베이직', stb: '기가지니A',
      contractMonths: 36, contractEnd: '', wiredRebates: [180000, 0, 0, 0, 0], rebates: [180000, 0, 0, 0, 0],
      score: 4, baseScore: 4, bonusScore: 0, giftName: '상품권 3만원', giftAmount: 30000, giftBack: 0,
      cashIn: 0, penaltySupport: 0, seller: '김유진', status: '미개통',
      device: '베이직 신규 + OTV 베이직 + 기가지니A', memo: '가설 예정 · 개통일 미정', demo: true
    },
    { id: 'a5', customerId: 'c3', type: '무선', device: '갤럭시 Z 플립5', plan: '5G 스탠다드', number: '010-5555-4321', date: '2024-06-21', status: '개통완료', memo: '', demo: true },
    { id: 'a6', customerId: 'c5', type: '무선', device: '아이폰 13 미니', plan: 'LTE 베이직', number: '010-3690-1470', date: '2023-05-30', status: '개통완료', memo: '중고 기기', demo: true },
    { id: 'a7', customerId: 'c4', type: '무선', device: '갤럭시 A54', plan: '5G 슬림', number: '010-2233-9876', date: d(-40), status: '개통완료', memo: '', demo: true }
  ];

  const changes = [
    { id: 'ch1', customerId: 'c1', kind: '대납', title: '9월 단말기 할부금 대납', amount: 150000, dueDate: d(2), status: '대기', memo: '고객 통장 입금 확인 후 처리', createdAt: now, demo: true },
    { id: 'ch2', customerId: 'c4', kind: '대납', title: '10월 요금 대납', amount: 82000, dueDate: d(-3), status: '대기', memo: '보호자께 안내 필요', createdAt: now, demo: true },
    { id: 'ch3', customerId: 'c2', kind: '요금제 변경', title: '5G 슬림 → 5G 베이직', amount: 0, dueDate: d(1), status: '대기', memo: '가족결합 상담 후 변경', createdAt: now, demo: true },
    { id: 'ch4', customerId: 'c3', kind: '해지', title: '번호이동 해지 접수', amount: 0, dueDate: d(5), status: '대기', memo: '위약금 재확인 후 진행', createdAt: now, demo: true },
    { id: 'ch5', customerId: 'c6', kind: '요금제 변경', title: '5G 프리미어 → 5G 스탠다드', amount: 0, dueDate: d(-4), status: '완료', memo: '', createdAt: now, doneAt: d(-4), demo: true },
    { id: 'ch6', customerId: 'c5', kind: 'A/S', title: '액정 교체 접수', amount: 0, dueDate: d(-6), status: '완료', memo: '수리 완료 연락함', createdAt: now, doneAt: d(-6), demo: true }
  ];

  const accessories = [
    { id: 'x1', customerId: 'c1', item: '갤럭시 S24 울트라 투명 케이스', price: 25000, orderDate: d(-2), status: '주문접수', memo: '색상: 클리어', createdAt: now, demo: true },
    { id: 'x2', customerId: 'c2', item: '에어팟 프로 2세대 케이스', price: 18000, orderDate: d(0), status: '주문접수', memo: '', createdAt: now, demo: true },
    { id: 'x3', customerId: 'c1', item: '강화유리 필름 (2매)', price: 12000, orderDate: d(-1), status: '도착완료', memo: '도착 · 전달 안내 필요', createdAt: now, demo: true },
    { id: 'x4', customerId: 'c4', item: '보조배터리 10,000mAh', price: 29000, orderDate: d(-1), status: '도착완료', memo: '보호자께 전달 예정', createdAt: now, demo: true },
    { id: 'x5', customerId: 'c6', item: 'USB-C 케이블 2m', price: 9000, orderDate: d(-6), status: '전달완료', memo: '', createdAt: now, demo: true }
  ];

  const cards = [
    { id: 'cd1', customerId: 'c6', kind: '제휴카드', title: 'LG U+ 우리카드 발급 신청', date: d(-3), status: '미완료', memo: '사업자등록증 사본 확인 필요', createdAt: now, demo: true },
    { id: 'cd2', customerId: 'c5', kind: '중고폰', title: '아이폰 13 미니 매입 견적', date: d(-5), status: '미완료', memo: '액정 상태 확인 후 견적',
      buyPrice: 320000, settleMethod: '송금', settleAmount: 350000, createdAt: now, demo: true },
    { id: 'cd3', customerId: 'c2', kind: '제휴카드', title: 'KT KB카드 발급', date: d(-20), status: '완료', memo: '', createdAt: now, demo: true },
    { id: 'cd4', customerId: 'c3', kind: '중고폰', title: '갤럭시 Z 플립5 매입', date: d(-30), status: '완료', memo: '할부 잔액 수납으로 정산',
      buyPrice: 430000, settleMethod: '할부수납', settleAmount: 560000, createdAt: now, demo: true },
    { id: 'cd5', customerId: 'c1', kind: '중고폰', title: '아이폰 14 프로 256GB 매입', date: d(-12), status: '완료', memo: '기기 상태 A급',
      buyPrice: 640000, settleMethod: '송금', settleAmount: 720000, createdAt: now, demo: true }
  ];

  const reservations = [
    { id: 'r1', customerId: 'c1', date: t, time: '15:30', purpose: '기기 변경 상담', memo: 'S25 사전예약 문의', status: '예약', createdAt: now, demo: true },
    { id: 'r2', customerId: 'c4', date: d(1), time: '11:00', purpose: '요금제 상담', memo: '보호자 동반', status: '예약', createdAt: now, demo: true },
    { id: 'r3', customerId: 'c2', date: d(2), time: '14:00', purpose: '가족결합 상담', memo: '', status: '예약', createdAt: now, demo: true },
    { id: 'r4', customerId: 'c5', date: d(4), time: '16:00', purpose: '중고폰 매입', memo: '기기 지참', status: '예약', createdAt: now, demo: true },
    { id: 'r5', customerId: 'c3', date: d(-2), time: '13:00', purpose: '해지 방어 상담', memo: '위약금 안내 완료', status: '완료', createdAt: now, demo: true }
  ];

  const consultations = [
    { id: 's1', customerId: 'c1', date: d(-25), channel: '방문', content: '갤럭시 S24 울트라 기기변경 개통. 케이스 사은품을 약속함.', nextAction: '케이스 도착하면 연락드리기', createdAt: now, demo: true },
    { id: 's2', customerId: 'c1', date: d(-3), channel: '전화', content: '9월 할부금 대납 일정 문의. 예정일 전날 안내 요청.', nextAction: '대납 예정일 전날 문자 안내', createdAt: now, demo: true },
    { id: 's3', customerId: 'c2', date: d(-12), channel: '방문', content: '신규 개통 (아이폰 16). 가족결합 할인에 관심.', nextAction: '가족결합 상품 비교 안내', createdAt: now, demo: true },
    { id: 's4', customerId: 'c4', date: d(-15), channel: '전화', content: '인터넷 개통 상담. 요금제는 낮은 상품을 원하심.', nextAction: '낮은 요금제로 재안내', createdAt: now, demo: true },
    { id: 's5', customerId: 'c3', date: d(-6), channel: '방문', content: '해지 방어 상담. 위약금에 민감해 재확인 요청.', nextAction: '본인 확인 후 위약금 재안내', createdAt: now, demo: true },
    { id: 's6', customerId: 'c6', date: d(-8), channel: '방문', content: '법인 인터넷+TV 개통. 세금계산서 발행 요청.', nextAction: '세금계산서 발행 확인', createdAt: now, demo: true },
    { id: 's7', customerId: 'c5', date: d(-5), channel: '문자', content: '중고폰 매입 가능 기종 문의.', nextAction: '기기 상태 확인 후 견적 안내', createdAt: now, demo: true }
  ];

  const events = [
    { id: 'e1', date: t, time: '18:00', title: '월말 재고 정리', type: '기타', customerId: '', memo: '악세사리 재고 실사', demo: true },
    { id: 'e2', date: d(1), time: '09:30', title: '본사 방문 (11월 실적 마감)', type: '기타', customerId: '', memo: '', demo: true },
    { id: 'e3', date: d(3), time: '', title: '제휴카드 발급 서류 마감', type: '기타', customerId: 'c6', memo: '사업자등록증 사본 제출', demo: true },
    { id: 'e4', date: d(-2), time: '', title: '매장 정기 점검', type: '기타', customerId: '', memo: '', demo: true },
    { id: 'e5', date: d(5), time: '10:00', title: 'S25 사전예약 오픈', type: '개통', customerId: '', memo: '오픈 시간 확인', demo: true }
  ];
  return {
    customers: customers,
    activations: activations,
    changes: changes,
    accessories: accessories,
    cards: cards,
    reservations: reservations,
    consultations: consultations,
    events: events
  };
}

/* 앱은 이제 예시 자료를 만들지 않습니다(신규 시작은 빈 화면). 화면·계산 검사에 쓰는 자료는 여기서 만듭니다. */
function seedData() {
  var db = emptyDB();
  var fx = demoFixture();
  Object.keys(fx).forEach(function (k) { db[k] = fx[k]; });
  db.storeName = '예시 매장';
  db.createdAt = db.updatedAt;
  return db;
}

/* ------------------------------ 1. 도매 정책 제외 ------------------------------ */
check('시드 정책에 도매(채널 도매) 정책이 없다 — 12월 MBA 정책은 소매 채널로 들어온다', function () {
  var db = seedData();
  var wholesale = db.policies.filter(function (p) { return p.channel === '도매'; });
  eq(wholesale.length, 0, '도매 정책');
  var wholesaleUnits = db.unitPrices.filter(function (r) {
    var p = db.policies.filter(function (x) { return x.code === r.code; })[0];
    return p && p.channel === '도매';
  });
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
  var month = POLICY_UNIT_SEED_MONTH;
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

check('정책 화면에 도매 글자가 없고, 12월 MBA 정책 카드는 보인다', function () {
  DB = seedData();
  App.polMonth = null; App.polCode = null; App.polSegment = null; App.polQuery = '';
  var html = renderPolicies({});
  ok(html.indexOf('도매') === -1, '도매 글자');
  ok(html.indexOf('MBA-06') !== -1, '12월 MBA-06 정책 카드');
  ok(html.indexOf('MRA-05') !== -1, '12월 MRA-05 정책 카드');
});

/* ==========================================================================
   9. v6 — 7가지 반영 검증
   ========================================================================== */
function withModalHost(fn) {
  var host = { open: false, className: '', innerHTML: '', showModal: function () { this.open = true; }, close: function () {}, querySelector: function () { return null; } };
  var prevGet = document.getElementById;
  var prevQuery = document.querySelector;
  document.getElementById = function (id) { return id === 'modal' ? host : null; };
  document.querySelector = function () { return null; };
  try { fn(host); } finally {
    document.getElementById = prevGet;
    document.querySelector = prevQuery;
  }
  return host.innerHTML;
}
function todayPlus(n) { return addDays(todayISO(), n); }

/* ---- 1. 단말기 선택 시 출고가 자동 입력 ---- */
check('모델 마스터: 실제 출고가를 읽고, 확인 안 된 모델은 0(미확인)', function () {
  DB = seedData();
  eq(deviceListPrice('갤럭시 S25 (SM-S931N)'), 1155000);
  eq(deviceListPrice('아이폰 17 프로 (AIP17P)'), 1790000);
  eq(deviceListPrice('아이폰 16e (AIP16E)'), 990000);
  eq(deviceListPrice('아이폰 17 (AIP17)'), 1450000);
  eq(deviceListPrice('SM-A166N'), 0, 'SM-A166N 은 v18에서 삭제');
  eq(modelMasterEntry('SM-A166N'), null, 'SM-A166N 은 모델 마스터에 없음');
  ok(String(modelMasterEntry('SM-S931N').priceSource).length > 0, '출고가 출처');
});
check('단말기 빠른 선택 목록에 아이폰이 펫네임 (모델명) 으로 나온다', function () {
  DB = seedData();
  var list = deviceCatalog();
  var ip17 = list.filter(function (d) { return d.model === 'AIP17'; })[0];
  ok(ip17, '아이폰 17 이 목록에 있어야 합니다');
  eq(ip17.label, '아이폰 17 (AIP17)');
  eq(ip17.listPrice, 1450000);
  ok(ip17.priceKnown, '출고가 확인됨');
  var l705 = list.filter(function (d) { return d.model === 'SM-L705N'; })[0];
  ok(l705, '워치8 도 목록에');
});
check('개통 저장 시 출고가가 비어 있으면 모델 출고가로 채운다', function () {
  DB = seedData();
  var fd = fakeFD({
    customerId: 'c1', device: '갤럭시 S25 (SM-S931N)', plan: '베이직 30GB', joinType: '기변',
    supportType: '공시지원금', date: '2026-11-29', status: '개통완료'
  });
  var payload = activationPayloadOf(fd, '무선');
  eq(payload.listPrice, 1155000, '모델 출고가 자동');
  eq(payload.model, 'SM-S931N');
  eq(payload.supportType, '공시지원금');
});
check('직접 넣은 출고가는 그대로 저장된다', function () {
  DB = seedData();
  var fd = fakeFD({
    customerId: 'c1', device: '갤럭시 S25 (SM-S931N)', plan: '베이직 30GB', joinType: '기변',
    date: '2026-11-29', listPrice: '900,000'
  });
  eq(activationPayloadOf(fd, '무선').listPrice, 900000);
});

/* ---- 2. 정책 자동 기본 적용 (MRA-03 → MRA-01 → MRA-00-01) ---- */
check('지원금 유형과 정책 지원금유형이 이어진다', function () {
  var mra01 = policyByCode('MRA-01');
  var mra0001 = policyByCode('MRA-00-01');
  DB = seedData();
  mra01 = policyByCode('MRA-01');
  mra0001 = policyByCode('MRA-00-01');
  ok(policySupports(mra01, '공시지원금'), 'MRA-01 은 단말할인+요금할인');
  ok(policySupports(mra01, '선택약정'));
  ok(policySupports(mra0001, '선택약정'), 'MRA-00-01 은 요금할인');
  ok(!policySupports(mra0001, '공시지원금'), 'MRA-00-01 은 공시지원금 미지원');
  eq(planBasisForSupport('공시지원금'), 184);
  eq(planBasisForSupport('선택약정'), 124);
});
check('조건이 차면 MRA-03 이 그 구간·가입유형 단가로 먼저 들어간다', function () {
  DB = seedData();
  App.polMonth = POLICY_UNIT_SEED_MONTH;
  var list = autoPolicyCandidates('90K', '기변', '갤럭시 S26 (SM-S942N)', '공시지원금');
  eq(list.map(function (r) { return r.policy.code; }).join(','), 'MRA-03,MRA-01');
  eq(list[0].amount, 220000, 'MRA-03 90K 기변');
  eq(list[1].amount, 50000, 'MRA-01 90K 기변');
  var withPoint = autoPolicyCandidates('90K', '기변', '갤럭시 S26 (SM-S942N)', '선택약정');
  eq(withPoint.map(function (r) { return r.policy.code; }).join(','), 'MRA-03,MRA-01,MRA-00-01');
  eq(withPoint[2].amount, 20000, 'MRA-00-01 90K 기변');
});
check('구간마다 MRA-03 단가가 다르게 잡힌다 (120K·110K·90K·69K·61K·55K·37K)', function () {
  DB = seedData();
  App.polMonth = POLICY_UNIT_SEED_MONTH;
  var want = [270000, 270000, 230000, 190000, 110000, 110000, 110000]; // SM-S942N MNP
  SEGMENT_KEYS.forEach(function (seg, i) {
    var list = autoPolicyCandidates(seg, 'MNP', 'SM-S942N', '공시지원금');
    eq(list[0].policy.code, 'MRA-03');
    eq(list[0].amount, want[i], seg + ' MNP');
  });
});
check('MRA-03 단가가 없는 모델은 MRA-01/00-01 로 채운다 (아이폰 17 프로)', function () {
  DB = seedData();
  App.polMonth = POLICY_UNIT_SEED_MONTH;
  var list = autoPolicyCandidates('90K', '기변', '아이폰 17 프로 (AIP17P)', '선택약정');
  ok(list.length > 0, '정책이 있어야 합니다');
  eq(list[0].policy.code, 'MRA-01');
  eq(list[0].amount, 20000);
  ok(!list.some(function (r) { return r.policy.code === 'MRA-03'; }), 'MRA-03 단가 없음');
});
check('단가가 미운영인 모델은 자동 적용 후보에서 빠진다 (아이폰 17)', function () {
  DB = seedData();
  App.polMonth = POLICY_UNIT_SEED_MONTH;
  var list = autoPolicyCandidates('90K', '기변', '아이폰 17 (AIP17)', '공시지원금');
  eq(list.length, 0, '미운영은 넣지 않음');
});
check('개통 등록 모달에 지원금 유형·자동 적용 안내가 있다', function () {
  DB = seedData();
  var html = withModalHost(function () { openActivationForm(null, '무선'); });
  ok(html.indexOf('name="supportType"') !== -1, '지원금 유형 선택');
  ok(html.indexOf('선택약정(요금할인)') !== -1, '선택약정 표기');
  ok(html.indexOf('act-auto-note') !== -1, '자동 적용 안내');
  ok(html.indexOf('act-list-price-note') !== -1, '출고가 안내');
  ok(html.indexOf('act-new-customer') !== -1, '개통 창 안 신규 고객');
  ok(html.indexOf('name="newCustomerBirth"') !== -1, '신규 고객 생년월일');
  ok(html.indexOf('data-action="act-fill-all"') !== -1 && html.indexOf('정책 자동 적용') !== -1, '자동 적용 버튼');
});

/* ---- 3. 신규 고객 폼 — 연락처 바로 아래 생년월일 ---- */
check('신규 고객 폼: 연락처 바로 아래에 생년월일', function () {
  DB = seedData();
  var html = withModalHost(function () { openCustomerForm(null, ''); });
  var iPhone = html.indexOf('name="phone"');
  var iBirth = html.indexOf('name="birth"');
  var iCarrier = html.indexOf('name="prevCarrier"');
  ok(iPhone > -1 && iBirth > iPhone, '생년월일은 연락처 뒤');
  ok(iBirth < iCarrier, '생년월일은 통신사 앞');
});

/* ---- 4·5. 고객 먼저 → 개통 / 상담 선택 ---- */
check('신규 고객 저장 직후 개통·상담 선택 창이 뜬다', function () {
  DB = blankDB();
  DB.customers = [];
  var html = withModalHost(function () {
    var c = createCustomerRecord({ name: '테스트고객', phone: '010-1234-5678', birth: '1990-03-25' });
    eq(DB.customers.length, 1, '고객 저장');
    eq(DB.customers[0].birth, '1990-03-25');
    openCustomerNextStep(c);
  });
  ok(html.indexOf('cust-next-activation') !== -1, '개통 이어가기');
  ok(html.indexOf('cust-next-consult') !== -1, '상담만');
  ok(html.indexOf('테스트고객') !== -1);
});
check('개통 등록 창은 넘겨받은 고객을 미리 선택한다', function () {
  DB = seedData();
  var html = withModalHost(function () { openActivationForm(null, '무선', 'c2'); });
  ok(html.indexOf('<option value="c2" selected>') !== -1, '고객 미리 선택');
});
check('상담 기록 창은 고객·오늘 날짜로 열리고 상담 이력으로 이어진다', function () {
  DB = seedData();
  var html = withModalHost(function () { openConsultForm(null, 'c2', { focusContent: true }); });
  ok(html.indexOf('<option value="c2" selected>') !== -1, '고객 미리 선택');
  ok(html.indexOf('name="date" value="' + todayISO() + '"') !== -1, '상담일 기본 오늘');
  ok(html.indexOf('name="content"') !== -1, '상담 메모 칸');
  ok(html.indexOf('data-next="consult-history"') !== -1, '저장 후 상담 이력으로');
});

/* ---- 6. 기준일 자동 + 달력 표시 ---- */
check('지원금 유형이 기준일을 자동으로 정한다 (공시 184 · 선약 124)', function () {
  var a = planChangeInfo({ date: '2026-11-29', planKeep: '변경', supportType: '공시지원금' });
  eq(a.basis, 184);
  eq(a.date, '2027-06-01');
  var b = planChangeInfo({ date: '2026-11-29', planKeep: '변경', supportType: '선택약정' });
  eq(b.basis, 124);
  eq(b.date, '2027-04-02');
  var manual = planChangeInfo({ date: '2026-11-29', planKeep: '변경', planBasis: '124', supportType: '공시지원금' });
  eq(manual.basis, 124, '직접 고른 기준일 우선');
});
check('개통 저장 시 지원금 유형에 맞는 기준일·변경 가능일이 저장된다', function () {
  DB = seedData();
  var fd = fakeFD({
    customerId: 'c1', device: '갤럭시 S25 (SM-S931N)', plan: '베이직 30GB', joinType: '기변',
    supportType: '선택약정', planKeep: '변경', date: '2026-11-29'
  });
  var payload = activationPayloadOf(fd, '무선');
  eq(payload.planBasis, '124');
  eq(payload.planChangeDate, '2027-04-02');
});
check('달력에 요금제 변경 가능일이 일정으로 뜬다', function () {
  DB = blankDB();
  DB.customers = [{ id: 'c1', name: '김민수', phone: '010-1111-2222', status: '정상' }];
  DB.activations = [{
    id: 'a1', customerId: 'c1', type: '무선', device: '갤럭시 S25 (SM-S931N)', plan: '베이직 30GB',
    date: todayISO(), planKeep: '변경', planBasis: '124', planChangeDate: addDays(todayISO(), 124)
  }];
  var day = addDays(todayISO(), 124);
  var items = dayItems(day);
  var plan = items.filter(function (x) { return x.kind === 'plan'; });
  eq(plan.length, 1, '변경 가능일 일정');
  eq(plan[0].customerId, 'c1');
  var html = renderCalendar({ month: monthKey(day), date: day });
  ok(html.indexOf('요금제 변경 가능') !== -1, '달력 표시');
  ok(html.indexOf('요금제 변경 가능 <b>') !== -1, '이번 달 건수');
});
check('개통 건을 지우면 달력의 변경 가능일도 사라진다', function () {
  DB.activations = [];
  var day = addDays(todayISO(), 124);
  eq(dayItems(day).filter(function (x) { return x.kind === 'plan'; }).length, 0);
});

/* ---- 7. 아이폰 단가 시드 ---- */
check('아이폰 16e · 17 프로 단가가 telnara 실제 값으로 들어간다', function () {
  DB = seedData();
  var m = POLICY_UNIT_SEED_MONTH;
  var r16 = unitRowFor(m, 'MRA-03', '90K', '아이폰 16e (AIP16E)');
  ok(r16, '아이폰 16e MRA-03');
  eq(r16.p010, 135000);
  eq(r16.mnp, 125000);
  eq(r16.change, 115000);
  var r17 = unitRowFor(m, 'MRA-01', '120K', '아이폰 17 프로 (AIP17P)');
  ok(r17, '아이폰 17 프로 MRA-01');
  eq(r17.p010, 50000);
  eq(r17.change, 40000);
  var r17pm = unitRowFor(m, 'MRA-04', '90K', 'AIP17P');
  eq(r17pm.p010, 120000);
});
check('단가 없는 아이폰 모델은 미운영 행으로 비워 둔다', function () {
  DB = seedData();
  var m = POLICY_UNIT_SEED_MONTH;
  var row = unitRowFor(m, 'MRA-03', '90K', '아이폰 17 (AIP17)');
  ok(row, '미운영 행이 있어야 합니다');
  ok(row.disabled === true, '미운영');
  eq(row.p010, 0);
  eq(row.change, 0);
});
check('모델 마스터·시드는 기존 저장 자료를 덮어쓰지 않는다', function () {
  var legacy = seedData();
  legacy.modelMaster = legacy.modelMaster.filter(function (m) { return m.model !== 'AIP17'; });
  legacy.unitPrices = legacy.unitPrices.filter(function (r) { return String(r.model) !== 'AIP17'; });
  legacy.unitSeedVersion = 0;
  // 사용자가 고친 단가
  var row = legacy.unitPrices.filter(function (r) {
    return r.code === 'MRA-03' && r.segment === '90K' && r.model === 'SM-S942N';
  })[0];
  row.p010 = 999999;
  row.demo = false;
  var m = migrate(legacy);
  eq(m.unitPrices.filter(function (r) { return r.code === 'MRA-03' && r.segment === '90K' && r.model === 'SM-S942N'; })[0].p010, 999999, '사용자 수정값 유지');
  ok(m.modelMaster.some(function (x) { return x.model === 'AIP17'; }), '새 모델만 추가');
  ok(m.unitPrices.some(function (r) { return String(r.model) === 'AIP17'; }), '새 모델 단가 행 추가');
  eq(Number(m.unitSeedVersion), 1, '한 번만 채움');
});
check('기존 자료에 사용자가 만든 정책 단가는 그대로 둔다', function () {
  var db = seedData();
  db.unitPrices.push({ id: 'u-mine', month: monthKey(todayISO()), code: 'MRA-03', segment: '90K', model: 'MY-MODEL', petname: '내 단말기', p010: 123, mnp: 456, change: 789 });
  var m = migrate(db);
  var mine = m.unitPrices.filter(function (r) { return r.id === 'u-mine'; })[0];
  eq(mine.p010, 123);
  eq(mine.mnp, 456);
});

/* ---- 회귀: 지원금유형이 새 열로 내보내진다 ---- */
check('정산 CSV 에 지원금유형 열이 있다', function () {
  DB = seedData();
  DB.activations = [{
    id: 'a1', customerId: 'c1', type: '무선', device: '갤럭시 S25 (SM-S931N)', plan: '베이직 30GB',
    date: '2026-11-29', joinType: '기변', supportType: '선택약정', rebates: [100000], payKind: '없음'
  }];
  var prevBlob = Blob;
  var captured = '';
  Blob = function (parts) { captured = String(parts && parts[0] || ''); };
  try {
    exportActivationsCSV('무선', DB.activations);
  } finally {
    Blob = prevBlob;
  }
  ok(captured.indexOf('지원금유형') !== -1, '머리글');
  ok(captured.indexOf('선택약정') !== -1, '값');
});

/* ---- 화면 스모크 (7개 화면 모두) ---- */
check('모든 화면이 오류 없이 렌더된다', function () {
  DB = seedData();
  App.opsTab = '무선 개통'; App.opsStatus = '전체'; App.opsKind = '전체'; App.opsQuery = '';
  App.polMonth = null; App.polCode = null; App.polSegment = null; App.polQuery = '';
  App.consultTab = '상담 이력'; App.customerFilter = '전체'; App.quickQuery = '';
  ['dashboard', 'customers', 'calendar', 'ops', 'consult', 'policies', 'data'].forEach(function (r) {
    var html = VIEWS[r].render({});
    ok(typeof html === 'string' && html.length > 120, r + ' 렌더');
  });
  var act = VIEWS.ops.render({ tab: '제휴카드·중고폰' });
  ok(act.indexOf('중고폰 매입 합계') !== -1, '중고폰 요약 유지');
  var wired = VIEWS.ops.render({ tab: '유선 개통' });
  ok(wired.length > 100, '유선 개통 탭');
});
check('빈 매장에서도 화면이 깨지지 않는다', function () {
  DB = blankDB();
  App.opsTab = '무선 개통'; App.opsStatus = '전체'; App.opsKind = '전체'; App.opsQuery = '';
  ['dashboard', 'customers', 'calendar', 'ops', 'consult', 'data'].forEach(function (r) {
    var html = VIEWS[r].render({});
    ok(typeof html === 'string', r + ' 빈 화면');
  });
});

check('예전 예시(데모) 단가는 telnara 실제 값으로 맞춘다 (사용자 수정은 유지)', function () {
  var db = seedData();
  var m = monthKey(todayISO());
  var row = db.unitPrices.filter(function (r) {
    return r.code === 'MRA-01' && r.segment === '90K' && r.model === 'SM-S942N';
  })[0];
  row.p010 = 180000; row.mnp = 170000; row.change = 160000; row.demo = true; row.disabled = false;
  var mine = db.unitPrices.filter(function (r) {
    return r.code === 'MRA-03' && r.segment === '90K' && r.model === 'SM-S731N';
  })[0];
  mine.p010 = 180001; mine.demo = false;
  db.unitSeedVersion = 0;
  migrate(db);
  eq(row.p010, 60000, '데모 값은 실제값으로');
  eq(row.mnp, 60000);
  eq(row.change, 50000);
  eq(mine.p010, 180001, '사용자 수정은 그대로');
});

/* ==========================================================================
   10. v7 — 고객·월별·요금제검색 7가지
   ========================================================================== */

/* ---- 1. 이전 통신사 / 현 통신사 분리 ---- */
check('고객 통신사가 이전·현 2개로 나뉘고, 예전 carrier 는 현 통신사로 옮긴다', function () {
  var legacy = seedData();
  legacy.customers.push({ id: 'c9', name: '옛고객', phone: '010-0000-0000', carrier: 'SKT', status: '정상' });
  var m = migrate(legacy);
  var c = m.customers.filter(function (x) { return x.id === 'c9'; })[0];
  eq(c.currentCarrier, 'SKT', '예전 carrier → 현 통신사');
  eq(c.prevCarrier, '', '이전 통신사는 빈 값');
  eq(c.carrier, 'SKT', '예전 필드도 유지');
  var html = withModalHost(function () { openCustomerForm(null, ''); });
  ok(html.indexOf('name="prevCarrier"') !== -1, '이전 통신사 칸');
  ok(html.indexOf('name="currentCarrier"') !== -1, '현 통신사 칸');
  ok(html.indexOf('이전 통신사') !== -1 && html.indexOf('현 통신사') !== -1);
  DB = seedData();
  App.customerFilter = '전체'; App.customerView = '전체'; App.customerListQuery = '';
  ok(customerRows().indexOf('KT → SKT') !== -1, '목록에 이전 → 현 표시');
  ok(profileCard(customerById('c4')).indexOf('KT → SKT') !== -1, '빠른 조회에 이전 → 현 표시');
});

/* ---- 2. 가입유형 체크 (기변 / 010 / MNP) ---- */
check('가입유형 칸이 고객 등록·개통 창에 있고, 고객 값이 개통 기본값으로 이어진다', function () {
  DB = seedData();
  var html = withModalHost(function () { openCustomerForm(null, ''); });
  ok(html.indexOf('data-join-chips') !== -1, '가입유형 칩');
  ok(html.indexOf('data-value="기변"') !== -1, '기변');
  ok(html.indexOf('data-value="010"') !== -1, '010');
  ok(html.indexOf('data-value="MNP"') !== -1, 'MNP');

  var actMnp = withModalHost(function () { openActivationForm(null, '무선', 'c4'); });
  ok(actMnp.indexOf('<option value="MNP" selected>') !== -1, 'MNP 고객 → 개통 기본 가입유형');
  var actChange = withModalHost(function () { openActivationForm(null, '무선', 'c1'); });
  ok(actChange.indexOf('<option value="기변" selected>') !== -1, '기변 고객 → 개통 기본 가입유형');
  var newInAct = actChange.indexOf('newCustomerJoinType');
  ok(newInAct !== -1, '개통 창 내 신규 고객에도 가입유형');

  var rec = createCustomerRecord({ name: '테스트가입', phone: '010-9090-1212', currentCarrier: 'KT', prevCarrier: 'SKT', joinType: 'MNP', family: '테스트가족' });
  eq(rec.currentCarrier, 'KT');
  eq(rec.prevCarrier, 'SKT');
  eq(rec.joinType, 'MNP');
  eq(rec.carrier, 'KT');
  eq(rec.family, '테스트가족');
});

/* ---- 3. 성향 태그 '단골' ---- */
check("성향 태그 프리셋에 '단골'이 있다", function () {
  ok(TAG_SUGGESTIONS.indexOf('단골') !== -1);
  DB = seedData();
  var html = withModalHost(function () { openCustomerForm(null, ''); });
  ok(html.indexOf('>+ 단골<') !== -1, '태그 추천 버튼');
});

/* ---- 4. 상태 옆 누적 개통 횟수 ---- */
check('고객 목록 상태 옆에 누적 개통 횟수가 N회로 표시된다', function () {
  DB = seedData();
  App.customerFilter = '전체'; App.customerView = '전체'; App.customerListQuery = '';
  eq(customerActivationCount('c1'), 1);
  eq(customerActivationCount('c4'), 2);
  eq(customerActivationCount('c6'), 1);
  eq(customerActivationCount('없는고객'), 0);
  DB.customers.push({ id: 'c0', name: '신규고객', phone: '010-0000-9999', currentCarrier: 'KT', status: '정상' });
  App.customerListQuery = '';
  var rows = customerRows();
  ok(rows.indexOf('1회') !== -1, '1회 배지');
  ok(rows.indexOf('2회') !== -1, '2회 배지');
  ok(rows.indexOf('0회') !== -1, '0회 배지');
});

/* ---- 5. 기고객 · 가족 관계 ---- */
check('기고객·가족관계 칸이 등록·수정·상세·빠른 조회에 보인다', function () {
  DB = seedData();
  var form = withModalHost(function () { openCustomerForm('c1'); });
  ok(form.indexOf('name="familyName"') !== -1, '가족 고객 선택 입력칸');
  ok(form.indexOf('name="familyCustomerId"') !== -1, '연결된 가족 고객 값');
  ok(form.indexOf('name="familyRelation"') !== -1, '가족 관계 선택칸');
  ok(form.indexOf('이서연 고객 배우자') !== -1, '저장값');
  var detail = withModalHost(function () { openCustomerDetail('c1'); });
  ok(detail.indexOf('기고객 · 가족 관계') !== -1, '상세 제목');
  ok(detail.indexOf('이서연 고객 배우자') !== -1, '상세 값');
  ok(profileCard(customerById('c1')).indexOf('이서연 고객 배우자') !== -1, '빠른 조회 값');
});

/* ---- 6. 월별 · 1년치 보기 (개통 + 고객관리) ---- */
check('개통 화면: 전체/월별/1년치 전환, 월 선택, 연간 요약이 동작한다', function () {
  DB = seedData();
  App.opsTab = '무선 개통'; App.opsStatus = '전체'; App.opsKind = '전체'; App.opsQuery = '';
  App.opsView = '전체'; App.opsMonth = monthKey(todayISO());

  var all = renderOps({ tab: '무선 개통' });
  ok(all.indexOf('data-action="ops-view"') !== -1, '보기 전환');
  eq(App.opsView, '전체');

  var thisMonth = monthKey(todayISO());
  var monthly = renderOps({ tab: '무선 개통', view: '월별', month: thisMonth });
  ok(monthly.indexOf('type="month"') !== -1, '월 선택 input');
  ok(monthly.indexOf('data-action="ops-month"') !== -1, '이전/다음 달');
  eq(App.opsMonth, thisMonth);
  var monthList = activationsFor('무선');
  ok(monthList.length > 0, '이번 달 무선 개통');
  ok(monthList.every(function (a) { return monthKey(a.date) === thisMonth; }));
  ok(monthly.indexOf('개통 건수') !== -1, '요약 카드');

  var annual = renderOps({ tab: '무선 개통', view: '연간', month: '2026-11' });
  ok(annual.indexOf('2026년 무선 개통 요약') !== -1, '연간 표');
  ok(annual.indexOf('data-action="ops-month-open"') !== -1, '월 클릭 이동');
  ok(annual.indexOf('12월') !== -1, '1~12월');

  // 다른 달(2023-05)은 그 달 개통만 보인다.
  var past = renderOps({ tab: '무선 개통', view: '월별', month: '2023-05' });
  var pastList = activationsFor('무선');
  ok(pastList.length >= 1 && pastList.every(function (a) { return monthKey(a.date) === '2023-05'; }), '월 필터');
  App.opsView = '전체';
});

check('고객관리 화면: 전체/월별/1년치 전환, 신규·방문 요약이 동작한다', function () {
  DB = seedData();
  App.customerFilter = '전체'; App.customerView = '전체'; App.customerListQuery = ''; App.customerMonth = null;
  var all = renderCustomers({});
  ok(all.indexOf('data-action="customer-view"') !== -1, '보기 전환');

  var thisMonth = monthKey(todayISO());
  var st = customerMonthStats(thisMonth);
  ok(st.count > 0, '이번 달 고객');
  ok(st.newCount > 0, '이번 달 신규');
  var monthly = renderCustomers({ view: '월별', month: thisMonth });
  eq(App.customerView, '월별');
  ok(monthly.indexOf('신규 고객') !== -1 && monthly.indexOf('방문 고객') !== -1, '요약');
  ok(monthly.indexOf(st.newCount + '<span>명</span>') !== -1, '신규 수');
  var rows = filteredCustomers();
  ok(rows.length > 0);
  ok(rows.every(function (c) { return st.ids[c.id]; }), '그 달 고객만');

  var annual = renderCustomers({ view: '연간', month: '2026-11' });
  ok(annual.indexOf('2026년 월별 요약') !== -1, '연간 표');
  ok(annual.indexOf('data-action="customer-month-open"') !== -1, '월 클릭 이동');
  ok(annual.indexOf('12월') !== -1, '1~12월');
  App.customerView = '전체';
});

/* ---- 7. KT 요금제 검색 · 변경 예정 요금제 ---- */
check('KT 요금제 마스터: 요금제명·월정액·구간과 검색(유튜브·80·금액)', function () {
  ok(KT_PLANS.length >= 20, '요금제 수');
  var b30 = KT_PLANS.filter(function (p) { return p.name === '베이직30GB'; })[0];
  ok(b30, '베이직30GB');
  eq(b30.price, 61000);
  eq(b30.segment, '61K');
  var c130 = KT_PLANS.filter(function (p) { return p.name === '초이스130'; })[0];
  ok(c130 && c130.price === 130000, '초이스130 130,000원');
  eq(planSegment('베이직30GB'), '61K');
  eq(planSegment('초이스110'), '110K');
  eq(planSegment('베이직110GB'), '69K');
  eq(planSegment('베이직80'), '69K');
  var byOtt = searchKtPlans('유튜브');
  ok(byOtt.length >= 3, '유튜브 검색');
  ok(byOtt.some(function (p) { return p.name === '초이스130'; }));
  var by80 = searchKtPlans('80');
  ok(by80.some(function (p) { return p.name === '베이직80'; }), '80 검색');
  var byPrice = searchKtPlans('61,000');
  ok(byPrice.some(function (p) { return p.name === '베이직30GB'; }), '금액 검색');
  ok(searchKtPlans('없는요금제zzz').length === 0, '없으면 빈 목록');
});

check('요금제 입력칸 아래 검색 목록이 뜨고, 고르면 구간·점수·단가가 적용된다', function () {
  DB = seedData();
  var html = withModalHost(function () { openActivationForm(null, '무선'); });
  ok(html.indexOf('data-plan-input="main"') !== -1, '요금제 입력칸');
  ok(html.indexOf('data-plan-suggest="main"') !== -1, '목록 상자');
  var list = planSuggestOptionsHtml('유튜브', 'main');
  ok(list.indexOf('data-action="act-plan-pick"') !== -1, '클릭 선택');
  ok(list.indexOf('초이스130') !== -1, '요금제명');
  ok(list.indexOf('130,000') !== -1 || list.indexOf('130000') !== -1, '월정액');
  ok(list.indexOf('120K 이상') !== -1, '구간');

  var fd = fakeFD({
    customerId: 'c1', device: 'SM-S942N', plan: '초이스110', joinType: '010', supportType: '공시지원금',
    date: '2026-11-29', planKeep: '변경', planChangePlan: '초이스90'
  });
  var payload = activationPayloadOf(fd, '무선');
  eq(payload.segment, '110K', '구간 자동');
  eq(payload.score, 2.5, '점수 자동');
  eq(payload.planChangePlan, '초이스90', '변경 예정 요금제 저장');
});

check('요금제 유지/변경에서 변경을 고르면 변경 예정 요금제 칸이 보이고 달력에 표시된다', function () {
  DB = seedData();
  var html = withModalHost(function () { openActivationForm(null, '무선'); });
  ok(html.indexOf('data-plan-change-box hidden') !== -1, '유지일 때 숨김');
  ok(html.indexOf('name="planChangePlan"') !== -1, '변경 예정 요금제 칸');
  ok(html.indexOf('data-plan-suggest="next"') !== -1, '변경 예정 요금제 검색 목록');

  DB = blankDB();
  DB.customers = [{ id: 'c1', name: '김민수', phone: '010-1111-2222', status: '정상' }];
  DB.activations = [{
    id: 'a1', customerId: 'c1', type: '무선', device: '갤럭시 S26 (SM-S942N)', plan: '초이스110',
    date: todayISO(), planKeep: '변경', planBasis: '124', planChangeDate: addDays(todayISO(), 124), planChangePlan: '초이스90'
  }];
  var day = addDays(todayISO(), 124);
  var item = dayItems(day).filter(function (x) { return x.kind === 'plan'; })[0];
  ok(item, '변경 가능일 일정');
  ok(item.memo.indexOf('변경 예정 초이스90') !== -1, '일정 메모');
  var cal = renderCalendar({ month: monthKey(day), date: day });
  ok(cal.indexOf('변경 예정 초이스90') !== -1, '달력 표시');
});

/* ---- 9. 메뉴 분리: 개통고객 / 악세사리 ---- */
check('개통고객 화면: 제목이 개통고객이고, 탭에 악세사리가 없으며 변경·대납·제휴·중고폰 탭은 남는다', function () {
  DB = seedData();
  App.route = 'ops';
  App.opsTab = '무선 개통'; App.opsStatus = '전체'; App.opsKind = '전체'; App.opsQuery = '';
  var html = renderOps({ tab: '무선 개통' });
  ok(html.indexOf('<h2>개통고객</h2>') !== -1, '개통고객 제목');
  eq(html.indexOf('<h2>개통·변경·악세사리</h2>'), -1, '옛 제목 없음');
  eq(html.indexOf('개통변경'), -1, '개통변경 표현 없음');
  ok(html.indexOf('data-tab="변경·해지·대납"') !== -1, '변경·대납 탭');
  ok(html.indexOf('data-tab="제휴카드·중고폰"') !== -1, '제휴·중고폰 탭');
  eq(html.indexOf('data-tab="악세사리"'), -1, '개통고객 화면에 악세사리 탭 없음');
});

check('악세사리 화면: 탭바 없이 악세사리 목록과 주문 버튼이 바로 나온다', function () {
  DB = seedData();
  App.route = 'accessories';
  var html = renderAccessories({});
  ok(html.indexOf('<h2>악세사리</h2>') !== -1, '악세사리 제목');
  ok(html.indexOf('data-action="ops-add" data-kind="accessory"') !== -1, '악세사리 주문 버튼');
  ok(html.indexOf('data-action="ops-filter"') !== -1, '상태 필터');
  eq(html.indexOf('data-action="ops-tab"'), -1, '탭바 없음');
  eq(html.indexOf('합산 총 마진'), -1, '개통 정산 요약 없음');
  App.route = 'dashboard';
});

check('악세사리 화면은 tab=악세사리로 들어와도 같게 열리고, 상태 필터가 적용된다', function () {
  DB = seedData();
  App.route = 'dashboard';
  App.opsQuery = '';
  DB.accessories = [
    { id: 'ac1', customerId: DB.customers[0].id, item: '케이스', orderDate: todayISO(), price: 20000, status: '주문접수' },
    { id: 'ac2', customerId: DB.customers[0].id, item: '충전기', orderDate: todayISO(), price: 30000, status: '전달완료' }
  ];
  var html = renderOps({ tab: '악세사리', status: '주문접수' });
  ok(html.indexOf('<h2>악세사리</h2>') !== -1, '악세사리 화면');
  eq(html.indexOf('data-action="ops-tab"'), -1, '탭바 없음');
  ok(html.indexOf('케이스') !== -1, '주문접수 건 표시');
  eq(html.indexOf('충전기'), -1, '전달완료 건은 숨김');
  App.opsStatus = '전체';
});

check('악세사리를 보다가 개통고객 메뉴로 들어오면 무선 개통 화면이 열린다', function () {
  DB = seedData();
  App.route = 'ops';
  App.opsTab = '악세사리';
  App.opsStatus = '전체';
  var html = renderOps({});
  ok(html.indexOf('<h2>개통고객</h2>') !== -1, '개통고객 화면');
  ok(html.indexOf('data-tab="무선 개통"') !== -1, '무선 개통 탭');
  eq(html.indexOf('<h2>악세사리</h2>'), -1, '악세사리 화면 아님');
});

/* ==========================================================================
   11. 2026-12 MRA-01 단가표 (12월 정책표 사진 · −30,000원 적용)
   ========================================================================== */
var DEC_MONTH = '2026-12';
/* 12월 MRA-01 단가표 — 그룹 표기를 모델별 단일 행으로 나눈 목록 (사진 순서) */
var DEC_MODELS = [
  'AIPD', 'AIP18P', 'AIP18PM', 'SM-F976NK', 'SM-F971NK', 'SM-F776NK',
  'SM-S942NK', 'SM-S947NK', 'SM-S948NK', 'AIP17', 'AIP17P', 'AIP17PM', 'AIPA',
  'SM-F966NK', 'SM-F766NK', 'SM-S937NK', 'SM-S931NK', 'SM-S936NK', 'SM-S938NK',
  'SM-S741NK', 'AIP17E', 'SM-S731NK', 'SM-A376NK', 'SM-A366NK', 'SM-A276K', 'SM-M366K',
  'MI-RMN14K', 'XT2601-2K', 'XT2621-4K', 'XT2529-2K', 'SM-A185NK-KP', 'SM-A185NK',
  'SM-A175NK-KP', 'SM-A175NK', 'AT-M130K', 'MI-RM14CK', 'Z2339K'
];
/* 예전(v16) 그룹 표기 — 12월 표에 남아 있으면 안 됩니다 */
var DEC_GROUP_CODES = ['SM-S942(7,8)NK(NEW)', 'AIP17(P,PM)(NEW)', 'AIP18P,PM', 'SM-S931(6,8)NK'];
/* v23 — 사진 색상 대조로 정정한 목록 (S937NK·AIP17E·A376NK·A276K 는 검정 = 적색 아님) */
var DEC_RED = ['SM-F966NK', 'SM-F766NK', 'SM-S931NK', 'SM-S936NK', 'SM-S938NK',
  'SM-S731NK', 'SM-A366NK', 'SM-M366K', 'XT2529-2K'];

check('12월 MRA-01 단가표에 모델별 단일 행 37개가 들어간다', function () {
  DB = seedData();
  var rows = DB.unitPrices.filter(function (r) { return r.month === DEC_MONTH && r.code === 'MRA-01'; });
  eq(rows.length, DEC_MODELS.length * SEGMENT_KEYS.length, '37개 모델 × 7구간');
  var have = {};
  rows.forEach(function (r) { have[String(r.model).toUpperCase()] = true; });
  DEC_MODELS.forEach(function (m) { ok(have[m.toUpperCase()], '모델 누락: ' + m); });
  SEGMENT_KEYS.forEach(function (seg) {
    eq(unitRowsOf(DEC_MONTH, 'MRA-01', seg).length, DEC_MODELS.length, seg + ' 구간 행 수');
  });
  ok(DB.modelMaster.some(function (m) { return m.model === 'SM-A276K'; }), '모델 마스터에도 올린다');
});

check('한 줄에 한 모델만 — 괄호·쉼표로 묶인 그룹 행이 남아 있지 않다', function () {
  DB = seedData();
  var dec = DB.unitPrices.filter(function (r) { return r.month === DEC_MONTH && r.code === 'MRA-01'; });
  dec.forEach(function (r) {
    ok(!/[(),]/.test(String(r.model)), '그룹 표기가 남았습니다: ' + r.model);
  });
  DEC_GROUP_CODES.forEach(function (g) {
    ok(!dec.some(function (r) { return String(r.model).toUpperCase() === g.toUpperCase(); }), '옛 그룹 행: ' + g);
  });
  ok(!DB.modelMaster.some(function (m) { return /[(),]/.test(String(m.model || '')); }), '모델 마스터에도 그룹 항목 없음');
  App.polMonth = DEC_MONTH; App.polCode = 'MRA-01'; App.polSegment = '110K';
  var html = VIEWS.policies.render({ month: DEC_MONTH, code: 'MRA-01', segment: '110K' });
  ok(html.indexOf('SM-S942NK') !== -1 && html.indexOf('SM-S947NK') !== -1 && html.indexOf('SM-S948NK') !== -1,
    '단가표 화면에 S26·S26 플러스·S26 울트라가 각각 보입니다');
  ok(html.indexOf('SM-S942(7,8)NK') === -1, '옛 묶음 표기가 화면에 없어야 합니다');
});

check('그룹 행을 나눌 때 정책 금액은 그룹 값을 그대로 복제한다', function () {
  DB = seedData();
  var groups = [
    ['SM-S942NK', 'SM-S947NK', 'SM-S948NK'],
    ['AIP17', 'AIP17P', 'AIP17PM'],
    ['AIP18P', 'AIP18PM'],
    ['SM-S931NK', 'SM-S936NK', 'SM-S938NK']
  ];
  groups.forEach(function (list) {
    SEGMENT_KEYS.forEach(function (seg) {
      var first = unitRowFor(DEC_MONTH, 'MRA-01', seg, list[0]);
      ok(first, list[0] + ' ' + seg);
      list.slice(1).forEach(function (m) {
        var row = unitRowFor(DEC_MONTH, 'MRA-01', seg, m);
        ok(row, m + ' ' + seg + ' 행');
        eq([row.p010, row.mnp, row.change].join(','), [first.p010, first.mnp, first.change].join(','),
          m + ' ' + seg + ' 금액이 그룹 값과 같아야 합니다');
      });
    });
  });
  // 사진 값 확인: S26 계열 110K 이상 010 100(천원) − 40,000 = 60,000 · MNP 100(천원) − 30,000 = 70,000
  ['SM-S942NK', 'SM-S947NK', 'SM-S948NK'].forEach(function (m) {
    var r = unitRowFor(DEC_MONTH, 'MRA-01', '110K', m);
    eq(r.p010, 60000, m + ' 110K 010');
    eq(r.mnp, 70000, m + ' 110K MNP');
  });
});

check('12월 MRA-01 은 사진 단가에서 매장 차감(010 −4만 · MNP/기변 −3만)을 뺀 값이다', function () {
  DB = seedData();
  var duo = unitRowFor(DEC_MONTH, 'MRA-01', '61K', 'AIPD');
  eq(duo.change, 20000, 'AIPD 61K 기변 (50,000 − 30,000)');
  eq(duo.p010, 10000, 'AIPD 61K 010 (50,000 − 40,000)');
  var jump = unitRowFor(DEC_MONTH, 'MRA-01', '61K', 'SM-A276K');
  eq(jump.p010, 110000, 'SM-A276K 61K 010 (150,000 − 40,000)');
  eq(jump.change, 70000, 'SM-A276K 61K 기변 (100,000 − 30,000)');
  var fold8 = unitRowFor(DEC_MONTH, 'MRA-01', '110K', 'SM-F976NK');
  eq(fold8.p010, 110000, 'Z Fold8 Ultra 110K 010 (150,000 − 40,000)');
  eq(fold8.mnp, 70000, 'Z Fold8 Ultra 110K MNP (100,000 − 30,000)');
  var air = unitRowFor(DEC_MONTH, 'MRA-01', '90K', 'AIPA');
  eq(air.p010, 30000, 'iPhone Air 90K 010 (70,000 − 40,000)');
  var a37 = unitRowFor(DEC_MONTH, 'MRA-01', '37K', 'SM-A376NK');
  eq(a37.p010, 40000, 'A37 5G 37K 010 (80,000 − 40,000)');
  eq(a37.change, 20000, 'A37 5G 37K 기변 (50,000 − 30,000)');
  // 모든 칸이 사진 값(천 원) − 40,000(010) / − 30,000(MNP·기변) 인지: 나올 수 있는 값만 있어야 합니다.
  var allowed = { '10000': 1, '20000': 1, '30000': 1, '40000': 1, '50000': 1, '60000': 1, '70000': 1, '110000': 1, '120000': 1 };
  DB.unitPrices.filter(function (r) { return r.month === DEC_MONTH && r.code === 'MRA-01'; }).forEach(function (r) {
    [r.p010, r.mnp, r.change].forEach(function (v) {
      ok(allowed[String(v)], r.model + ' ' + r.segment + ' 값이 규칙 밖: ' + v);
    });
  });
});

check('사진의 4개 구간이 화면의 7개 구간으로 나뉜다', function () {
  DB = seedData();
  var pairs = [['120K', '110K'], ['69K', '61K'], ['55K', '37K']];
  DEC_MODELS.forEach(function (m) {
    pairs.forEach(function (p) {
      var a = unitRowFor(DEC_MONTH, 'MRA-01', p[0], m);
      var b = unitRowFor(DEC_MONTH, 'MRA-01', p[1], m);
      ok(a && b, m + ' ' + p[0] + '/' + p[1]);
      eq([a.p010, a.mnp, a.change].join(','), [b.p010, b.mnp, b.change].join(','), m + ' ' + p[0] + ' = ' + p[1]);
    });
  });
  // 구간별로는 값이 달라야 합니다 (90K < 110K).
  var hi = unitRowFor(DEC_MONTH, 'MRA-01', '110K', 'AIPD');
  var mid = unitRowFor(DEC_MONTH, 'MRA-01', '90K', 'AIPD');
  ok(hi.p010 > mid.p010, '110K 가 90K 보다 높아야 합니다');
});

check('적색 표기 모델은 비고에 1월 미운영 메모가 남는다', function () {
  DB = seedData();
  DEC_RED.forEach(function (m) {
    SEGMENT_KEYS.forEach(function (seg) {
      var row = unitRowFor(DEC_MONTH, 'MRA-01', seg, m);
      eq(row.memo, '1월 정책 및 공시지원금 미운영 예정', m + ' ' + seg + ' 비고');
      ok(row.disabled !== true, m + ' 미운영 체크는 아님');
    });
  });
  var normal = unitRowFor(DEC_MONTH, 'MRA-01', '61K', 'AIPD');
  eq(normal.memo, '', '적색이 아닌 모델은 비고 없음');
  App.polMonth = DEC_MONTH; App.polCode = 'MRA-01'; App.polSegment = '61K';
  var html = VIEWS.policies.render({ month: DEC_MONTH, code: 'MRA-01', segment: '61K' });
  ok(html.indexOf('1월 정책 및 공시지원금 미운영 예정') !== -1, '표에 비고가 보인다');
  ok(html.indexOf('>비고<') !== -1, '비고 열');
});

/* ==========================================================================
   11-b. 단말기별 출고가(할부원금 기준) — 2026-12 단가표 모델 전수 확인
   ========================================================================== */
var DEC_PRICES = {
  AIPD: 3290000, AIP18P: 1990000, AIP18PM: 2190000,
  'SM-F976NK': 2577300, 'SM-F971NK': 2278100, 'SM-F776NK': 1683000,
  'SM-S942NK': 1254000, 'SM-S947NK': 1452000, 'SM-S948NK': 1797400,
  AIP17: 1450000, AIP17P: 1790000, AIP17PM: 1990000, AIPA: 1790000,
  'SM-F966NK': 2379300, 'SM-F766NK': 1485000, 'SM-S937NK': 1496000,
  'SM-S931NK': 1155000, 'SM-S936NK': 1353000, 'SM-S938NK': 1698400,
  'SM-S741NK': 1045000, AIP17E: 1150000, 'SM-S731NK': 946000,
  'SM-A376NK': 598400, 'SM-A366NK': 499400, 'SM-A276K': 545600, 'SM-M366K': 449900,
  'XT2601-2K': 550000, 'XT2621-4K': 396000, 'XT2529-2K': 330000,
  'SM-A185NK-KP': 451000, 'SM-A185NK': 425700, 'SM-A175NK-KP': 349800,
  'SM-A175NK': 319000, 'AT-M130K': 320100, 'MI-RM14CK': 149600, Z2339K: 205700,
  'MI-RMN14K': 0
};
check('2026-12 단가표 모델마다 출고가가 채워졌거나 미확인으로 남아 있다', function () {
  DB = seedData();
  DEC_MODELS.forEach(function (m) {
    var master = modelMasterEntry(m);
    ok(master, m + ' 가 모델 마스터에 있어야 합니다');
    var want = DEC_PRICES[m];
    eq(amountNum(master.listPrice), want, m + ' 출고가');
    ok(String(master.priceSource || '').length > 0, m + ' 출고가 출처');
    if (!want) ok(String(master.priceSource).indexOf('미확인') !== -1, m + ' 는 미확인 표시');
    // 용량 기준을 출처에 함께 적었는지 (미확인 모델은 미상)
    if (want) ok(/GB|TB/.test(String(master.priceSource)), m + ' 용량 표기');
  });
  // K 붙은 코드와 뻔 코드가 같은 출고가로 잡힌다
  eq(deviceListPrice('갤럭시 S26 (SM-S942N)'), 1254000);
  eq(deviceListPrice('갤럭시 S26 (SM-S942NK)'), 1254000);
  eq(deviceListPrice('갤럭시 Z Flip8 (SM-F776N)'), 1683000);
  // 예전에 0 이었던 모델도 채워졌다
  ok(deviceListPrice('SM-S947NK') > 0 && deviceListPrice('AIPD') > 0, '새 단일 모델도 출고가');
});

check('개통 등록에서 모델을 고르면 출고가가 그 모델 값으로 자동 입력된다', function () {
  DB = seedData();
  var cases = [
    ['SM-S947NK', 1452000],
    ['SM-S948NK', 1797400],
    ['SM-F976NK', 2577300],
    ['AIP18PM', 2190000],
    ['AIP17P', 1790000],
    ['SM-A185NK-KP', 451000]
  ];
  cases.forEach(function (c) {
    var fd = fakeFD({ customerId: 'c1', device: c[0], plan: '초이스110', joinType: '010', date: '2026-12-10' });
    var payload = activationPayloadOf(fd, '무선');
    eq(payload.listPrice, c[1], c[0] + ' 자동 입력');
  });
  // 목록에서 골랐을 때도 같은 값 (펫네임 (모델명) 라벨)
  var label = '갤럭시 S26 울트라 (SM-S948NK)';
  var fd2 = fakeFD({ customerId: 'c1', device: label, plan: '초이스110', joinType: '010', date: '2026-12-10' });
  eq(activationPayloadOf(fd2, '무선').listPrice, 1797400, '라벨로 골라도 자동 입력');
  eq(activationPayloadOf(fd2, '무선').model, 'SM-S948NK');
});

check('모델 코드만 직접 입력해도 같은 모델로 잡히고 장부에는 펫네임까지 남긴다', function () {
  DB = seedData();
  [['SM-F776NK', 1683000, 'K 붙은 표기'], ['SM-F776N', 1683000, 'K 뺀 표기']].forEach(function (c) {
    var fd = fakeFD({ customerId: 'c1', device: c[0], petname: '갤럭시 Z Flip8', plan: '초이스110', joinType: '010', date: '2026-12-10' });
    var p = activationPayloadOf(fd, '무선');
    eq(p.listPrice, c[1], c[0] + ' 출고가');
    eq(p.model, c[0], c[2] + ' 모델명은 입력 그대로');
    eq(p.device, '갤럭시 Z Flip8 (' + c[0] + ')', c[0] + ' 장부 표기');
  });
  // 펫네임이 비어 있으면 코드 그대로 남깁니다.
  var bare = activationPayloadOf(fakeFD({ customerId: 'c1', device: 'SM-S948NK', plan: '초이스110', joinType: '010', date: '2026-12-10' }), '무선');
  eq(bare.device, 'SM-S948NK');
  eq(bare.listPrice, 1797400);
});

check('출고가로 할부원금이 계산된다 (출고가 − 공통 − 추가 − 고객결제 − 매장추가)', function () {
  DB = seedData();
  var price = deviceListPrice('SM-S947NK');
  var s = calcSettlement({
    listPrice: price, commonSupport: 300000, extraSupport: 100000, customerPay: 50000,
    storeExtraInstallment: 20000, rebates: [70000], payKind: '송금'
  });
  eq(s.listPrice, 1452000, '출고가');
  eq(s.principal, 1452000 - 300000 - 100000 - 50000 - 20000, '할부원금');
});

check('출고가 미확인 모델은 추정하지 않고 0 + 안내로 남긴다', function () {
  DB = seedData();
  var master = modelMasterEntry('MI-RMN14K');
  ok(master, '레드미 노트 14S 도 목록에는 있다');
  eq(amountNum(master.listPrice), 0, '추정 금액을 넣지 않음');
  ok(String(master.priceSource).indexOf('미확인') !== -1, '미확인 안내');
  eq(deviceListPrice('MI-RMN14K'), 0);
  ok(!deviceCatalog().filter(function (d) { return d.model === 'MI-RMN14K'; })[0].priceKnown, '출고가 미확인 표시');
});

check('단말기 선택 목록에 같은 기기가 K 표기 차이로 두 번 나오지 않는다', function () {
  DB = seedData();
  var list = deviceCatalog();
  var seen = {};
  list.forEach(function (d) {
    var key = modelCodeKey(d.model || d.petname);
    ok(!seen[key], '중복: ' + d.label);
    seen[key] = true;
  });
  var s26 = list.filter(function (d) { return String(d.petname).indexOf('갤럭시 S26') === 0; });
  eq(s26.length, 4, 'S26 · S26 플러스 · S26 울트라 · S26 FE');
  var air = list.filter(function (d) { return /Air|에어/i.test(d.label); });
  eq(air.length, 1, '아이폰 에어는 한 줄');
  ok(air[0].listPrice > 0, '아이폰 에어 출고가도 잡힘');
});

check('v16 그룹 행·그룹 마스터를 불러오면 모델별 행으로 나눈다 (금액·수정값 유지)', function () {
  var legacy = seedData();
  // v16 처럼 12월 S26 계열을 한 그룹 행으로 되돌립니다.
  legacy.unitPrices = legacy.unitPrices.filter(function (r) {
    return !(r.month === DEC_MONTH && r.code === 'MRA-01' &&
      ['SM-S942NK', 'SM-S947NK', 'SM-S948NK'].indexOf(String(r.model)) !== -1);
  });
  var segMap = DEC_2026_MRA01_SEG_MAP;
  SEGMENT_KEYS.forEach(function (seg, i) {
    var g = [50, 50, 50];
    g = [dec2026Unit(100), dec2026Unit(100), dec2026Unit(100)];
    if (i === 2 || i === 3) g = [dec2026Unit(70), dec2026Unit(70), dec2026Unit(70)];
    if (i > 3) g = [dec2026Unit(50), dec2026Unit(50), dec2026Unit(50)];
    legacy.unitPrices.push({
      id: 'legacy-' + seg, month: DEC_MONTH, code: 'MRA-01', segment: seg,
      model: 'SM-S942(7,8)NK(NEW)', petname: '갤럭시 S26(Plus,Ultra)(NEW)',
      p010: g[0], mnp: g[1], change: g[2], memo: '', disabled: false,
      source: 'telnara-2026-12', demo: true, createdAt: new Date().toISOString()
    });
  });
  // 사용자가 고친 그룹 행도 값이 유지되는지 (110K 010 을 999,000 으로 수정)
  legacy.unitPrices.filter(function (r) { return r.model === 'SM-S942(7,8)NK(NEW)' && r.segment === '110K'; })[0].p010 = 999000;
  // 모델 마스터에도 옛 그룹 항목이 남아 있는 경우
  legacy.modelMaster = legacy.modelMaster.filter(function (m) {
    return ['SM-S947NK', 'SM-S948NK'].indexOf(String(m.model)) === -1;
  });
  legacy.modelMaster.push({ model: 'SM-S942(7,8)NK(NEW)', petname: '갤럭시 S26(Plus,Ultra)(NEW)', listPrice: 0, priceSource: '출고가 미확인 (2026-12 정책표)', source: 'telnara-2026-12' });
  legacy.decSeedVersion = 1;
  var m = migrate(legacy);
  var dec = m.unitPrices.filter(function (r) { return r.month === DEC_MONTH && r.code === 'MRA-01'; });
  eq(dec.length, DEC_MODELS.length * SEGMENT_KEYS.length, '나눈 뒤에도 행 수가 맞습니다');
  dec.forEach(function (r) { ok(!/[(),]/.test(String(r.model)), '그룹 표기 남음: ' + r.model); });
  var plus = decRow(m, '90K', 'SM-S947NK');
  ok(plus, 'S26 플러스 행이 생겼습니다');
  eq(plus.p010, 40000, '그룹 금액을 그대로 복제');
  eq(decRow(m, '110K', 'SM-S947NK').p010, 999000, '사용자가 고친 금액도 복제');
  eq(decRow(m, '110K', 'SM-S948NK').p010, 999000, '사용자가 고친 금액도 복제 (울트라)');
  ok(!m.modelMaster.some(function (x) { return /[(),]/.test(String(x.model || '')); }), '마스터 그룹 항목 정리');
  eq(amountNum(modelMasterEntry('SM-S947NK').listPrice), 1452000, '나눈 모델도 출고가가 채워집니다');
  eq(amountNum(modelMasterEntry('SM-S948NK').listPrice), 1797400);
  // 한 번 더 불러도 결과가 같다 (여러 번 실행해도 안전)
  var again = migrate(JSON.parse(JSON.stringify(m)));
  eq(again.unitPrices.filter(function (r) { return r.month === DEC_MONTH && r.code === 'MRA-01'; }).length,
    DEC_MODELS.length * SEGMENT_KEYS.length, '두 번째 불러도 행이 늘지 않음');
  eq(again.modelMaster.length, m.modelMaster.length, '마스터 항목도 늘지 않음');
});

function decRow(db, seg, model) {
  return db.unitPrices.filter(function (r) {
    return r.month === DEC_MONTH && r.code === 'MRA-01' && r.segment === seg &&
      String(r.model).toUpperCase() === String(model).toUpperCase();
  })[0] || null;
}
function novSnapshot(db) {
  return db.unitPrices.filter(function (r) { return r.month === '2026-11'; }).map(function (r) {
    return [r.code, r.segment, r.model, r.p010, r.mnp, r.change, r.memo || ''].join('|');
  }).sort().join(';');
}

check('12월 시드는 기존 2026-11 단가표를 건드리지 않는다', function () {
  // 11월에 쓰던 브라우저 자료(12월 자료 없음)를 흉내 냅니다.
  var legacy = seedData();
  legacy.unitPrices = legacy.unitPrices.filter(function (r) { return r.month !== DEC_MONTH; });
  legacy.decSeedVersion = 0;
  var before = novSnapshot(legacy);
  ok(before.length > 0, '2026-11 단가가 있어야 합니다');
  var m = migrate(legacy);
  eq(novSnapshot(m), before, '2026-11 단가 그대로');
  eq(unitRowFor('2026-11', 'MRA-01', '90K', 'SM-S942N').p010, 60000, '11월 MRA-01 값 유지');
  eq(unitRowsOf(DEC_MONTH, 'MRA-01', '61K').length, DEC_MODELS.length, '12월 단가가 새로 들어감');
  eq(Number(m.decSeedVersion), 1, '한 번만 채움');
});

check('사용자가 고친 12월 단가는 시드가 덮어쓰지 않는다', function () {
  var db = seedData();
  var row = decRow(db, '61K', 'AIPD');
  ok(row, '12월 AIPD 행');
  row.p010 = 999999; row.change = 888888; row.demo = false;
  db.decSeedVersion = 0;
  var m = migrate(db);
  var kept = decRow(m, '61K', 'AIPD');
  eq(kept.p010, 999999, '사용자 수정값 유지');
  eq(kept.change, 888888);
  eq(m.unitPrices.filter(function (r) {
    return r.month === DEC_MONTH && r.code === 'MRA-01' && r.segment === '61K' && r.model === 'AIPD';
  }).length, 1, '행이 늘어나지 않음');
});

check('12월 MRA-01 정책 카드는 12월 1일 시작이다', function () {
  DB = seedData();
  var p = policyByCode('MRA-01');
  ok(p, 'MRA-01 정책 카드');
  eq(p.startDate, '2026-12-01');
  eq(p.channel, '소매');
  eq((p.joinTypes || []).join(','), '010,MNP,기변');
  ok((p.supportTypes || []).indexOf('단말할인') !== -1 && (p.supportTypes || []).indexOf('요금할인') !== -1, '단말할인/요금할인');
  ok(String(p.guide || '').indexOf('181일') !== -1, '지급기준 181일');
  ok(policyActive(p), '사용 중');
});

/* ==========================================================================
   10. v10 — 기기·단가 선택 시 리베이트 계산 (12월 단가표 모델명 맞추기)
   ========================================================================== */
/* 개통 창의 단말기 빠른 선택 목록에서 고른 이름 그대로 계산 흐름을 태웁니다. */
function actFlow(label, segment, joinType) {
  var parsed = parseDeviceLabel(label);
  var rec = {
    device: label, model: parsed.model, petname: parsed.petname,
    segment: segment, joinType: joinType, supportType: '공시지원금',
    rebates: [], codes: []
  };
  var list = autoPolicyCandidates(rec.segment, rec.joinType, rec.model, rec.supportType);
  list.slice(0, POLICY_SLOTS).forEach(function (r, i) {
    rec.codes[i] = r.policy.code;
    rec.rebates[i] = r.amount;
  });
  rec.settle = calcSettlement(rec);
  return { list: list, rec: rec };
}

check('모델명 안에 괄호가 또 들어간 표기도 모델명·펫네임으로 나뉜다', function () {
  var p = parseDeviceLabel('갤럭시 S26(Plus,Ultra)(NEW) (SM-S942(7,8)NK(NEW))');
  eq(p.petname, '갤럭시 S26(Plus,Ultra)(NEW)', '펫네임');
  eq(p.model, 'SM-S942(7,8)NK(NEW)', '모델명');
  var only = parseDeviceLabel('SM-S942(7,8)NK(NEW)');
  eq(only.model, 'SM-S942(7,8)NK(NEW)', '괄호만 있는 모델명');
  eq(only.petname, '');
  eq(parseDeviceLabel('AIPA').model, 'AIPA', '숫자 없는 모델명');
  eq(parseDeviceLabel('AIP18P,PM').model, 'AIP18P,PM', '쉼표 모델명');
  eq(parseDeviceLabel('갤럭시 S26 (SM-S942N)').model, 'SM-S942N', '보통 표기');
  eq(parseDeviceLabel('기가 인터넷 + TV').model, '', '유선 상품은 모델명 없음');
});

check('12월 단가표는 K 붙은 코드와 K 뻔 코드를 같은 모델로 찾는다', function () {
  DB = seedData();
  App.polMonth = DEC_MONTH;
  var want = [
    ['SM-S942N', 'SM-S942NK', 30000],
    ['SM-S942NK', 'SM-S942NK', 30000],
    ['SM-S931N', 'SM-S931NK', 30000],
    ['SM-F971N', 'SM-F971NK', 60000],
    ['SM-S731N', 'SM-S731NK', 10000],
    ['AIP17P', 'AIP17P', 30000],
    ['AIP18P', 'AIP18P', 30000],
    ['AIP18PM', 'AIP18PM', 30000],
    ['SM-S947NK', 'SM-S947NK', 30000],
    ['SM-S948N', 'SM-S948NK', 30000]
  ];
  want.forEach(function (w) {
    var row = unitRowFor(DEC_MONTH, 'MRA-01', '90K', w[0]);
    ok(row, w[0] + ' 행을 찾아야 합니다');
    eq(row.model, w[1], w[0] + ' → 단일 모델 행');
    eq(row.p010, w[2], w[0] + ' 90K 010');
  });
});

check('K 붙은 코드·K 뻔 코드·펫네임으로 골라도 같은 단가·같은 출고가', function () {
  DB = seedData();
  App.polMonth = DEC_MONTH;
  var labels = [
    ['갤럭시 S26 (SM-S942NK)', 'SM-S942N'],
    ['갤럭시 S26 (SM-S942N)', 'SM-S942NK'],
    ['갤럭시 Z Flip8 (SM-F776NK)', 'SM-F776N'],
    ['갤럭시 Z Flip8 (SM-F776N)', 'SM-F776NK']
  ];
  labels.forEach(function (pair) {
    var a = unitRowFor(DEC_MONTH, 'MRA-01', '90K', pair[0]);
    var b = unitRowFor(DEC_MONTH, 'MRA-01', '90K', pair[1]);
    ok(a && b, pair[0] + ' / ' + pair[1]);
    eq(a.model, b.model, pair[0] + ' 같은 단가 행');
    eq(deviceListPrice(pair[0]), deviceListPrice(pair[1]), pair[0] + ' 같은 출고가');
    ok(deviceListPrice(pair[0]) > 0, pair[0] + ' 출고가가 있어야 합니다');
    eq(modelCodeKey(pair[0].split('(')[1].replace(')', '')), modelCodeKey(pair[1]), 'K 표기 열쇠가 같습니다');
  });
});

check('코드 자체가 K 로 끝나는 기기는 K 를 떼지 않는다 (점프5·시나모롤·모토로라)', function () {
  DB = seedData();
  ['SM-A276K', 'SM-M366K', 'AT-M130K', 'XT2621-4K', 'XT2601-2K', 'MI-RM14CK', 'Z2339K'].forEach(function (m) {
    eq(modelCodeKey(m), m, m + ' 는 그대로');
    ok(modelMasterEntry(m), m + ' 마스터에 있어야 합니다');
  });
  eq(modelCodeKey('SM-S942NK'), 'SM-S942N', 'SM-S942NK 만 K 를 뺀 열쇠');
});

check('12월에 단가가 없는 기기는 다른 기기 단가로 채우지 않는다', function () {
  DB = seedData();
  App.polMonth = DEC_MONTH;
  eq(unitRowFor(DEC_MONTH, 'MRA-01', '90K', '갤럭시 A16 (SM-A166N)'), null, 'A16 은 12월 표에 없음');
  eq(unitRowFor(DEC_MONTH, 'MRA-01', '90K', '갤럭시 워치8 (SM-L705N)'), null, '워치는 12월 표에 없음');
  var edge = unitRowFor(DEC_MONTH, 'MRA-01', '90K', '갤럭시 S25 엣지 (SM-S937N)');
  eq(edge.model, 'SM-S937NK', 'S25 엣지는 자기 행');
});

check('고객·기기 선택 후 요금제 구간을 고르면 12월 수수료·세금·세후마진이 계산된다', function () {
  DB = seedData();
  App.polMonth = DEC_MONTH;
  var out = actFlow('갤럭시 S26 (SM-S942N)', '90K', '010');
  eq(out.rec.codes.join(','), 'MRA-01', 'S26 90K 010 은 MRA-01 하나');
  eq(out.rec.settle.rebateSum, 30000, '리베 합계 (70,000 − 40,000)');
  eq(out.rec.settle.tax, Math.round(30000 * 0.133), '세금 (13.3%)');
  eq(out.rec.settle.margin, 30000 - Math.round(30000 * 0.133), '세후 마진');
  ok(out.rec.settle.margin > 0, '마진이 0 보다 커야 합니다');
});

check('기기·구간을 바꾸면 12월 정책 수수료가 그 구간·가입유형 값으로 다시 계산된다', function () {
  DB = seedData();
  App.polMonth = DEC_MONTH;
  var hi = actFlow('갤럭시 S26 (SM-S942N)', '110K', '010');
  // MRA-01 60,000 + MRA-04 110K 이상 010 100,000
  eq(hi.rec.codes.join(','), 'MRA-01,MRA-04', '110K 010 정책');
  eq(hi.rec.settle.rebateSum, 160000, '110K 010 합계');
  var mid = actFlow('갤럭시 S26 (SM-S942N)', '90K', '010');
  eq(mid.rec.settle.rebateSum, 30000, '90K 010 은 MRA-04 표에 없음');
  var mnp = actFlow('갤럭시 Z Fold8 (SM-F971N)', '90K', 'MNP');
  // MRA-01 40,000 + MRA-02 140,000 (256G)
  eq(mnp.rec.settle.rebateSum, 180000, 'Z Fold8 90K MNP');
  var chg = actFlow('갤럭시 Z Fold8 (SM-F971N)', '110K', 'MNP');
  // MRA-01 70,000 + MRA-02 140,000 + MRA-04 40,000 + MBA-06 50,000
  eq(chg.rec.settle.rebateSum, 300000, 'Z Fold8 110K MNP');
});

check('11월 단가표는 모델명 맞추기를 넣어도 그대로다', function () {
  DB = seedData();
  App.polMonth = '2026-11';
  var out = actFlow('갤럭시 S26 (SM-S942N)', '90K', '010');
  eq(out.rec.codes.join(','), 'MRA-03,MRA-01', '11월 기본 정책');
  eq(out.rec.settle.rebateSum, 300000, 'MRA-03 240,000 + MRA-01 60,000');
  eq(unitRowFor('2026-11', 'MRA-01', '90K', 'SM-S942N').model, 'SM-S942N', '11월은 같은 이름의 행');
});

/* ==========================================================================
   실력지표 관리 (MRA/MWA-00-02)
   ========================================================================== */
function skillAct(over) {
  return Object.assign({
    id: 'sa-' + Math.random().toString(36).slice(2, 7),
    customerId: 'k1', type: '무선', date: '2026-11-10', joinType: '기변',
    plan: '초이스110', device: '갤럭시 S25 (SM-S931N)', model: 'SM-S931N', petname: '갤럭시 S25',
    listPrice: 1155000, addons: [], insurance: '', status: '개통완료'
  }, over || {});
}
function skillFixture(acts, extra) {
  DB = blankDB();
  DB.customers = [
    { id: 'k1', name: '김철수', phone: '010-1111-1111', birth: '1990-01-01', status: '정상' },
    { id: 'k2', name: '박영수', phone: '010-2222-2222', birth: '1960-05-05', status: '정상' },
    { id: 'k3', name: '이순자', phone: '010-3333-3333', birth: '1945-03-03', status: '정상' },
    { id: 'k4', name: '최민지', phone: '010-4444-4444', birth: '2001-07-07', status: '정상' }
  ];
  DB.activations = acts || [];
  DB.cards = [];
  DB.skillCriteria = {};
  if (extra && extra.cards) DB.cards = extra.cards;
  return DB;
}

check('실력지표 110K 초이스 가중치 — 1.0 / 1.2 / 1.5 / 1.7', function () {
  skillFixture([skillAct()]);
  eq(skillChoice110Weight(skillAct({ plan: '초이스110', addons: [] })).weight, 1.0, '초이스110 기본');
  eq(skillChoice110Weight(skillAct({ plan: '초이스110', addons: ['유튜브'] })).weight, 1.2, '초이스110 + 유튜브');
  eq(skillChoice110Weight(skillAct({ plan: '초이스130', addons: ['삼성'] })).weight, 1.2, '초이스130 + 삼성');
  eq(skillChoice110Weight(skillAct({ plan: '초이스 더블', addons: ['유튜브', '디바이스'] })).weight, 1.7, '더블 유튜브+디바이스');
  eq(skillChoice110Weight(skillAct({ plan: '초이스 더블', addons: ['디바이스'] })).weight, 1.7, '더블 디바이스만');
  eq(skillChoice110Weight(skillAct({ plan: '초이스 더블', addons: ['유튜브', '넷플릭스'] })).weight, 1.5, '더블 유튜브+넷플릭스');
  eq(skillChoice110Weight(skillAct({ plan: '초이스 더블', addons: [] })).weight, 1.0, '더블 기본');
  var low = skillChoice110Weight(skillAct({ plan: '초이스110', listPrice: 850000 }));
  eq(low.weight, 0, '출고가 90만원 미만은 0');
  eq(low.reason, '출고가 90만원 미만', '미유치 사유');
  eq(skillChoice110Weight(skillAct({ plan: '베이직30GB', listPrice: 1200000 })).weight, 0, '베이직은 0');
  eq(skillChoice110Weight(skillAct({ plan: '초이스90', model: 'SM-S931N', listPrice: 950000 })).weight, 1.0, '초이스90 90만원대');
  eq(skillChoice110Weight(skillAct({ plan: '초이스90', model: 'SM-S931N', listPrice: 800000 })).weight, 0, '초이스90 80만원대는 0');
});

check('실력지표 모수 제외 — 세컨·중고·키즈·만65/75세·신규 70만원 미만', function () {
  skillFixture([skillAct()]);
  var m = '2026-11';
  var f = function (over) { return skillRecordFlags(skillAct(over), m); };
  ok(!f({ bizType: '세컨디바이스' }).base && !f({ bizType: '세컨디바이스' }).wireless, '세컨디바이스는 둘 다 제외');
  ok(!f({ bizType: '중고/자급/선불/USIM' }).base && !f({ bizType: '중고/자급/선불/USIM' }).wireless, '중고·자급은 둘 다 제외');
  var kid = f({ bizType: '키즈' });
  ok(!kid.base && kid.wireless, '키즈는 모수만 제외 (무선실적 인정)');
  var old75 = f({ customerId: 'k3' });
  ok(!old75.base && old75.wireless, '만 75세 이상은 모수만 제외');
  var old65 = f({ customerId: 'k2', plan: '베이직30GB', segment: '61K', listPrice: 0 });
  ok(!old65.base && old65.wireless, '만 65세 + 초이스110 미만은 모수만 제외');
  ok(f({ customerId: 'k2', plan: '초이스110', segment: '110K' }).base, '만 65세라도 초이스110 이면 모수 포함');
  var newbie = f({ joinType: '010', listPrice: 600000 });
  ok(!newbie.base && !newbie.wireless, '신규 · 출고가 70만원 미만은 둘 다 제외');
  ok(f({ device: '갤럭시 워치8 (SM-L705N)', model: 'SM-L705N' }).reason === '태블릿·워치 등', '워치 단말은 제외');
  skillFixture([skillAct(), skillAct({ type: '유선', device: '기가 인터넷', plan: '프리미엄' })]);
  var s = skillSummary('2026-11');
  eq(s.baseCount, 1, '유선은 실력지표에 들어가지 않는다');
});

check('실력지표 11월 예시 — 4.7 / 6건 = 78.3% → 60P · 등급 55P↑ · 게이지 57%', function () {
  skillFixture([
    skillAct({ id: 'a1', plan: '초이스110', addons: ['유튜브'], listPrice: 1200000 }),
    skillAct({ id: 'a2', plan: '초이스 더블', addons: ['유튜브', '넷플릭스'], listPrice: 1250000 }),
    skillAct({ id: 'a3', plan: '초이스110', listPrice: 1200000 }),
    skillAct({ id: 'a4', plan: '초이스90', model: 'SM-S931N', listPrice: 950000 }),
    skillAct({ id: 'a5', plan: '베이직30GB', segment: '61K', listPrice: 1200000 }),
    skillAct({ id: 'a6', plan: '베이직30GB', segment: '61K', listPrice: 1200000 })
  ]);
  var s = skillSummary('2026-11');
  eq(s.source, 'builtin', '11월은 기본 기준표 고정');
  eq(s.baseCount, 6, '모수');
  eq(s.wirelessPerfCount, 6, '무선실적');
  near(s.items.choice110.num, 4.7, '가중치 합 1.2+1.5+1.0+1.0');
  near(s.items.choice110.rate, 78.3, '유치율');
  eq(s.items.choice110.points, 60, '110K 배점');
  near(s.items.choice110.next.need, 0.1, '80%까지 +0.1건');
  eq(s.items.essentialL.points, 0, '필수팩L 0P');
  eq(s.items.essentialL.next.need, 3, '50%까지 +3건');
  eq(s.items.affiliateLife.next.need, 2, '18%까지 +2건');
  eq(s.total, 60, '합산 60P');
  eq(s.targetPoints, 105, '목표');
  eq(s.short, 45, '남은 45P');
  eq(s.gaugePct, 57, '게이지 57%');
  eq(s.gradeLabel, '55P↑', '등급');
  eq(s.perBase, 10, '건당 10');
  eq(s.expectedPay, 60, '예상 지급 10 × 6');
});

check('실력지표 세부 조정 — 상조 추가 건수가 제휴카드+상조 분자에 더해진다', function () {
  skillFixture([
    skillAct({ id: 'b1', plan: '초이스110', addons: ['유튜브'], listPrice: 1200000 }),
    skillAct({ id: 'b2', plan: '초이스 더블', addons: ['유튜브', '넷플릭스'], listPrice: 1250000 }),
    skillAct({ id: 'b3', plan: '초이스110', listPrice: 1200000 }),
    skillAct({ id: 'b4', plan: '초이스90', model: 'SM-S931N', listPrice: 950000 }),
    skillAct({ id: 'b5', plan: '베이직30GB', segment: '61K', listPrice: 1200000 }),
    skillAct({ id: 'b6', plan: '베이직30GB', segment: '61K', listPrice: 1200000 })
  ]);
  eq(skillSummary('2026-11').total, 60, '상조 없이는 60P');
  var one = skillSummary('2026-11', { extraLife: 1 });
  near(one.items.affiliateLife.rate, 16.7, '상조 1건은 16.7%');
  eq(one.items.affiliateLife.points, 0, '18% 미만이라 0P');
  eq(one.total, 60, '합계는 그대로 60P');
  var two = skillSummary('2026-11', { extraLife: 2 });
  near(two.items.affiliateLife.rate, 33.3, '상조 2건은 33.3%');
  eq(two.items.affiliateLife.points, 10, '23% 이상이라 10P');
  eq(two.total, 70, '합계 70P');
  eq(two.gradeLabel, '65P↑', '등급이 점수에 따라 바로 바뀐다');
  eq(two.perBase, 15, '건당 15');
});

check('실력지표 365폰케어 — 폰케어 초이스·더블 요금제는 분모·분자에서 빠진다', function () {
  skillFixture([
    skillAct({ id: 'c1', plan: '초이스 더블 폰케어', insurance: '365폰케어' }),
    skillAct({ id: 'c2', plan: '초이스110', insurance: '365폰케어' }),
    skillAct({ id: 'c3', plan: '초이스110', insurance: '' })
  ]);
  var s = skillSummary('2026-11');
  eq(s.phoneCareExcluded, 1, '폰케어 초이스 1건 제외');
  eq(s.items.phoneCare.den, 2, '365폰케어 분모는 2건');
  eq(s.items.phoneCare.num, 1, '보험 가입 1건');
  near(s.items.phoneCare.rate, 50, '50%');
  eq(s.items.phoneCare.points, 5, '50% 구간 5P');
});

check('실력지표 제휴카드+상조 — 연결 카드 완료일이 그 달 말일 이내여야 유치', function () {
  skillFixture([
    skillAct({ id: 'd1', plan: '초이스110' }),
    skillAct({ id: 'd2', plan: '초이스110' }),
    skillAct({ id: 'd3', plan: '초이스110' })
  ], {
    cards: [
      { id: 'cd1', kind: '제휴카드', customerId: 'k1', title: 'KB카드', date: '2026-11-05', status: '완료', linkedActivationId: 'd1' },
      { id: 'cd2', kind: '제휴카드', customerId: 'k1', title: '우리카드', date: '2026-12-03', status: '완료', linkedActivationId: 'd2' },
      { id: 'cd3', kind: '제휴카드', customerId: 'k1', title: '신한카드', date: '2026-11-20', status: '미완료', linkedActivationId: 'd3' }
    ]
  });
  var s = skillSummary('2026-11');
  var byId = {};
  s.items.affiliateLife.rows.forEach(function (r) { byId[r.row.a.id] = r; });
  ok(byId.d1.ok, '완료 + 말일 이내 = 유치');
  ok(!byId.d2.ok && byId.d2.reason === '기한 초과', '말일 이후 완료는 미유치');
  ok(!byId.d3.ok && byId.d3.reason === '카드 미완료', '미완료 카드는 미유치');
  eq(s.items.affiliateLife.num, 1, '유치 1건');
  // 개통 건의 '제휴카드 완료' 체크도 같은 실적으로 잡힌다.
  skillFixture([skillAct({ id: 'e1', cardDone: true, cardDoneDate: '2026-11-15' })]);
  ok(skillSummary('2026-11').items.affiliateLife.rows[0].ok, '개통 건 체크도 유치');
});

check('실력지표 기준표 — 11월은 고정, 12월은 12월 기본표(캐치콜플러스 포함)가 바로 적용된다', function () {
  skillFixture([skillAct({ id: 'f1', date: '2026-12-01' })]);
  eq(skillConfigForMonth('2026-11').source, 'builtin', '11월은 기본 기준표');
  eq(skillConfigForMonth('2026-11').config.indicators.catchCallPlus, undefined, '11월 표에는 캐치콜플러스가 없다');
  DB.skillCriteria['2026-11'] = { targetPoints: 200 };
  eq(skillConfigForMonth('2026-11').config.targetPoints, 105, '11월 저장본은 무시된다');
  var dec = skillConfigForMonth('2026-12');
  eq(dec.source, 'builtin', '12월은 따로 누르지 않아도 기본표가 적용된다');
  eq(dec.configMonth, '2026-12', '12월 기준표');
  eq(dec.config.targetPoints, 105, '12월 목표 105P');
  eq(Object.keys(dec.config.indicators).length, 5, '12월은 5개 항목');
  eq(dec.config.indicators.catchCallPlus.maxPoints, 10, '캐치콜플러스 항목 10P');
  eq(dec.config.indicators.catchCallPlus.tiers[0].minRate, 55, '캐치콜플러스 55% 이상');
  eq(dec.config.indicators.catchCallPlus.tiers[0].points, 10, '캐치콜플러스 55% 10P');
  eq(dec.config.indicators.catchCallPlus.tiers[1].points, 5, '캐치콜플러스 50% 5P');
  var s = skillSummary('2026-12');
  eq(s.itemKeys.length, 5, '12월 카드 항목 5개');
  eq(s.items.choice110.points, 80, '110K 100% → 80P');
  eq(s.items.catchCallPlus.points, 0, '캐치콜플러스 미가입 0P');
  eq(s.total, 80, '합산 80P');
  eq(s.gradeLabel, '75P↑', '등급 75P↑');
  var src = skillConfigCopySource('2026-12');
  eq(src.sourceMonth, '2026-11', '가져올 원본은 11월 기본 기준표');
  eq(src.source, 'builtin', '기본 기준표');
  eq(Object.keys(src.config.indicators).length, 5, '가져오는 초안에도 캐치콜플러스가 들어간다');
  skillSaveConfig('2026-12', src.config, src.sourceMonth);
  eq(skillConfigForMonth('2026-12').source, 'saved', '저장하면 그 달 기준표');
  eq(skillConfigForMonth('2026-12').config.copiedFrom, '2026-11', 'copiedFrom 기록');
  ok(!!skillConfigForMonth('2026-12').config.indicators.catchCallPlus, '저장본에도 캐치콜플러스가 남는다');
  // 2027-01 은 저장본이 없어 '기준 없음'이고, 전월(12월) 기준표를 그대로 가져올 수 있다.
  eq(skillConfigForMonth('2027-01').source, 'missing', '2027-01 은 기준 없음');
  var jan = skillConfigCopySource('2027-01');
  eq(jan.sourceMonth, '2026-12', '전월 12월 기준표를 가져온다');
  eq(jan.source, 'saved', '저장된 12월 기준표');
  eq(jan.config.indicators.catchCallPlus.tiers[0].points, 10, '12월 캐치콜플러스 구간 그대로');
  eq(Object.keys(jan.config.indicators).length, 5, '2027-01 초안도 5개 항목');
  // 12월 기준을 직접 고치면 그 달 점수에만 쓰인다.
  skillSaveConfig('2026-12', { targetPoints: 60, minPerfCount: 1, gradeTable: [{ minPoints: 30, rewardPerBase: 7 }],
    indicators: { choice110: { maxPoints: 50, tiers: [{ minRate: 50, points: 50 }] } } });
  var dec2 = skillSummary('2026-12');
  eq(dec2.targetPoints, 60, '수정한 목표');
  eq(dec2.gradeLabel, '30P↑', '수정한 등급');
  eq(dec2.perBase, 7, '수정한 건당 금액');
  eq(skillConfigForMonth('2026-11').config.targetPoints, 105, '다른 달은 그대로');
});

check('실력지표 기준 저장 검증 — 오류 문구와 정규화', function () {
  var bad = { targetPoints: 0, minPerfCount: -1, gradeTable: [], indicators: {} };
  var errors = skillValidateConfigDraft(bad);
  ok(errors.indexOf('목표 점수는 1P 이상이어야 합니다.') !== -1, '목표 점수 오류');
  ok(errors.indexOf('최소 모수 건수는 0건 이상이어야 합니다.') !== -1, '최소 모수 오류');
  ok(errors.some(function (e) { return e.indexOf('구간 기준을 1개 이상') !== -1; }), '구간 오류');
  ok(errors.indexOf('등급 기준을 1줄 이상 넣어 주세요.') !== -1, '등급 오류');
  var zeroGrade = skillValidateConfigDraft({
    targetPoints: 105, minPerfCount: 20, gradeTable: [{ minPoints: 0, rewardPerBase: 10 }],
    indicators: { choice110: { maxPoints: 10, tiers: [{ minRate: 95, points: 10 }] }, essentialL: { maxPoints: 10, tiers: [{ minRate: 50, points: 5 }] },
      phoneCare: { maxPoints: 10, tiers: [{ minRate: 50, points: 5 }] }, affiliateLife: { maxPoints: 10, tiers: [{ minRate: 18, points: 5 }] } }
  });
  ok(zeroGrade.indexOf('등급 1: 최소 점수는 1P 이상이어야 합니다.') !== -1, '등급 최소 점수 오류');
  var dup = skillValidateConfigDraft({
    targetPoints: 105, minPerfCount: 20,
    gradeTable: [{ minPoints: 55, rewardPerBase: 10 }, { minPoints: 55, rewardPerBase: 20 }],
    indicators: { choice110: { maxPoints: 10, tiers: [{ minRate: 95, points: 20 }] }, essentialL: { maxPoints: 10, tiers: [{ minRate: 50, points: 5 }] },
      phoneCare: { maxPoints: 10, tiers: [{ minRate: 50, points: 5 }] }, affiliateLife: { maxPoints: 10, tiers: [{ minRate: 18, points: 5 }] } }
  });
  ok(dup.some(function (e) { return e.indexOf('기준이 겹칩니다') !== -1; }), '등급 중복');
  ok(dup.some(function (e) { return e.indexOf('항목 배점(10P)보다 큽니다') !== -1; }), '구간 배점 초과');
  var norm = skillNormalizeConfig({ targetPoints: '999', minPerfCount: '-3',
    gradeTable: [{ minPoints: '60', rewardPerBase: '12' }, { minPoints: '55', rewardPerBase: '9' }],
    indicators: { essentialL: { maxPoints: '10', tiers: [{ minRate: '50', points: '5' }, { minRate: '50', points: '3' }] } } }, '2026-12');
  eq(norm.targetPoints, 500, '목표는 500 상한');
  eq(norm.minPerfCount, 0, '최소 모수는 0 하한');
  eq(norm.gradeTable[0].minPoints, 60, '등급 내림차순');
  eq(norm.indicators.essentialL.tiers.length, 1, '같은 기준%는 하나만');
  eq(norm.indicators.essentialL.tiers[0].points, 5, '같은 기준%는 배점이 큰 쪽');
  eq(norm.indicators.choice110.tiers.length, 9, '비어 있는 항목은 기본 구간');
});

check('실력지표 카드 — 11월은 4개 항목, 12월은 캐치콜플러스까지 5개 항목이 그려진다', function () {
  skillFixture([skillAct({ id: 'g1', plan: '초이스110', listPrice: 1200000 })]);
  var nov = renderDashboard({ month: '2026-11' });
  ok(nov.indexOf('실력지표 관리 (MRA/MWA-00-02 · 2026년 11월)') !== -1, '11월 카드 제목');
  ok(nov.indexOf('모수실적 1건 (무선실적 1건 · 20건 미달)') !== -1, '모수 줄');
  ok(nov.indexOf('4개 항목 기준') !== -1, '11월은 4개 항목 기준');
  ok(nov.indexOf('skill-item') !== -1 && nov.indexOf('110K 이상 초이스') !== -1, '11월 항목 카드');
  ok(nov.indexOf('캐치콜플러스') === -1, '11월 카드에는 캐치콜플러스가 없다');
  ok(nov.indexOf('data-action="skill-adjust"') !== -1, '11월 기준표가 있으면 세부 조정 버튼이 있다');
  var dec = renderDashboard({ month: '2026-12' });
  ok(dec.indexOf('실력지표 관리 (MRA/MWA-00-02 · 2026년 12월)') !== -1, '12월 카드 제목');
  ok(dec.indexOf('5개 항목 기준') !== -1, '12월은 5개 항목 기준');
  ok(dec.indexOf('캐치콜플러스') !== -1, '12월 카드에 캐치콜플러스 항목');
  ok(dec.indexOf('data-key="catchCallPlus"') !== -1, '캐치콜플러스 상세 버튼');
  ok(dec.indexOf('이번 달 실력지표 기준이 없습니다') === -1, '12월은 기본표가 바로 적용된다');
  ok(dec.indexOf('data-action="skill-adjust"') !== -1, '12월도 세부 조정이 열린다');
  var later = renderDashboard({ month: '2027-02' });
  ok(later.indexOf('이번 달 실력지표 기준이 없습니다') !== -1, '저장본이 없는 뒤 달은 기준 없음 안내');
  ok(later.indexOf('전월 실력지표 기준 가져오기') !== -1, '가져오기 버튼');
  ok(later.indexOf('캐치콜플러스') !== -1, '기준표가 없어도 캐치콜플러스 유치율은 집계해 보여 준다');
});

/* ---------------------- 2026-12 신규 지표 · 캐치콜플러스 유치율 ---------------------- */
check('실력지표 캐치콜플러스 — 개통 등록 부가서비스 칩에 있고 11월 기준표에는 없다', function () {
  skillFixture([skillAct()]);
  ok(SKILL_ADDON_OPTIONS.indexOf('캐치콜플러스') !== -1, '빠른 선택 칩 목록에 캐치콜플러스가 있다');
  var chips = addonChipsHtml({ addons: [] });
  ok(chips.indexOf('value="캐치콜플러스"') !== -1, '개통 등록 화면에 칩으로 그린다');
  ok(addonChipsHtml({ addons: ['캐치콜플러스'] }).indexOf('value="캐치콜플러스" data-live="addon-chip" checked') !== -1, '고른 칩은 켜져 보인다');
  eq(skillCatchCallPlusOn(skillAct({ addons: ['캐치콜플러스'] })), true, '가입 = 유치');
  eq(skillCatchCallPlusOn(skillAct({ addons: [] })), false, '미가입 = 미유치');
  eq(skillChoice110Weight(skillAct({ plan: '초이스110', addons: ['캐치콜플러스'] })).weight, 1.0, '110K 가중치는 그대로 1.0');
  var nov = skillSummary('2026-11');
  eq(nov.itemKeys.length, 4, '11월 항목은 4개');
  eq(nov.items.catchCallPlus, undefined, '11월에는 캐치콜플러스 항목이 없다');
});

check('실력지표 캐치콜플러스 — 12월 유치율 50%↑ 5P / 55%↑ 10P 가 합산에 반영된다', function () {
  var acts = [
    skillAct({ id: 'i1', date: '2026-12-02', plan: '베이직30GB', segment: '61K', listPrice: 1200000, addons: ['캐치콜플러스'] }),
    skillAct({ id: 'i2', date: '2026-12-03', plan: '베이직30GB', segment: '61K', listPrice: 1200000, addons: ['캐치콜플러스'] }),
    skillAct({ id: 'i3', date: '2026-12-04', plan: '베이직30GB', segment: '61K', listPrice: 1200000, addons: [] }),
    skillAct({ id: 'i4', date: '2026-12-05', plan: '베이직30GB', segment: '61K', listPrice: 1200000, addons: [] })
  ];
  skillFixture(acts);
  var half = skillSummary('2026-12');
  eq(half.items.catchCallPlus.den, 4, '모수 4건이 분모');
  eq(half.items.catchCallPlus.num, 2, '캐치콜플러스 2건이 분자');
  near(half.items.catchCallPlus.rate, 50, '유치율 50%');
  eq(half.items.catchCallPlus.points, 5, '50% 구간 5P');
  eq(half.items.catchCallPlus.rows[0].reason, '캐치콜플러스 가입', '가입 사유');
  eq(half.items.catchCallPlus.rows[2].reason, '캐치콜플러스 미가입', '미가입 사유');
  eq(half.total, 5, '합산 5P');
  acts[2].addons = ['캐치콜플러스'];
  var more = skillSummary('2026-12');
  near(more.items.catchCallPlus.rate, 75, '유치율 75%');
  eq(more.items.catchCallPlus.points, 10, '55% 이상 10P');
  eq(more.total, 10, '합산 10P');
  acts[3].addons = ['캐치콜플러스'];
  var max = skillSummary('2026-12');
  near(max.items.catchCallPlus.rate, 100, '유치율 100%');
  eq(max.items.catchCallPlus.points, 10, '항목 배점 10P 를 넘지 않는다');
});

check('실력지표 캐치콜플러스 — 11월 4개 항목 저장본을 12월에 저장해도 항목이 채워진다', function () {
  skillFixture([skillAct({ id: 'j1', date: '2026-12-10', plan: '베이직30GB', segment: '61K', listPrice: 1200000, addons: ['캐치콜플러스'] })]);
  skillSaveConfig('2026-12', skillNormalizeConfig(DEFAULT_SKILL_CONFIG, '2026-11'), '2026-11');
  var cfg = skillConfigForMonth('2026-12').config;
  eq(cfg.copiedFrom, '2026-11', '11월에서 가져온 저장본');
  ok(!!cfg.indicators.catchCallPlus, '저장본에 캐치콜플러스가 채워진다');
  eq(cfg.indicators.catchCallPlus.tiers.length, 2, '기본 구간 2줄');
  var s = skillSummary('2026-12');
  near(s.items.catchCallPlus.rate, 100, '1건 중 1건 100%');
  eq(s.items.catchCallPlus.points, 10, '10P');
  ok(skillIndicatorBlockHtml('catchCallPlus', cfg, false, 0).indexOf('name="max_catchCallPlus"') !== -1, '기준 수정 화면에서 고칠 수 있다');
});

check('실력지표 — 개통 저장 값(구분·부가서비스·보험·제휴카드)이 레코드에 담긴다', function () {
  DB = seedData();
  var payload = activationPayloadOf(fakeFD({
    customerId: 'c1', device: '갤럭시 S25 (SM-S931N)', plan: '초이스110', date: '2026-11-20',
    joinType: '기변', supportType: '공시지원금', bizType: '키즈', insurance: '365폰케어',
    cardDone: '1', cardDoneDate: '2026-11-21', addons: ['필수팩L', '캐치콜플러스', '유튜브'], addonsExtra: '스마트기기보험, 유튜브'
  }), '무선');
  eq(payload.bizType, '키즈', '구분');
  eq(payload.addons.join('|'), '필수팩L|캐치콜플러스|유튜브|스마트기기보험', '부가서비스 (중복 제거)');
  ok(payload.addons.indexOf('캐치콜플러스') !== -1, '캐치콜플러스 부가서비스가 담긴다');
  eq(payload.insurance, '365폰케어', '보험');
  eq(payload.cardDone, true, '제휴카드 완료');
  eq(payload.cardDoneDate, '2026-11-21', '제휴카드 완료일');
  var plain = activationPayloadOf(fakeFD({ customerId: 'c1', device: '갤럭시 S25', plan: '초이스110', date: '2026-11-20' }), '무선');
  eq(plain.bizType, '휴대폰', '기본 구분');
  eq(plain.addons.length, 0, '기본 부가서비스 없음');
  eq(plain.insurance, '', '기본 보험 없음');
  eq(plain.cardDone, false, '기본 제휴카드 미완료');
});

check('실력지표 — 옛 자료(migrate)는 휴대폰·부가 없음으로 안전하게 채운다', function () {
  var legacy = seedData();
  delete legacy.activations[0].bizType;
  delete legacy.activations[0].addons;
  delete legacy.activations[0].insurance;
  legacy.skillCriteria = undefined;
  var m = migrate(legacy);
  eq(m.activations[0].bizType, '휴대폰', '기본 구분');
  ok(Array.isArray(m.activations[0].addons) && m.activations[0].addons.length === 0, '부가서비스 없음');
  eq(m.activations[0].insurance, '', '보험 없음');
  ok(m.skillCriteria && typeof m.skillCriteria === 'object', '기준표 저장 자리');
});

/* ---------------------- 중고폰 제품(모델명) 선택 ---------------------- */
check('중고폰 모델 선택 — 단가표 기종과 자주 쓰는 중고폰을 함께 찾는다', function () {
  DB = seedData();
  var all = usedPhoneModelList('');
  ok(all.length > 20, '목록이 충분히 있어야 합니다');
  ok(all.some(function (o) { return o.group === '단가표'; }), '단가표 기종');
  ok(all.some(function (o) { return o.group === '자주 쓰는 중고폰'; }), '자주 쓰는 중고폰');
  var hit = usedPhoneModelList('아이폰 14');
  ok(hit.length > 0, '아이폰 14 검색');
  ok(hit.every(function (o) { return o.label.toUpperCase().indexOf('아이폰 14') !== -1; }), '검색어가 모두 들어간다');
  var model = usedPhoneModelList('SM-S931');
  ok(model.some(function (o) { return o.model === 'SM-S931N'; }), '모델명으로도 찾는다');
  var pet = usedPhoneModelList('갤럭시 S25');
  ok(pet.length > 0, '펫네임으로도 찾는다');
  eq(usedPhoneModelList('없는기종xyz').length, 0, '맞는 기종이 없으면 빈 목록');
  var html = usedModelOptionsHtml('아이폰 14', 'used');
  ok(html.indexOf('data-action="used-model-pick"') !== -1, '고르는 버튼');
  ok(html.indexOf('data-field="used"') !== -1, '어느 칸인지 표시');
});

check('중고폰 모델 선택 — 개통 등록에서 고른 모델이 중고폰 목록에 연결된다', function () {
  DB = seedData();
  var payload = activationPayloadOf(fakeFD({
    customerId: 'c1', device: '갤럭시 S25 (SM-S931N)', plan: '초이스110', date: '2026-11-20',
    usedPhoneModel: '아이폰 14 프로 256GB', usedPhoneBuy: '400000', usedPhoneSell: '500000'
  }), '무선');
  var rec = saveActivationRecord(payload, '');
  var card = usedPhoneCardForActivation(rec.id);
  ok(card, '중고폰 목록에 자동 등록');
  ok(String(card.title).indexOf('아이폰 14 프로 256GB') !== -1, '고른 모델명이 내용에 들어간다');
  eq(card.model, '아이폰 14 프로 256GB', '모델도 함께 저장');
  eq(card.buyPrice, 400000, '매입단가');
  eq(card.settleAmount, 500000, '수납·송금');
});

/* ==========================================================================
   12. 리베이트가 안 가져와지던 문제 (v12)
   · 모델명 없이 단말기 이름만 적어도(갤럭시 S26 · 아이폰 17 프로) 단가표를 찾는다.
   · 이 달 단가표에 없으면 지난달 단가를 안내한다.
   ========================================================================== */
check('단가표 조회는 모델명이 비면 단말기 이름으로 찾는다', function () {
  eq(policyDeviceQuery({ device: '갤럭시 S26', model: '' }), '갤럭시 S26');
  eq(policyDeviceQuery({ device: '갤럭시 S26 (SM-S942N)', model: 'SM-S942N' }), 'SM-S942N');
  eq(policyDeviceQuery({ device: '갤럭시 S26', model: '' }), '갤럭서 S26'.replace('갤럭서', '갤럭시'), '이름 그대로');
  eq(policyDeviceQuery({ device: '', model: '' }), '');
  eq(policyDeviceQuery({}), '');
});

check('모델명 없이 이름만 적어도 12월 기본 정책 단가가 나온다', function () {
  DB = seedData();
  App.polMonth = '2026-12';
  var v = { device: '갤럭시 S26', model: '', segment: '90K', joinType: '010', supportType: '공시지원금' };
  var list = autoPolicyCandidates(v.segment, v.joinType, policyDeviceQuery(v), v.supportType);
  ok(list.length >= 1, '기본 정책이 있어야 합니다');
  eq(list[0].policy.code, 'MRA-01');
  eq(list[0].amount, 30000, '갤럭시 S26 12월 90K 010 (70,000 − 40,000)');
});

check('직접 입력한 한글 이름도 단가표의 영문·묶음 표기를 찾는다', function () {
  DB = seedData();
  App.polMonth = '2026-12';
  var cases = [
    ['아이폰 17 프로', '90K', 30000],
    ['아이폰 18 프로', '90K', 30000],
    ['아이폰 듀오', '61K', 10000],
    ['갤럭시 점프5', '61K', 110000],
    ['갤럭시 S25 울트라', '61K', 10000],
    ['갤럭시 Z 플립8', '90K', 60000]
  ];
  cases.forEach(function (c) {
    var list = autoPolicyCandidates(c[1], '010', c[0], '공시지원금');
    ok(list.length >= 1, c[0] + ' ' + c[1] + ' 단가를 찾아야 합니다');
    eq(list[0].amount, c[2], c[0] + ' ' + c[1]);
  });
});

check('이름이 비슷한 다른 기기를 잘못 잡지 않는다', function () {
  DB = seedData();
  App.polMonth = '2026-12';
  var s25 = unitRowFor('2026-12', 'MRA-01', '90K', '갤럭시 S25');
  ok(s25, '갤럭시 S25 행');
  eq(s25.model, 'SM-S931NK');
  var fe = unitRowFor('2026-12', 'MRA-01', '90K', '갤럭시 S25 FE');
  eq(fe.model, 'SM-S731NK', 'S25 FE 는 자기 행을 씁니다');
  var s26fe = unitRowFor('2026-12', 'MRA-01', '90K', '갤럭시 S26 FE');
  eq(s26fe.model, 'SM-S741NK', 'S26 FE 는 S26 묶음 행에 끌려가지 않습니다');
  var none = autoPolicyCandidates('90K', '010', '갤럭시 A16', '공시지원금');
  eq(none.length, 0, '12월 표에 없는 기기는 빈 목록');
});

check('이 달 단가표에 없으면 지난달 단가를 안내한다', function () {
  DB = seedData();
  App.polMonth = '2026-12';
  var hint = otherMonthHint({ device: '아이폰 16e', model: '', segment: '90K', joinType: '010', supportType: '공시지원금' });
  ok(hint.indexOf('2026년 11월') !== -1, '지난달을 알려야 합니다: ' + hint);
  eq(otherMonthHint({ device: '없는기종 XYZ', model: '', segment: '90K', joinType: '010' }), '',
    '어느 달에도 없으면 안내하지 않습니다');
  eq(otherMonthHint({ device: '', model: '', segment: '90K', joinType: '010' }), '',
    '기기 이름이 없으면 안내하지 않습니다');
});

/* 개통 등록 폼을 흉내 내어 [금액·정책] 자동 적용이 실제로 리베를 채우는지 봅니다. */
function fakeActivationForm(values) {
  var selects = [];
  var inputs = {};
  for (var i = 0; i < 8; i += 1) {
    (function (idx) {
      var sel = { name: 'policy' + idx, dataset: {} };
      Object.defineProperty(sel, 'value', {
        get: function () { return values['policy' + idx] || ''; },
        set: function (v) { values['policy' + idx] = v; }
      });
      selects.push(sel);
      var inp = { name: 'rebate' + idx, dataset: {} };
      Object.defineProperty(inp, 'value', {
        get: function () { return values['rebate' + idx] || ''; },
        set: function (v) { values['rebate' + idx] = v; }
      });
      inputs['rebate' + idx] = inp;
    })(i);
  }
  return {
    dataset: {},
    querySelectorAll: function (s) { return String(s).indexOf('select') === 0 ? selects : []; },
    querySelector: function (s) {
      var m = String(s).match(/\[name="(rebate\d+)"\]/);
      return m ? inputs[m[1]] : null;
    }
  };
}

check('[금액·정책] 자동 적용 — 모델명 없이 이름만 적어도 리베가 채워진다', function () {
  DB = seedData();
  App.polMonth = '2026-12';
  var values = {
    customerId: 'c1', device: '갤럭시 S26', model: '', petname: '갤럭시 S26',
    plan: '초이스90', segment: '90K', joinType: '010', supportType: '공시지원금',
    deviceKind: '단말', planKeep: '유지', date: '2026-12-03', listPrice: '', commonSupport: '',
    extraSupport: '', customerPay: '', storeExtraInstallment: '', usimFee: '', payKind: '없음', payAmount: ''
  };
  var i;
  for (i = 0; i < 8; i += 1) { values['policy' + i] = ''; values['rebate' + i] = ''; }
  var savedFD = globalThis.FormData;
  var savedGet = document.getElementById;
  globalThis.FormData = function () {
    this.get = function (k) { return Object.prototype.hasOwnProperty.call(values, k) ? values[k] : null; };
    this.getAll = function (k) { return values[k] == null ? [] : [values[k]]; };
  };
  var noteEl = { innerHTML: '' };
  document.getElementById = function (id) { return id === 'act-auto-note' ? noteEl : null; };
  try {
    var form = fakeActivationForm(values);
    var list = actAutoPolicies(form, false);
    ok(list && list.length >= 1, '기본 정책을 찾아야 합니다');
    eq(values.policy0, 'MRA-01', '정책 칸');
    eq(values.rebate0, '30000', '갤럭시 S26 12월 90K 010 리베 (70,000 − 40,000)');
    eq(form.dataset.policyAuto, 'filled');
    ok(noteEl.innerHTML.indexOf('MRA-01') !== -1, '안내 문구: ' + noteEl.innerHTML);
    ok(noteEl.innerHTML.indexOf('단가가 없습니다') === -1, '없다는 안내가 나오면 안 됩니다');
  } finally {
    globalThis.FormData = savedFD;
    document.getElementById = savedGet;
  }
});

check('정책 자동 적용 버튼 조건 — 이름만 있어도 기기·구간을 입력한 것으로 본다', function () {
  eq(policyDeviceQuery({ device: '갤럭시 S26', model: '' }), '갤럭시 S26');
  ok(!!policyDeviceQuery({ device: '갤럭시 S26', model: '' }), '기기 이름이 있으면 통과');
  ok(!policyDeviceQuery({ device: '', model: '' }), '둘 다 비면 막는다');
});

/* ========================================================================
   v14. 허용된 구글 계정 로그인 ( Firebase Auth ) · 권한 분리
   ======================================================================== */

/* 시험용 직원 계정 — 실제 배포본의 ALLOWED_USERS 에는 관리자 한 명만 들어 있습니다. */
const TEST_STAFF_EMAIL = 'staff@daha.test';
ALLOWED_USERS[TEST_STAFF_EMAIL] = 'staff';
const ADMIN_EMAIL = 'dahasonglee@gmail.com';

function loginAdmin() {
  Auth.logout();
  return Auth.loginAs(ADMIN_EMAIL, 'uid-admin');
}
function loginStaff() {
  ALLOWED_USERS[TEST_STAFF_EMAIL] = 'staff';
  Auth.logout();
  return Auth.loginAs(TEST_STAFF_EMAIL, 'uid-staff');
}

check('배포본 허용 목록에는 관리자 한 명만 있다', function () {
  var keys = Object.keys(ALLOWED_USERS).filter(function (k) { return k.indexOf('@daha.test') === -1; });
  eq(keys.length, 1, '허용 계정 수');
  eq(keys[0], ADMIN_EMAIL);
  eq(ALLOWED_USERS[ADMIN_EMAIL], 'admin');
});

check('허용된 관리자 구글 계정은 관리자 역할', function () {
  eq(roleForEmail('dahasonglee@gmail.com'), 'admin');
  eq(roleForEmail('  DahasongLee@Gmail.com '), 'admin', '대소문자·공백은 무시');
});
check('허용 목록에 없는 구글 계정은 들어올 수 없다', function () {
  eq(roleForEmail('someone@gmail.com'), '');
  eq(roleForEmail(''), '');
  eq(roleForEmail(null), '');
  eq(Auth.loginAs('someone@gmail.com', 'uid-x'), '', '세션도 만들어지지 않는다');
  ok(!Auth.isLoggedIn());
  Auth.logout();
});
check('허용 목록에 직원을 추가하면 비관리자로 동작한다', function () {
  ALLOWED_USERS[TEST_STAFF_EMAIL] = 'staff';
  eq(roleForEmail(TEST_STAFF_EMAIL), 'staff');
  eq(Auth.loginAs(TEST_STAFF_EMAIL, 'uid-s'), 'staff');
  ok(Auth.isLoggedIn());
  eq(Auth.label(), '비관리자');
  eq(isAdmin(), false);
  Auth.logout();
});

check('구글로 로그인하면 저장되고 앱을 다시 열어도 유지된다', function () {
  loginStaff();
  ok(Auth.isLoggedIn(), '로그인 상태');
  eq(Auth.role(), 'staff');
  eq(Auth.email(), TEST_STAFF_EMAIL);
  eq(isAdmin(), false);
  ok(String(localStorage.getItem(AUTH_SESSION_KEY)).indexOf(TEST_STAFF_EMAIL) !== -1, '계정 저장');

  // 앱을 다시 연 것처럼 저장소에서 다시 읽어 봅니다.
  Auth.session = null;
  Auth.loaded = false;
  ok(Auth.isLoggedIn(), '저장된 세션 복원');
  eq(Auth.role(), 'staff');
  Auth.logout();
});

check('로그아웃하면 세션이 지워진다', function () {
  Auth.logout();
  ok(!Auth.isLoggedIn());
  eq(localStorage.getItem(AUTH_SESSION_KEY), null);
});

check('세션 저장값이 깨졌거나 허용 목록 밖 계정이면 관리자로 인정하지 않는다', function () {
  Auth.logout();
  localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify({ email: 'DAHASONGLEE@gmail.com', role: 'staff', token: 'aaaaaaaaaaaaaaaa' }));
  Auth.session = null; Auth.loaded = false;
  ok(Auth.isLoggedIn(), '허용된 계정이면 복원');
  eq(Auth.role(), 'admin', '역할은 저장값이 아니라 허용 목록으로 다시 계산');
  Auth.logout();
  localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify({ email: 'hacker@gmail.com', role: 'admin', token: 'aaaaaaaaaaaaaaaa' }));
  Auth.session = null; Auth.loaded = false;
  ok(!Auth.isLoggedIn(), '허용 목록에 없는 계정은 거부');
  eq(isAdmin(), false);
  localStorage.setItem(AUTH_SESSION_KEY, 'not-json');
  Auth.session = null; Auth.loaded = false;
  ok(!Auth.isLoggedIn(), 'JSON 이 아니면 거부');
  Auth.logout();
});

check('adminOnly 가드 — 비관리자는 막고 관리자는 통과', function () {
  loginStaff();
  eq(adminOnly('고객 삭제'), false);
  loginAdmin();
  eq(adminOnly('고객 삭제'), true);
  Auth.logout();
});

check('관리자 전용 동작 목록에 삭제·초기화·덮어쓰기가 모두 들어 있다', function () {
  ['customer-delete', 'event-delete', 'consult-delete', 'reservation-delete', 'ops-delete',
    'pol-del', 'pol-row-del', 'pol-clear-demo', 'act-clear-slots',
    'reset-all', 'restore-json', 'sheet-restore', 'shared-push-first'
  ].forEach(function (k) {
    ok(ADMIN_ONLY_ACTIONS[k], k + ' 가 목록에 없습니다');
  });
});

/* ------------------------- 화면(UI) — 비관리자에게 삭제 버튼 없음 ------------------------- */
function renderAllScreens() {
  DB = seedData();
  App.polMonth = POLICY_UNIT_SEED_MONTH;
  App.polCode = (DB.policies[0] || {}).code || '';
  App.polSegment = '90K';
  App.opsTab = '무선 개통';
  App.opsStatus = '전체';
  App.customerFilter = '전체';
  App.consultTab = '상담 이력';
  return {
    customers: renderCustomers({}),
    customerDetail: customerDetailHtml(DB.customers[0]),
    ops: renderOps({ tab: '무선 개통' }),
    change: renderOps({ tab: '변경·해지·대납' }),
    accessories: renderOps({ tab: '악세사리' }),
    cards: renderOps({ tab: '제휴카드·중고폰' }),
    consult: renderConsult({ tab: '상담 이력' }),
    calendar: (function () {
      var d = (DB.events[0] || {}).date || todayISO();
      return renderCalendar({ month: monthKey(d), date: d });
    })(),
    policies: renderPolicies({ month: POLICY_UNIT_SEED_MONTH, code: App.polCode, segment: '90K' }),
    data: renderData({})
  };
}

check('비관리자 화면에는 삭제·초기화 버튼이 하나도 없다', function () {
  loginStaff();
  var html = renderAllScreens();
  var all = Object.keys(html).map(function (k) { return html[k]; }).join('\n');
  ['customer-delete', 'ops-delete', 'consult-delete', 'reservation-delete', 'event-delete',
    'pol-del', 'pol-row-del', 'pol-clear-demo', 'reset-all',
    'restore-json', 'sheet-restore', 'shared-push-first', 'act-clear-slots'
  ].forEach(function (action) {
    ok(all.indexOf('data-action="' + action + '"') === -1, '비관리자 화면에 ' + action + ' 버튼이 남아 있습니다');
  });
  // 삭제 기능이 없는 것이지, 화면 자체가 비면 안 됩니다.
  ok(html.customers.length > 500, '고객 화면은 그대로 그려져야 합니다');
  ok(html.ops.length > 500, '개통 화면은 그대로 그려져야 합니다');
  ok(html.policies.length > 500, '정책 화면은 그대로 그려져야 합니다');
});

check('관리자 화면에는 삭제·초기화 버튼이 그대로 있다', function () {
  loginAdmin();
  var html = renderAllScreens();
  var all = Object.keys(html).map(function (k) { return html[k]; }).join('\n');
  ['customer-delete', 'ops-delete', 'consult-delete', 'event-delete',
    'pol-del', 'pol-row-del', 'pol-clear-demo', 'reset-all',
    'restore-json', 'sheet-restore'
  ].forEach(function (action) {
    ok(all.indexOf('data-action="' + action + '"') !== -1, '관리자 화면에 ' + action + ' 버튼이 없습니다');
  });
});

/* 개통 등록 창(모달)은 화면 문자열을 그대로 받아 확인합니다. */
function captureOpsFormHtml() {
  var saved = document.getElementById;
  var savedQS = document.querySelector;
  var fakeDlg = {
    className: '', innerHTML: '', open: true,
    showModal: function () {}, close: function () {},
    addEventListener: function () {},
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; }
  };
  document.getElementById = function (id) { return id === 'modal' ? fakeDlg : null; };
  document.querySelector = function () { return null; };
  try {
    openOpsForm('activation', null, '무선');
  } finally {
    document.getElementById = saved;
    document.querySelector = savedQS;
  }
  return fakeDlg.innerHTML;
}

check('개통 등록 창 — 관리자는 정책·리베 비우기 버튼이 있고, 비관리자는 없다', function () {
  DB = seedData();
  loginAdmin();
  var adminHtml = captureOpsFormHtml();
  ok(adminHtml.length > 1000, '개통 등록 창이 그려져야 합니다');
  ok(adminHtml.indexOf('data-action="act-clear-slots"') !== -1, '관리자에게는 비우기 버튼이 있어야 합니다');
  ok(adminHtml.indexOf('data-form="ops-save"') !== -1, '저장 폼이 있어야 합니다');

  loginStaff();
  var staffHtml = captureOpsFormHtml();
  ok(staffHtml.length > 1000, '비관리자도 등록 창은 그대로');
  ok(staffHtml.indexOf('data-action="act-clear-slots"') === -1, '비관리자에게는 비우기 버튼이 없어야 합니다');
  ok(staffHtml.indexOf('data-form="ops-save"') !== -1, '저장 폼은 그대로');
  Auth.logout();
});

/* --------------------------- 동작 — 비관리자는 실행 차단 --------------------------- */
/* 테스트에는 app.js(라우터)를 넣지 않으므로, 삭제 뒤 화면 다시 그리기만 비워 둡니다. */
if (typeof globalThis.renderRoute !== 'function') {
  globalThis.renderRoute = function () {};
}
if (typeof globalThis.applyAuthChrome !== 'function') {
  globalThis.applyAuthChrome = function () {};
}
if (typeof globalThis.updateBrand !== 'function') {
  globalThis.updateBrand = function () {};
}

check('비관리자는 고객 삭제 핸들러가 실행되지 않는다', function () {
  loginStaff();
  DB = seedData();
  var id = DB.customers[0].id;
  var before = DB.customers.length;
  ACTIONS['customer-delete']({ dataset: { id: id } });
  eq(DB.customers.length, before, '고객이 삭제되면 안 됩니다');
  ok(DB.customers.some(function (c) { return c.id === id; }), '대상 고객이 남아 있어야 합니다');
});

check('비관리자는 개통·일정·상담·예약 삭제가 막힌다', function () {
  loginStaff();
  DB = seedData();
  var actBefore = DB.activations.length;
  var eventBefore = DB.events.length;
  var consultBefore = DB.consultations.length;
  var resBefore = DB.reservations.length;

  ACTIONS['ops-delete']({ dataset: { kind: 'activation', id: DB.activations[0].id } });
  ACTIONS['ops-delete']({ dataset: { kind: 'change', id: DB.changes[0].id } });
  ACTIONS['ops-delete']({ dataset: { kind: 'accessory', id: DB.accessories[0].id } });
  ACTIONS['ops-delete']({ dataset: { kind: 'card', id: DB.cards[0].id } });
  ACTIONS['event-delete']({ dataset: { id: DB.events[0].id } });
  ACTIONS['consult-delete']({ dataset: { id: DB.consultations[0].id } });
  ACTIONS['reservation-delete']({ dataset: { id: DB.reservations[0].id } });

  eq(DB.activations.length, actBefore, '개통');
  eq(DB.events.length, eventBefore, '일정');
  eq(DB.consultations.length, consultBefore, '상담');
  eq(DB.reservations.length, resBefore, '예약');
});

check('비관리자는 정책·단가 삭제와 초기화가 막힌다', function () {
  loginStaff();
  DB = seedData();
  var polBefore = DB.policies.length;
  var unitBefore = DB.unitPrices.length;
  var custBefore = DB.customers.length;

  ACTIONS['pol-del']({ dataset: { id: DB.policies[0].id } });
  ACTIONS['pol-row-del']({ dataset: { id: DB.unitPrices[0].id } });
  ACTIONS['pol-clear-demo']({ dataset: {} });
  ACTIONS['reset-all']({ dataset: {} });

  eq(DB.policies.length, polBefore, '정책');
  eq(DB.unitPrices.length, unitBefore, '단가');
  eq(DB.customers.length, custBefore, '고객');
});

check('관리자는 삭제·초기화를 할 수 있다', function () {
  loginAdmin();
  DB = seedData();

  var id = DB.customers[0].id;
  var before = DB.customers.length;
  ACTIONS['customer-delete']({ dataset: { id: id } });
  eq(DB.customers.length, before - 1, '고객 삭제');

  var actBefore = DB.activations.length;
  ACTIONS['ops-delete']({ dataset: { kind: 'activation', id: DB.activations[0].id } });
  eq(DB.activations.length, actBefore - 1, '개통 삭제');

  var polBefore = DB.policies.length;
  ACTIONS['pol-del']({ dataset: { id: DB.policies[0].id } });
  eq(DB.policies.length, polBefore - 1, '정책 삭제');

  ACTIONS['reset-all']({ dataset: {} });
  eq(DB.customers.length, 0, '전체 초기화');
  ok(DB.policies.length > 0, '정책·단가는 유지');
  Auth.logout();
});

/* ============================================================================
   20. 유선 개통 (인터넷·TV) 전용 — 계산식 · 월 귀속 · 미개통 제외 · 약갱 D-180
   ========================================================================== */

check('유선 정산: 리베 1~5 절댓값 합계 · 세금 13.3% · 돌려받기/현금입금/위약금지원', function () {
  DB = seedData();
  var rec = { type: '유선', wiredRebates: [200000, 50000, 0, 0, 0], giftAmount: 50000, giftBack: 0, cashIn: 30000, penaltySupport: 20000 };
  var s = calcWiredSettlement(rec);
  eq(s.rebateSum, 250000, '리베합계');
  eq(s.tax, 33250, '세금');
  eq(s.marginBeforeTax, 200000, '세전 마진');
  eq(s.margin, 166750, '총마진');
  rec.giftBack = 50000;
  eq(calcWiredSettlement(rec).margin, 216750, '사은품돌려받기 가산');
});

check('유선: 사은품금액만 입력하면 마진이 변하지 않는다', function () {
  var base = { type: '유선', wiredRebates: [200000, 50000, 0, 0, 0], cashIn: 30000, penaltySupport: 20000 };
  var before = calcWiredSettlement(base).margin;
  base.giftAmount = 50000;
  eq(calcWiredSettlement(base).margin, before, '사은품금액은 계산에 들어가지 않음');
  eq(calcWiredSettlement(base).giftAmount, 50000, '사은품금액은 저장만');
});

check('유선: 음수 리베도 절댓값으로 더한다', function () {
  var s = calcWiredSettlement({ type: '유선', wiredRebates: [-200000, '-50000', 0, 0, 0] });
  eq(s.rebateSum, 250000);
  eq(s.tax, 33250);
  eq(s.margin, 216750);
});

check('유선: 세금은 리베 합계 전체 13.3% (추가지원금을 빼지 않음)', function () {
  var rec = { type: '유선', wiredRebates: [250000, 0, 0, 0, 0], extraSupport: 100000, listPrice: 1250000 };
  eq(calcWiredSettlement(rec).tax, 33250, '유선 세금');
  var wireless = calcSettlement({ type: '무선', rebates: [250000, 0, 0, 0, 0, 0, 0, 0], payKind: '대납', payAmount: 0 });
  eq(wireless.tax, 33250, '무선은 대납 0이면 같은 세금');
  ok(calcSettlement({ type: '무선', rebates: [250000], payKind: '대납', payAmount: 100000 }).tax < 33250, '무선은 대납금액만큼 세금이 줄어듭니다');
});

check('유선: settleOf 가 유선 전용 계산을 고른다', function () {
  var wired = settleOf({ type: '유선', wiredRebates: [100000], giftBack: 10000, cashIn: 5000, penaltySupport: 0 });
  ok(wired.wired === true, '유선 계산');
  eq(wired.margin, 100000 - 13300 + 10000 - 5000, '유선 총마진');
  var wireless = settleOf({ type: '무선', rebates: [100000], payKind: '없음' });
  ok(!wireless.wired, '무선 계산은 그대로');
  eq(wireless.margin, 100000 - 13300);
});

check('유선 정산: 예전 자료(rebates 만 있는 건)도 앞 5칸으로 계산된다', function () {
  var legacy = { id: 'a9', type: '유선', customerId: 'c1', device: '기가 인터넷 + TV', date: '2026-11-10', status: '개통완료', rebates: [100000, 20000, 0, 0, 0, 0, 0, 0], score: 3 };
  var s = settleOf(legacy);
  eq(s.rebateSum, 120000);
  eq(s.tax, 15960);
  eq(s.margin, 104040);
  eq(wiredScoreOf(legacy), 3);
});

check('유선 월 귀속: 접수월 우선 (없으면 개통월)', function () {
  var a = { type: '유선', receivedDate: '2026-11-28', date: '2026-12-05' };
  eq(wiredMonthOf(a), '2026-11');
  ok(actInMonth(a, '2026-11'), '접수월에 잡힘');
  ok(!actInMonth(a, '2026-12'), '개통월에는 잡히지 않음');
  eq(wiredMonthOf({ type: '유선', date: '2026-12-05' }), '2026-12', '접수일이 없으면 개통월');
  eq(actMonthOf(a), '2026-11');
});

check('유선 미개통(개통일 없음)은 건수·점수·마진에서 빠진다', function () {
  var done = { id: 'w1', type: '유선', date: '2026-12-09', receivedDate: '2026-12-03', wiredRebates: [200000], score: 5, giftBack: 50000, cashIn: 30000, penaltySupport: 20000 };
  var pending = { id: 'w2', type: '유선', receivedDate: '2026-12-04', wiredRebates: [300000], score: 9 };
  var t = actTotals([done, pending]);
  eq(t.count, 1, '건수');
  eq(t.skipped, 1, '제외 건수');
  eq(t.score, 5, '점수');
  eq(t.margin, 173400, '마진');
  ok(!wiredIsDone(pending), '미개통');
  ok(actInMonth(done, '2026-12'), '개통 건은 접수월에 잡힘');
});

check('대시보드 월별 집계: 유선 건수(미개통 제외)·유선 점수·유선 마진', function () {
  DB = seedData();
  DB.activations = [
    { id: 'w1', type: '유선', date: '2026-12-09', receivedDate: '2026-12-03', wiredRebates: [200000], score: 5, giftBack: 50000, cashIn: 30000, penaltySupport: 20000 },
    { id: 'w2', type: '유선', receivedDate: '2026-12-04', wiredRebates: [300000], score: 9 },
    { id: 'w3', type: '유선', receivedDate: '2026-11-28', date: '2026-12-05', wiredRebates: [100000], score: 2 }
  ];
  var st = monthlyStats('2026-12');
  eq(st.wired, 1, '12월 유선 건수');
  eq(st.wiredScore, 5, '유선 점수');
  eq(st.wiredMargin, 173400, '유선 마진');
  eq(st.wiredPending, 1, '미개통');
  var nov = monthlyStats('2026-11');
  eq(nov.wired, 1, '접수월이 11월인 건은 11월에');
  eq(nov.wiredMargin, 86700, '11월 유선 마진');
});

check('약정만료 D-180: 만료·갱신가능·여유 판정', function () {
  var today = '2026-12-15';
  var expired = { type: '유선', date: '2023-12-14' };   // 만료 2026-12-14
  var dday0 = { type: '유선', date: '2023-12-15' };     // 만료 2026-12-15 (D-day)
  var edge = { type: '유선', date: '2024-06-13' };      // 만료 2027-06-13 (D-180)
  var far = { type: '유선', date: '2024-06-14' };       // 만료 2027-06-14 (D-181)
  eq(wiredContractEnd(expired), '2026-12-14', '개통일 + 3년');
  eq(wiredRenewalInfo(expired, today).state, '만료');
  eq(wiredRenewalInfo(expired, today).dday, -1);
  eq(wiredRenewalInfo(dday0, today).state, '만료');
  eq(wiredRenewalInfo(edge, today).state, '갱신가능');
  eq(wiredRenewalInfo(edge, today).dday, 180);
  eq(wiredRenewalInfo(far, today).state, '여유');
  ok(!wiredInRenewalWindow(far, today), '181일 남으면 목록에서 제외');
  ok(wiredInRenewalWindow(edge, today), '180일은 포함');
  ok(wiredInRenewalWindow(expired, today), '만료 이후도 포함');
  ok(!wiredInRenewalWindow({ type: '유선', receivedDate: '2026-12-01' }, today), '미개통은 약갱 목록에서 제외');
  eq(wiredRenewalInfo({ type: '유선', date: '2024-06-14', contractEnd: '2027-03-01' }, today).end, '2027-03-01', '직접 고친 약정만료일 우선');
});

check('유선 약갱관리 목록: 만료 임박순 정렬', function () {
  DB = seedData();
  DB.activations = [
    { id: 'r1', type: '유선', date: '2024-06-13', wiredRebates: [100000], score: 3 },
    { id: 'r2', type: '유선', date: '2023-12-14', wiredRebates: [100000], score: 3 },
    { id: 'r3', type: '유선', date: '2025-06-14', wiredRebates: [100000], score: 3 }
  ];
  var list = wiredRenewalList('2026-12-15');
  eq(list.length, 2, 'D-180 안의 두 건');
  eq(list[0].id, 'r2', '가장 급한 건이 먼저');
  eq(list[1].id, 'r1');
});

check('유선 등록 폼 값 → 저장 자료 (계산·약정만료·상품 요약)', function () {
  DB = seedData();
  var fd = fakeFD({
    customerId: 'c1', wiredCustomerName: '윤서연', number: '01012345678', birth: '1991-01-30', score: '5',
    receivedDate: '2026-12-03', installDate: '2026-12-07', date: '2026-12-09',
    accessNo: 'KT-7788', internet: '베이직 신규', wifi: 'GWH', family: '패밀리', tv: 'OTV 베이직', stb: '기가지니4',
    tvAdd1: '일반전화', wiredRebate1: '200000', wiredRebate2: '50000',
    giftName: '상품권 5만원', giftAmount: '50000', giftBack: '50000', cashIn: '30000', penaltySupport: '20000',
    seller: '김유진', memo: 'TV 결합 동판'
  });
  var p = wiredPayloadOf(fd, 'c1');
  eq(p.type, '유선');
  eq(p.wiredRebates.join(','), '200000,50000,0,0,0');
  eq(p.rebates.join(','), '200000,50000,0,0,0', '예전 화면 호환용 rebates');
  eq(p.rebateSum, 250000);
  eq(p.tax, 33250);
  eq(p.margin, 216750);
  eq(p.score, 5);
  eq(p.status, '개통완료');
  eq(p.contractMonths, 36);
  eq(p.contractEnd, '2029-12-09', '개통일 + 3년');
  eq(p.device, '베이직 신규 + OTV 베이직 + 기가지니4', '상품 요약');
  eq(p.number, '010-1234-5678');
  eq(p.giftAmount, 50000);
  eq(p.giftBack, 50000);
  eq((p.policyCodes || []).length, 0, '유선은 정책을 쓰지 않음');
  eq(p.payKind, '없음');
  eq(p.listPrice, 0);

  var p2 = wiredPayloadOf(fakeFD({ wiredCustomerName: '홍길동', receivedDate: '2026-12-03', date: '' }), '');
  eq(p2.status, '미개통');
  eq(p2.contractEnd, '');
  eq(wiredIsDone(p2), false);
});

check('유선 저장: 새 고객은 함께 등록하고, 같은 이름·전화는 다시 만들지 않는다', function () {
  DB = seedData();
  var c0 = DB.customers[0];
  eq(ensureWiredCustomer(fakeFD({ wiredCustomerName: c0.name, number: c0.phone }), ''), c0.id, '기존 고객 연결');

  var fdNew = fakeFD({ wiredCustomerName: '유선신규', number: '010-9999-8888', birth: '1988-05-05' });
  var id = ensureWiredCustomer(fdNew, '');
  ok(!!id, '새 고객 생성');
  eq(customerName(id), '유선신규');
  eq((customerById(id) || {}).birth, '1988-05-05');
  ensureWiredCustomer(fdNew, '');
  eq(DB.customers.filter(function (c) { return c.name === '유선신규'; }).length, 1, '중복 생성 없음');

  // 동판을 고르면 그 무선 고객으로 연결됩니다.
  var wireless = DB.activations.filter(function (a) { return a.type !== '유선' && a.customerId; })[0];
  ok(!!wireless, '무선 개통 예시');
  eq(ensureWiredCustomer(fakeFD({ wiredCustomerName: '다른이름', simulActivationId: wireless.id }), ''), wireless.customerId, '동판 고객');
});

check('유선 저장·수정: DB.activations 에 유선으로 저장하고 중고폰 카드는 만들지 않는다', function () {
  DB = seedData();
  var cardsBefore = DB.cards.length;
  var p = wiredPayloadOf(fakeFD({ wiredCustomerName: '저장고객', number: '010-1111-2222', date: '2026-12-01', wiredRebate1: '100000' }), 'c1');
  var rec = saveWiredRecord(p, '');
  ok(!!rec.id, 'id 생성');
  eq(rec.type, '유선');
  eq(rec.margin, 86700);
  ok(Array.isArray(rec.contacts), '컨택 이력 배열');
  eq(DB.activations.filter(function (a) { return a.id === rec.id; }).length, 1);
  eq(DB.cards.length, cardsBefore, '중고폰 카드 없음');

  var p2 = wiredPayloadOf(fakeFD({ wiredCustomerName: '저장고객', date: '' }), 'c1');
  saveWiredRecord(p2, rec.id);
  var again = DB.activations.filter(function (a) { return a.id === rec.id; })[0];
  eq(again.status, '미개통', '개통일을 비우면 미개통으로 수정');
  eq(DB.activations.filter(function (a) { return a.id === rec.id; }).length, 1, '수정은 새로 만들지 않음');
});

check('예전 유선 자료(migrate)가 오류 없이 열리고 새 유선 필드로 채워진다', function () {
  var db = seedData();
  db.activations.push({
    id: 'old-wired', type: '유선', customerId: 'c1', device: '기가 인터넷 + TV', plan: '프리미엄',
    number: '02-777-8888', date: '2026-11-10', status: '개통완료', memo: '예전 자료',
    rebates: [100000, 20000, 0, 0, 0, 0, 0, 0], score: 3, listPrice: 500000
  });
  var m = migrate(db);
  var rec = m.activations.filter(function (a) { return a.id === 'old-wired'; })[0];
  ok(!!rec, '옛 유선 건 유지');
  eq(rec.device, '기가 인터넷 + TV', '옛 필드 유지');
  eq(rec.wiredRebates.join(','), '100000,20000,0,0,0', '유선리베 1~5 로 옮김');
  ok(Array.isArray(rec.contacts), '컨택 이력 배열');
  eq(rec.contractMonths, 36);
  eq(rec.receivedDate, '');
  var s = settleOf(rec);
  eq(s.margin, 104040, '옛 유선 건도 유선 계산식으로');
  eq(wiredMonthOf(rec), '2026-11', '접수일이 없으면 개통월');
});

check('유선은 실력지표(MRA-00-02) 모수에서 빠진다', function () {
  DB = seedData();
  DB.activations = [{ id: 'w1', type: '유선', date: '2026-12-09', receivedDate: '2026-12-03', wiredRebates: [200000], score: 5, device: '' }];
  var sum = skillSummary('2026-12');
  eq(sum.baseCount, 0, '유선은 모수·실적이 아님');
  eq(sum.wirelessPerfCount, 0, '유선은 무선 실적이 아님');
});

check('유선 개통 화면(render)이 오류 없이 그려지고 무선 정산 칸이 없다', function () {
  DB = seedData();
  App.opsTab = '유선 개통';
  App.opsMonth = monthKey(todayISO());
  App.wiredPeriod = 'month';
  App.wiredSort = 'open';
  App.opsQuery = '';
  var html = renderOps({ tab: '유선 개통' });
  ok(html.indexOf('+ 유선 개통') !== -1, '등록 버튼');
  ok(html.indexOf('총 유선 건수') !== -1, '요약 카드');
  ok(html.indexOf('유선 약갱관리') !== -1, '약갱 탭');
  ok(html.indexOf('인터넷') !== -1, '목록 열');
  ok(html.indexOf('할부원금') === -1, '무선 정산 칸 없음');
  ok(html.indexOf('리베 합계') === -1, '무선 리베 칸 없음');
  ok(html.indexOf('미개통 · 실적 제외') !== -1, '미개통 표시');
});

check('유선 개통 폼(openWiredForm)에 유선 전용 칸만 있다', function () {
  DB = seedData();
  var captured = '';
  var origOpen = openModal;
  openModal = function (html) { captured = html; };
  try { openWiredForm(null); } finally { openModal = origOpen; }
  ok(captured.indexOf('data-form="wired-save"') !== -1, '유선 저장 폼');
  ok(captured.indexOf('wiredRebate1') !== -1 && captured.indexOf('wiredRebate5') !== -1, '유선리베 1~5');
  ok(captured.indexOf('사은품돌려받기') !== -1, '사은품돌려받기');
  ok(captured.indexOf('현금입금') !== -1, '현금입금');
  ok(captured.indexOf('위약금지원') !== -1, '위약금지원');
  ok(captured.indexOf('약정만료일') !== -1, '약정만료일');
  ok(captured.indexOf('동시판매고객') !== -1, '동시판매고객');
  ok(captured.indexOf('wired-internet-list') !== -1, '인터넷 추천목록');
  ok(captured.indexOf('가입유형') === -1, '가입유형(010/MNP/기변) 없음');
  ok(captured.indexOf('출고가') === -1, '출고가 없음');
  ok(captured.indexOf('할부원금') === -1, '할부원금 없음');
  ok(captured.indexOf('무선Point') === -1, 'MRA-00-01 무선Point 없음');
  ok(captured.indexOf('중고폰') === -1, '중고폰 칸 없음');
  ok(captured.indexOf('제휴카드') === -1, '제휴카드 칸 없음');
  ok(captured.indexOf('보험') === -1, '보험 없음');

  // 수정: 저장된 유선 건의 값을 그대로 채웁니다.
  var rec = DB.activations.filter(function (a) { return a.id === 'a3'; })[0];
  captured = '';
  origOpen = openModal;
  openModal = function (html) { captured = html; };
  try { openWiredForm(rec); } finally { openModal = origOpen; }
  ok(captured.indexOf('value="200000"') !== -1, '유선리베1 값');
  ok(captured.indexOf('OTV 에센스') !== -1, 'TV 값');
});

check('유선 약갱관리 화면이 만료 임박 카드와 이력 버튼을 그린다', function () {
  DB = seedData();
  var html = renderOps({ tab: '유선 약갱관리' });
  ok(html.indexOf('약갱 가능 전체') !== -1, '요약 카드');
  ok(html.indexOf('wired-renew-card') !== -1, '고객 카드');
  ok(html.indexOf('이력 쓰기') !== -1, '컨택 이력 버튼');
  ok(html.indexOf('약정만료 고객') !== -1);
});

/* ==========================================================================
   v18 — 예시 자료 없는 첫 시작 · SM-A166N(갤럭시 A16) 삭제
   ========================================================================== */
check('v18 — 처음 여는 기기·브라우저는 고객·개통·상담 0건인 빈 화면으로 시작한다', function () {
  localStorage.removeItem(STORE_KEY);
  loadDB();
  eq(DB.customers.length, 0, '고객');
  eq(DB.activations.length, 0, '개통');
  eq(DB.changes.length, 0, '변경·대납');
  eq(DB.accessories.length, 0, '악세사리');
  eq(DB.cards.length, 0, '제휴·중고폰');
  eq(DB.consultations.length, 0, '상담');
  eq(DB.reservations.length, 0, '예약');
  eq(DB.events.length, 0, '일정');
  eq(DB.storeName, '내 매장', '매장 이름 기본값');
  eq(DB.version, APP_VERSION, '앱 버전');
  ok(DB.unitPrices.length > 0, '단가표는 들어 있어야 합니다');
});

check('v18 — 빈 화면으로 시작해도 정책·단가표(12월 MRA-01 37종)·모델 출고가는 그대로 있다', function () {
  localStorage.removeItem(STORE_KEY);
  loadDB();
  ok(DB.policies.length >= 6, '정책 카드 ' + DB.policies.length);
  var dec = DB.unitPrices.filter(function (r) { return r.month === '2026-12' && r.code === 'MRA-01'; });
  eq(dec.length, 37 * 7, '12월 MRA-01 37개 모델 × 7구간');
  ok(DB.unitPrices.some(function (r) { return r.month === '2026-11' && r.code === 'MRA-03'; }), '11월 단가표 유지');
  eq(unitRowFor(DEC_MONTH, 'MRA-01', '90K', '갤럭시 S26 (SM-S942NK)').p010, 30000, '12월 S26 90K 010 (70,000 − 40,000)');
  eq(deviceListPrice('갤럭시 S26 울트라 (SM-S948NK)'), 1797400, 'S26 울트라 출고가');
  ok(Object.keys(DB.skillCriteria || {}).length >= 0, '실력지표 기준 칸 유지');
});

check('v18 — 빈 화면에서도 대시보드·고객관리·개통고객 화면이 그려진다', function () {
  DB = emptyDB();
  App.route = 'dashboard';
  App.opsTab = '무선 개통'; App.opsStatus = '전체'; App.opsKind = '전체'; App.opsQuery = '';
  App.customerFilter = '전체'; App.customerView = '전체'; App.customerListQuery = ''; App.customerMonth = null;
  App.consultTab = '상담 이력'; App.polMonth = null; App.polCode = null; App.polSegment = null; App.polQuery = '';
  ok(renderDashboard({}).length > 300, '대시보드');
  ok(renderCustomers({}).length > 200, '고객관리');
  ok(renderOps({ tab: '무선 개통' }).length > 200, '개통고객');
  ok(renderConsult({ tab: '상담 이력' }).length > 200, '상담');
});

check('v18 — 이미 쓰던 브라우저의 예시 자료는 한 번만 비우고, 직접 넣은·고쳐 쓴 자료는 남긴다', function () {
  var legacy = seedData();               // v17 저장 자료 (예시 고객 6명 등)
  legacy.demoPurgeVersion = 0;           // 아직 v18 정리 전
  var now = new Date().toISOString();
  legacy.customers.push({ id: 'c_mine', name: '내고객', phone: '010-0000-1111', createdAt: now, updatedAt: now });
  legacy.activations.push({
    id: 'a_mine', customerId: 'c_mine', type: '무선', device: '갤럭시 S26 (SM-S942NK)',
    date: '2026-12-05', status: '개통완료', rebates: [100000], createdAt: now, updatedAt: now
  });
  legacy.customers[0].memo = '고쳐 쓴 메모';                                  // 예시 고객을 직접 고쳐 쓴 경우
  legacy.customers[0].updatedAt = '2026-12-10T01:00:00.000Z';
  var polBefore = legacy.policies.length;
  var unitBefore = legacy.unitPrices.length;
  var mmBefore = legacy.modelMaster.length;

  var m = migrate(legacy);

  eq(m.customers.length, 2, '직접 넣은 고객 + 고쳐 쓴 예시 고객만 남음');
  ok(m.customers.some(function (c) { return c.id === 'c_mine'; }), '직접 넣은 고객 유지');
  ok(m.customers.some(function (c) { return c.id === 'c1'; }), '고쳐 쓴 예시 고객 유지');
  ok(!m.customers.some(function (c) { return c.id === 'c2'; }), '손대지 않은 예시 고객은 삭제');
  eq(m.activations.length, 1, '예시 개통은 지우고 내 개통만 남김');
  eq(m.activations[0].id, 'a_mine');
  eq(m.consultations.length, 0, '예시 상담 0건');
  eq(m.events.length, 0, '예시 일정 0건');
  eq(m.accessories.length, 0, '예시 악세사리 0건');
  eq(m.reservations.length, 0, '예시 예약 0건');
  eq(m.changes.length, 0, '예시 변경·대납 0건');
  eq(m.cards.length, 0, '예시 제휴·중고폰 0건');
  eq(m.storeName, '내 매장', '예시 매장 이름 → 내 매장');
  eq(Number(m.demoPurgeVersion), 1, '한 번만 정리');
  eq(m.policies.length, polBefore, '정책 카드는 그대로');
  eq(m.unitPrices.length, unitBefore, '단가표는 그대로');
  eq(m.modelMaster.length, mmBefore, '모델 마스터는 그대로');

  // 두 번째로 불러도 내 자료는 그대로입니다.
  var again = migrate(JSON.parse(JSON.stringify(m)));
  eq(again.customers.length, 2);
  eq(again.activations.length, 1);
});

check('v18 — SM-A166N(갤럭시 A16) 은 모델 마스터·단가표·단말기 목록에서 완전히 빠진다', function () {
  ok(!MODEL_MASTER.some(function (x) { return modelCodeKey(x.model) === 'SM-A166N'; }), 'MODEL_MASTER 상수');
  ok(!Object.keys(POLICY_UNIT_SEED).some(function (k) { return modelCodeKey(k) === 'SM-A166N'; }), '11월 단가 시드');

  var legacy = seedData();
  legacy.demoPurgeVersion = 1;      // 이미 예시 자료 정리가 끝난 v17 저장 자료
  legacy.retiredModelVersion = 0;
  legacy.modelMaster.push({ model: 'SM-A166N', petname: '갤럭시 A16', listPrice: 0, priceSource: '출고가 미확인', source: 'telnara-2026-12' });
  legacy.unitPrices.push({
    id: 'up-a166', month: '2026-11', code: 'MRA-03', segment: '90K', model: 'SM-A166N', petname: '갤럭시 A16',
    p010: 235000, mnp: 225000, change: 215000, source: 'telnara-2026-11', demo: true
  });
  var m = migrate(legacy);

  ok(!m.modelMaster.some(function (x) { return modelCodeKey(x.model) === 'SM-A166N'; }), '모델 마스터에서 삭제');
  ok(!m.unitPrices.some(function (r) { return modelCodeKey(r.model) === 'SM-A166N'; }), '단가표에서 삭제');
  eq(m.unitPrices.length, legacy.unitPrices.length - 1, 'A166 단가 행만 빠짐');
  eq(Number(m.retiredModelVersion), 1, '한 번만 정리');
  eq(unitRowFor('2026-11', 'MRA-03', '90K', '갤럭시 A16 (SM-A166N)'), null, '11월 단가 조회 안 됨');
  eq(modelMasterEntry('갤럭시 A16'), null, '출고가 조회 안 됨');
  eq(deviceListPrice('SM-A166N'), 0);

  DB = m;
  ok(!deviceCatalog().some(function (d) {
    return modelCodeKey(d.model) === 'SM-A166N' || modelKey(d.petname) === modelKey('갤럭시 A16');
  }), '단말기 선택 목록에 A166 없음');
  var html = renderPolicies({ month: '2026-11', code: 'MRA-03', segment: '90K' });
  ok(html.indexOf('A166') === -1 && html.indexOf('갤럭시 A16') === -1, '정책·단가 화면에도 A16 없음');
});

check('v18 — A166 으로 개통했던 과거 기록은 그대로 남는다', function () {
  var legacy = seedData();
  legacy.demoPurgeVersion = 1;
  legacy.retiredModelVersion = 0;
  legacy.activations.push({
    id: 'a_old_a16', customerId: 'c1', type: '무선', device: '갤럭시 A16 (SM-A166N)', plan: '베이직 30GB',
    date: '2026-11-05', status: '개통완료', rebates: [100000], demo: false
  });
  var m = migrate(legacy);
  var rec = m.activations.filter(function (a) { return a.id === 'a_old_a16'; })[0];
  ok(rec, '과거 개통 기록 유지');
  eq(rec.device, '갤럭시 A16 (SM-A166N)', '적어 둔 단말기 이름은 그대로');
  eq(settleOf(rec).margin, 100000 - 13300, '정산도 그대로 계산');
});

check('v18 — 설정 화면에 예시 데이터 넣기·비우기 버튼이 없다', function () {
  loginAdmin();
  DB = seedData();
  var html = renderData({});
  ok(html.indexOf('seed-demo') === -1, '예시 데이터 넣기 버튼 없음');
  ok(html.indexOf('start-my-store') === -1, '예시 데이터 비우기 버튼 없음');
  ok(html.indexOf('예시 데이터') === -1, '예시 데이터 안내 없음');
  ok(html.indexOf('자료 시작 상태') !== -1, '시작 상태 안내');
  Auth.logout();
});

/* ==========================================================================
   v19 — 고객관리 목록 행 · 빠른 조회 카드에서 바로 삭제 (관리자 전용)
   ========================================================================== */

check('v19 — 관리자 고객관리 목록 행마다 삭제(휴지통) 버튼이 있다', function () {
  loginAdmin();
  DB = seedData();
  App.customerFilter = '전체'; App.customerView = '전체'; App.customerListQuery = ''; App.customerMonth = null;
  var html = renderCustomers({});
  ok(DB.customers.length > 0, '시험 자료에 고객이 있어야 합니다');
  ok(html.indexOf('data-action="customer-delete"') !== -1, '목록에 삭제 버튼이 있어야 합니다');
  DB.customers.forEach(function (c) {
    ok(html.indexOf('data-action="customer-delete" data-id="' + c.id + '"') !== -1, c.name + ' 행 삭제 버튼');
  });
  ok(html.indexOf('title="삭제"') !== -1 && html.indexOf('aria-label="삭제"') !== -1, 'title·aria-label="삭제"');
  // 삭제 버튼은 기존 행 버튼(전체 이력·수정·보관) 옆, row-actions 안에 들어갑니다.
  var rowActions = html.split('class="row-actions"')[1] || '';
  ok(rowActions.indexOf('customer-delete') !== -1, 'row-actions 안에 삭제 버튼');
  ok(rowActions.indexOf('customer-detail') !== -1 && rowActions.indexOf('customer-edit') !== -1 &&
     rowActions.indexOf('customer-archive') !== -1, '기존 세 버튼은 그대로');
  // 상세 화면·빠른 조회 카드에도 그대로 있습니다.
  ok(customerDetailHtml(DB.customers[0]).indexOf('data-action="customer-delete"') !== -1, '상세 화면 삭제 버튼');
  ok(profileCard(DB.customers[0]).indexOf('data-action="customer-delete"') !== -1, '빠른 조회 카드 삭제 버튼');
  Auth.logout();
});

check('v19 — 비관리자에게는 목록·빠른 조회·상세 어디에도 삭제 버튼이 없다', function () {
  loginStaff();
  DB = seedData();
  App.customerFilter = '전체'; App.customerView = '전체'; App.customerListQuery = ''; App.customerMonth = null;
  var html = renderCustomers({});
  ok(html.length > 500, '고객 화면은 그대로 그려져야 합니다');
  eq(isAdmin(), false);
  eq(html.indexOf('customer-delete'), -1, '목록');
  eq(profileCard(DB.customers[0]).indexOf('customer-delete'), -1, '빠른 조회 카드');
  eq(customerDetailHtml(DB.customers[0]).indexOf('customer-delete'), -1, '상세');
  eq(ADMIN_ONLY_ACTIONS['customer-delete'], '고객 삭제', '실행도 관리자 전용으로 막혀 있어야 합니다');
  Auth.logout();
});

check('v19 — 목록 행 삭제 버튼으로 고객과 연결 기록이 함께 지워지고 다른 고객은 그대로', function () {
  loginAdmin();
  DB = seedData();
  var keep = DB.customers[1];
  var keepActs = DB.activations.filter(function (a) { return a.customerId === keep.id; }).length;
  var target = DB.customers[0];
  var id = target.id;
  var now = new Date().toISOString();
  DB.activations.push({ id: 'a_v19', customerId: id, type: '무선', device: '갤럭시 S26 (SM-S942NK)', plan: '베이직 30GB', date: '2026-12-15', status: '개통완료', rebates: [100000], createdAt: now, updatedAt: now });
  DB.changes.push({ id: 'ch_v19', customerId: id, kind: '요금제 변경', title: 'v19 시험', dueDate: '2026-12-20', status: '예정', createdAt: now, updatedAt: now });
  DB.accessories.push({ id: 'ac_v19', customerId: id, item: 'v19 시험 케이스', price: 10000, status: '주문접수', orderDate: '2026-12-15', createdAt: now, updatedAt: now });
  DB.cards.push({ id: 'cd_v19', customerId: id, kind: '제휴카드', title: 'v19 시험', date: '2026-12-15', status: '신청', createdAt: now, updatedAt: now });
  DB.reservations.push({ id: 'r_v19', customerId: id, date: '2026-12-20', time: '15:00', purpose: 'v19 시험', status: '예약', createdAt: now, updatedAt: now });
  DB.consultations.push({ id: 's_v19', customerId: id, date: '2026-12-15', channel: '방문', content: 'v19 시험', createdAt: now, updatedAt: now });
  DB.events.push({ id: 'e_v19', customerId: id, date: '2026-12-20', title: 'v19 시험', kind: '상담', createdAt: now, updatedAt: now });

  var before = DB.customers.length;
  ACTIONS['customer-delete']({ dataset: { id: id } });

  eq(DB.customers.length, before - 1, '고객 수');
  ok(!DB.customers.some(function (c) { return c.id === id; }), '대상 고객이 남으면 안 됩니다');
  ['activations', 'changes', 'accessories', 'cards', 'reservations', 'consultations', 'events'].forEach(function (k) {
    eq(DB[k].filter(function (x) { return x.customerId === id; }).length, 0, k + ' 연결 기록');
  });
  ok(DB.customers.some(function (c) { return c.id === keep.id; }), '다른 고객은 그대로');
  eq(DB.activations.filter(function (a) { return a.customerId === keep.id; }).length, keepActs, '다른 고객 개통은 그대로');
  Auth.logout();
});

/* ==========================================================================
   v20 — 정책·단가 인라인 표에서 펫네임 ↔ 모델명 자동 채움
   ========================================================================== */
var v20Seq = 0;
function v20UnitRow(over) {
  v20Seq += 1;
  var row = {
    id: 'up-v20-' + v20Seq, month: '2026-12', code: 'MRA-01', segment: '90K',
    model: '', petname: '', p010: 111000, mnp: 222000, change: 333000, disabled: false,
    demo: false, createdAt: new Date().toISOString()
  };
  Object.keys(over || {}).forEach(function (k) { row[k] = over[k]; });
  DB.unitPrices.push(row);
  return row;
}
function v20UnitCell(id, field, value) {
  return { dataset: { id: id, field: field }, value: value };
}

check('v20 — 펫네임만 입력하면 모델명이 따라 들어온다', function () {
  loginAdmin();
  DB = seedData();
  App.polMatchHints = {};
  var row = v20UnitRow({ month: '2026-12' });
  CHANGES['pol-unit'](v20UnitCell(row.id, 'petname', '갤럭시 S26 울트라'));
  eq(row.petname, '갤럭시 S26 울트라', '친 글자는 그대로 둔다');
  eq(row.model, 'SM-S948NK', '12월 표에 적힌 표기 그대로 채운다');
  ok(row.updatedAt, '수정 시각을 남긴다');
  eq(row.demo, false, '자동 채움 행은 demo=false');
  eq(row.p010, 111000, '010 단가 그대로');
  eq(row.mnp, 222000, 'MNP 단가 그대로');
  eq(row.change, 333000, '기변 단가 그대로');
  // 11월 표는 11월 표기의 모델명을 씁니다.
  var nov = v20UnitRow({ month: '2026-11' });
  CHANGES['pol-unit'](v20UnitCell(nov.id, 'petname', '갤럭시 Jump 5'));
  eq(nov.model, 'SM-A276K', '11월 표 표기');
  eq(nov.petname, '갤럭시 Jump 5');
  Auth.logout();
});

check('v20 — 모델명만 입력하면 펫네임이 따라 들어온다', function () {
  loginAdmin();
  DB = seedData();
  App.polMatchHints = {};
  var row = v20UnitRow({});
  CHANGES['pol-unit'](v20UnitCell(row.id, 'model', 'SM-S731N'));
  eq(row.model, 'SM-S731N', '친 모델명은 그대로');
  eq(row.petname, '갤럭시 S25 FE', '펫네임 자동 입력');
  var lower = v20UnitRow({});
  CHANGES['pol-unit'](v20UnitCell(lower.id, 'model', 'sm-s931n'));
  eq(lower.model, 'sm-s931n', '소문자로 쳐도 친 글자 그대로');
  eq(lower.petname, '갤럭시 S25', '소문자 모델명도 펫네임이 채워진다');
  // 이미 다른 값이 있던 칸도, 새로 친 글자로 기기가 확정되면 그 기기에 맞춰 줍니다.
  var wrong = v20UnitRow({ model: 'SM-S942N', petname: '갤럭시 S26' });
  CHANGES['pol-unit'](v20UnitCell(wrong.id, 'model', 'SM-S731N'));
  eq(wrong.petname, '갤럭시 S25 FE', '기존 펫네임을 확정된 기기에 맞춘다');
  // 단가표에 없고 모델 마스터에만 있는 기기도, 그 행이 기기 목록을 가리지 않게 합니다.
  var shadow = v20UnitRow({ model: 'AIP18PM', petname: '아이폰 18 프로 맥스' });
  CHANGES['pol-unit'](v20UnitCell(shadow.id, 'petname', '갤럭시 워치8'));
  eq(shadow.petname, '갤럭시 워치8');
  eq(shadow.model, 'SM-L705N', '행 자신이 기기 목록을 가려 엉뚱한 모델명이 남지 않는다');
  // 친 펫네임 표기는 그대로 두고 모델명만 맞춥니다. (12월 표의 iPhone Duo 같은 영어 이름)
  var kept = v20UnitRow({ model: 'SM-S731N', petname: 'iPhone Duo' });
  CHANGES['pol-unit'](v20UnitCell(kept.id, 'petname', 'iPhone Duo'));
  eq(kept.petname, 'iPhone Duo', '친 이름 표기는 그대로');
  eq(kept.model, 'AIPD', '영어 펫네임도 기기를 찾아 모델명을 맞춘다');
  Auth.logout();
});

check('v20 — K 접미사만 다른 모델명(SM-S948N ↔ SM-S948NK)도 같은 기기로 채운다', function () {
  loginAdmin();
  DB = seedData();
  App.polMatchHints = {};
  var row = v20UnitRow({});
  CHANGES['pol-unit'](v20UnitCell(row.id, 'model', 'SM-S948N'));
  eq(row.model, 'SM-S948N', '친 글자 그대로 (K 표기로 바꾸지 않는다)');
  eq(row.petname, '갤럭시 S26 울트라', 'K 붙은 단가표 행의 펫네임');
  var row2 = v20UnitRow({});
  CHANGES['pol-unit'](v20UnitCell(row2.id, 'model', 'SM-S942N'));
  eq(row2.petname, '갤럭시 S26', 'SM-S942N ↔ SM-S942NK');
  Auth.logout();
});

check('v20 — 확정되지 않는 입력은 덮어쓰지 않고 목록에서 고르게 한다', function () {
  loginAdmin();
  DB = seedData();
  App.polMatchHints = {};
  var row = v20UnitRow({ model: 'SM-S731N', petname: '갤럭시 S25 FE' });
  CHANGES['pol-unit'](v20UnitCell(row.id, 'petname', '아이폰 18'));
  eq(row.petname, '아이폰 18', '친 글자는 그대로');
  eq(row.model, 'SM-S731N', '확정되지 않으면 기존 모델명을 지킨다');
  var h = App.polMatchHints[row.id];
  ok(h && h.options && h.options.length === 2, '아이폰 18 프로 · 18 프로 맥스 두 후보');
  App.polMonth = '2026-12'; App.polCode = 'MRA-01'; App.polSegment = '90K'; App.polQuery = '';
  var html = unitTableHtml();
  ok(html.indexOf('여러 기기가 맞습니다') !== -1, '행 안에 짧은 안내가 보여야 합니다');
  ok(html.indexOf('data-action="pol-pick-device"') !== -1, '목록에서 고르는 버튼');
  ok(html.indexOf('아이폰 18 프로 맥스 (AIP18PM)') !== -1, '후보 이름이 보인다');
  var idx = -1;
  h.options.forEach(function (o, i) { if (o.model === 'AIP18PM') idx = i; });
  ok(idx >= 0, '18 프로 맥스 후보');
  ACTIONS['pol-pick-device']({ dataset: { id: row.id, index: String(idx) } });
  eq(row.model, 'AIP18PM', '고른 기기의 모델명');
  eq(row.petname, '아이폰 18 프로 맥스', '고른 기기의 펫네임');
  ok(!App.polMatchHints[row.id], '고르고 나면 안내가 사라진다');
  // 못 찾는 글자는 엉뚱한 기기를 넣지 않고 조용히 둡니다.
  var unknown = v20UnitRow({});
  CHANGES['pol-unit'](v20UnitCell(unknown.id, 'petname', '없는기기'));
  eq(unknown.petname, '없는기기');
  eq(unknown.model, '', '못 찾으면 엉뚱한 모델명을 넣지 않는다');
  ok(!App.polMatchHints[unknown.id], '못 찾으면 안내도 없다');
  Auth.logout();
});

check('v20 — 기존 행의 빈 칸을 한 번만 채우고 두 번째 로드에서는 다시 돌지 않는다', function () {
  loginAdmin();
  var legacy = seedData();
  legacy.unitNameFillVersion = 0;
  var now = new Date().toISOString();
  legacy.unitPrices.push({ id: 'u-v20-a', month: '2026-12', code: 'MRA-01', segment: '90K', model: 'SM-S731N', petname: '', p010: 1000, mnp: 2000, change: 3000, demo: true, createdAt: now });
  legacy.unitPrices.push({ id: 'u-v20-b', month: '2026-12', code: 'MRA-01', segment: '90K', model: '', petname: '갤럭시 Jump 5', p010: 4000, mnp: 5000, change: 6000, demo: false, createdAt: now });
  legacy.unitPrices.push({ id: 'u-v20-c', month: '2026-12', code: 'MRA-01', segment: '90K', model: 'SM-S942N', petname: '내가 붙인 이름', p010: 7000, mnp: 8000, change: 9000, demo: false, createdAt: now });
  legacy.unitPrices.push({ id: 'u-v20-d', month: '2026-12', code: 'MRA-01', segment: '90K', model: 'ZZ-UNKNOWN', petname: '', p010: 11000, mnp: 12000, change: 13000, demo: false, createdAt: now });
  // 아이디가 같은 행(시험 환경의 난수 중복)은 금액 비교에서 뺍니다.
  var idCount = {};
  legacy.unitPrices.forEach(function (r) { idCount[r.id] = (idCount[r.id] || 0) + 1; });
  var before = {};
  legacy.unitPrices.forEach(function (r) { if (idCount[r.id] === 1) before[r.id] = [r.p010, r.mnp, r.change].join('/'); });

  var m = migrate(legacy);
  var a = m.unitPrices.filter(function (r) { return r.id === 'u-v20-a'; })[0];
  var b = m.unitPrices.filter(function (r) { return r.id === 'u-v20-b'; })[0];
  var c = m.unitPrices.filter(function (r) { return r.id === 'u-v20-c'; })[0];
  var d = m.unitPrices.filter(function (r) { return r.id === 'u-v20-d'; })[0];
  ok(a && b && c && d, '시험 행이 남아 있어야 합니다');
  eq(a.petname, '갤럭시 S25 FE', '모델명만 있던 행에 펫네임');
  eq(b.model, 'SM-A276K', '펫네임만 있던 행에 모델명');
  eq(c.petname, '내가 붙인 이름', '둘 다 있으면 건드리지 않는다');
  eq(c.model, 'SM-S942N');
  eq(d.petname, '', '확정되지 않는 행은 건너뛴다');
  eq(m.unitNameFillVersion, 1, '한 번 채웠다고 표시');
  // 금액은 어느 행도 바뀌지 않습니다.
  m.unitPrices.forEach(function (r) {
    var key = before[r.id];
    if (key == null) return;
    eq([r.p010, r.mnp, r.change].join('/'), key, '단가 금액 유지 · ' + r.id);
  });
  // 자동으로 채운 행은 demo=false 로 남아 '기본 정책·단가 비우기'에서도 살아남습니다.
  eq(a.demo, false, '자동 채움 행 demo=false');
  ok(a.updatedAt, '자동 채움 행 수정 시각');
  var kept = m.unitPrices.filter(function (r) { return r.demo === true; }).length;
  ok(m.unitPrices.length - kept >= 2, '자동 채움 행은 예시 자료로 보지 않는다');

  // 두 번째 로드 — 사용자가 다시 비워도 시스템이 또 채우지 않습니다.
  a.petname = '';
  var m2 = migrate(m);
  var a2 = m2.unitPrices.filter(function (r) { return r.id === 'u-v20-a'; })[0];
  eq(a2.petname, '', '두 번째 로드에서는 다시 채우지 않는다');
  eq(m2.unitNameFillVersion, 1, '버전 표시 유지');
  Auth.logout();
});

check('v20 — 붙여넣기·저장에도 자동 채움이 적용된다', function () {
  loginAdmin();
  DB = seedData();
  App.polMatchHints = {};
  App.polMonth = '2026-12'; App.polCode = 'MRA-01'; App.polSegment = '90K'; App.polQuery = '';
  // 여러 줄 붙여넣기: 모델명만 넣어도 펫네임이 채워지고, 첫 칸이 펫네임이어도 모델명이 채워집니다.
  var tsv = 'SM-L705N\t\t1000\t2000\t3000\n아이폰 16e\t\t4000\t5000\t6000';
  var savedFD = globalThis.FormData;
  globalThis.FormData = function () {
    this.get = function (k) { return k === 'tsv' ? tsv : null; };
    this.getAll = function () { return []; };
  };
  try {
    FORMS['pol-tsv']({ dataset: {} });
  } finally {
    globalThis.FormData = savedFD;
  }
  var watch = DB.unitPrices.filter(function (r) { return r.month === '2026-12' && r.code === 'MRA-01' && r.segment === '90K' && r.model === 'SM-L705N'; })[0];
  ok(watch, '붙여넣은 모델명 행');
  eq(watch.petname, '갤럭시 워치8', '모델명만 붙여넣어도 펫네임');
  var ip = DB.unitPrices.filter(function (r) { return r.model === 'AIP16E'; })[0];
  ok(ip, '펫네임으로 붙여넣어도 모델명이 채워진 행');
  eq(ip.petname, '아이폰 16e');
  // + 행 추가 뒤 한쪽만 적고 저장해도 채워집니다.
  DB.unitPrices.push({ id: 'u-v20-save', month: '2026-12', code: 'MRA-01', segment: '90K', model: 'SM-S731N', petname: '', p010: 1, mnp: 2, change: 3, disabled: false, demo: false, createdAt: new Date().toISOString() });
  ACTIONS['pol-save']({ dataset: {} });
  var saved = DB.unitPrices.filter(function (r) { return r.id === 'u-v20-save'; })[0];
  eq(saved.petname, '갤럭시 S25 FE', '저장할 때도 모델명·펫네임 채움');
  eq(saved.p010, 1, '금액 유지');
  Auth.logout();
});

check('v20 — 자동 채운 행이 개통 등록 계산에 그대로 붙는다 (모델명만 · 펫네임만)', function () {
  loginAdmin();
  DB = seedData();
  App.polMatchHints = {};
  App.polMonth = '2026-12';
  // ① 펫네임만 아는 기기 — 펫네임을 쳐서 모델명이 채워진 행
  var byName = v20UnitRow({ p010: 55000, mnp: 65000, change: 75000 });
  CHANGES['pol-unit'](v20UnitCell(byName.id, 'petname', '아이폰 16e'));
  eq(byName.model, 'AIP16E');
  // ② 모델명만 아는 기기 — 모델명을 쳐서 펫네임이 채워진 행
  var byModel = v20UnitRow({ p010: 45000, mnp: 46000, change: 47000 });
  CHANGES['pol-unit'](v20UnitCell(byModel.id, 'model', 'SM-L705N'));
  eq(byModel.petname, '갤럭시 워치8');

  var m1 = unitRowFor('2026-12', 'MRA-01', '90K', 'AIP16E');
  ok(m1 && m1.id === byName.id, '모델명만으로 그 행을 찾는다');
  eq(unitValue(m1, '010'), 55000);
  var m2 = unitRowFor('2026-12', 'MRA-01', '90K', '아이폰 16e');
  ok(m2 && m2.id === byName.id, '펫네임만으로 그 행을 찾는다');
  eq(unitValue(m2, '기변'), 75000);
  var m3 = unitRowFor('2026-12', 'MRA-01', '90K', 'SM-L705N');
  ok(m3 && m3.id === byModel.id, '모델명만 아는 기기');
  eq(unitValue(m3, 'MNP'), 46000);
  var m4 = unitRowFor('2026-12', 'MRA-01', '90K', '갤럭시 워치8');
  ok(m4 && m4.id === byModel.id, '펫네임만 아는 기기');
  var recos = recommendPolicies('2026-12', '90K', '010', 'SM-L705N');
  ok(recos.some(function (r) { return r.row.id === byModel.id && r.amount === 45000; }), '개통 등록 정책 추천에 단가가 잡힌다');
  Auth.logout();
});

/* ==========================================================================
   v21 — 엑셀(.xlsx) 내보내기
   · 표 11개가 시트로 나뉘는지, 값·글자/숫자 구분이 자료와 같은지
   · 라이브러리 없이 만든 zip 구조(서명·엔트리·CRC)가 맞는지
   · 자료가 비어 있어도 파일이 열리는 모양으로 만들어지는지
   ========================================================================== */
function u16le(b, o) { return (b[o] | (b[o + 1] << 8)) & 0xFFFF; }
function u32le(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
/* 표와 다른 방식(비트 단위)으로 계산한 CRC — 두 계산이 같은지 확인할 때 씁니다. */
function crcSlow(bytes) {
  var crc = 0xFFFFFFFF;
  for (var i = 0; i < bytes.length; i += 1) {
    crc = (crc ^ bytes[i]) >>> 0;
    for (var k = 0; k < 8; k += 1) crc = ((crc >>> 1) ^ (0xEDB88320 & (-(crc & 1)))) >>> 0;
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function v21Fixture() {
  DB = blankDB();
  DB.storeName = '관보 통신';
  DB.customers = [
    { id: 'c1', name: '박서준', phone: '01012345678', currentCarrier: 'SKT', prevCarrier: 'KT', joinType: 'MNP',
      family: '윤서연 고객 배우자', status: '정상', tags: ['VIP', '단골'], memo: '오전 연락 선호',
      joinDate: '2020-05-01', birth: '1988-01-02', address: '충북 증평군' },
    { id: 'c2', name: '윤서연', phone: '010-8877-1234', currentCarrier: 'KT', status: '정상', tags: [], memo: '', joinDate: '2026-12-15' }
  ];
  DB.activations = [
    { id: 'a1', type: '무선', customerId: 'c1', device: '갤럭시 S26 (SM-S942N)', plan: '5G 슬림', number: '010-1234-5678',
      date: '2026-12-10', status: '개통완료', model: 'SM-S942N', petname: '갤럭시 S26', joinType: 'MNP', supportType: '공시',
      segment: '90K', listPrice: 1155000, commonSupport: 500000, extraSupport: 100000, customerPay: 555000,
      principal: 555000, usimFee: 0, extraDaenap: 0, rebateSum: 550000, tax: 73150, marginBeforeTax: 476850,
      margin: 476850, seller: '관보', score: 2.5, policyCodes: ['MRA-03'], planKeep: '변경', planBasis: '124',
      planChangeDate: '2027-04-13', planChangePlan: '5G 레귤러', payKind: '송금', payAmount: 30000,
      usedPhoneModel: '아이폰 14', usedPhoneBuy: 300000, usedPhoneSell: 450000, baseScore: 2.5, bonusScore: 0.5,
      deviceKind: '1st', bizType: '휴대폰', addons: ['보험'], insurance: '보험', cardDone: true, cardDoneDate: '2026-12-11' },
    { id: 'a2', type: '유선', customerId: 'c2', wiredCustomerName: '윤서연', number: '010-8877-1234', date: '2026-12-12',
      status: '개통완료', receivedDate: '2026-12-09', installDate: '2026-12-12', accessNo: '123456789',
      internet: '베이직 신규', wifi: 'GWH', family: '패밀리', tv: 'OTV 베이직', stb: '기가지니4',
      contractEnd: '2029-12-12', wiredRebates: [100000, 50000, 30000, 0, 0], score: 7.5,
      giftName: '상품권', giftAmount: 50000, giftBack: 50000, cashIn: 20000, penaltySupport: 0, margin: 138000 }
  ];
  DB.changes = [{ id: 'ch1', kind: '대납', customerId: 'c1', title: '12월 대납', amount: 66000, dueDate: '2026-12-20', status: '대기', memo: '' }];
  DB.accessories = [{ id: 'ac1', customerId: 'c1', item: '케이스', price: 15000, orderDate: '2026-12-14', status: '주문접수', memo: '검정' }];
  DB.cards = [{ id: 'cd1', kind: '중고폰', customerId: 'c2', title: '아이폰 13 매입', model: '아이폰 13', date: '2026-12-13', buyPrice: 250000, settleMethod: '송금', settleAmount: 350000, status: '완료', linkedActivationId: 'a2' }];
  DB.consultations = [{ id: 's1', customerId: 'c1', date: '2026-12-08', channel: '방문', content: '기변 상담', nextAction: '단가 확인' }];
  DB.reservations = [{ id: 'r1', customerId: 'c2', date: '2026-12-16', time: '14:00', purpose: '개통', status: '예약', memo: '' }];
  DB.events = [{ id: 'e1', date: '2026-12-20', time: '10:00', title: '요금제 변경 가능', type: '변경가능', customerId: 'c1', memo: '' }];
  DB.policies = [{ code: 'MRA-03', name: '공시 30', startDate: '2026-12-01', endDate: '2026-12-31', joinTypes: ['010', 'MNP', '기변'], channel: '소매', contract: '24', supportTypes: ['공시'], planLimit: '', confirmCondition: '조건', guide: '안내', order: 1 }];
  DB.unitPrices = [
    { id: 'u1', month: '2026-12', code: 'MRA-03', segment: '90K', model: 'SM-S942N', petname: '갤럭시 S26', p010: 55000, mnp: 65000, change: 75000, disabled: false, memo: '' },
    { id: 'u2', month: '2026-12', code: 'MRA-03', segment: '90K', model: 'SM-S948NK', petname: '갤럭시 S26 울트라', p010: 60000, mnp: 70000, change: 80000, disabled: true, memo: '미운영' }
  ];
  DB.modelMaster = [
    { model: 'SM-S942N', petname: '갤럭시 S26', listPrice: 1155000, priceSource: '삼성전자' },
    { model: 'SM-S948NK', petname: '갤럭시 S26 울트라', listPrice: 1797400, priceSource: '' }
  ];
  return DB;
}

check('v21 — 엑셀은 표 11개를 정해진 순서의 워크시트로 만든다', function () {
  v21Fixture();
  var specs = xlsxTables();
  eq(specs.length, 11, '시트 수');
  eq(specs.map(function (s) { return s.name; }).join(','),
    '고객,개통,변경대납,악세사리,제휴중고폰,상담이력,방문예약,달력일정,정책,정책단가,모델마스터');
  specs.forEach(function (s) {
    ok(s.header.length > 0, s.name + ' 머리글');
    s.rows.forEach(function (r, i) {
      eq(r.length, s.header.length, s.name + ' ' + (i + 2) + '행 열 수');
    });
  });
  eq(specs[0].rows.length, 2, '고객 2명');
  eq(specs[1].rows.length, 2, '개통 2건');
  eq(specs[9].rows.length, 2, '정책단가 2행');
});

check('v21 — 엑셀 값이 화면 자료와 같다 (전화번호 010 그대로 · 금액은 숫자)', function () {
  v21Fixture();
  var t = xlsxTables();
  var cust = t[0];
  var iName = cust.header.indexOf('고객명');
  var iPhone = cust.header.indexOf('전화번호');
  var iPrev = cust.header.indexOf('이전통신사');
  var iCount = cust.header.indexOf('개통횟수');
  var iLast = cust.header.indexOf('최근단말기');
  eq(cust.rows[0][iName], '박서준', '고객명');
  eq(cust.rows[0][iPhone], '010-1234-5678', '전화번호(0 유지)');
  eq(cust.rows[0][iPrev], 'KT', '이전 통신사');
  eq(cust.rows[0][iCount], 1, '개통횟수');
  eq(cust.rows[0][iLast], '갤럭시 S26 (SM-S942N) (2026-12-10)', '최근 단말기');
  eq(cust.rows[1][iLast], '', '유선만 있는 고객은 최근 단말기 빈칸');

  var act = t[1];
  var row = act.rows.filter(function (r) { return r[0] === 'a1'; })[0];
  var row2 = act.rows.filter(function (r) { return r[0] === 'a2'; })[0];
  eq(row[act.header.indexOf('출고가')], 1155000, '출고가');
  eq(typeof row[act.header.indexOf('출고가')], 'number', '출고가는 숫자');
  eq(row[act.header.indexOf('번호')], '010-1234-5678', '개통 번호 텍스트');
  eq(row[act.header.indexOf('점수')], 2.5, '점수');
  eq(row[act.header.indexOf('정책')], 'MRA-03 공시 30', '정책 이름');
  eq(row[act.header.indexOf('유선리베1')], '', '무선 건의 유선리베는 빈칸');
  eq(row2[act.header.indexOf('유선리베1')], 100000, '유선리베1');
  eq(row2[act.header.indexOf('유선리베5')], 0, '유선리베5(0원 그대로)');
  eq(row2[act.header.indexOf('약정기간')], '36개월 (3년)', '유선 약정');

  var unit = t[9];
  var u = unit.rows.filter(function (r) { return r[0] === '2026-12' && r[3] === 'SM-S948NK'; })[0];
  eq(u[unit.header.indexOf('010')], 60000, '정책단가 010');
  eq(u[unit.header.indexOf('미운영')], '미운영', '미운영 표시');
});

check('v21 — 시트 XML: 전화번호는 텍스트 셀, 금액·점수는 숫자 셀 + 서식', function () {
  v21Fixture();
  var specs = xlsxTables();
  var xml = xlsxSheetXml(specs[0]);
  ok(xml.indexOf('<c r="C2" s="0" t="inlineStr"><is><t xml:space="preserve">010-1234-5678</t></is></c>') !== -1, '전화번호 텍스트 셀');
  ok(xml.indexOf('<c r="G2" s="0"><v>1</v></c>') !== -1, '개통횟수 숫자 셀');
  ok(xml.indexOf('state="frozen"') !== -1, '머리글 고정');
  ok(xml.indexOf('<autoFilter ref="A1:O3"/>') !== -1, '자동 필터');
  var act = xlsxSheetXml(specs[1]);
  ok(act.indexOf('s="2"') !== -1, '금액 셀 서식(천 단위)');
  ok(act.indexOf('s="3"') !== -1, '점수 셀 서식(소수)');
  ok(act.indexOf('<sheet name="개통"') === -1, '시트 XML 에 워크북 내용 없음');
  var wb = xlsxParts(specs)[2];
  eq(wb.name, 'xl/workbook.xml');
  ok(wb.data.indexOf('<sheet name="고객" sheetId="1" r:id="rId1"/>') !== -1, '워크북 시트 이름(한글)');
  ok(wb.data.indexOf('<sheet name="모델마스터" sheetId="11" r:id="rId11"/>') !== -1, '워크북 마지막 시트');
});

check('v21 — .xlsx 는 표준 zip(PK) 구조이고 엔트리 수·CRC 가 맞는다', function () {
  v21Fixture();
  var parts = xlsxParts(xlsxTables());
  var bytes = xlsxBytes();
  eq(bytes[0], 0x50, 'P');
  eq(bytes[1], 0x4B, 'K');
  eq(bytes[2], 3, 'zip 버전');
  eq(bytes[3], 4, 'zip 버전');
  var eocd = bytes.length - 22;
  eq(u32le(bytes, eocd), 0x06054B50, 'EOCD 서명');
  eq(u16le(bytes, eocd + 10), parts.length, '엔트리 수');
  eq(parts.length, 16, '엔트리 수 16 (기본 5 + 시트 11)');
  var nameLen = u16le(bytes, 26);
  var dataLen = u32le(bytes, 18);
  var data = bytes.subarray(30 + nameLen, 30 + nameLen + dataLen);
  eq(u32le(bytes, 14), crcSlow(data), '로컬 헤더 CRC');
  var nm = '';
  for (var i = 0; i < nameLen; i += 1) nm += String.fromCharCode(bytes[30 + i]);
  eq(nm, '[Content_Types].xml', '첫 엔트리 이름');
  ok(u32le(bytes, eocd + 12) > 0, '중앙 디렉터리 크기');
});

check('v21 — UTF-8·CRC32 계산이 표준값과 맞는다', function () {
  eq(crc32Of(utf8Bytes('123456789')), 0xCBF43926, 'CRC32 표준값');
  eq(crcSlow(utf8Bytes('123456789')), crc32Of(utf8Bytes('123456789')), '표와 비트 계산 일치');
  eq(utf8Bytes('가').length, 3, '한글 3바이트');
  eq(utf8Bytes('A').length, 1, '영문 1바이트');
  eq(utf8Bytes('😀').length, 4, '이모지 4바이트(서로게이트)');
});

check('v21 — 자료가 하나도 없어도 시트 11개(머리글만) 파일이 만들어진다', function () {
  DB = blankDB();
  var specs = xlsxTables();
  eq(specs.length, 11, '시트 수');
  specs.forEach(function (s) { eq(s.rows.length, 0, s.name + ' 빈 표'); });
  var bytes = xlsxBytes();
  ok(bytes.length > 2000, '빈 자료 파일 크기');
  var xml = xlsxSheetXml(specs[0]);
  ok(xml.indexOf('<row r="1">') !== -1, '머리글 행 있음');
  ok(xml.indexOf('<row r="2">') === -1, '자료 행 없음');
  ok(xml.indexOf('<dimension ref="A1:O1"/>') !== -1, '차원 A1:O1');
});

check('v21 — 메모의 &·<·줄바꿈이 XML에서 깨지지 않는다', function () {
  DB = blankDB();
  DB.customers = [{ id: 'c9', name: 'A&B <고객>', phone: '01000000000', status: '정상', memo: '줄1\n줄2 & "인용"' }];
  var xml = xlsxSheetXml(xlsxTables()[0]);
  ok(xml.indexOf('A&amp;B &lt;고객&gt;') !== -1, '이름 이스케이프');
  ok(xml.indexOf('줄1\n줄2 &amp; &quot;인용&quot;') !== -1, '메모 이스케이프');
  ok(xml.indexOf('A&B <고객>') === -1, '원문 태그가 그대로 남지 않음');
  eq(xlsxTables()[0].rows[0][2], '010-0000-0000', '전화번호 형식');
});

check('v21 — 엑셀을 만들어도 저장된 자료는 하나도 바뀌지 않는다', function () {
  v21Fixture();
  var before = JSON.stringify(DB);
  exportExcel();
  eq(JSON.stringify(DB), before, 'DB 불변');
});

/* 파이썬(zipfile·XML) 검증용 — 실제 파일 바이트를 hex 로 남깁니다. */
var __xlsxProbe = '';
check('v21 — (준비) 파이썬이 열어 볼 엑셀 파일을 만든다', function () {
  v21Fixture();
  var bytes = xlsxBytes();
  var hx = '';
  for (var i = 0; i < bytes.length; i += 1) hx += ('0' + bytes[i].toString(16)).slice(-2);
  __xlsxProbe = JSON.stringify({
    hex: hx,
    sheets: xlsxTables().map(function (s) { return { name: s.name, cols: s.header.length, rows: s.rows.length }; })
  });
  ok(hx.length > 2000, 'hex 길이');
});

/* ==========================================================================
   v22 — 생년월일 검색 · 다회 개통(재개통) 고객 강조 · 가족 고객 선택 + 관계
   ========================================================================== */
check('v22 — 생년월일로 고객을 찾는다 (1982-07-08 · 19820708 · 820708 · 0708)', function () {
  DB = seedData();
  var c1 = customerById('c1');            // 1982-07-08
  ['1982-07-08', '1982.07.08', '1982/07/08', '19820708', '820708', '0708'].forEach(function (q) {
    ok(matchesQuery(c1, q), q + ' 로 찾아야 합니다');
  });
  ok(!matchesQuery(c1, '0108'), '0108 은 이 고객의 생년월일이 아닙니다');
  ok(!matchesQuery(c1, '8207'), '다섯 자리는 생년월일 검색이 아닙니다');
  ok(matchesQuery(c1, '6789'), '번호 뒷자리 검색은 그대로 됩니다');
  ok(matchesQuery(c1, '김민'), '이름 검색은 그대로 됩니다');
});

check('v22 — 생년월일 검색이 빠른 조회·목록 검색 양쪽에서 같은 결과를 준다', function () {
  DB = seedData();
  App.customerFilter = '전체'; App.customerView = '전체'; App.customerMonth = null;
  ['1982-07-08', '820708', '0708'].forEach(function (q) {
    App.customerListQuery = q;
    var ids = filteredCustomers().map(function (c) { return c.id; });
    eq(ids.length, 1, q + ' 목록 결과 수');
    eq(ids[0], 'c1', q + ' 목록 첫 고객');
  });
  App.customerListQuery = '950121';       // 1995-01-21 이서연
  eq(filteredCustomers().map(function (c) { return c.id; }).join(','), 'c2');
  // 이름·번호가 맞은 고객이 생년월일만 걸린 고객보다 앞에 옵니다.
  App.customerListQuery = '1982';
  eq(filteredCustomers().length, 0, '1982 는 생년월일 검색 범위가 아닙니다');
  App.customerListQuery = '';
  ok(filteredCustomers().length >= 6, '검색어가 없으면 전체');
});

check('v22 — 2회 이상 개통 고객을 카드·목록·상세에서 ★ 재개통으로 강조한다', function () {
  DB = seedData();
  var rep = customerById('c4');           // 유선 1 + 무선 1 = 2회
  eq(customerActivationCount('c4'), 2, '최영희 개통 횟수');
  ok(isRepeatCustomer(rep), '2회 이상은 재개통 고객');
  var card = profileCard(rep);
  ok(card.indexOf('profile-card is-repeat-customer') !== -1, '카드 강조 클래스');
  ok(card.indexOf('★ 재개통 · 2회') !== -1, '카드 배지');
  var once = customerById('c1');          // 1회
  ok(!isRepeatCustomer(once), '1회는 재개통 고객이 아님');
  ok(profileCard(once).indexOf('개통 1회') !== -1, '1회는 차분한 배지');
  eq(profileCard(once).indexOf('is-repeat-customer'), -1, '1회 카드에는 강조 없음');
  ok(customerDetailHtml(rep).indexOf('★ 재개통 · 2회') !== -1, '상세 헤더 배지');
  ok(customerDetailHtml(rep).indexOf('profile-summary is-repeat-customer') !== -1, '상세 헤더 강조');
  App.customerFilter = '전체'; App.customerView = '전체'; App.customerMonth = null; App.customerListQuery = '';
  var rows = customerRows();
  ok(rows.indexOf('<tr class="is-repeat-customer">') !== -1, '목록 행 강조');
  ok(rows.indexOf('★ 재개통 · 2회') !== -1, '목록 행 배지');
  ok(rows.indexOf('개통 1회') !== -1, '1회 고객은 차분한 배지');
  // 개통이 하나도 없으면 0회
  var zero = { id: 'c_zero', name: '개통없음', phone: '010-0000-1111', status: '정상', tags: [] };
  DB.customers.push(zero);
  ok(actCountBadgeHtml(zero).indexOf('개통 0회') !== -1, '0회 배지');
});

check('v22 — 가족 고객 자동완성은 본인을 빼고 이름·번호·생년월일·개통횟수를 보여 준다', function () {
  DB = seedData();
  var html = familySuggestOptionsHtml('이서', 'c1');
  ok(html.indexOf('data-id="c2"') !== -1, '이서연이 나와야 합니다');
  eq(html.indexOf('data-id="c1"'), -1, '수정 중인 본인은 빠집니다');
  ok(html.indexOf('010-8877-1234') !== -1, '연락처 표시');
  ok(html.indexOf('1995.01.21') !== -1, '생년월일 표시');
  ok(html.indexOf('2회') !== -1, '개통 횟수 표시');
  ok(html.indexOf('family-option repeat') !== -1, '재개통 고객은 목록에서도 강조');
  ok(familySuggestOptionsHtml('8877', 'c1').indexOf('data-id="c2"') !== -1, '번호로도 찾기');
  ok(familySuggestOptionsHtml('950121', 'c1').indexOf('data-id="c2"') !== -1, '생년월일로도 찾기');
  ok(familySuggestOptionsHtml('없는사람', 'c1').indexOf('맞는 기존 고객이 없습니다') !== -1, '없을 때 안내');
  // 입력이 비면 전체 목록(개통 많은 순) — 목록 항목은 누를 수 있는 버튼입니다.
  var all = familySuggestOptionsHtml('', 'c1');
  ok(all.indexOf('data-action="family-pick"') !== -1, '누르면 선택되는 버튼');
  ok(all.indexOf('data-id="c1"') === -1, '본인 제외');
});

check('v22 — 가족 고객을 고르고 관계를 정하면 연결 값과 기존 c.family 가 함께 저장된다', function () {
  DB = seedData();
  var vals = familySaveValues({ familyName: '김민수', familyRelation: '부모', familyCustomerId: 'c1' });
  eq(vals.familyCustomerId, 'c1', '연결된 고객 ID');
  eq(vals.familyName, '김민수', '가족 이름');
  eq(vals.familyRelation, '부모', '관계');
  eq(vals.family, '김민수 (부모)', '기존 한 칸 문자열');
  // 관계를 비우면 이름만 남습니다.
  eq(familySaveValues({ familyName: '김민수', familyRelation: '', familyCustomerId: 'c1' }).family, '김민수');
  // 이름을 직접 적고 연결하지 않으면 그대로 저장됩니다.
  var plain = familySaveValues({ familyName: '미등록 가족', familyRelation: '자녀', familyCustomerId: '' });
  eq(plain.familyCustomerId, '');
  eq(plain.family, '미등록 가족 (자녀)');
  // 고객 등록 함수도 같은 값으로 저장합니다.
  var rec = createCustomerRecord({ name: '최하늘', phone: '010-1212-3434', familyName: '김민수', familyRelation: '부모', familyCustomerId: 'c1' });
  eq(rec.familyCustomerId, 'c1');
  eq(rec.familyRelation, '부모');
  eq(rec.familyName, '김민수');
  eq(rec.family, '김민수 (부모)');
  ok(customerById(rec.id), '고객이 저장되었습니다');
  // 연결하지 않은 가족은 이름만
  var rec2 = createCustomerRecord({ name: '홍길동', phone: '010-9999-0000', familyName: '미등록 가족' });
  eq(rec2.familyCustomerId, '');
  eq(rec2.family, '미등록 가족');
});

check('v22 — 가족 관계 선택칸에 부모·자녀·배우자 등이 있고, 예전에 적은 관계도 보인다', function () {
  DB = seedData();
  var opts = familyRelationOptionsHtml('');
  ['선택 안 함', '부모', '자녀', '배우자', '형제·자매', '친인척', '기타'].forEach(function (label) {
    ok(opts.indexOf('>' + label + '</option>') !== -1, label + ' 선택지');
  });
  ok(familyRelationOptionsHtml('자녀').indexOf('<option value="자녀" selected>자녀</option>') !== -1, '저장된 관계 선택');
  ok(familyRelationOptionsHtml('사돈').indexOf('<option value="사돈" selected>사돈</option>') !== -1, '예전 직접 입력 관계 유지');
});

check('v22 — 예전 c.family 문자열만 있는 고객도 수정 창에 그대로 보이고, 고치지 않으면 그대로 남는다', function () {
  DB = seedData();
  var c1 = customerById('c1');            // family: '이서연 고객 배우자' 만 있음
  var values = customerFamilyValues(c1);
  eq(values.name, '이서연 고객 배우자', '예전 글자 그대로');
  eq(values.customerId, '', '연결된 고객 없음');
  eq(values.relation, '');
  var html = customerFormHtml('c1');
  ok(html.indexOf('value="이서연 고객 배우자"') !== -1, '수정 창에 값 표시');
  ok(html.indexOf('data-family-pick') !== -1 || html.indexOf('data-family-picker') !== -1, '가족 선택 칸');
  ok(html.indexOf('data-family-suggest') !== -1, '자동완성 목록 자리');
  var vals = familySaveValues({ familyName: values.name, familyRelation: '', familyCustomerId: '' });
  eq(vals.family, '이서연 고객 배우자', '손대지 않으면 그대로');
  // 신규 등록 창에도 빈 가족 선택 칸 + 관계 칸이 있습니다.
  var blank = customerFormHtml(null, '새고객');
  ok(blank.indexOf('name="familyName"') !== -1 && blank.indexOf('name="familyRelation"') !== -1, '신규 등록 칸');
});

check('v22 — 상세 화면에서 연결된 가족 고객의 상세로 바로 이동할 수 있다', function () {
  DB = seedData();
  var c1 = customerById('c1');
  c1.familyCustomerId = 'c2';
  c1.familyRelation = '배우자';
  c1.familyName = '이서연';
  c1.family = '이서연 (배우자)';
  var html = customerDetailHtml(c1);
  ok(html.indexOf('data-action="customer-detail" data-id="c2"') !== -1, '가족 고객 상세 버튼');
  ok(html.indexOf('이서연 (배우자)') !== -1, '관계까지 표시');
  ok(html.indexOf('기존 고객 연결됨') !== -1, '연결 표시');
  // 연결된 고객이 지워졌으면 예전 글자만 남고 오류가 없습니다.
  c1.familyCustomerId = 'c_없음';
  var gone = customerDetailHtml(c1);
  ok(gone.indexOf('c_없음') === -1, '없는 고객 ID 를 그대로 노출하지 않음');
  ok(gone.indexOf('이서연 (배우자)') !== -1, '글자는 유지');
});

check('v22 — 개통 창 안 신규 고객 등록에도 가족 고객 선택 + 관계 칸이 있다', function () {
  DB = seedData();
  var html = withModalHost(function () { openActivationForm(null, '무선'); });
  ok(html.indexOf('newCustomerFamilyName') !== -1, '가족 고객 입력칸');
  ok(html.indexOf('newCustomerFamilyId') !== -1, '연결 값');
  ok(html.indexOf('newCustomerFamilyRelation') !== -1, '관계 선택칸');
  ok(html.indexOf('data-family-suggest') !== -1, '자동완성 목록');
  ok(html.indexOf('newCustomerFamily"') === -1, '예전 한 칸짜리 입력은 사라짐');
});

/* ==========================================================================
   v23 — 12월 전체 정책·수수료 · 장기기변 확인 팝업 · 단가표 메뉴
   ========================================================================== */
check('v23 — 2026-12 정책 카드·단가 행이 들어오고 11월 단가는 그대로다', function () {
  var legacy = seedData();
  var nov = novSnapshot(legacy);
  legacy.decPolicySeedVersion = 0;
  var m = migrate(legacy);
  eq(novSnapshot(m), nov, '2026-11 단가 그대로');
  ['MRA-02', 'MRA-02-01', 'MRA-03', 'MRA-04', 'MRA-05', 'MBA-02-01', 'MBA-02-02', 'MBA-05', 'MBA-06'].forEach(function (code) {
    ok(m.policies.some(function (p) { return p.code === code; }), code + ' 정책 카드');
  });
  var has = function (code) {
    return m.unitPrices.some(function (r) { return r.month === DEC_MONTH && r.code === code; });
  };
  ['MRA-01', 'MRA-02', 'MRA-02-01', 'MRA-03', 'MRA-04', 'MRA-05', 'MBA-06'].forEach(function (code) {
    ok(has(code), code + ' 2026-12 단가 행');
  });
  // MBA-02-01·02 · MBA-05 는 기기와 무관한 금액이라 단가 행 대신 정책표 금액으로 계산합니다.
  ok(!has('MBA-05'), 'MBA-05 는 기기별 단가 행이 없음');
  eq(Number(m.decPolicySeedVersion), 1, '한 번만 채움');
  var again = migrate(JSON.parse(JSON.stringify(m)));
  eq(again.unitPrices.length, m.unitPrices.length, '두 번째 불러도 행이 늘지 않음');
});

check('v23 — MRA-02 · MBA-06 은 용량별 금액을 따로 잡는다 (256G/512G)', function () {
  DB = seedData();
  var r256 = unitRowFor(DEC_MONTH, 'MRA-02', '90K', '갤럭시 Z Fold8 Ultra', '256G');
  var r512 = unitRowFor(DEC_MONTH, 'MRA-02', '90K', '갤럭시 Z Fold8 Ultra', '512G');
  eq(r256.mnp, 60000, 'Fold8 Ultra 256G MNP (60,000)');
  eq(r512.mnp, 150000, 'Fold8 Ultra 512G MNP (150,000)');
  var b256 = unitRowFor(DEC_MONTH, 'MBA-06', '110K', 'SM-F971NK', '256G');
  eq(b256.mnp, 50000, 'Fold8 MBA-06 50,000');
  var b512 = unitRowFor(DEC_MONTH, 'MBA-06', '110K', 'SM-F971NK', '512G');
  eq(b512.mnp, 50000, 'Fold8 MBA-06 512G 도 50,000');
  var ultra = unitRowFor(DEC_MONTH, 'MBA-06', '110K', 'SM-F976NK', '256G');
  eq(ultra.change, 100000, 'Fold8 Ultra MBA-06 100,000');
});

check('v23 — 정책별 수수료와 총 수수료가 12월 정책표와 같다 (아이폰 18 프로 맥스 120K)', function () {
  DB = seedData();
  var gongsi = decPolicyItems({ month: DEC_MONTH, model: 'AIP18PM', segment: '120K', join: '기변', support: '공시지원금' });
  eq(gongsi.items.map(function (i) { return i.code + ':' + i.amount; }).join(','),
    'MRA-01:70000,MRA-03:30000,MRA-04:50000', '공시지원금 정책별 금액');
  eq(gongsi.total, 150000, '공시 총 수수료');
  var seonyak = decPolicyItems({ month: DEC_MONTH, model: 'AIP18PM', segment: '120K', join: '기변', support: '선택약정', longTerm: true });
  eq(seonyak.items.map(function (i) { return i.code + ':' + i.amount; }).join(','),
    'MRA-01:70000,MRA-02-01:50000,MRA-03:30000,MRA-04:50000,MRA-05:100000', '선택약정 + 장기기변 정책별 금액');
  eq(seonyak.total, 300000, '선택약정 + 장기기변 총 수수료');
});

check('v23 — 장기기변(730일 초과)을 켜야 MRA-05 가 붙는다 (선택약정 기변만)', function () {
  DB = seedData();
  var base = { month: DEC_MONTH, model: 'AIP18PM', segment: '120K', join: '기변', support: '선택약정' };
  var off = decPolicyItems(base);
  ok(!off.items.some(function (i) { return i.code === 'MRA-05'; }), '장기기변이 아니면 MRA-05 없음');
  ok(off.blocked.some(function (b) { return b.code === 'MRA-05'; }), '미적용 사유에 MRA-05');
  var on = decPolicyItems(Object.assign({}, base, { longTerm: true }));
  ok(on.items.some(function (i) { return i.code === 'MRA-05' && i.amount === 100000; }), '장기기변이면 MRA-05 100,000');
  var gongsi = decPolicyItems(Object.assign({}, base, { support: '공시지원금', longTerm: true }));
  ok(!gongsi.items.some(function (i) { return i.code === 'MRA-05'; }), '공시지원금에는 MRA-05 없음');
  var newJoin = decPolicyItems(Object.assign({}, base, { join: '010', longTerm: true }));
  ok(!newJoin.items.some(function (i) { return i.code === 'MRA-05'; }), '010 에는 MRA-05 없음');
});

check('v23 — 결합·중고/SIM 단독 조건이 MBA 정책을 가른다', function () {
  DB = seedData();
  var noBundle = decPolicyItems({ month: DEC_MONTH, model: 'SM-A376NK', segment: '61K', join: '010', support: '공시지원금' });
  ok(!noBundle.items.some(function (i) { return i.code === 'MBA-05'; }), '결합 없으면 MBA-05 없음');
  var bundle = decPolicyItems({ month: DEC_MONTH, model: 'SM-A376NK', segment: '61K', join: '010', support: '공시지원금', bundle: true });
  ok(bundle.items.some(function (i) { return i.code === 'MBA-05' && i.amount === 100000; }), '010+결합 37K 이상 100,000');
  var used = decPolicyItems({ month: DEC_MONTH, segment: '37K', join: '010', support: '선택약정', usedSim: true, bundle: true });
  eq(used.items.map(function (i) { return i.code + ':' + i.amount; }).join(','), 'MBA-02-01:180000,MBA-02-02:150000', '중고/SIM + 결합');
  var noContract = decPolicyItems({ month: DEC_MONTH, segment: '90K', join: 'MNP', support: '선택약정', usedSim: true, contract: '무약정' });
  eq(noContract.total, 30000, '무약정은 건당 30,000원');
  var deviceWithUsed = decPolicyItems({ month: DEC_MONTH, model: 'SM-S942NK', segment: '90K', join: '010', support: '공시지원금', usedSim: true });
  eq(deviceWithUsed.total, 0, '중고/SIM 건에는 단말 정책이 붙지 않음');
});

check('v23 — 37K 미만 요금제는 MRA-01 이 30,000−차감, 다른 정책은 0', function () {
  DB = seedData();
  var out = decPolicyItems({ month: DEC_MONTH, model: 'SM-S942NK', segment: 'below37K', join: '010', support: '공시지원금' });
  eq(out.total, -10000, '010 은 30,000 − 40,000');
  eq(out.items[0].code, 'MRA-01');
  var chg = decPolicyItems({ month: DEC_MONTH, model: 'SM-S942NK', segment: 'below37K', join: '기변', support: '공시지원금' });
  eq(chg.total, 0, '기변은 30,000 − 30,000');
});

check('v23 — 무선 Point 는 2026-12 표 (산리오 키즈폰은 12/1~12/10 만)', function () {
  DB = seedData();
  var p1 = decWirelessPoints({ month: DEC_MONTH, model: 'AT-M130K', segment: '37K', join: '010', date: '2026-12-05' });
  eq(p1.total, 2.0, '시나모롤 키즈폰 010 기본 0.5 + 1.5');
  var p2 = decWirelessPoints({ month: DEC_MONTH, model: 'SM-A185NK-KP', segment: '37K', join: '010', date: '2026-12-05' });
  eq(p2.total, 1.0, '산리오 키즈폰 12/5 → 0.5 + 0.5');
  var p3 = decWirelessPoints({ month: DEC_MONTH, model: 'SM-A185NK-KP', segment: '37K', join: '010', date: '2026-12-18' });
  eq(p3.total, 0.5, '산리오 키즈폰 12/18 → 가점 기간 밖');
  var p4 = decWirelessPoints({ month: DEC_MONTH, model: 'AIPA', segment: '90K', join: 'MNP', date: '2026-12-05' });
  eq(p4.total, 3.2, '아이폰 에어 90K MNP 기본 1.2 + 기종 가점 2.0 (MNP +1 은 제외)');
});

check('v23 — 선택약정 + 기변을 고르면 장기기변 확인 팝업이 뜨고, 예를 고르면 반영된다', function () {
  DB = seedData();
  // 작은 가짜 DOM — ask-pop 만 흉내 냅니다.
  var created = [];
  var prevBody = document.body;
  var prevCreate = document.createElement;
  var prevGet = document.getElementById;
  function El(tag) {
    return {
      tagName: tag, id: '', className: '', innerHTML: '', parentNode: null, children: [], handlers: {},
      setAttribute: function () {}, getAttribute: function () { return null; },
      appendChild: function (c) { this.children.push(c); c.parentNode = this; return c; },
      removeChild: function (c) { this.children = this.children.filter(function (x) { return x !== c; }); },
      addEventListener: function (t, fn) { (this.handlers[t] = this.handlers[t] || []).push(fn); },
      querySelector: function () { return { focus: function () {} }; },
      closest: function () { return null; }, focus: function () {}
    };
  }
  var body = El('body');
  document.body = body;
  document.createElement = El;
  document.getElementById = function (id) {
    if (id === 'modal') return null;
    var hit = null;
    body.children.forEach(function (c) { if (c.id === id) hit = c; });
    return hit;
  };
  try {
    var picked = [];
    askPop({
      title: '장기기변(730일 초과) 고객인가요?',
      body: '<p>확인</p>',
      onYes: function () { picked.push('yes'); },
      onNo: function () { picked.push('no'); }
    });
    var pop = body.children[0];
    ok(pop && pop.id === 'ask-pop', '팝업이 떠야 합니다');
    ok(pop.innerHTML.indexOf('장기기변') !== -1, '팝업 제목');
    ok(pop.innerHTML.indexOf('data-ask="yes"') !== -1 && pop.innerHTML.indexOf('data-ask="no"') !== -1, '예/아니오 버튼');
    var yesBtn = { closest: function () { return { getAttribute: function () { return 'yes'; } }; } };
    pop.handlers.click[0]({ target: yesBtn });
    eq(picked.join(','), 'yes', '예를 누르면 onYes');
    ok(document.getElementById('ask-pop') === null, '고르면 팝업이 닫힘');
    // '아니오'
    askPop({ title: 't', onNo: function () { picked.push('no'); } });
    var pop2 = body.children[0];
    pop2.handlers.click[0]({ target: { closest: function () { return { getAttribute: function () { return 'no'; } }; } } });
    eq(picked.join(','), 'yes,no', '아니오를 누르면 onNo');
  } finally {
    document.body = prevBody;
    document.createElement = prevCreate;
    document.getElementById = prevGet;
  }
});

check('v23 — 개통 창에 용량·결합·중고SIM·장기기변 칸과 확인 팝업 버튼이 있다', function () {
  DB = seedData();
  var html = withModalHost(function () { openActivationForm(null, '무선'); });
  ['capacity', 'bundle', 'usedSim', 'longTermChange'].forEach(function (n) {
    ok(html.indexOf('name="' + n + '"') !== -1, n + ' 칸');
  });
  ok(html.indexOf('data-action="act-ask-longterm"') !== -1, '장기기변 확인 팝업 버튼');
  ok(html.indexOf('act-longterm-hint') !== -1, '직전 개통 안내');
});

check('v23 — 개통 저장 값에 용량·결합·중고SIM·장기기변이 남는다', function () {
  DB = seedData();
  var fd = fakeFD({
    customerId: 'c1', device: '갤럭시 Z Fold8 Ultra (SM-F976NK)', model: 'SM-F976NK', petname: '갤럭시 Z Fold8 Ultra',
    plan: '초이스110', segment: '110K', joinType: '기변', supportType: '선택약정', date: '2026-12-18',
    capacity: '512G', bundle: '1', usedSim: '1', longTermChange: '1', status: '개통완료'
  });
  var payload = activationPayloadOf(fd, '무선');
  eq(payload.capacity, '512G', '용량');
  eq(payload.bundle, true, '결합');
  eq(payload.usedSim, true, '중고/SIM');
  eq(payload.longTermChange, true, '장기기변');
});

check('v23 — 직전 개통일로 180일 이내 기변·730일 초과를 계산한다', function () {
  DB = seedData();
  var now = new Date().toISOString();
  var who = 'c_prev_test';
  DB.activations.push({ id: 'a_prev', customerId: who, type: '무선', device: '갤럭시 S25', date: '2026-07-01', status: '개통완료', createdAt: now, updatedAt: now });
  eq(prevActivationDays(who, '', '2026-12-18'), 170, '7/1 → 12/18 = 170일');
  DB.activations.push({ id: 'a_old', customerId: who, type: '무선', device: '갤럭시 S20', date: '2023-01-10', status: '개통완료', createdAt: now, updatedAt: now });
  eq(prevActivationDays(who, '', '2026-12-18'), 170, '가장 최근 개통을 봅니다');
  eq(prevActivationDays(who, 'a_prev', '2026-12-18'), 1438, '고치는 건은 빼고 봅니다');
  eq(prevActivationDays('c_없음', '', '2026-12-18'), null, '기록이 없으면 null');
});

check('v23 — 단가표 메뉴(pricebook)가 조건을 넣으면 정책별 금액·총액·Point 를 그린다', function () {
  DB = seedData();
  App.pb = null;
  var st = pbState();
  var empty = renderPricebook({});
  ok(empty.indexOf('단가표') !== -1, '화면 제목');
  ok(empty.indexOf('data-pb="device"') !== -1 && empty.indexOf('data-pb="segment"') !== -1, '기기·구간 입력');
  ok(pbResultHtml().indexOf('기기를 골라 주세요') !== -1, '기기 전 안내');
  st.device = '아이폰 18 프로 맥스 (AIP18PM)';
  st.model = 'AIP18PM'; st.petname = '아이폰 18 프로 맥스';
  st.segment = '120K'; st.join = '기변'; st.support = '선택약정'; st.longTerm = true;
  var html = pbResultHtml();
  ok(html.indexOf('총 수수료') !== -1, '총 수수료');
  ok(html.indexOf('300000') !== -1, '총 300,000원: ' + html.slice(0, 300));
  ['MRA-01', 'MRA-02-01', 'MRA-03', 'MRA-04', 'MRA-05'].forEach(function (code) {
    ok(html.indexOf(code) !== -1, code + ' 줄');
  });
  ok(html.indexOf('무선 Point') !== -1, '무선 Point 표시');
  eq(decWirelessPoints({ month: DEC_MONTH, model: 'AIP18PM', segment: '120K', join: '기변', date: todayISO() }).total, 3,
    '아이폰 18 프로 맥스 120K 기변 기본 2.0 + 모델 가점 1.0');
  ok(html.indexOf('적용되지 않은 정책') !== -1, '미적용 사유');
  App.pb = null;
});

check('v23 — v22 자료는 v23 으로 올리기 전에 한 벌 남겨 둔다 (되돌리기 대비)', function () {
  localStorage.removeItem(PRE_UPGRADE_BACKUP_KEY);
  var legacy = seedData();
  legacy.version = 22;
  delete legacy.decPolicySeedVersion;
  localStorage.setItem(STORE_KEY, JSON.stringify(legacy));
  loadDB();
  var saved = preUpgradeBackupText();
  ok(saved.length > 100, 'v22 원본이 남아야 합니다');
  eq(JSON.parse(saved).version, 22, '남긴 자료는 v22');
  ok(DB.version === APP_VERSION, '지금 자료는 v23');
  eq(DB.customers.length, JSON.parse(saved).customers.length, '고객은 그대로');
  eq(DB.activations.length, JSON.parse(saved).activations.length, '개통은 그대로');
  localStorage.removeItem(PRE_UPGRADE_BACKUP_KEY);
});
