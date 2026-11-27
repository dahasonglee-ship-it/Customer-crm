'use strict';
/* ==========================================================================
   내 매장 CRM · core.js
   데이터 모델, 저장소(localStorage), 공통 유틸, 시드 데이터, 공용 UI 헬퍼
   ========================================================================== */

const APP_VERSION = 1;
const STORE_KEY = 'gwanbo-store-crm-v1';

const ALERT_TIMES = ['10:00', '14:00', '17:00', '19:50'];
const CARRIERS = ['SKT', 'KT', 'LG U+', '알뜰폰'];
const CUSTOMER_STATUSES = ['정상', '이탈', '보관'];
const CHANGE_KINDS = ['요금제 변경', '해지', '대납', 'A/S'];
const ACC_STATUSES = ['주문접수', '도착완료', '전달완료'];
const CHANNELS = ['방문', '전화', '문자', '카카오톡'];
const TAG_SUGGESTIONS = ['VIP', '신규', '장기고객', '어르신', '자녀', '법인', '기계변경 잦음', '요금제 상담', '해지방어', '제휴카드', '중고폰', '보호자 연락'];

const ACTIONS = {};
const FORMS = {};
const CHANGES = {};
const VIEWS = {};

const App = {
  route: 'dashboard',
  params: {},
  lastSaved: null,
  calMonth: null,
  calDate: null,
  opsTab: null,
  consultTab: null,
  quickQuery: ''
};

let DB = null;

/* ------------------------------- 기본 유틸 ------------------------------- */
function pad2(n) { return String(n).padStart(2, '0'); }

function isoOf(d) {
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
function todayISO() { return isoOf(new Date()); }
function parseISO(iso) {
  const p = String(iso || '').split('-');
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2] || 1));
}
function addDays(iso, n) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return isoOf(d);
}
function fmtDate(iso) {
  if (!iso) return '—';
  const p = String(iso).slice(0, 10).split('-');
  if (p.length < 3) return iso;
  return p[0] + '.' + p[1] + '.' + p[2];
}
function fmtShort(iso) {
  if (!iso) return '—';
  const p = String(iso).slice(0, 10).split('-');
  return Number(p[1]) + '.' + p[2];
}
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
function fmtDow(iso) { return DOW[parseISO(iso).getDay()]; }
function fmtDateDow(iso) { return fmtShort(iso) + ' (' + fmtDow(iso) + ')'; }
function monthKey(iso) { return String(iso || '').slice(0, 7); }
function monthLabel(key) {
  const p = String(key || '').split('-');
  if (p.length < 2) return key;
  return p[0] + '년 ' + Number(p[1]) + '월';
}
function shiftMonth(key, delta) {
  const p = key.split('-');
  const d = new Date(Number(p[0]), Number(p[1]) - 1 + delta, 1);
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1);
}
function daysUntil(iso) {
  if (!iso) return NaN;
  const a = parseISO(todayISO());
  const b = parseISO(iso);
  return Math.round((b - a) / 86400000);
}
function ddayInfo(iso) {
  const n = daysUntil(iso);
  if (isNaN(n)) return { text: '—', tone: 'muted' };
  if (n < 0) return { text: 'D+' + (-n), tone: 'danger' };
  if (n === 0) return { text: 'D-day', tone: 'warn' };
  if (n <= 2) return { text: 'D-' + n, tone: 'warn' };
  return { text: 'D-' + n, tone: 'muted' };
}
function won(n) {
  const v = Math.round(Number(n) || 0);
  return v.toLocaleString('ko-KR') + '원';
}
function digits(v) { return String(v == null ? '' : v).replace(/\D/g, ''); }
function formatPhone(v) {
  const d = digits(v);
  if (d.length === 11) return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
  if (d.length === 10) {
    if (d.slice(0, 2) === '02') return '02-' + d.slice(2, 6) + '-' + d.slice(6);
    return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
  }
  if (d.length === 9 && d.slice(0, 2) === '02') return '02-' + d.slice(2, 5) + '-' + d.slice(5);
  return v == null ? '' : String(v);
}
function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
function nl2br(v) { return esc(v).replace(/\n/g, '<br>'); }
function splitTags(v) {
  return String(v || '')
    .split(/[,，、\n]/)
    .map(function (s) { return s.trim().replace(/^#/, ''); })
    .filter(Boolean)
    .filter(function (s, i, arr) { return arr.indexOf(s) === i; })
    .slice(0, 8);
}
function uid(prefix) {
  return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
}
function nowHHMM() {
  const d = new Date();
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}
function byDateDesc(field) {
  return function (a, b) {
    const av = String(a[field] || '');
    const bv = String(b[field] || '');
    if (av === bv) return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    return bv.localeCompare(av);
  };
}
function byDateAsc(field) {
  return function (a, b) { return String(a[field] || '').localeCompare(String(b[field] || '')); };
}
function pickTone(status) {
  const map = {
    '정상': 'ok', '이탈': 'danger', '보관': 'muted',
    '대기': 'warn', '완료': 'ok',
    '주문접수': 'info', '도착완료': 'warn', '전달완료': 'ok',
    '미완료': 'warn', '예약': 'info', '취소': 'muted',
    '진행중': 'warn', '개통완료': 'ok'
  };
  return map[status] || 'muted';
}
function statusBadge(status) {
  return '<span class="badge ' + pickTone(status) + '">' + esc(status) + '</span>';
}
function ddayBadge(iso, done) {
  if (done) return '<span class="badge ok">완료</span>';
  const info = ddayInfo(iso);
  return '<span class="badge ' + info.tone + ' dday">' + info.text + '</span>';
}
function avatarOf(name) {
  const s = String(name || '?').trim();
  return esc(s.slice(0, 1) || '?');
}
function emptyState(emoji, title, desc, btnHtml) {
  return '<div class="empty-state"><div class="es-ico">' + emoji + '</div><strong>' + esc(title) + '</strong><p>' + esc(desc || '') + '</p>' + (btnHtml || '') + '</div>';
}
function dueClass(iso, status) {
  if (status === '완료') return 'done';
  const n = daysUntil(iso);
  if (n < 0) return 'over';
  if (n <= 2) return 'soon';
  return '';
}
function dueLabel(iso, status) {
  if (!iso) return '';
  if (status === '완료') return '완료';
  return ddayInfo(iso).text;
}

/* ------------------------------ 저장소 관리 ------------------------------ */
function blankDB() {
  return {
    version: APP_VERSION,
    storeName: '내 매장',
    demoMode: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    customers: [],
    activations: [],
    changes: [],
    accessories: [],
    cards: [],
    reservations: [],
    consultations: [],
    events: [],
    alertState: {},
    alertSettings: { enabled: true, times: ALERT_TIMES.slice() }
  };
}

function migrate(raw) {
  const out = Object.assign(blankDB(), raw || {});
  ['customers', 'activations', 'changes', 'accessories', 'cards', 'reservations', 'consultations', 'events'].forEach(function (k) {
    if (!Array.isArray(out[k])) out[k] = [];
  });
  if (!out.alertState || typeof out.alertState !== 'object' || Array.isArray(out.alertState)) out.alertState = {};
  const settings = out.alertSettings && typeof out.alertSettings === 'object' ? out.alertSettings : {};
  out.alertSettings = {
    enabled: settings.enabled !== false,
    times: Array.isArray(settings.times) && settings.times.length ? settings.times : ALERT_TIMES.slice()
  };
  out.storeName = String(out.storeName || '내 매장');
  out.demoMode = out.demoMode === true;
  out.version = APP_VERSION;
  return out;
}

function loadDB() {
  let loaded = null;
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) loaded = JSON.parse(raw);
  } catch (e) {
    console.warn('저장된 데이터를 읽지 못했습니다.', e);
  }
  if (loaded && Array.isArray(loaded.customers)) {
    DB = migrate(loaded);
    App.lastSaved = DB.updatedAt ? new Date(DB.updatedAt) : null;
  } else {
    DB = seedData();
    persist(true);
  }
}

function pruneAlertState() {
  const keys = Object.keys(DB.alertState || {}).sort();
  const keep = keys.slice(-7);
  const next = {};
  keep.forEach(function (k) { next[k] = DB.alertState[k]; });
  DB.alertState = next;
}

function persist(silent) {
  DB.updatedAt = new Date().toISOString();
  pruneAlertState();
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(DB));
    App.lastSaved = new Date();
    updateSaveIndicator();
    if (typeof scheduleSheetBackup === 'function') scheduleSheetBackup();
    if (!silent) toast('저장되었습니다', 'ok');
  } catch (e) {
    console.error(e);
    toast('저장 공간이 부족합니다. 백업 후 오래된 사진·파일을 정리해 주세요.', 'error');
  }
}

function updateSaveIndicator() {
  if (typeof document === 'undefined') return;
  const el = document.getElementById('save-indicator');
  if (!el) return;
  if (!App.lastSaved) { el.textContent = '자동 저장 켜짐'; }
  else {
    const d = App.lastSaved;
    el.textContent = '자동 저장 · ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  if (typeof updateSheetIndicator === 'function') updateSheetIndicator();
}

/* -------------------------------- 시드 데이터 -------------------------------- */
function seedData() {
  const t = todayISO();
  const d = function (n) { return addDays(t, n); };
  const now = new Date().toISOString();

  const customers = [
    {
      id: 'c1', name: '김민수', phone: '010-2345-6789', carrier: 'SKT', status: '정상',
      tags: ['VIP', '기계변경 잦음'],
      memo: '삼성 제품을 선호하시고, 기기 변경 때 사은품(케이스·필름)을 꼭 챙겨달라고 하세요.\n전화 상담을 편하게 여기시고, 급한 건은 문자보다 전화가 빠릅니다.',
      joinDate: '2019-03-12', birth: '1982-07-08', address: '서울 마포구',
      deviceName: '갤럭시 S24 울트라', deviceDate: d(-25),
      createdAt: now, updatedAt: now, demo: true
    },
    {
      id: 'c2', name: '이서연', phone: '010-8877-1234', carrier: 'KT', status: '정상',
      tags: ['신규', '요금제 상담'],
      memo: '가족 결합 할인을 알아보는 중이에요. 문자 안내를 선호하고, 연락은 저녁 7시 이후가 좋습니다.',
      joinDate: d(-12), birth: '1995-01-21', address: '서울 서대문구',
      deviceName: '아이폰 16', deviceDate: d(-10),
      createdAt: now, updatedAt: now, demo: true
    },
    {
      id: 'c3', name: '박준호', phone: '010-5555-4321', carrier: 'LG U+', status: '이탈',
      tags: ['장기고객', '해지방어'],
      memo: '위약금에 민감합니다. 해지 상담 전 반드시 본인 확인 후 위약금을 다시 계산해 안내해 주세요.',
      joinDate: '2015-08-03', birth: '1979-11-02', address: '서울 은평구',
      deviceName: '갤럭시 Z 플립5', deviceDate: '2024-06-21',
      createdAt: now, updatedAt: now, demo: true
    },
    {
      id: 'c4', name: '최영희', phone: '010-2233-9876', carrier: 'SKT', status: '정상',
      tags: ['어르신', '보호자 연락'],
      memo: '요금제는 낮은 상품을 선호하세요. 중요한 안내는 보호자(딸)에게 함께 전달드립니다.',
      joinDate: '2021-11-19', birth: '1954-04-17', address: '서울 강서구',
      deviceName: '갤럭시 A54', deviceDate: d(-40),
      createdAt: now, updatedAt: now, demo: true
    },
    {
      id: 'c5', name: '정다은', phone: '010-3690-1470', carrier: 'KT', status: '보관',
      tags: ['자녀', '중고폰'],
      memo: '중고폰은 상태가 좋은 것만 구매하세요. 예산은 30만원 이하로 생각하고 있습니다.',
      joinDate: '2023-05-30', birth: '2001-09-14', address: '서울 용산구',
      deviceName: '아이폰 13 미니', deviceDate: '2023-05-30',
      createdAt: now, updatedAt: now, demo: true
    },
    {
      id: 'c6', name: '한지훈', phone: '010-7777-8888', carrier: 'LG U+', status: '정상',
      tags: ['법인', '제휴카드'],
      memo: '법인 명의라 세금계산서가 필요합니다. 담당자와는 단체 채팅방으로 소통합니다.',
      joinDate: '2022-01-10', birth: '1988-12-05', address: '서울 영등포구',
      deviceName: '갤럭시 S23', deviceDate: d(-70),
      createdAt: now, updatedAt: now, demo: true
    }
  ];

  const activations = [
    { id: 'a1', customerId: 'c1', type: '무선', device: '갤럭시 S24 울트라', plan: '5G 시그니처', number: '010-2345-6789', date: d(-25), status: '개통완료', memo: '기기변경 · 케이스 사은품 약속', demo: true },
    { id: 'a2', customerId: 'c2', type: '무선', device: '아이폰 16', plan: '5G 슬림', number: '010-8877-1234', date: d(-10), status: '개통완료', memo: '신규 개통 · 가족결합 상담 예정', demo: true },
    { id: 'a3', customerId: 'c6', type: '유선', device: '기가 인터넷 + TV', plan: '프리미엄', number: '02-777-8888', date: d(-8), status: '개통완료', memo: '법인 명의 · 세금계산서 발행', demo: true },
    { id: 'a4', customerId: 'c4', type: '유선', device: '인터넷 베이직', plan: '베이직', number: '02-223-9876', date: d(-15), status: '개통완료', memo: '보호자 동의 후 개통', demo: true },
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
    { id: 'cd2', customerId: 'c5', kind: '중고폰', title: '아이폰 13 미니 매입 견적', date: d(-5), status: '미완료', memo: '액정 상태 확인 후 견적', createdAt: now, demo: true },
    { id: 'cd3', customerId: 'c2', kind: '제휴카드', title: 'KT KB카드 발급', date: d(-20), status: '완료', memo: '', createdAt: now, demo: true },
    { id: 'cd4', customerId: 'c3', kind: '중고폰', title: '갤럭시 Z 플립5 매입', date: d(-30), status: '완료', memo: '', createdAt: now, demo: true }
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
    version: APP_VERSION,
    storeName: '예시 매장',
    demoMode: true,
    createdAt: now,
    updatedAt: now,
    customers: customers,
    activations: activations,
    changes: changes,
    accessories: accessories,
    cards: cards,
    reservations: reservations,
    consultations: consultations,
    events: events,
    alertState: {},
    alertSettings: { enabled: true, times: ALERT_TIMES.slice() }
  };
}

/* -------------------------------- 조회/집계 -------------------------------- */
function customerById(id) {
  if (!id) return null;
  return DB.customers.find(function (c) { return c.id === id; }) || null;
}
function customerName(id) {
  const c = customerById(id);
  return c ? c.name : '고객 미지정';
}
function activeCustomers() {
  return DB.customers.filter(function (c) { return c.status !== '이탈'; });
}
function customerOptions(selectedId, opts) {
  opts = opts || {};
  const list = DB.customers.slice().sort(function (a, b) {
    if (a.status !== b.status) return a.status === '정상' ? -1 : 1;
    return a.name.localeCompare(b.name, 'ko');
  });
  let html = '<option value="">' + esc(opts.placeholder || '고객을 선택하세요') + '</option>';
  list.forEach(function (c) {
    const label = c.name + ' · ' + formatPhone(c.phone) + (c.status !== '정상' ? ' (' + c.status + ')' : '');
    html += '<option value="' + esc(c.id) + '"' + (c.id === selectedId ? ' selected' : '') + '>' + esc(label) + '</option>';
  });
  return html;
}

function lastActivation(customerId) {
  const list = DB.activations.filter(function (a) { return a.customerId === customerId; });
  list.sort(byDateDesc('date'));
  return list[0] || null;
}

function customerSnapshot(c) {
  const acts = DB.activations.filter(function (a) { return a.customerId === c.id; }).sort(byDateDesc('date'));
  const last = acts[0] || null;
  const lastDevice = last
    ? { device: last.device, date: last.date, type: last.type, plan: last.plan }
    : (c.deviceName ? { device: c.deviceName, date: c.deviceDate, type: '무선', plan: '' } : null);

  const debts = DB.changes.filter(function (x) {
    return x.customerId === c.id && x.kind === '대납' && x.status === '대기';
  }).sort(byDateAsc('dueDate'));

  const changeItems = DB.changes.filter(function (x) {
    return x.customerId === c.id && x.status === '대기' && x.kind !== '대납';
  }).sort(byDateAsc('dueDate'));

  const accessories = DB.accessories.filter(function (x) {
    return x.customerId === c.id && x.status !== '전달완료';
  }).sort(byDateDesc('orderDate'));

  const reservations = DB.reservations.filter(function (x) {
    return x.customerId === c.id && x.status === '예약' && x.date >= todayISO();
  }).sort(function (a, b) {
    return (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''));
  });

  const cards = DB.cards.filter(function (x) { return x.customerId === c.id && x.status === '미완료'; });

  const consults = DB.consultations.filter(function (x) { return x.customerId === c.id; }).sort(byDateDesc('date'));

  return {
    activations: acts,
    lastDevice: lastDevice,
    debts: debts,
    changes: changeItems,
    accessories: accessories,
    reservations: reservations,
    cards: cards,
    consults: consults,
    pendingCount: debts.length + changeItems.length + accessories.length + reservations.length + cards.length
  };
}

function opsCounts() {
  const accOrdered = DB.accessories.filter(function (x) { return x.status === '주문접수'; }).length;
  const accArrived = DB.accessories.filter(function (x) { return x.status === '도착완료'; }).length;
  const changePlan = DB.changes.filter(function (x) { return x.kind === '요금제 변경' && x.status === '대기'; }).length;
  const changeCancel = DB.changes.filter(function (x) { return x.kind === '해지' && x.status === '대기'; }).length;
  const debtList = DB.changes.filter(function (x) { return x.kind === '대납' && x.status === '대기'; });
  const debtWait = debtList.length;
  const debtOverdue = debtList.filter(function (x) { return x.dueDate && x.dueDate < todayISO(); }).length;
  const cardPending = DB.cards.filter(function (x) { return x.kind === '제휴카드' && x.status === '미완료'; }).length;
  const usedPending = DB.cards.filter(function (x) { return x.kind === '중고폰' && x.status === '미완료'; }).length;
  const total = accOrdered + accArrived + changePlan + changeCancel + debtWait + cardPending + usedPending;
  return {
    accOrdered: accOrdered, accArrived: accArrived,
    changePlan: changePlan, changeCancel: changeCancel,
    debtWait: debtWait, debtOverdue: debtOverdue,
    cardPending: cardPending, usedPending: usedPending,
    total: total
  };
}

function pendingWorkTotal() { return opsCounts().total; }

function monthlyStats(key) {
  const inMonth = function (iso) { return iso && monthKey(iso) === key; };
  const newCustomers = DB.customers.filter(function (c) {
    const d = c.joinDate || (c.createdAt || '').slice(0, 10);
    return inMonth(d);
  }).length;
  const wireless = DB.activations.filter(function (a) { return a.type === '무선' && inMonth(a.date); }).length;
  const wired = DB.activations.filter(function (a) { return a.type === '유선' && inMonth(a.date); }).length;
  const consults = DB.consultations.filter(function (s) { return inMonth(s.date); }).length;
  return { newCustomers: newCustomers, wireless: wireless, wired: wired, consults: consults };
}

function dayItems(iso) {
  const items = [];
  DB.events.filter(function (e) { return e.date === iso; }).forEach(function (e) {
    items.push({
      kind: 'event', id: e.id, time: e.time || '', title: e.title,
      customerId: e.customerId, memo: e.memo, type: e.type
    });
  });
  DB.reservations.filter(function (r) { return r.date === iso && r.status !== '취소'; }).forEach(function (r) {
    items.push({
      kind: 'res', id: r.id, time: r.time || '', title: r.purpose,
      customerId: r.customerId, memo: r.memo, status: r.status
    });
  });
  DB.changes.filter(function (c) { return c.kind === '대납' && c.status === '대기' && c.dueDate === iso; }).forEach(function (c) {
    items.push({
      kind: 'debt', id: c.id, time: '', title: '대납 ' + customerName(c.customerId),
      customerId: c.customerId, amount: c.amount, memo: c.title
    });
  });
  items.sort(function (a, b) {
    const at = a.time || '99:99';
    const bt = b.time || '99:99';
    if (at !== bt) return at.localeCompare(bt);
    return a.kind.localeCompare(b.kind);
  });
  return items;
}

/* -------------------------------- 알림 -------------------------------- */
const ALERT_PLANS = [
  { time: '10:00', label: '오늘 일정·예약 확인', kind: 'schedule' },
  { time: '14:00', label: '대납·변경 대기 확인', kind: 'debt' },
  { time: '17:00', label: '악세사리 도착·전달 확인', kind: 'acc' },
  { time: '19:50', label: '마감 점검', kind: 'close' }
];

function alertTimes() {
  const list = DB && DB.alertSettings && Array.isArray(DB.alertSettings.times) ? DB.alertSettings.times : ALERT_TIMES;
  return list.slice().sort();
}
function todayAlertRecord() {
  const t = todayISO();
  if (!DB.alertState[t]) DB.alertState[t] = { dismissed: [] };
  if (!Array.isArray(DB.alertState[t].dismissed)) DB.alertState[t].dismissed = [];
  return DB.alertState[t];
}
function activeAlertSlots(now) {
  const hhmm = now ? (pad2(now.getHours()) + ':' + pad2(now.getMinutes())) : nowHHMM();
  return alertTimes().filter(function (t) { return t <= hhmm; });
}
function undismissedAlertSlots(now) {
  const rec = todayAlertRecord();
  return activeAlertSlots(now).filter(function (t) { return rec.dismissed.indexOf(t) === -1; });
}
function alertBadgeCount() {
  if (!DB.alertSettings || DB.alertSettings.enabled === false) return 0;
  return undismissedAlertSlots().length;
}

function alertItemsFor(kind) {
  const t = todayISO();
  const items = [];
  if (kind === 'schedule') {
    const res = DB.reservations.filter(function (r) { return r.date === t && r.status === '예약'; });
    if (res.length) {
      items.push({ label: '오늘 방문 예약', count: res.length, route: 'consult', params: { tab: '방문 예약' }, detail: res.slice(0, 3).map(function (r) { return (r.time ? r.time + ' ' : '') + customerName(r.customerId); }).join(' · ') });
    }
    const ev = DB.events.filter(function (e) { return e.date === t; });
    if (ev.length) {
      items.push({ label: '오늘 일정', count: ev.length, route: 'calendar', params: {}, detail: ev.slice(0, 3).map(function (e) { return (e.time ? e.time + ' ' : '') + e.title; }).join(' · ') });
    }
  } else if (kind === 'debt') {
    const overdue = DB.changes.filter(function (c) { return c.kind === '대납' && c.status === '대기' && c.dueDate && c.dueDate < t; });
    if (overdue.length) {
      items.push({ label: '기한 초과 대납', count: overdue.length, route: 'ops', params: { tab: '변경·해지·대납', status: '기한 초과' }, detail: overdue.slice(0, 3).map(function (c) { return customerName(c.customerId); }).join(' · '), tone: 'danger' });
    }
    const debts = DB.changes.filter(function (c) { return c.kind === '대납' && c.status === '대기' && (!c.dueDate || c.dueDate >= t); });
    if (debts.length) {
      items.push({ label: '대납 대기', count: debts.length, route: 'ops', params: { tab: '변경·해지·대납', status: '대기' }, detail: debts.slice(0, 3).map(function (c) { return customerName(c.customerId); }).join(' · ') });
    }
    const chg = DB.changes.filter(function (c) { return (c.kind === '요금제 변경' || c.kind === '해지') && c.status === '대기'; });
    if (chg.length) {
      items.push({ label: '요금제 변경·해지 대기', count: chg.length, route: 'ops', params: { tab: '변경·해지·대납', status: '대기' }, detail: chg.slice(0, 3).map(function (c) { return customerName(c.customerId); }).join(' · ') });
    }
  } else if (kind === 'acc') {
    const arrived = DB.accessories.filter(function (a) { return a.status === '도착완료'; });
    if (arrived.length) {
      items.push({ label: '도착 완료 · 전달 안내', count: arrived.length, route: 'ops', params: { tab: '악세사리', status: '도착완료' }, detail: arrived.slice(0, 3).map(function (a) { return customerName(a.customerId) + ' ' + a.item; }).join(' · '), tone: 'warn' });
    }
    const ordered = DB.accessories.filter(function (a) { return a.status === '주문접수'; });
    if (ordered.length) {
      items.push({ label: '주문접수 · 입고 확인', count: ordered.length, route: 'ops', params: { tab: '악세사리', status: '주문접수' }, detail: ordered.slice(0, 3).map(function (a) { return customerName(a.customerId) + ' ' + a.item; }).join(' · ') });
    }
  } else if (kind === 'close') {
    const cards = DB.cards.filter(function (c) { return c.kind === '제휴카드' && c.status === '미완료'; });
    if (cards.length) {
      items.push({ label: '제휴카드 미완료', count: cards.length, route: 'ops', params: { tab: '제휴카드·중고폰', status: '미완료' }, detail: cards.slice(0, 3).map(function (c) { return customerName(c.customerId); }).join(' · ') });
    }
    const used = DB.cards.filter(function (c) { return c.kind === '중고폰' && c.status === '미완료'; });
    if (used.length) {
      items.push({ label: '중고폰 미완료', count: used.length, route: 'ops', params: { tab: '제휴카드·중고폰', status: '미완료' }, detail: used.slice(0, 3).map(function (c) { return customerName(c.customerId); }).join(' · ') });
    }
    const accLeft = DB.accessories.filter(function (a) { return a.status !== '전달완료'; });
    if (accLeft.length) {
      items.push({ label: '악세사리 마감 전 확인', count: accLeft.length, route: 'ops', params: { tab: '악세사리' }, detail: '전달 완료되지 않은 건이 있습니다.' });
    }
  }
  return items;
}
function alertSlotInfo(time) {
  const plan = ALERT_PLANS.find(function (p) { return p.time === time; }) || { time: time, label: '오늘 알림', kind: 'schedule' };
  const items = alertItemsFor(plan.kind);
  const count = items.reduce(function (sum, it) { return sum + it.count; }, 0);
  return { time: time, label: plan.label, kind: plan.kind, items: items, count: count };
}
function alertSlotCount(time) { return alertSlotInfo(time).count; }

/* -------------------------------- 모달/토스트 -------------------------------- */
function openModal(html, opts) {
  opts = opts || {};
  const dlg = document.getElementById('modal');
  if (!dlg) return;
  dlg.className = 'modal' + (opts.wide ? ' wide' : '');
  dlg.innerHTML = '<div class="modal-card">' + html + '</div>';
  if (!dlg.open) dlg.showModal();
  const target = dlg.querySelector('input:not([type="hidden"]):not([type="checkbox"]):not([type="file"]), select, textarea');
  if (target && opts.focus !== false) {
    setTimeout(function () {
      try { target.focus({ preventScroll: true }); } catch (e) { try { target.focus(); } catch (e2) {} }
    }, 30);
  }
}
function closeModal() {
  const dlg = document.getElementById('modal');
  if (dlg && dlg.open) dlg.close();
}
function toast(msg, tone) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = 'toast' + (tone ? ' ' + tone : '');
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(function () {
    el.style.transition = 'opacity .2s';
    el.style.opacity = '0';
    setTimeout(function () { el.remove(); }, 220);
  }, 2600);
}
function confirmDo(message) { return window.confirm(message); }

/* -------------------------------- 내보내기 -------------------------------- */
function csvCell(v) {
  const s = String(v == null ? '' : v);
  return '"' + s.replace(/"/g, '""') + '"';
}
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(function () {
    URL.revokeObjectURL(url);
    a.remove();
  }, 400);
}
function exportJSON() {
  const data = JSON.stringify(DB, null, 2);
  downloadBlob(new Blob([data], { type: 'application/json;charset=utf-8' }), 'CRM백업_' + todayISO() + '.json');
}
function exportCustomersCSV() {
  const headers = ['이름', '연락처', '통신사', '상태', '성향태그', '성향·주의사항', '최근 개통 단말기', '가입일', '최근 상담일', '진행 중 업무'];
  const rows = DB.customers.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'ko'); }).map(function (c) {
    const snap = customerSnapshot(c);
    return [
      c.name, formatPhone(c.phone), c.carrier, c.status, (c.tags || []).join(' '), c.memo || '',
      snap.lastDevice ? snap.lastDevice.device + ' (' + fmtDate(snap.lastDevice.date) + ')' : '',
      c.joinDate || '', snap.consults[0] ? fmtDate(snap.consults[0].date) : '', snap.pendingCount + '건'
    ];
  });
  const lines = [headers].concat(rows).map(function (row) { return row.map(csvCell).join(','); });
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  downloadBlob(blob, '고객목록_' + todayISO() + '.csv');
}

/* -------------------------------- 공용 폼 조각 -------------------------------- */
function field(label, name, value, opts) {
  opts = opts || {};
  const type = opts.type || 'text';
  const required = opts.required ? ' required' : '';
  const ph = opts.placeholder ? ' placeholder="' + esc(opts.placeholder) + '"' : '';
  const extra = opts.extra || '';
  return '<label class="field"><span>' + esc(label) + (opts.required ? ' <em>*</em>' : '') + '</span>' +
    '<input type="' + type + '" name="' + esc(name) + '" value="' + esc(value == null ? '' : value) + '"' + ph + required + extra + '>' +
    (opts.hint ? '<span class="hint">' + esc(opts.hint) + '</span>' : '') + '</label>';
}
function selectField(label, name, value, options, opts) {
  opts = opts || {};
  let html = '<label class="field"><span>' + esc(label) + (opts.required ? ' <em>*</em>' : '') + '</span><select name="' + esc(name) + '"' + (opts.required ? ' required' : '') + '>';
  options.forEach(function (o) {
    const v = typeof o === 'string' ? o : o.value;
    const l = typeof o === 'string' ? o : o.label;
    html += '<option value="' + esc(v) + '"' + (String(v) === String(value == null ? '' : value) ? ' selected' : '') + '>' + esc(l) + '</option>';
  });
  return html + '</select></label>';
}
function textareaField(label, name, value, opts) {
  opts = opts || {};
  return '<label class="field' + (opts.full ? ' full' : '') + '"><span>' + esc(label) + '</span><textarea name="' + esc(name) + '" rows="' + (opts.rows || 3) + '" placeholder="' + esc(opts.placeholder || '') + '">' + esc(value || '') + '</textarea></label>';
}

/* 브라우저 전역 노출 (다른 스크립트/테스트에서 접근) */
window.ACTIONS = ACTIONS;
window.FORMS = FORMS;
window.CHANGES = CHANGES;
window.VIEWS = VIEWS;
window.App = App;
