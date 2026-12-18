'use strict';
/* ==========================================================================
   내 매장 CRM · core.js
   데이터 모델, 저장소(localStorage), 공통 유틸, 시드 데이터, 공용 UI 헬퍼
   ========================================================================== */

const APP_VERSION = 23;
const STORE_KEY = 'gwanbo-store-crm-v1';

const ALERT_TIMES = ['10:00', '14:00', '17:00', '19:50'];
const CARRIERS = ['SKT', 'KT', 'LG U+', '알뜰폰'];
const CUSTOMER_STATUSES = ['정상', '이탈', '보관'];
const CHANGE_KINDS = ['요금제 변경', '해지', '대납', 'A/S'];
const ACC_STATUSES = ['주문접수', '도착완료', '전달완료'];
const CHANNELS = ['방문', '전화', '문자', '카카오톡'];
const TAG_SUGGESTIONS = ['VIP', '신규', '단골', '장기고객', '어르신', '자녀', '법인', '기계변경 잦음', '요금제 상담', '해지방어', '제휴카드', '중고폰', '보호자 연락'];

const ACTIONS = {};
const FORMS = {};
const CHANGES = {};
const VIEWS = {};
const LIVES = {};

const App = {
  route: 'dashboard',
  params: {},
  lastSaved: null,
  calMonth: null,
  calDate: null,
  opsTab: null,
  consultTab: null,
  quickQuery: '',
  polMonth: null,
  polCode: null,
  polSegment: null,
  polQuery: '',
  /* 단가표 인라인 입력에서 "여러 기기가 맞습니다" 안내를 띄울 행 (화면에만 쓰고 저장하지 않습니다) */
  polMatchHints: {}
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
    '진행중': 'warn', '개통완료': 'ok',
    '제휴카드': 'violet', '중고폰': 'info'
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

/* ------------------------------ 정산 · 단가 ------------------------------ */
const PAY_SEGMENTS = [
  { key: '120K', label: '120K 이상', min: 120000 },
  { key: '110K', label: '110K 이상', min: 110000 },
  { key: '90K', label: '90K 이상', min: 90000 },
  { key: '69K', label: '69K 이상', min: 69000 },
  { key: '61K', label: '61K 이상', min: 61000 },
  { key: '55K', label: '55K 이상', min: 55000 },
  { key: '37K', label: '37K 이상', min: 37000 }
];
const SEGMENT_KEYS = PAY_SEGMENTS.map(function (s) { return s.key; });
const JOIN_TYPES = ['010', 'MNP', '기변'];
const POLICY_SLOTS = 8;
const TAX_RATE_DEFAULT = 0.133;
const POLICY_CHANNELS = ['소매', '온라인'];
const PLAN_KEEP_OPTIONS = ['유지', '변경'];
const PLAN_BASE_DAYS = [124, 184];
const PAY_KINDS = ['없음', '대납', '송금'];
const DEVICE_KINDS = ['단말', '2nd']; // 단말 개통 / 2nd Device
/* 지원금 유형 — 정책의 지원금유형(단말할인 = 공시지원금, 요금할인 = 선택약정)과 이어집니다. */
const SUPPORT_TYPES = ['공시지원금', '선택약정'];
const SUPPORT_TYPE_LABEL = { '공시지원금': '공시지원금', '선택약정': '선택약정(요금할인)' };
const SUPPORT_TYPE_POLICY = { '공시지원금': '단말할인', '선택약정': '요금할인' };
/* 요금제 변경 기준일 — 공시지원금 184일 · 선택약정 124일 (사용자가 바꿀 수 있음) */
const PLAN_BASIS_BY_SUPPORT = { '공시지원금': 184, '선택약정': 124 };
/* 개통 등록에서 기본으로 자동 적용하는 정책 (앞에 있는 것부터) */
const AUTO_POLICY_CODES = ['MRA-03', 'MRA-01', 'MRA-00-01'];
/* v23 — 2026-12 정책표의 무선 수수료 정책 (금액이 있는 것만 자동으로 들어갑니다) */
const DEC_AUTO_POLICY_CODES = ['MRA-01', 'MRA-02', 'MRA-02-01', 'MRA-03', 'MRA-04', 'MRA-05', 'MBA-06', 'MBA-05', 'MBA-02-01', 'MBA-02-02'];
function autoPolicyCodesFor(month) {
  const m = String(month || '');
  return /^\d{4}-\d{2}$/.test(m) && m >= '2026-12' ? DEC_AUTO_POLICY_CODES : AUTO_POLICY_CODES;
}
const POLICY_CONTRACTS = ['12', '24', '12/24', '무약정'];
const POLICY_SUPPORTS = ['단말할인', '요금할인', '단말할인+요금할인'];

function segmentLabel(key) {
  return SEGMENT_KEYS.indexOf(key) === -1 ? '—' : key + ' 이상';
}
function segmentMin(key) {
  const seg = PAY_SEGMENTS.find(function (s) { return s.key === key; });
  return seg ? seg.min : 0;
}
/* 요금제 이름에서 월정액을 읽어 7구간 중 하나를 고릅니다. (예: '초이스 110' → 110K 이상) */
/*
 * 요금제 이름 → 구간. telnara-SC 의 구간표(2026-11 기준)를 먼저 보고,
 * 표에 없는 이름은 이름 안의 숫자로 추정합니다.
 *   · 위 표의 '37K 이하/대상 외' 요금제는 단가표 구간(37K)을 쓰되,
 *     MRA 포인트에서는 0P 로 계산하도록 planOutOfTarget() 으로 알려 줍니다.
 */
const PLAN_SEGMENT_MAP = [
  ['초이스 더블', '120K'],
  ['초이스 110', '110K'],
  ['베이직 100', '90K'],
  ['초이스 90', '90K'],
  ['베이직 80', '69K'],
  ['베이직 110GB', '69K'],
  ['베이직 90GB', '61K'],
  ['베이직 70GB', '61K'],
  ['베이직 50GB', '61K'],
  ['베이직 30GB', '61K'],
  ['베이직 21GB', '55K'],
  ['베이직 14GB', '55K'],
  ['베이직 10GB', '37K'],
  ['베이직 7GB', '37K'],
  ['베이직 4GB', '37K'],
  ['베이직 1.4GB', '37K'],
  ['베이직 600MB', '37K'],
  ['음성 18.7', '37K'],
  ['음성 12.1', '37K'],
  ['키즈 38', '61K'],
  ['키즈 28', '37K'],
  ['키즈 24', '37K'],
  ['키즈 20', '37K'],
  ['키즈 13', '37K'],
  ['웰컴 5', '69K'],
  ['웰컴 3', '55K'],
  ['웰컴 1', '37K']
];
const PLAN_OUT_OF_TARGET = ['베이직 1.4GB', '베이직 600MB', '음성 18.7', '음성 12.1', '키즈 24', '키즈 20', '키즈 13'];
/*
 * KT 요금제 마스터 (요금제명 · 월정액 · 구간)
 *   · 2026-07-01 KT 통합요금제 개편 이후 판매 중인 초이스·베이직 라인업과
 *     telnara-SC 요금제 표(2026-11 확인: 키즈·음성·웰컴)를 합쳤습니다.
 *   · 초이스 90/110/130 은 OTT·디바이스 등 '혜택 택1' 상품이라 keywords 로 함께 찾습니다.
 *   · keywords 는 검색용 낱말일 뿐, 요금제명은 name 그대로 저장됩니다.
 *   · 구간(segment)은 telnara 단가표·MRA 포인트 기준(5단계)입니다.
 */
const KT_PLANS = [
  { name: '초이스130', price: 130000, segment: '120K', keywords: ['초이스 프리미엄', '유튜브 프리미엄', '넷플릭스', '디즈니+', '티빙', '지니', '밀리', '위버스', '디바이스', '가전구독', '구글 AI Plus'] },
  { name: '초이스 더블', price: 120000, segment: '120K', keywords: ['유튜브+넷플릭스', '유튜브+디바이스', '디즈니+폰케어'] },
  { name: '초이스110', price: 110000, segment: '110K', keywords: ['초이스 스페셜', '유튜브 프리미엄', '넷플릭스', '디즈니+', '티빙', '지니', '밀리', '위버스', '디바이스', '가전구독', '구글 AI Plus'] },
  { name: '베이직100', price: 100000, segment: '90K', keywords: ['스페셜'] },
  { name: '초이스90', price: 90000, segment: '90K', keywords: ['초이스 베이직', '유튜브 프리미엄', '넷플릭스', '디즈니+', '티빙', '지니', '밀리', '위버스', '디바이스', '가전구독', '구글 AI Plus'] },
  { name: '베이직80', price: 80000, segment: '69K', keywords: [] },
  { name: '베이직110GB', price: 69000, segment: '69K', keywords: ['심플 110GB'] },
  { name: '베이직90GB', price: 67000, segment: '61K', keywords: ['심플 90GB'] },
  { name: '베이직70GB', price: 65000, segment: '61K', keywords: ['심플 70GB'] },
  { name: '베이직50GB', price: 63000, segment: '61K', keywords: ['심플 50GB'] },
  { name: '베이직30GB', price: 61000, segment: '61K', keywords: ['심플 30GB'] },
  { name: '웰컴 5', price: 59000, segment: '69K', keywords: [] },
  { name: '베이직21GB', price: 58000, segment: '55K', keywords: ['슬림 21GB'] },
  { name: '베이직14GB', price: 55000, segment: '55K', keywords: ['슬림 14GB'] },
  { name: '베이직10GB', price: 50000, segment: '37K', keywords: ['슬림 10GB'] },
  { name: '웰컴 3', price: 49000, segment: '55K', keywords: [] },
  { name: '베이직7GB', price: 45000, segment: '37K', keywords: ['슬림 7GB'] },
  { name: '웰컴 1', price: 39000, segment: '37K', keywords: [] },
  { name: '키즈 38', price: 38000, segment: '61K', keywords: ['키즈'] },
  { name: '베이직4GB', price: 37000, segment: '37K', keywords: ['슬림 4GB'] },
  { name: '베이직1.4GB', price: 33000, segment: '37K', keywords: [] },
  { name: '베이직600MB', price: 28900, segment: '37K', keywords: [] },
  { name: '키즈 28', price: 28000, segment: '37K', keywords: ['키즈'] },
  { name: '키즈 24', price: 24000, segment: '37K', keywords: ['키즈'] },
  { name: '키즈 20', price: 20000, segment: '37K', keywords: ['키즈'] },
  { name: '음성 18.7', price: 18700, segment: '37K', keywords: ['음성'] },
  { name: '키즈 13', price: 13000, segment: '37K', keywords: ['키즈'] },
  { name: '음성 12.1', price: 12100, segment: '37K', keywords: ['음성'] }
];
function planNameNorm(v) { return String(v == null ? '' : v).replace(/\s+/g, '').toUpperCase(); }
function ktPlanByName(v) {
  const norm = planNameNorm(v);
  if (!norm) return null;
  return KT_PLANS.find(function (p) { return planNameNorm(p.name) === norm; }) || null;
}
/* 요금제 검색 — 이름·월정액·구간·검색어 어느 것으로든 찾습니다. (예: '유튜브', '80', '61K') */
function searchKtPlans(query) {
  const tokens = String(query == null ? '' : query).trim().toUpperCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return KT_PLANS.slice();
  return KT_PLANS.filter(function (p) {
    const hay = [p.name, String(p.price), p.segment].concat(p.keywords || []).join(' ').toUpperCase();
    const compact = hay.replace(/[\s,]/g, '');
    return tokens.every(function (t) {
      const tk = t.replace(/[\s,]/g, '');
      return hay.indexOf(t) !== -1 || compact.indexOf(tk) !== -1;
    });
  });
}
function planNorm(plan) {
  return String(plan == null ? '' : plan).replace(/\s+/g, ' ').trim().toUpperCase();
}
function planMapHit(plan) {
  const norm = planNorm(plan);
  if (!norm) return null;
  const sorted = PLAN_SEGMENT_MAP.slice().sort(function (a, b) { return b[0].length - a[0].length; });
  for (let i = 0; i < sorted.length; i += 1) {
    if (norm.indexOf(planNorm(sorted[i][0])) !== -1) return sorted[i][0];
  }
  return null;
}
function planSegment(plan) {
  const kt = ktPlanByName(plan);
  if (kt) return kt.segment;
  const hit = planMapHit(plan);
  if (hit) { const row = PLAN_SEGMENT_MAP.find(function (r) { return r[0] === hit; }); return row ? row[1] : ''; }
  const nums = String(plan || '').match(/\d[\d,]*/g) || [];
  let best = 0;
  nums.forEach(function (s) {
    let v = Number(String(s).replace(/,/g, ''));
    if (!v) return;
    if (v < 1000) v = v * 1000;
    if (v > best) best = v;
  });
  if (!best) return '';
  const seg = PAY_SEGMENTS.find(function (s) { return best >= s.min; });
  return seg ? seg.key : '';
}
function planOutOfTarget(plan) {
  const hit = planMapHit(plan);
  if (!hit) return false;
  return PLAN_OUT_OF_TARGET.indexOf(hit) !== -1;
}
function supportTypeOf(rec) {
  const v = String((rec && rec.supportType) || '');
  return SUPPORT_TYPES.indexOf(v) !== -1 ? v : '';
}
function supportTypePolicyWord(v) { return SUPPORT_TYPE_POLICY[v] || ''; }
function planBasisForSupport(v) { return PLAN_BASIS_BY_SUPPORT[v] || 0; }
/* 정책이 이 지원금 유형을 받는지 (단말할인+요금할인 정책은 둘 다 받습니다) */
function policySupports(policy, supportType) {
  const word = supportTypePolicyWord(supportType);
  if (!word) return true;
  const types = Array.isArray(policy && policy.supportTypes) ? policy.supportTypes : [];
  if (!types.length) return true;
  return types.some(function (t) { return String(t).indexOf(word) !== -1; });
}
/* 요금제 이름·가입유형·지원금유형·구간이 모두 정해졌는지 */
function conditionsReady(rec) {
  rec = rec || {};
  return !!(String(rec.device || '').trim() && rec.segment && JOIN_TYPES.indexOf(rec.joinType) !== -1 && supportTypeOf(rec));
}

/* 금액 칸 값: 쉼표·공백·'-' 등을 버리고 숫자만 읽습니다. */
function amountNum(v) {
  const s = String(v == null ? '' : v).replace(/,/g, '').replace(/[^\d-]/g, '');
  const n = Number(s);
  return isFinite(n) ? Math.round(n) : 0;
}
function taxRate() {
  const r = DB && DB.settings ? Number(DB.settings.taxRate) : NaN;
  return isFinite(r) && r > 0 && r < 1 ? r : TAX_RATE_DEFAULT;
}
function taxRatePct() { return Math.round(taxRate() * 1000) / 10; }

/*
 * 개통 건 정산 계산 (2026-11-29 확정 공식)
 *   할부원금   = 출고가 − 공통지원금 − 추가지원금 − 고객결제 − 할부금매장추가지원
 *   최초단가합계 = 정책 리베 1~8 합계
 *   세금       = round(max(0, 최초단가합계 − 대납금액) × 세율)   ← 대납
 *              = round(최초단가합계 × 세율)                      ← 송금 · 없음(미대납)
 *   세전 마진  = 최초단가합계 − 유심비 − 추가지원금 − 할부금매장추가지원 − 대납/송금금액
 *   세후 마진  = 세전 마진 − 세금
 *   중고폰 차액(매출 − 매입)은 세금 없음(비과세). 합산 총 마진 = 세후 마진 + 중고폰 차액
 *   ※ 대납·지원(M~M+6) 회차 분배는 이 앱에서 다루지 않습니다.
 */
function payKindOf(rec) {
  rec = rec || {};
  const k = String(rec.payKind || '').trim();
  if (k === '대납' || k === '송금') return k;
  if (k === '없음' || k === '미대납') return '없음';
  // 예전 자료: 추가대납 금액만 적혀 있던 건은 대납으로 계산합니다.
  return amountNum(rec.extraDaenap) ? '대납' : '없음';
}
function payAmountOf(rec) {
  rec = rec || {};
  const kind = payKindOf(rec);
  if (kind === '없음') return 0;
  const v = amountNum(rec.payAmount);
  if (v) return v;
  return kind === '대납' ? amountNum(rec.extraDaenap) : 0;
}
function calcSettlement(rec) {
  rec = rec || {};
  const listPrice = amountNum(rec.listPrice);
  const commonSupport = amountNum(rec.commonSupport);
  const extraSupport = amountNum(rec.extraSupport);
  const customerPay = amountNum(rec.customerPay);
  const storeExtra = amountNum(rec.storeExtraInstallment);
  const usimFee = amountNum(rec.usimFee);
  const extraDaenap = amountNum(rec.extraDaenap);
  const payKind = payKindOf(rec);
  const payAmount = payAmountOf(rec);
  const rebates = (Array.isArray(rec.rebates) ? rec.rebates : []).map(amountNum);
  const rebateSum = rebates.reduce(function (a, b) { return a + b; }, 0);
  const principal = listPrice - commonSupport - extraSupport - customerPay - storeExtra;
  // 대납은 대납금액을 뺀 금액에만 세금, 송금·미대납은 최초단가(리베 합계) 전체에 세금.
  const taxBase = payKind === '대납' ? Math.max(0, rebateSum - payAmount) : rebateSum;
  const tax = Math.round(taxBase * taxRate());
  const marginBeforeTax = rebateSum - usimFee - extraSupport - storeExtra - payAmount;
  const margin = marginBeforeTax - tax;
  return {
    listPrice: listPrice, commonSupport: commonSupport, extraSupport: extraSupport,
    customerPay: customerPay, storeExtra: storeExtra, usimFee: usimFee, extraDaenap: extraDaenap,
    payKind: payKind, payAmount: payAmount,
    rebates: rebates, rebateSum: rebateSum, principal: principal, taxBase: taxBase,
    tax: tax, marginBeforeTax: marginBeforeTax, margin: margin, taxRate: taxRate()
  };
}
/* ============================================================================
   유선 개통 (인터넷 · TV · WIFI · STB) — 무선과 완전히 다른 계산·귀속 규칙
   ----------------------------------------------------------------------------
   · 리베합계 = |유선리베1| + … + |유선리베5|  (정책·단가표 없이 직접 입력)
   · 세금     = max(0, round(리베합계 × 13.3%))  ← 무선처럼 추가지원금을 빼지 않음
   · 총마진   = 리베합계 − 세금 + |사은품돌려받기| − |현금입금| − |위약금지원|
   · 귀속 월  = 접수일의 연월 (없으면 개통일) · 개통일이 비면 미개통 = 실적·점수 제외
   · 약정     = 3년(36개월) 고정 · 약정만료 = 개통일 + 3년 → 유선 약갱관리
   ========================================================================== */
const WIRED_CONTRACT_MONTHS = 36;
const WIRED_REBATE_SLOTS = 5;
const WIRED_INTERNET_SUGGEST = ['베이직 신규', '에센스 신규', '베이직 약정갱신', '에센스 약정갱신'];
const WIRED_WIFI_SUGGEST = ['GWH', '7D', '7D + 버디', 'WIFI', 'BUDDY'];
const WIRED_TV_SUGGEST = ['OTV 베이직', 'OTV 에센스', 'OTV 라이트 약정갱신', 'OTV 베이직 약정갱신', 'OTV 에센스 약정갱신', '모든G'];
const WIRED_STB_SUGGEST = ['기가지니3', '기가지니4', '기가지니A', '기가지니 사운드바', '기타'];
const WIRED_TV_ADD_SUGGEST = ['OTV 베이직', 'OTV 에센스', 'OTV 베이직 약정갱신', '일반전화'];
const WIRED_STB_ADD_SUGGEST = ['기가지니3', '기가지니4', '기가지니A'];
const WIRED_FAMILY_OPTIONS = [{ value: '', label: '선택' }, { value: '패밀리', label: '패밀리' }, { value: '-', label: '-' }];
const WIRED_RENEWAL_DAYS = 180;

function isWired(rec) { return !!rec && rec.type === '유선'; }
/* 유선 리베 1~5 (예전에 무선 폼으로 저장한 자료는 rebates 앞 5칸을 그대로 읽습니다) */
function wiredRebatesOf(rec) {
  rec = rec || {};
  const src = Array.isArray(rec.wiredRebates) ? rec.wiredRebates : (Array.isArray(rec.rebates) ? rec.rebates : []);
  const out = [];
  for (let i = 0; i < WIRED_REBATE_SLOTS; i += 1) out.push(amountNum(src[i]));
  return out;
}
function wiredScoreOf(rec) {
  rec = rec || {};
  const v = (rec.score != null && rec.score !== '') ? rec.score : rec.baseScore;
  return Math.round(scoreAmount(v) * 10) / 10;
}
/* 개통일 + n년 (2월 29일은 그 달 마지막 날로) */
function addYearsISO(iso, years) {
  if (!iso) return '';
  const d = parseISO(iso);
  const day = d.getDate();
  d.setFullYear(d.getFullYear() + Number(years || 0));
  if (d.getDate() !== day) d.setDate(0);
  return isoOf(d);
}
function wiredOpenDate(rec) { return String((rec && rec.date) || '').slice(0, 10); }
/* 개통일이 있어야 실적·점수에 들어갑니다. */
function wiredIsDone(rec) { return !!wiredOpenDate(rec); }
function wiredMonthOf(rec) {
  rec = rec || {};
  return monthKey(rec.receivedDate) || monthKey(rec.date);
}
function wiredContractEnd(rec) {
  rec = rec || {};
  const saved = String(rec.contractEnd || '').slice(0, 10);
  if (saved) return saved;
  return wiredIsDone(rec) ? addYearsISO(wiredOpenDate(rec), 3) : '';
}
/* 약정만료 D-day — 180일 이내면 갱신가능, 0 이하면 만료 */
function wiredRenewalInfo(rec, todayIso) {
  rec = rec || {};
  const end = wiredContractEnd(rec);
  const base = String(todayIso || todayISO()).slice(0, 10);
  if (!wiredIsDone(rec) || !end) return { end: end, dday: null, state: '', label: '', tone: 'muted' };
  const dday = Math.round((parseISO(end) - parseISO(base)) / 86400000);
  if (dday <= 0) return { end: end, dday: dday, state: '만료', label: '만료 · ' + (-dday) + '일 경과', tone: 'danger' };
  if (dday <= WIRED_RENEWAL_DAYS) return { end: end, dday: dday, state: '갱신가능', label: '갱신가능 · D-' + dday, tone: dday <= 30 ? 'warn' : 'info' };
  return { end: end, dday: dday, state: '여유', label: 'D-' + dday, tone: 'muted' };
}
function wiredInRenewalWindow(rec, todayIso) {
  const info = wiredRenewalInfo(rec, todayIso);
  return info.dday != null && info.dday <= WIRED_RENEWAL_DAYS;
}
/* 유선 정산 — 무선(calcSettlement)과 완전히 별개입니다. */
function calcWiredSettlement(rec) {
  rec = rec || {};
  const rebates = wiredRebatesOf(rec);
  const rebateSum = rebates.reduce(function (sum, v) { return sum + Math.abs(v); }, 0);
  const giftAmount = amountNum(rec.giftAmount);
  const giftBack = Math.abs(amountNum(rec.giftBack));
  const cashIn = Math.abs(amountNum(rec.cashIn));
  const penaltySupport = Math.abs(amountNum(rec.penaltySupport));
  const tax = Math.round(Math.max(0, rebateSum * taxRate()));
  const marginBeforeTax = rebateSum + giftBack - cashIn - penaltySupport;
  return {
    wired: true,
    rebates: rebates, rebateSum: rebateSum,
    giftAmount: giftAmount, giftBack: giftBack, cashIn: cashIn, penaltySupport: penaltySupport,
    taxBase: rebateSum, tax: tax, marginBeforeTax: marginBeforeTax, margin: marginBeforeTax - tax,
    taxRate: taxRate(),
    listPrice: 0, commonSupport: 0, extraSupport: 0, customerPay: 0, storeExtra: 0,
    usimFee: 0, extraDaenap: 0, principal: 0, payKind: '없음', payAmount: 0
  };
}
function settleOf(rec) {
  return isWired(rec) ? calcWiredSettlement(rec) : calcSettlement(rec || {});
}
/* 실적·점수에 들어가는 건인지 (유선은 개통일이 있어야 함) */
function actCounted(a) { return !isWired(a) || wiredIsDone(a); }
/* 실적·점수가 귀속되는 월 (유선은 접수월 우선) */
function actMonthOf(a) { return isWired(a) ? wiredMonthOf(a) : monthKey(a && a.date); }
function actInMonth(a, key) { return actCounted(a) && actMonthOf(a) === key; }
/* 유선 상품 한 줄 요약 (인터넷 + TV + STB) */
function wiredProductSummary(rec) {
  rec = rec || {};
  return [rec.internet, rec.tv, rec.stb].map(function (v) { return String(v || '').trim(); }).filter(Boolean).join(' + ');
}

/* 개통 목록 요약: 건수 · 점수 · 마진 합계 (+ 중고폰 차액 합산)
   유선은 개통일이 없는(미개통) 건을 건수·점수·마진에서 뺍니다. */
function actTotals(list) {
  const out = {
    count: 0, score: 0, baseScore: 0, bonusScore: 0,
    rebate: 0, tax: 0, beforeTax: 0, margin: 0, usedDiff: 0, totalMargin: 0,
    wireless: 0, wired: 0, skipped: 0
  };
  list.forEach(function (a) {
    if (!actCounted(a)) { out.skipped += 1; return; }
    out.count += 1;
    const s = settleOf(a);
    const u = activationUsedPhone(a);
    out.baseScore += actBaseScore(a);
    out.bonusScore += actBonusScore(a);
    out.score += actTotalScore(a);
    out.rebate += s.rebateSum;
    out.tax += s.tax;
    out.beforeTax += s.marginBeforeTax;
    out.margin += s.margin;
    out.usedDiff += u.diff;
    out.totalMargin += s.margin + u.diff;
    if (a.type === '유선') out.wired += 1; else out.wireless += 1;
  });
  out.score = Math.round(out.score * 10) / 10;
  return out;
}

/* ---------------------- 단말기 이름 · 점수 · 요금제 기준일 ---------------------- */
/* 끝에 붙은 괄호를 (펫네임, 모델명) 으로 나눕니다.
   모델명 안에 괄호가 또 들어가는 단가표 표기(SM-S942(7,8)NK(NEW))도
   마지막 괄호의 짝을 찾아 모델명으로 봅니다. */
function isOpenParen(ch) { return ch === '(' || ch === '（'; }
function isCloseParen(ch) { return ch === ')' || ch === '）'; }
function splitTrailingParen(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return null;
  if (!isCloseParen(s.charAt(s.length - 1))) return null;
  let depth = 0;
  for (let i = s.length - 1; i >= 0; i -= 1) {
    const ch = s.charAt(i);
    if (isCloseParen(ch)) depth += 1;
    else if (isOpenParen(ch)) {
      depth -= 1;
      if (depth === 0) {
        const petname = s.slice(0, i).trim();
        const model = s.slice(i + 1, s.length - 1).trim();
        if (!model) return null;
        return { petname: petname, model: model };
      }
    }
  }
  return null;
}
/* 모델명만 적은 표기인지 (대문자 코드 · 한글·공백 없음).
   SM-S942N · AIPA · SM-S942(7,8)NK(NEW) · AIP18P,PM 처럼 괄호·쉼표가 들어간 코드도 포함합니다. */
function looksLikeModelCode(v) {
  const t = String(v == null ? '' : v).trim();
  if (!t || t.length < 3) return false;
  if (!/[A-Z]/.test(t)) return false;
  if (!/^[A-Z0-9]/.test(t)) return false;
  return /^[A-Z0-9\-_.,()（）]+$/.test(t);
}
/* 직접 입력한 소문자 모델명(sm-s931n)도 모델명으로 읽습니다. */
function looksLikeTypedModelCode(v) {
  const t = String(v == null ? '' : v).trim();
  if (!t || t.length < 3) return false;
  if (!/^[A-Za-z][A-Za-z0-9\-_.,()（）]*$/.test(t)) return false;
  return /[\d-]/.test(t) && /[A-Za-z]/.test(t);
}
/* '펫네임 (모델명)' → { petname, model, label } */
function parseDeviceLabel(value) {
  const raw = String(value == null ? '' : value).trim();
  if (!raw) return { petname: '', model: '', label: '' };
  const pair = splitTrailingParen(raw);
  // 괄호 앞쪽도 모델 코드면 이름이 아니라 모델명 안의 괄호입니다 (SM-S942(7,8)NK(NEW)).
  if (pair && !looksLikeModelCode(pair.petname) && !looksLikeTypedModelCode(pair.petname)) {
    return { petname: pair.petname, model: pair.model, label: deviceLabel(pair.petname, pair.model) };
  }
  // 괄호 없이 모델명만 적은 경우 (SM-S931N, AIP-AIR, AIP18P,PM, sm-s931n …)
  if (looksLikeModelCode(raw) || looksLikeTypedModelCode(raw)) {
    return { petname: '', model: raw, label: raw };
  }
  if (pair) {
    return { petname: pair.petname, model: pair.model, label: deviceLabel(pair.petname, pair.model) };
  }
  return { petname: raw, model: '', label: raw };
}
function deviceLabel(petname, model) {
  const p = String(petname || '').trim();
  const m = String(model || '').trim();
  if (p && m) return p + ' (' + m + ')';
  return p || m;
}
/* 모델 마스터 (출고가·출처) — db 를 넘기면 그 자료로 봅니다. (불러올 때 migrate 안에서도 씀) */
function modelMasterOf(db) {
  const store = db || DB;
  return store && Array.isArray(store.modelMaster) ? store.modelMaster : [];
}
function modelMasterEntry(modelOrLabel) {
  const raw = String(modelOrLabel == null ? '' : modelOrLabel).trim();
  if (!raw) return null;
  const parsed = parseDeviceLabel(raw);
  const cands = [parsed.model, parsed.petname, raw]
    .map(function (v) { return String(v || '').trim(); })
    .filter(Boolean);
  const upper = cands.map(function (v) { return v.toUpperCase(); });
  const codeKeys = cands.map(modelCodeKey).filter(Boolean);
  const nameKeys = cands.map(modelKey).filter(Boolean);
  const list = modelMasterOf();
  // ① 글자 그대로 같은 모델명·펫네임
  for (let i = 0; i < list.length; i += 1) {
    const m = list[i];
    if (!m) continue;
    const model = String(m.model || '').trim().toUpperCase();
    const petname = String(m.petname || '').trim().toUpperCase();
    if ((model && upper.indexOf(model) !== -1) || (petname && upper.indexOf(petname) !== -1)) return m;
  }
  // ② K 접미사만 다른 표기(SM-S942NK ↔ SM-S942N)·띄어쓰기만 다른 이름
  for (let i = 0; i < list.length; i += 1) {
    const m = list[i];
    if (!m) continue;
    const model = String(m.model || '').trim();
    const petname = String(m.petname || '').trim();
    if (model && codeKeys.indexOf(modelCodeKey(model)) !== -1) return m;
    if (petname && nameKeys.indexOf(modelKey(petname)) !== -1) return m;
  }
  // ③ 코드는 다르지만 같은 기기로 보는 경우 (아이폰 에어 AIP-AIR ↔ AIPA)
  let hit = null;
  let best = 0;
  let tied = false;
  list.forEach(function (m) {
    if (!m) return;
    const score = modelMatchScore(parsed.model || raw, parsed.petname, { model: m.model, petname: m.petname });
    if (score > best) { best = score; hit = m; tied = false; }
    else if (score && score === best) tied = true;
  });
  return best >= 70 && !tied ? hit : null;
}
function deviceListPrice(modelOrLabel) {
  const m = modelMasterEntry(modelOrLabel);
  return m ? amountNum(m.listPrice) : 0;
}
/* 단가표에 등록된 단말기 + 모델 마스터의 단말기 목록 (모델명·펫네임·출고가)
   · 한 기기가 K 붙은 코드(SM-S942NK)와 뻔 코드(SM-S942N)·다른 코드(AIPA ↔ AIP-AIR)로
     두 번 나오지 않도록 같은 기기로 묶어 한 줄만 남깁니다. */
function deviceCatalog(db, skipId) {
  const store = db || DB;
  const list = [];
  const byCode = {};
  const byName = {};
  const nameKeyOf = function (petname) { return petname ? modelKey(petname) : ''; };
  const put = function (model, petname) {
    const codeKey = model ? modelCodeKey(model) : '';
    const nameKey = nameKeyOf(petname);
    let idx = codeKey ? byCode[codeKey] : undefined;
    if (idx === undefined && nameKey && byName[nameKey] !== undefined) idx = byName[nameKey];
    if (idx === undefined) {
      idx = list.length;
      list.push({ model: model, petname: petname, label: deviceLabel(petname, model), months: {}, hasPrice: false });
    } else {
      const d = list[idx];
      if (!d.petname && petname) { d.petname = petname; d.label = deviceLabel(petname, d.model || model); }
      if (!d.model && model) { d.model = model; d.label = deviceLabel(d.petname || petname, model); }
    }
    if (codeKey && byCode[codeKey] === undefined) byCode[codeKey] = idx;
    if (nameKey && byName[nameKey] === undefined) byName[nameKey] = idx;
    return list[idx];
  };
  (store && Array.isArray(store.unitPrices) ? store.unitPrices : []).forEach(function (r) {
    if (!r) return;
    // 지금 고치고 있는 행은 기기 목록에서 뺍니다. (친 글자와 다른 모델명이 한 행에 있을 때
    //  그 행이 기기 목록을 가려 엉뚱한 기기로 보이는 일을 막음)
    if (skipId && r.id === skipId) return;
    const model = String(r.model || '').trim();
    const petname = String(r.petname || '').trim();
    if (!model && !petname) return;
    const d = put(model, petname);
    if (r.month) d.months[r.month] = true;
    if (!r.disabled && (amountNum(r.p010) || amountNum(r.mnp) || amountNum(r.change))) d.hasPrice = true;
  });
  modelMasterOf(store).forEach(function (m) {
    if (!m) return;
    const model = String(m.model || '').trim();
    const petname = String(m.petname || '').trim();
    if (!model && !petname) return;
    put(model, petname);
  });
  return list.map(function (d) {
    const mm = modelMasterEntry(d.model || d.petname);
    d.listPrice = mm ? amountNum(mm.listPrice) : 0;
    d.priceKnown = !!(mm && amountNum(mm.listPrice));
    d.priceSource = mm ? String(mm.priceSource || '') : '';
    return d;
  }).sort(function (a, b) {
    return a.label.localeCompare(b.label, 'ko');
  });
}
/*
 * 입력한 글자 하나로 기기를 확정합니다 — 단가표의 펫네임 ↕ 모델명 자동 채움에 씁니다. (v20)
 *   · 기기 목록(deviceCatalog) + 기존 매칭 점수(modelMatchScore)만 씁니다. 새 매칭 규칙을 만들지 않습니다.
 *   · '갤럭시 S26' · 'SM-S942N' · '갤럭시 S26 (SM-S942NK)' 어느 쪽으로 쳐도 찾습니다.
 *   · K 접미사만 다른 표기(SM-S948NK ↔ SM-S948N)는 modelMatchScore 규칙대로 같은 기기입니다.
 *   반환
 *     확정  → { device, model, petname, score, ambiguous: false }
 *     애매  → { ambiguous: true, options: [기기…], score }   (덮어쓰지 않고 화면에서 고르게 함)
 *     못 찾음 → null                                        (엉뚱한 기기를 넣지 않고 조용히 둡니다)
 */
const DEVICE_MATCH_MIN = 70;
function resolveDeviceText(value, db, skipId) {
  const raw = String(value == null ? '' : value).trim();
  if (!raw) return null;
  const parsed = parseDeviceLabel(raw);
  const typedModel = String(parsed.model || '').trim();
  const typedPetname = String(parsed.petname || '').trim();
  if (!typedModel && !typedPetname) return null;
  const scored = [];
  deviceCatalog(db, skipId).forEach(function (d) {
    if (!d || (!d.model && !d.petname)) return;
    const score = modelMatchScore(typedModel, typedPetname, d);
    if (score >= DEVICE_MATCH_MIN) scored.push({ device: d, score: score });
  });
  if (!scored.length) return null;
  scored.sort(function (a, b) { return b.score - a.score; });
  const best = scored[0].score;
  const top = scored.filter(function (s) { return s.score === best; });
  // 점수가 같은 기기가 여럿이면 어느 기기인지 가릴 수 없습니다. (예: '아이폰 18' → 18 프로 / 18 프로 맥스)
  if (top.length > 1) {
    return { ambiguous: true, score: best, options: top.map(function (s) { return s.device; }) };
  }
  const dev = top[0].device;
  return { ambiguous: false, score: best, device: dev, model: String(dev.model || ''), petname: String(dev.petname || '') };
}

/*
 * 같은 달 단가표에 이미 적힌 모델명 표기를 먼저 씁니다.
 * (12월 표는 SM-S942NK, 11월 표는 SM-S942N — 표마다 쓰는 표기를 그대로 지키려고)
 */
function deviceModelSpelling(device, month, db, skipId) {
  if (!device) return '';
  const store = db || DB;
  const rows = store && Array.isArray(store.unitPrices) ? store.unitPrices : [];
  const codeKey = modelCodeKey(device.model);
  const nameKey = modelKey(device.petname);
  let byName = '';
  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    if (!r) continue;
    if (skipId && r.id === skipId) continue;
    if (month && r.month !== month) continue;
    const m = String(r.model || '').trim();
    if (!m) continue;
    if (codeKey && modelCodeKey(m) === codeKey) return m;
    if (!byName && nameKey && modelKey(r.petname) === nameKey) byName = m;
  }
  if (byName) return byName;
  return String(device.model || '').trim();
}

/*
 * 한 행에서 비어 있는 쪽(모델명 또는 펫네임)만 기기 목록으로 채웁니다.
 *   · 둘 다 있거나 둘 다 비어 있으면 건드리지 않습니다.
 *   · 확정되지 않으면(애매하거나 못 찾으면) 기존 값을 그대로 둡니다.
 *   · 채운 행은 demo=false·updatedAt 을 남겨 업데이트 때도 보존되게 합니다.
 *   · 금액(p010·mnp·change)은 절대 건드리지 않습니다.
 */
function fillUnitRowNames(row, db) {
  if (!row || typeof row !== 'object') return false;
  const model = String(row.model || '').trim();
  const petname = String(row.petname || '').trim();
  if (!!model === !!petname) return false;
  const res = resolveDeviceText(model || petname, db || DB, row.id);
  if (!res || res.ambiguous || !res.device) return false;
  let changed = false;
  if (!model) {
    const m = deviceModelSpelling(res.device, row.month, db || DB, row.id);
    if (m) { row.model = m; changed = true; }
  }
  if (!petname) {
    const p = String(res.device.petname || '').trim();
    if (p) { row.petname = p; changed = true; }
  }
  if (!changed) return false;
  row.demo = false;
  row.updatedAt = new Date().toISOString();
  return true;
}

/* 여러 행에 같은 채움을 적용하고 채운 행 수를 돌려줍니다. */
function fillUnitTableNames(rows, db) {
  let n = 0;
  (Array.isArray(rows) ? rows : []).forEach(function (r) {
    if (fillUnitRowNames(r, db)) n += 1;
  });
  return n;
}

/*
 * v20 — 이미 입력해 둔 단가 행 중 한쪽(모델명·펫네임)만 적힌 행을 딱 한 번 채웁니다.
 * unitNameFillVersion 으로 한 번만 돌고, 두 번째 불러올 때는 다시 돌지 않습니다.
 */
const UNIT_NAME_FILL_VERSION = 1;
function fillUnitDeviceNames(db) {
  db = db || DB;
  if (!db) return 0;
  if (Number(db.unitNameFillVersion || 0) >= UNIT_NAME_FILL_VERSION) return 0;
  const n = fillUnitTableNames(Array.isArray(db.unitPrices) ? db.unitPrices : [], db);
  db.unitNameFillVersion = UNIT_NAME_FILL_VERSION;
  return n;
}

/* 요금제 변경 가능일(개통일 + 124/184일) */
function planChangeDate(dateISO, basis) {
  const days = Number(basis);
  if (!dateISO || PLAN_BASE_DAYS.indexOf(days) === -1) return '';
  return addDays(dateISO, days);
}
function planKeepOf(a) {
  return a && a.planKeep === '변경' ? '변경' : '유지';
}
function planChangeInfo(a) {
  a = a || {};
  const keep = planKeepOf(a);
  let basis = PLAN_BASE_DAYS.indexOf(Number(a.planBasis)) !== -1 ? Number(a.planBasis) : 0;
  // 기준일을 고르지 않은 건은 지원금 유형으로 계산합니다. (공시 184 · 선택약정 124)
  if (!basis && keep === '변경' && supportTypeOf(a)) basis = planBasisForSupport(supportTypeOf(a));
  const date = keep === '변경' ? (a.planChangeDate || planChangeDate(a.date, basis)) : '';
  return { keep: keep, basis: basis, date: date };
}
/* 개통 건에 함께 적은 중고폰 매입·매출 (세금 없음) */
function activationUsedPhone(a) {
  a = a || {};
  const model = String(a.usedPhoneModel || '').trim();
  const buy = amountNum(a.usedPhoneBuy);
  const sell = amountNum(a.usedPhoneSell);
  return { model: model, buy: buy, sell: sell, diff: sell - buy, has: !!(model || buy || sell) };
}
/* 점수는 소수(1.2 · 0.8)를 쓰므로 금액용 amountNum 대신 따로 읽습니다. */
function scoreAmount(v) {
  if (v == null || v === '') return 0;
  const n = Number(String(v).replace(/,/g, '').replace(/[^\d.\-]/g, ''));
  return isFinite(n) ? n : 0;
}
/* 점수: 기본 + 가점 (저장된 값이 없으면 예전 score 를 기본으로 봅니다) */
function actBaseScore(a) {
  a = a || {};
  return a.baseScore != null && a.baseScore !== '' ? scoreAmount(a.baseScore) : scoreAmount(a.score);
}
function actBonusScore(a) { return scoreAmount(a && a.bonusScore); }
function actTotalScore(a) {
  return Math.round((actBaseScore(a) + actBonusScore(a)) * 10) / 10;
}

/* ------------------ 개통 건 ↔ 중고폰(제휴카드·중고폰 탭) 연동 ------------------ */
function usedPhoneCardForActivation(actId) {
  if (!actId) return null;
  return (DB.cards || []).find(function (c) { return c && c.linkedActivationId === actId; }) || null;
}
/*
 * 개통 건에 중고폰 모델·매입·매출이 적혀 있으면 DB.cards 의 '중고폰' 목록에
 * 같은 고객(customerId)으로 등록/수정하고, 지우면 함께 지웁니다.
 * 중고폰 차액은 세금 없이(비과세) 계산합니다.
 */
function syncActivationUsedPhone(a) {
  if (!a || !a.id) return null;
  const used = activationUsedPhone(a);
  const exist = usedPhoneCardForActivation(a.id);
  if (!used.has) {
    if (exist) DB.cards = DB.cards.filter(function (c) { return c !== exist; });
    return null;
  }
  const title = (used.model || a.device || '중고폰') + ' 매입';
  if (exist) {
    exist.customerId = a.customerId;
    exist.kind = '중고폰';
    exist.model = used.model;
    exist.title = title;
    exist.date = a.date || todayISO();
    exist.buyPrice = used.buy;
    exist.settleAmount = used.sell;
    if (USED_SETTLE_METHODS.indexOf(exist.settleMethod) === -1) exist.settleMethod = '';
    if (!exist.status) exist.status = '완료';
    if (exist.demo === true) exist.demo = false;
    exist.updatedAt = new Date().toISOString();
    return exist;
  }
  const card = {
    id: uid('cd'),
    customerId: a.customerId,
    kind: '중고폰',
    title: title,
    model: used.model,
    date: a.date || todayISO(),
    status: '완료',
    memo: '개통 등록에서 함께 적은 중고폰',
    buyPrice: used.buy,
    settleAmount: used.sell,
    settleMethod: '',
    linkedActivationId: a.id,
    createdAt: new Date().toISOString()
  };
  DB.cards.push(card);
  return card;
}
function removeActivationUsedPhone(actId) {
  if (!actId) return 0;
  const before = DB.cards.length;
  DB.cards = DB.cards.filter(function (c) { return !c || c.linkedActivationId !== actId; });
  return before - DB.cards.length;
}

/* --------------------------- 정책 · 단가 조회 --------------------------- */
function policyMonths(extra) {
  const set = {};
  set[monthKey(todayISO())] = true;
  (DB.unitPrices || []).forEach(function (r) { if (r.month) set[monthKey(r.month)] = true; });
  if (extra && /^\d{4}-\d{2}$/.test(String(extra))) set[String(extra)] = true;
  return Object.keys(set).sort().reverse();
}
function policiesOf() { return (DB.policies || []).slice().sort(function (a, b) {
  return (Number(a.order) || 0) - (Number(b.order) || 0);
}); }
function policyByCode(code) {
  return (DB.policies || []).find(function (p) { return p.code === code; }) || null;
}
function policyActive(p) {
  if (!p) return false;
  if (p.ended === true) return false;
  const today = todayISO();
  if (p.endDate && p.endDate < today) return false;
  return true;
}
function unitRowsOf(month, code, segment) {
  return (DB.unitPrices || []).filter(function (r) {
    return r.month === month && r.code === code && r.segment === segment;
  });
}
/*
 * 모델명 맞추기 — 단가표는 그룹 표기(SM-S942(7,8)NK(NEW), AIP18P,PM,
 * SM-S931(6,8)NK · SM-F971NK)를 쓰고, 매장 기기 목록은 단일 코드(SM-S942N,
 * AIP18P, SM-S931N · SM-F971N)를 쓰므로 글자 그대로만 비교하면 같은 기기를
 * 못 찾습니다. 그래서 ① 같은 글자 ② 같은 펫네임 ③ 기본 코드 + 변형문자
 * 순서로 점수를 매겨 가장 잘 맞는 행을 고릅니다.
 */
const DEVICE_WORD_ALIAS = [
  ['아이폰', 'IPHONE'], ['갤럭시', 'GALAXY'], ['프로맥스', 'PROMAX'], ['프로', 'PRO'],
  ['맥스', 'MAX'], ['플러스', 'PLUS'], ['울트라', 'ULTRA'], ['에어', 'AIR'],
  ['플립', 'FLIP'], ['폴드', 'FOLD'], ['엣지', 'EDGE'], ['노트', 'NOTE'],
  ['미니', 'MINI'], ['점프', 'JUMP'], ['듀오', 'DUO']
];
/* 이름 뒤에 붙어도 같은 기기로 보는 변형 표기 (같은 단가 행이 여러 모델을 묶은 경우) */
const DEVICE_VARIANT_WORDS = /^(PRO|PROMAX|ULTRA|PLUS|MAX|EDGE|5G)+$/;
function modelKey(v) {
  let k = String(v == null ? '' : v).toUpperCase()
    .replace(/[\s\u00a0]/g, '')
    .replace(/（/g, '(').replace(/）/g, ')');
  // 직접 입력한 한글 이름과 단가표의 영문 이름을 같은 글자로 맞춥니다.
  // (아이폰 17 프로 ↔ iPhone 17(Pro,Max)(NEW), 갤럭시 점프5 ↔ 갤럭시 Jump 5)
  DEVICE_WORD_ALIAS.forEach(function (pair) { k = k.split(pair[0]).join(pair[1]); });
  return k;
}
/* 그룹 표기(SM-S942(7,8)NK(NEW)) → 기본 코드(SM-S942) + 변형문자(NK) */
function modelParts(v) {
  const key = modelKey(v);
  if (!key) return { key: '', base: '', suffix: '', group: false };
  const group = /[(),]/.test(key);
  const flat = key.replace(/\([^)]*\)/g, '').replace(/[(),]/g, '');
  const last = flat.search(/\d(?=[^\d]*$)/); // 마지막 숫자 위치
  if (last === -1) return { key: key, base: flat, suffix: '', group: group };
  return { key: key, base: flat.slice(0, last + 1), suffix: flat.slice(last + 1), group: group };
}
/*
 * K(KT 단말) 표기만 다른 같은 모델을 같은 글자로 맞춥니다 — 'SM-S942NK' ↔ 'SM-S942N'.
 * 저장·표시는 정책표에 적힌 그대로 두고, 찾을 때만 이 열쇠로 비교합니다.
 *   · 'SM-A276K' · 'SM-M366K' · 'AT-M130K' · 'XT2621-4K' 처럼 K 가 모델 코드 자체인 경우는
 *     K 앞이 N 이 아니므로 건드리지 않습니다.
 */
function modelCodeKey(v) {
  return modelKey(v).replace(/NK$/, 'N');
}
/* 변형문자 비교 — N/K 는 통신사·자급제 표기 차이일 뿐이라 같은 것으로 봅니다. */
function modelSuffixCompat(a, b, aGroup, bGroup) {
  const x = String(a || '').replace(/[NK]/g, '');
  const y = String(b || '').replace(/[NK]/g, '');
  if (!x && !y) return true;
  if (x && y) return x === y || x.indexOf(y) === 0 || y.indexOf(x) === 0;
  // 한쪽만 변형문자가 없으면: 그룹 표기(여러 기기를 묶은 행)일 때만 같은 기기로 봅니다.
  return (x ? bGroup : aGroup) === true;
}
/* 기기(모델명·펫네임) ↔ 단가표 행의 일치 점수 (0 이면 다른 기기) */
function modelMatchScore(deviceModel, devicePetname, row) {
  const dm = modelKey(deviceModel);
  const dp = modelKey(devicePetname);
  const rm = modelKey(row && row.model);
  const rp = modelKey(row && row.petname);
  if (dm && rm && dm === rm) return 100;
  // K 접미사만 다른 표기 (SM-S942NK ↔ SM-S942N · SM-F776NK ↔ SM-F776N)
  if (dm && rm && modelCodeKey(dm) === modelCodeKey(rm)) return 100;
  if (dp && rp && dp === rp) return 95;
  if (dp && rp) {
    const df = dp.replace(/\([^)]*\)/g, '');
    const rf = rp.replace(/\([^)]*\)/g, '');
    if (df && rf && df === rf) return 90;
    // '아이폰 17 프로' ↔ iPhone 17(Pro,Max)(NEW) — 뒤에 붙은 변형 표기만 다를 때
    if (df && rf && df !== rf && Math.min(df.length, rf.length) >= 6) {
      const long = df.length > rf.length ? df : rf;
      const short = long === df ? rf : df;
      const rest = long.indexOf(short) === 0 ? long.slice(short.length).replace(/[^A-Z0-9]/g, '') : '';
      if (rest && DEVICE_VARIANT_WORDS.test(rest)) return 88;
    }
  }
  if (!dm || !rm) return 0;
  const d = modelParts(dm);
  const r = modelParts(rm);
  if (d.base && r.base) {
    if (d.base === r.base && modelSuffixCompat(d.suffix, r.suffix, d.group, r.group)) {
      return (d.group || r.group) ? 85 : 75;
    }
    // 숫자가 없는 코드끼리 (AIPA ↔ 아이폰 에어 AIP-AIR)
    if (!/\d/.test(d.base) && !/\d/.test(r.base)) {
      const db = d.base.replace(/[-_]/g, '');
      const rb = r.base.replace(/[-_]/g, '');
      if (db.length >= 4 && rb.length >= 4) {
        const short = db.length <= rb.length ? db : rb;
        const long = short === db ? rb : db;
        if (long.indexOf(short) === 0 && long.length - short.length <= 4) return 70;
      }
    }
  }
  // 끝에 N/K 만 더 붙은 표기 (SM-S931N ↔ SM-S931NK) — 다른 숫자·글자가 더 붙으면 다른 모델입니다.
  if (dm.length >= 5 && rm.length >= 5 && (rm.indexOf(dm) === 0 || dm.indexOf(rm) === 0)) {
    const long = dm.length > rm.length ? dm : rm;
    const short = long === dm ? rm : dm;
    if (/^[NK]+$/.test(long.slice(short.length))) return 90;
  }
  return 0;
}
function unitRowFor(month, code, segment, model, capacity) {
  // '펫네임 (모델명)' 으로 들어와도 모델명·펫네임 어느 쪽으로든 찾습니다.
  const raw = String(model == null ? '' : model).trim();
  const parsed = parseDeviceLabel(raw);
  const deviceModel = parsed.model || raw;
  const devicePetname = parsed.petname || '';
  const wantCap = String(capacity == null ? '' : capacity).trim().toUpperCase();
  const all = [];
  let best = 0;
  unitRowsOf(month, code, segment).forEach(function (r) {
    const score = modelMatchScore(deviceModel, devicePetname, r);
    if (score > 0) all.push({ row: r, score: score });
    if (score > best) best = score;
  });
  if (!best) return null;
  const scored = all.filter(function (x) { return x.score === best; }).map(function (x) { return x.row; });
  const hit = scored[0];
  // 용량별로 금액이 다른 정책(폴더블8)은 고른 용량의 행을 먼저 씁니다.
  const caps = scored.filter(function (r) { return String(r.capacity || '').toUpperCase() === wantCap; });
  if (wantCap && caps.length) return caps[0];
  const plain = scored.filter(function (r) { return !String(r.capacity || '').trim(); });
  if (plain.length) return plain[0];
  if (caps.length) return caps[0];
  return hit || scored[0];
}
function unitValue(row, joinType) {
  if (!row) return 0;
  if (joinType === '010') return amountNum(row.p010);
  if (joinType === '기변') return amountNum(row.change);
  return amountNum(row.mnp);
}
/* 조건(구간·가입유형·모델)에 맞는 정책과 단가를 찾습니다. */
function recommendPolicies(month, segment, joinType, model, capacity) {
  const out = [];
  policiesOf().forEach(function (p) {
    if (!policyActive(p)) return;
    if (Array.isArray(p.joinTypes) && p.joinTypes.length && p.joinTypes.indexOf(joinType) === -1) return;
    if (p.planLimit && model) {
      const parsed = parseDeviceLabel(model);
      const names = [String(model), parsed.model, parsed.petname].map(function (v) { return String(v || '').toUpperCase(); }).filter(Boolean);
      if (names.indexOf(String(p.planLimit).toUpperCase()) !== -1) return;
    }
    const row = unitRowFor(month, p.code, segment, model, capacity);
    if (!row || row.disabled) return;
    out.push({ policy: p, row: row, amount: unitValue(row, joinType) });
  });
  out.sort(function (a, b) { return b.amount - a.amount; });
  return out;
}
function policyCountForMonth(month) {
  const codes = {};
  (DB.unitPrices || []).forEach(function (r) { if (r.month === month) codes[r.code] = true; });
  return Object.keys(codes).length;
}
function unitCountForMonth(month) {
  return (DB.unitPrices || []).filter(function (r) { return r.month === month; }).length;
}

/* ------------------------------ 저장소 관리 ------------------------------ */
function blankDB() {
  return {
    version: APP_VERSION,
    storeName: '내 매장',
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
    policies: [],
    unitPrices: [],
    modelMaster: [],
    skillCriteria: {},
    unitSeedVersion: 0,
    decSeedVersion: 0,
    // 0 = 아직 v23 12월 전체 정책(정책 카드 + 단가 행)을 한 번 채우기 전입니다.
    decPolicySeedVersion: 0,
    // 0 = 아직 v20 단가표 이름(모델명 ↕ 펫네임) 한 번 채우기 전입니다. migrate() 에서 한 번만 채웁니다.
    unitNameFillVersion: 0,
    // 0 = 아직 v18 정리(예시 자료 비우기·단종 모델 제거) 전입니다. migrate() 에서 한 번만 정리합니다.
    demoPurgeVersion: 0,
    retiredModelVersion: 0,
    settings: { taxRate: TAX_RATE_DEFAULT },
    policySeeded: false,
    alertState: {},
    alertSettings: { enabled: true, times: ALERT_TIMES.slice() }
  };
}

function migrate(raw) {
  const out = Object.assign(blankDB(), raw || {});
  ['customers', 'activations', 'changes', 'accessories', 'cards', 'reservations', 'consultations', 'events', 'policies', 'unitPrices'].forEach(function (k) {
    if (!Array.isArray(out[k])) out[k] = [];
  });
  // 제휴카드·중고폰: 예전에 저장한 자료에는 매입단가·정산방식·수납송금금액이 없습니다.
  // 중고폰 건은 숫자/빈 값으로 채워 넣고, 제휴카드 건은 건드리지 않습니다.
  out.cards = out.cards.filter(function (c) { return c && typeof c === 'object'; }).map(function (c) {
    if (c.kind === '중고폰' || c.buyPrice != null || c.settleAmount != null || c.settleMethod) {
      c.buyPrice = amountNum(c.buyPrice);
      c.settleAmount = amountNum(c.settleAmount);
      c.settleMethod = USED_SETTLE_METHODS.indexOf(c.settleMethod) !== -1 ? c.settleMethod : '';
    }
    if (c.linkedActivationId == null) c.linkedActivationId = '';
    return c;
  });
  // 실력지표(구분·부가서비스·보험·제휴카드 완료) — 필드가 없는 기존 건은 휴대폰/없음으로 안전하게 채웁니다.
  if (typeof normalizeActivationSkillFields === 'function') {
    out.activations = out.activations.filter(function (a) { return a && typeof a === 'object'; })
      .map(function (a) { normalizeActivationSkillFields(a); return a; });
  }
  // 유선 개통 — 예전에는 무선 폼으로 저장해서 무선 필드만 있습니다.
  // 옛 필드는 지우지 않고 남겨 두고, 유선 전용 칸이 없으면 안전한 기본값을 채웁니다.
  out.activations.forEach(function (a) {
    if (!a || a.type !== '유선') return;
    if (!Array.isArray(a.wiredRebates)) a.wiredRebates = wiredRebatesOf(a);
    if (!Array.isArray(a.contacts)) a.contacts = [];
    ['wiredCustomerName', 'receivedDate', 'installDate', 'accessNo', 'internet', 'wifi', 'family',
      'tv', 'stb', 'tvAdd1', 'tvAdd2', 'tvAdd3', 'stbAdd1', 'stbAdd2', 'stbAdd3',
      'contractEnd', 'changeDate', 'changeProduct', 'giftName', 'seller', 'simulActivationId', 'simulCustomerName'
    ].forEach(function (k) { if (a[k] == null) a[k] = ''; });
    ['giftAmount', 'giftBack', 'cashIn', 'penaltySupport'].forEach(function (k) { if (a[k] == null) a[k] = 0; });
    if (!a.contractMonths) a.contractMonths = WIRED_CONTRACT_MONTHS;
    if (a.status === '진행중') a.status = '미개통';
  });
  if (!out.skillCriteria || typeof out.skillCriteria !== 'object' || Array.isArray(out.skillCriteria)) out.skillCriteria = {};
  // 소매 매장이라 도매 정책은 쓰지 않습니다. 예시로 깔렸던 도매 정책·단가를 정리합니다.
  // (채널이 '도매'인 예시만 지우고, 직접 만든 정책은 건드리지 않습니다)
  const droppedCodes = {};
  out.policies = out.policies.filter(function (p) {
    if (!p || typeof p !== 'object') return false;
    if (String(p.channel || '') === '도매' && p.demo === true) { droppedCodes[String(p.code || '')] = true; return false; }
    return true;
  });
  const droppedList = Object.keys(droppedCodes);
  if (droppedList.length) {
    out.unitPrices = out.unitPrices.filter(function (r) { return !r || droppedCodes[String(r.code || '')] !== true; });
  }
  // 고객 통신사 분리(이전/현) · 가입유형 · 기고객·가족관계 — 예전 자료는 carrier 를 현 통신사로 옮깁니다.
  out.customers = out.customers.filter(function (c) { return c && typeof c === 'object'; }).map(function (c) {
    const legacy = String(c.carrier || '').trim();
    const cur = String(c.currentCarrier || '').trim();
    c.currentCarrier = cur || legacy;
    c.prevCarrier = String(c.prevCarrier || '').trim();
    if (c.currentCarrier) c.carrier = c.currentCarrier;
    c.joinType = JOIN_TYPES.indexOf(String(c.joinType || '')) !== -1 ? String(c.joinType) : '';
    c.family = String(c.family || '').trim();
    return c;
  });
  const s = out.settings && typeof out.settings === 'object' && !Array.isArray(out.settings) ? out.settings : {};
  const rate = Number(s.taxRate);
  out.settings = { taxRate: isFinite(rate) && rate > 0 && rate < 1 ? rate : TAX_RATE_DEFAULT };
  // 정책·단가표는 한 번만 예시로 깔아 둡니다. (이후 사용자가 지우면 다시 넣지 않음)
  if (out.policySeeded !== true) {
    seedPolicyCards(out);
    out.policySeeded = true;
  }
  // 예전(v16)에 그룹 표기로 들어갔던 12월 단가 행을 모델별 행으로 나눕니다. (금액은 그대로 복제)
  splitGroupUnitRows(out);
  ensureModelMaster(out);
  ensurePolicyUnitSeed(out, false);
  ensureDecemberMRA01Seed(out);
  if (typeof ensureDec2026PolicySeed === 'function') ensureDec2026PolicySeed(out);
  // v18 — 예시 자료와 단종 모델(SM-A166N)을 한 번만 정리합니다. (직접 넣은 자료는 그대로)
  dropRetiredModels(out);
  purgeDemoBusinessData(out);
  // v20 — 단가표에서 한쪽(모델명·펫네임)만 적힌 행을 한 번만 채웁니다. (금액은 그대로)
  fillUnitDeviceNames(out);
  if (!out.alertState || typeof out.alertState !== 'object' || Array.isArray(out.alertState)) out.alertState = {};
  const settings = out.alertSettings && typeof out.alertSettings === 'object' ? out.alertSettings : {};
  out.alertSettings = {
    enabled: settings.enabled !== false,
    times: Array.isArray(settings.times) && settings.times.length ? settings.times : ALERT_TIMES.slice()
  };
  out.storeName = String(out.storeName || '내 매장');
  out.version = APP_VERSION;
  return out;
}

/* v23 — 버전을 올리기 전(v22) 이 기기의 자료를 한 벌 그대로 남겨 둡니다.
   관보님이 "별로면 그전 버전으로 돌아갈 수 있게"라고 해서, 새 코드가 자료를 손대기 전
   원본 JSON 을 브라우저에 그대로 보관합니다. (백업·설정에서 파일로도 내려받을 수 있음) */
const PRE_UPGRADE_BACKUP_KEY = 'gwanbo-crm-backup-v22';
const PRE_UPGRADE_BACKUP_MAX = 3500000;   // 너무 큰 자료는 저장 공간을 지키려고 건너뜁니다.
function savePreUpgradeBackup(rawText) {
  const raw = String(rawText || '');
  if (!raw || raw.length > PRE_UPGRADE_BACKUP_MAX) return false;
  try {
    if (localStorage.getItem(PRE_UPGRADE_BACKUP_KEY)) return false;
    localStorage.setItem(PRE_UPGRADE_BACKUP_KEY, raw);
    return true;
  } catch (e) {
    console.warn('v22 자료 백업을 남기지 못했습니다.', e);
    return false;
  }
}
function preUpgradeBackupText() {
  try { return localStorage.getItem(PRE_UPGRADE_BACKUP_KEY) || ''; } catch (e) { return ''; }
}

function loadDB() {
  let loaded = null;
  let rawText = '';
  try {
    rawText = localStorage.getItem(STORE_KEY) || '';
    if (rawText) loaded = JSON.parse(rawText);
  } catch (e) {
    console.warn('저장된 데이터를 읽지 못했습니다.', e);
  }
  if (loaded && Array.isArray(loaded.customers)) {
    if (Number(loaded.version || 0) < 23) savePreUpgradeBackup(rawText);
    DB = migrate(loaded);
    App.lastSaved = DB.updatedAt ? new Date(DB.updatedAt) : null;
  } else {
    // 처음 여는 기기·브라우저 — 예시 자료 없이 빈 화면으로 시작합니다. (정책·단가표·모델 출고가는 들어감)
    DB = emptyDB();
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

/* ------------------------------ 첫 시작 상태 ------------------------------ */
/*
 * 새 기기·새 브라우저에서 처음 열 때의 자료입니다. (v18)
 *   · 고객·개통·상담·악세사리·일정은 비어 있습니다 — 예시 자료를 깔지 않습니다.
 *   · 정책·단가표(11월·12월)·모델 마스터(출고가)·실력지표 기준은 매장에서 바로 쓸 수 있게 그대로 들어갑니다.
 */
function emptyDB() {
  const db = blankDB();
  db.storeName = '내 매장';
  db.policySeeded = true;
  seedPolicyCards(db);
  ensureModelMaster(db);
  ensureDecemberMRA01Seed(db);
  if (typeof ensureDec2026PolicySeed === 'function') ensureDec2026PolicySeed(db);
  db.demoPurgeVersion = DEMO_PURGE_VERSION;
  db.retiredModelVersion = RETIRED_MODEL_VERSION;
  db.unitNameFillVersion = UNIT_NAME_FILL_VERSION;
  return db;
}

/* ==========================================================================
   v18 — 예시 자료 비우기 · 단종 모델(SM-A166N) 제거
   · 이미 v16/v17 을 쓰던 브라우저(localStorage)의 예시 자료를 한 번만 정리합니다.
   · 직접 등록·수정한 자료는 건드리지 않습니다. (예시 자료 표시가 없거나, 수정 시각이 생긴 자료)
   · 정책·단가표·모델 마스터는 예시 자료로 보지 않습니다. (매장에서 쓰는 실제 기준값)
   ========================================================================== */
const DEMO_PURGE_VERSION = 1;
const RETIRED_MODEL_VERSION = 1;
/* 2026-12-15 관보님 요청으로 목록에서 지운 모델 */
const RETIRED_MODEL_CODES = ['SM-A166N'];
const RETIRED_MODEL_NAMES = ['갤럭시 A16', '갤럭시A16'];

/* 시스템이 깔아 둔 예시 자료인지 — 예시 표시가 있고, 사용자가 고친 흔적(수정 시각)이 없어야 합니다. */
function demoRecordOnly(rec) {
  if (!rec || typeof rec !== 'object' || rec.demo !== true) return false;
  const created = String(rec.createdAt || '');
  const updated = String(rec.updatedAt || '');
  if (created && updated && updated !== created) return false;
  return true;
}

function purgeDemoBusinessData(db) {
  db = db || DB;
  if (!db) return 0;
  if (Number(db.demoPurgeVersion || 0) >= DEMO_PURGE_VERSION) return 0;
  let removed = 0;
  ['customers', 'activations', 'changes', 'accessories', 'cards', 'reservations', 'consultations', 'events']
    .forEach(function (k) {
      if (!Array.isArray(db[k])) return;
      const before = db[k].length;
      db[k] = db[k].filter(function (rec) { return !demoRecordOnly(rec); });
      removed += before - db[k].length;
    });
  if (db.storeName === '예시 매장') db.storeName = '내 매장';
  db.demoPurgeVersion = DEMO_PURGE_VERSION;
  return removed;
}

function isRetiredModel(model, petname) {
  const code = modelCodeKey(model);
  if (code && RETIRED_MODEL_CODES.some(function (c) { return modelCodeKey(c) === code; })) return true;
  const name = modelKey(petname);
  if (name && RETIRED_MODEL_NAMES.some(function (n) { return modelKey(n) === name; })) return true;
  return false;
}

/* 단종 모델을 모델 마스터·단가표에서 지웁니다. (과거 개통 기록의 단말기 이름은 건드리지 않습니다) */
function dropRetiredModels(db) {
  db = db || DB;
  if (!db) return 0;
  if (Number(db.retiredModelVersion || 0) >= RETIRED_MODEL_VERSION) return 0;
  let removed = 0;
  ['modelMaster', 'unitPrices'].forEach(function (k) {
    if (!Array.isArray(db[k])) return;
    const before = db[k].length;
    db[k] = db[k].filter(function (r) { return !(r && isRetiredModel(r.model, r.petname)); });
    removed += before - db[k].length;
  });
  db.retiredModelVersion = RETIRED_MODEL_VERSION;
  return removed;
}

/* ------------------------- 정책·단가 예시 시드 ------------------------- */
const POLICY_CARDS = [
  { code: 'MRA-03', name: '소매 활력 정책', channel: '소매', contract: '12/24', supportTypes: ['단말할인', '요금할인'],
    guide: 'KT 소매 활력 정책입니다. 12/24개월 약정 개통 시 적용되고, 단말할인·요금할인 중 고객이 고른 쪽으로 지원합니다. 90K 이상 요금제에서 단가가 가장 높습니다.' },
  { code: 'MRA-01', name: '소매 기본 정책', channel: '소매', contract: '12/24', supportTypes: ['단말할인', '요금할인'],
    guide: '기본 소매 정책입니다. 활력 정책보다 단가가 낮지만 요금제 제한이 없습니다.' },
  { code: 'MRA-04', name: '소매 90K 정책', channel: '소매', contract: '12/24', supportTypes: ['단말할인', '요금할인'],
    guide: '90K 이상 요금제 전용 정책입니다. 90K 미만 요금제로 개통하면 지급되지 않습니다.' },
  { code: 'MRA-00-01', name: '통합 요금제', channel: '소매', contract: '12/24', supportTypes: ['요금할인'],
    guide: '요금할인 전용 정책입니다. 단말할인으로 개통하면 지급되지 않습니다.' },
  { code: 'MRA-04-01', name: '추가지원금 전산 등록 활성화 정책 (소매)', channel: '소매', contract: '24', supportTypes: ['단말할인', '요금할인'],
    guide: '추가지원금을 전산에 등록한 건에만 지급됩니다. 24개월 약정 전용입니다.' },
  { code: '2611-서부-소매-02-01', name: '초이스 더블 패키지 (제휴카드)', channel: '소매', contract: '24', supportTypes: ['단말할인', '요금할인'],
    guide: '제휴카드 발급을 함께 진행한 건에 지급됩니다. 2026-11-30까지 운영하는 한시 정책입니다.' }
];
/*
 * 모델 마스터 — 출고가는 공식(제조사·통신사) 자료로 확인한 값만 넣습니다.
 * 확인하지 못한 모델은 listPrice 0 = 화면에서 ‘출고가 미확인’으로 표시됩니다.
 */
const MODEL_MASTER = [
  /* ---------- 2026-12 MRA-01 단가표에 오른 모델 (용량·출처·확인일을 priceSource 에 적습니다) ---------- */
  { model: 'AIPD', petname: '아이폰 듀오', listPrice: 3290000, priceSource: 'Apple 공식 판매가 256GB (2026-10-23 국내 출시 · 2026-12-15 확인)' },
  { model: 'AIP18P', petname: '아이폰 18 프로', listPrice: 1990000, priceSource: 'Apple 뉴스룸 256GB (2026-09-09 공개 · 2026-12-15 확인)' },
  { model: 'AIP18PM', petname: '아이폰 18 프로 맥스', listPrice: 2190000, priceSource: 'Apple 뉴스룸 256GB (2026-09-09 공개 · 2026-12-15 확인)' },
  { model: 'SM-F976NK', petname: '갤럭시 Z Fold8 Ultra', listPrice: 2577300, priceSource: '삼성전자 뉴스룸 256GB (2026-08-06 국내 출시)' },
  { model: 'SM-F971N', petname: '갤럭시 Z Fold8', listPrice: 2278100, priceSource: '삼성전자 뉴스룸 256GB (2026-07-27 사전 판매)' },
  { model: 'SM-F776NK', petname: '갤럭시 Z Flip8', listPrice: 1683000, priceSource: '삼성전자 뉴스룸 256GB (2026-07-27 사전 판매)' },
  { model: 'SM-S942N', petname: '갤럭시 S26', listPrice: 1254000, priceSource: '삼성전자 뉴스룸 256GB (2026-02-26 공개)' },
  { model: 'SM-S947NK', petname: '갤럭시 S26 플러스', listPrice: 1452000, priceSource: '삼성전자 뉴스룸 256GB (2026-02-26 공개)' },
  { model: 'SM-S948NK', petname: '갤럭시 S26 울트라', listPrice: 1797400, priceSource: '삼성전자 뉴스룸 256GB (2026-02-26 공개)' },
  { model: 'AIP17', petname: '아이폰 17', listPrice: 1450000, priceSource: 'Apple 공식 판매가 256GB (2026-09-10 인상 후 · 2026-12-15 확인)' },
  { model: 'AIP17P', petname: '아이폰 17 프로', listPrice: 1790000, priceSource: 'Apple 뉴스룸 256GB (2025-09-09 출시가 · 한국 공식 판매 종료, 유통 재고 판매)' },
  { model: 'AIP17PM', petname: '아이폰 17 프로 맥스', listPrice: 1990000, priceSource: 'Apple 뉴스룸 256GB (2025-09-09 출시가 · 한국 공식 판매 종료, 유통 재고 판매)' },
  { model: 'AIPA', petname: '아이폰 에어', listPrice: 1790000, priceSource: 'Apple 공식 판매가 256GB (2026-09-10 인상 후 · 2026-12-15 확인)' },
  { model: 'SM-F966NK', petname: '갤럭시 Z Fold7', listPrice: 2379300, priceSource: '삼성전자 뉴스룸 256GB (2025-07-25 출시)' },
  { model: 'SM-F766NK', petname: '갤럭시 Z Flip7', listPrice: 1485000, priceSource: '삼성전자 뉴스룸 256GB (2025-07-25 출시)' },
  { model: 'SM-S937NK', petname: '갤럭시 S25 엣지', listPrice: 1496000, priceSource: '삼성전자 뉴스룸 256GB (2025-05-23 출시)' },
  { model: 'SM-S931N', petname: '갤럭시 S25', listPrice: 1155000, priceSource: '삼성전자 뉴스룸 256GB (2025-01-23)' },
  { model: 'SM-S936NK', petname: '갤럭시 S25 플러스', listPrice: 1353000, priceSource: '삼성전자 뉴스룸 256GB (2025-01-23)' },
  { model: 'SM-S938NK', petname: '갤럭시 S25 울트라', listPrice: 1698400, priceSource: '삼성전자 뉴스룸 256GB (2025-01-23)' },
  { model: 'SM-S741NK', petname: '갤럭시 S26 FE', listPrice: 1045000, priceSource: '삼성전자 뉴스룸 256GB (2026-09-03 국내 출시)' },
  { model: 'AIP17E', petname: '아이폰 17e', listPrice: 1150000, priceSource: 'Apple 공식 판매가 256GB (2026-09-10 인상 후 · 2026-12-15 확인)' },
  { model: 'SM-S731N', petname: '갤럭시 S25 FE', listPrice: 946000, priceSource: '삼성전자 뉴스룸 256GB (2025-09-18)' },
  { model: 'SM-A376NK', petname: '갤럭시 A37 5G', listPrice: 598400, priceSource: '삼성전자 뉴스룸 128GB (2026-06-18 국내 출시)' },
  { model: 'SM-A366NK', petname: '갤럭시 A36 5G', listPrice: 499400, priceSource: '삼성전자·T 다이렉트샵 128GB (2025-06-12 국내 출시)' },
  { model: 'SM-A276K', petname: '갤럭시 Jump 5', listPrice: 545600, priceSource: 'KT 단독 출시 128GB (2026-07-02 · KT 전용 모델)' },
  { model: 'SM-M366K', petname: '갤럭시 Jump 4', listPrice: 449900, priceSource: 'KT 단독 출시 128GB (2025년 · KT 전용 모델)' },
  { model: 'MI-RMN14K', petname: '레드미 노트 14S 5G', listPrice: 0, priceSource: '출고가 미확인 (한국 미출시 모델 — 국내 통신사·제조사 출고가 확인 안 됨)' },
  { model: 'XT2601-2K', petname: '모토로라 엣지70', listPrice: 550000, priceSource: '모토로라코리아·KT플라자 256GB (2026-01-22 국내 출시)' },
  { model: 'XT2621-4K', petname: '모토로라 g77', listPrice: 396000, priceSource: '모토로라코리아·KT플라자 256GB (2026-04-24 국내 출시)' },
  { model: 'XT2529-2K', petname: '모토로라 G56 5G', listPrice: 330000, priceSource: '모토로라코리아 256GB (2025-08-14 국내 출시)' },
  { model: 'SM-A185NK-KP', petname: '산리오캐릭터즈 키즈폰', listPrice: 451000, priceSource: 'KT플라자·KT샵 128GB (2026-11 출시)' },
  { model: 'SM-A185NK', petname: '갤럭시 A18', listPrice: 425700, priceSource: '삼성전자·KT플라자 128GB (2026-10-30 국내 출시)' },
  { model: 'SM-A175NK-KP', petname: '폼폼푸린 키즈폰', listPrice: 349800, priceSource: 'KT스토어 128GB (2025-12 출시)' },
  { model: 'SM-A175NK', petname: '갤럭시 A17', listPrice: 319000, priceSource: '삼성전자 뉴스룸 128GB (2025-11-07 국내 출시)' },
  { model: 'AT-M130K', petname: '시나모롤 키즈폰', listPrice: 320100, priceSource: 'KT 단독 출시 128GB (2024-01-05 · 에이엘티 AT-M130K)' },
  { model: 'MI-RM14CK', petname: '레드미 14C', listPrice: 149600, priceSource: '샤오미코리아 128GB(4GB+128GB) (2024-10-18 국내 출시 · 256GB는 199,100원)' },
  { model: 'Z2339K', petname: 'ZTE 블레이드 폴더', listPrice: 205700, priceSource: 'KT플라자 Z2339K(클래식 폴더) 64GB (2025-03 출시)' },
  /* ---------- 단가표에는 없지만 매장에서 쓰는 모델 ---------- */
  { model: 'AIP16E', petname: '아이폰 16e', listPrice: 990000, priceSource: 'Apple 뉴스룸 128GB (2025-02-19)' },
  { model: 'SM-L705N', petname: '갤럭시 워치8', listPrice: 899800, priceSource: 'T 다이렉트샵 갤럭시 워치 울트라 47mm(2025) SM-L705N 출고가' }
];

/*
 * telnara-SC `#policies` (2026-11 · 체험계정 91275759) 화면에서 직접 읽은 **실제 단가**입니다.
 *   · 빠른 정책 조회기 → 모델 선택 → 각 정책 카드의 「요금제별 단가표」
 *   · 구간 순서 = SEGMENT_KEYS (120K · 110K · 90K · 69K · 61K · 55K · 37K), 각 [010, MNP, 기변]
 *   · MRA-01 은 화면 표시값 그대로(‘원 단가 − 40,000’ 반영된 금액)입니다.
 *   · 이 달 정책표에 없는 모델·구간은 추정하지 않고 비워 두었습니다.
 */
const POLICY_UNIT_SEED_VERSION = 1;
/* 이 시드는 2026-11 화면에서 읽은 값입니다 — 12월 자료와 섞이지 않게 달을 고정합니다. */
const POLICY_UNIT_SEED_MONTH = '2026-11';
const POLICY_UNIT_SEED = {
  'SM-S942N': { petname: '갤럭시 S26', policies: {
    'MRA-03': [[280000, 270000, 260000], [280000, 270000, 260000], [240000, 230000, 220000], [200000, 190000, 180000], [120000, 110000, 100000], [120000, 110000, 100000], [120000, 110000, 100000]],
    'MRA-01': [[80000, 80000, 70000], [80000, 80000, 70000], [60000, 60000, 50000], [40000, 40000, 30000], [0, 0, -10000], [0, 0, -10000], [0, 0, -10000]],
    'MRA-00-01': [[50000, 40000, 30000], [50000, 40000, 30000], [40000, 30000, 20000], [30000, 20000, 10000], [20000, 10000, 0], [20000, 10000, 0], [20000, 10000, 0]]
  } },
  'SM-F971N': { petname: '갤럭시 Z Fold8', policies: {
    'MRA-03': [[265000, 255000, 245000], [265000, 255000, 245000], [225000, 215000, 205000], [185000, 175000, 165000], [105000, 95000, 85000], [105000, 95000, 85000], [105000, 95000, 85000]],
    'MRA-00-01': [[35000, 25000, 15000], [35000, 25000, 15000], [25000, 15000, 5000], [15000, 5000, 0], [5000, 0, 0], [5000, 0, 0], [5000, 0, 0]],
    'MRA-04': [[0, 0, 0], [0, 0, 0], [135000, 125000, 115000], [75000, 65000, 55000], [35000, 25000, 15000], [35000, 25000, 15000], [35000, 25000, 15000]]
  } },
  'SM-S731N': { petname: '갤럭시 S25 FE', policies: {
    'MRA-03': [[220000, 210000, 200000], [220000, 210000, 200000], [180000, 170000, 160000], [140000, 130000, 120000], [60000, 50000, 40000], [60000, 50000, 40000], [60000, 50000, 40000]],
    'MRA-00-01': [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]],
    'MRA-04': [[0, 0, 0], [0, 0, 0], [90000, 80000, 70000], [30000, 20000, 10000], [0, 0, 0], [0, 0, 0], [0, 0, 0]]
  } },
  'SM-S931N': { petname: '갤럭시 S25', policies: {
    'MRA-03': [[190000, 180000, 170000], [190000, 180000, 170000], [150000, 140000, 130000], [110000, 100000, 90000], [30000, 20000, 10000], [30000, 20000, 10000], [30000, 20000, 10000]],
    'MRA-01': [[-10000, -10000, -20000], [-10000, -10000, -20000], [-30000, -30000, -30000], [-40000, -30000, -30000], [-40000, -30000, -30000], [-40000, -30000, -30000], [-40000, -30000, -30000]],
    'MRA-00-01': [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]
  } },
  'AIP16E': { petname: '아이폰 16e', policies: {
    'MRA-03': [[175000, 165000, 155000], [175000, 165000, 155000], [135000, 125000, 115000], [95000, 85000, 75000], [15000, 5000, 0], [15000, 5000, 0], [15000, 5000, 0]],
    'MRA-00-01': [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]],
    'MRA-04': [[0, 0, 0], [0, 0, 0], [45000, 35000, 25000], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]
  } },
  'AIP17P': { petname: '아이폰 17 프로', policies: {
    'MRA-01': [[50000, 50000, 40000], [50000, 50000, 40000], [30000, 30000, 20000], [10000, 10000, 0], [-30000, -30000, -30000], [-30000, -30000, -30000], [-30000, -30000, -30000]],
    'MRA-04': [[0, 0, 0], [0, 0, 0], [120000, 110000, 100000], [60000, 50000, 40000], [20000, 10000, 0], [20000, 10000, 0], [20000, 10000, 0]]
  } },
  'SM-L705N': { petname: '갤럭시 워치8', policies: {
    'MRA-01': [[5000, 5000, -5000], [5000, 5000, -5000], [-15000, -15000, -25000], [-35000, -30000, -30000], [-40000, -30000, -30000], [-40000, -30000, -30000], [-40000, -30000, -30000]],
    'MRA-04': [[0, 0, 0], [0, 0, 0], [75000, 65000, 55000], [15000, 5000, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]
  } }
};
/* 이 달 정책표에 단가가 없어 ‘미운영’으로 비워 두는 모델 (모델 마스터에는 올려 둡니다) */
const UNPRICED_MODELS = ['AIP17', 'AIP17PM', 'AIP17E', 'AIP-AIR', 'AIP18P'];

/* ==========================================================================
   2026-12 MRA-01 (소매 기본 정책) — 12월 정책표 사진에서 옮긴 단가
   · 사진 단위는 천 원입니다 (예: 150 → 150,000원).
   · 매장 기준 ‘−30,000원’을 뺀 금액으로 저장합니다 (예: 150 → 120,000원).
   · 사진의 4개 구간을 화면의 7개 구간으로 나눠 넣습니다.
       110K 이상 → 120K · 110K / 90K 이상 → 90K / 61K 이상 → 69K · 61K / 37K 이상 → 55K · 37K
   · groups 순서 = [110K 이상, 90K 이상, 61K 이상, 37K 이상], 각 값은 [010, MNP, 기변].
   · red: 정책표에서 적색으로 표기된 모델(1월 정책·공시지원금 미운영 예정)입니다.
   ========================================================================== */
const DEC_2026_MRA01_MONTH = '2026-12';
const DEC_2026_MRA01_CODE = 'MRA-01';
const DEC_2026_MRA01_CUT = 30000;
/* v23 — 매장 차감은 가입유형별입니다. 신규(010) −40,000 · 번이(MNP)·기변 −30,000 */
const DEC_2026_MRA01_CUTS = { '010': 40000, 'MNP': 30000, '기변': 30000 };
const DEC_2026_MRA01_NOTE = '1월 정책 및 공시지원금 미운영 예정';
/* 사진 구간 → 화면 구간 (SEGMENT_KEYS 순서) */
const DEC_2026_MRA01_SEG_MAP = [0, 0, 1, 2, 2, 3, 3];
const DEC_2026_MRA01_SEED_VERSION = 1;
const DEC_2026_MRA01_GUIDE = '12월 1일 개통부터 적용하는 소매 기본 정책입니다. · 기본지급: 회선 181일 유지, 요금제는 010 181일·그 외 121일 유지 · 기본지급 대상 외 30K 지급: 12개월 약정 개통, 직전 개통일 포함 180일 이내 기변, 37K 미만 요금제 개통';
/*
 * 그룹 표기(한 행에 여러 모델) → 모델별 단일 행
 *   · 정책 금액(groups)은 그룹 행 값을 그대로 복제하고, 사진 순서를 유지합니다.
 *   · 코드는 정책표에 적힌 표기(K = KT 단말) 그대로 둡니다. (SM-S942NK · SM-S947NK · SM-S948NK)
 *   · SM-S942(7,8)NK = SM-S942 + 끝자리 7·8 → SM-S947 · SM-S948 (삼성전자서비스 사양표로 확인)
 *   · SM-S931(6,8)NK = SM-S931 + 끝자리 6·8 → SM-S936 · SM-S938 (삼성전자서비스 사양표로 확인)
 */
const MODEL_GROUP_SPLIT = {
  'SM-S942(7,8)NK(NEW)': [
    { model: 'SM-S942NK', petname: '갤럭시 S26' },
    { model: 'SM-S947NK', petname: '갤럭시 S26 플러스' },
    { model: 'SM-S948NK', petname: '갤럭시 S26 울트라' }
  ],
  'AIP17(P,PM)(NEW)': [
    { model: 'AIP17', petname: '아이폰 17' },
    { model: 'AIP17P', petname: '아이폰 17 프로' },
    { model: 'AIP17PM', petname: '아이폰 17 프로 맥스' }
  ],
  'AIP18P,PM': [
    { model: 'AIP18P', petname: '아이폰 18 프로' },
    { model: 'AIP18PM', petname: '아이폰 18 프로 맥스' }
  ],
  'SM-S931(6,8)NK': [
    { model: 'SM-S931NK', petname: '갤럭시 S25' },
    { model: 'SM-S936NK', petname: '갤럭시 S25 플러스' },
    { model: 'SM-S938NK', petname: '갤럭시 S25 울트라' }
  ]
};
/* 위 표에 없는 그룹 표기도 같은 규칙으로 풀어 봅니다. (직접 입력한 단가 행 대비)
   · (6,8) 처럼 숫자만 묶였으면 앞 코드의 마지막 숫자를 바꿔 끼우고,
   · (P,PM) 처럼 글자만 묶였으면 앞 코드 뒤에 붙입니다.
   · 뒤에 남은 (NEW) 같은 표시는 코드가 아니므로 뻐집니다. */
function expandGroupModelCode(code) {
  const t = String(code == null ? '' : code).trim().toUpperCase();
  const open = t.indexOf('(');
  if (!t || open <= 0) return [t];
  const close = t.indexOf(')', open);
  if (close === -1) return [t];
  const head = t.slice(0, open);
  const alts = t.slice(open + 1, close).split(/[,，]/).map(function (v) { return v.trim(); }).filter(Boolean);
  const tail = t.slice(close + 1).replace(/\([^)]*\)/g, '');
  if (!head.trim() || !alts.length) return [t];
  const digitAlts = alts.every(function (a) { return /^\d+$/.test(a); });
  const wordAlts = alts.every(function (a) { return /^[A-Z]+$/.test(a); });
  if (digitAlts) {
    if (!/\d$/.test(head)) return [head + tail];
    return [head + tail].concat(alts.map(function (a) { return head.replace(/\d$/, '') + a + tail; }));
  }
  if (wordAlts) return [head + tail].concat(alts.map(function (a) { return head + a + tail; }));
  return [t];
}
/* 한 행에 여러 모델이 묶인 단가 행(model 에 괄호·쉼표가 있는 행)을 모델별 행으로 나눕니다.
   · 금액·비고·출처는 그대로 복제하고, 이미 같은 모델 행이 있으면 그 행을 남깁니다.
   · 여러 번 불러도 결과가 같습니다. (나누고 나면 그룹 행이 남지 않음) */
function splitGroupUnitRows(db) {
  if (!db || !Array.isArray(db.unitPrices)) return 0;
  let changed = 0;
  const out = [];
  const has = function (r, model) {
    return out.some(function (x) {
      return x && x.month === r.month && x.code === r.code && x.segment === r.segment &&
        String(x.model || '').trim().toUpperCase() === String(model).toUpperCase();
    });
  };
  db.unitPrices.forEach(function (r) {
    if (!r || typeof r !== 'object') { out.push(r); return; }
    const model = String(r.model || '').trim();
    if (!model || !/[(),]/.test(model)) { out.push(r); return; }
    const known = MODEL_GROUP_SPLIT[model.replace(/[\s\u00a0]/g, '').toUpperCase()];
    const parts = known || expandGroupModelCode(model).map(function (code) { return { model: code, petname: '' }; });
    if (!parts.length || (parts.length === 1 && String(parts[0].model).toUpperCase() === model.toUpperCase())) {
      out.push(r);
      return;
    }
    parts.forEach(function (p) {
      if (has(r, p.model)) return;
      out.push(Object.assign({}, r, { id: uid('up'), model: p.model, petname: p.petname || r.petname || '' }));
    });
    changed += 1;
  });
  if (changed) db.unitPrices = out;
  return changed;
}

const DEC_2026_MRA01_ROWS = [
  { model: 'AIPD', petname: '아이폰 듀오', red: false,
    groups: [[100,100,100],[70,70,70],[50,50,50],[50,50,50]] },
  { model: 'AIP18P', petname: '아이폰 18 프로', red: false,
    groups: [[100,100,100],[70,70,70],[50,50,50],[50,50,50]] },
  { model: 'AIP18PM', petname: '아이폰 18 프로 맥스', red: false,
    groups: [[100,100,100],[70,70,70],[50,50,50],[50,50,50]] },
  { model: 'SM-F976NK', petname: '갤럭시 Z Fold8 Ultra', red: false,
    groups: [[150,100,100],[100,100,100],[50,50,50],[50,50,50]] },
  { model: 'SM-F971NK', petname: '갤럭시 Z Fold8', red: false,
    groups: [[150,100,100],[100,70,70],[50,50,50],[50,50,50]] },
  { model: 'SM-F776NK', petname: '갤럭시 Z Flip8', red: false,
    groups: [[150,100,100],[100,100,100],[50,50,50],[50,50,50]] },
  { model: 'SM-S942NK', petname: '갤럭시 S26', red: false,
    groups: [[100,100,100],[70,70,70],[50,50,50],[50,50,50]] },
  { model: 'SM-S947NK', petname: '갤럭시 S26 플러스', red: false,
    groups: [[100,100,100],[70,70,70],[50,50,50],[50,50,50]] },
  { model: 'SM-S948NK', petname: '갤럭시 S26 울트라', red: false,
    groups: [[100,100,100],[70,70,70],[50,50,50],[50,50,50]] },
  { model: 'AIP17', petname: '아이폰 17', red: false,
    groups: [[100,100,100],[70,70,70],[50,50,50],[50,50,50]] },
  { model: 'AIP17P', petname: '아이폰 17 프로', red: false,
    groups: [[100,100,100],[70,70,70],[50,50,50],[50,50,50]] },
  { model: 'AIP17PM', petname: '아이폰 17 프로 맥스', red: false,
    groups: [[100,100,100],[70,70,70],[50,50,50],[50,50,50]] },
  { model: 'AIPA', petname: '아이폰 에어', red: false,
    groups: [[100,100,100],[70,70,70],[50,50,50],[50,50,50]] },
  { model: 'SM-F966NK', petname: '갤럭시 Z Fold7', red: true,
    groups: [[100,100,100],[70,70,70],[50,50,50],[50,50,50]] },
  { model: 'SM-F766NK', petname: '갤럭시 Z Flip7', red: true,
    groups: [[100,100,100],[70,70,70],[50,50,50],[50,50,50]] },
  { model: 'SM-S937NK', petname: '갤럭시 S25 엣지', red: true,
    groups: [[100,100,100],[70,70,70],[50,50,50],[50,50,50]] },
  { model: 'SM-S931NK', petname: '갤럭시 S25', red: true,
    groups: [[100,100,100],[70,70,70],[50,50,50],[50,50,50]] },
  { model: 'SM-S936NK', petname: '갤럭시 S25 플러스', red: true,
    groups: [[100,100,100],[70,70,70],[50,50,50],[50,50,50]] },
  { model: 'SM-S938NK', petname: '갤럭시 S25 울트라', red: true,
    groups: [[100,100,100],[70,70,70],[50,50,50],[50,50,50]] },
  { model: 'SM-S741NK', petname: '갤럭시 S26 FE', red: false,
    groups: [[100,100,100],[70,70,70],[50,50,50],[50,50,50]] },
  { model: 'AIP17E', petname: '아이폰 17e', red: true,
    groups: [[100,100,100],[50,50,50],[50,50,50],[50,50,50]] },
  { model: 'SM-S731NK', petname: '갤럭시 S25 FE', red: true,
    groups: [[100,100,100],[50,50,50],[50,50,50],[50,50,50]] },
  { model: 'SM-A376NK', petname: '갤럭시 A37 5G', red: true,
    groups: [[150,100,100],[150,100,100],[150,100,100],[80,80,50]] },
  { model: 'SM-A366NK', petname: '갤럭시 A36 5G', red: true,
    groups: [[150,100,100],[150,100,100],[150,100,100],[80,80,50]] },
  { model: 'SM-A276K', petname: '갤럭시 Jump 5', red: true,
    groups: [[150,100,100],[150,100,100],[150,100,100],[80,80,50]] },
  { model: 'SM-M366K', petname: '갤럭시 Jump 4', red: true,
    groups: [[150,100,100],[150,100,100],[150,100,100],[80,80,50]] },
  { model: 'MI-RMN14K', petname: '레드미 노트 14S 5G', red: false,
    groups: [[100,50,50],[100,50,50],[100,50,50],[100,50,50]] },
  { model: 'XT2601-2K', petname: '모토로라 엣지70', red: false,
    groups: [[100,50,50],[100,50,50],[100,50,50],[100,50,50]] },
  { model: 'XT2621-4K', petname: '모토로라 g77', red: false,
    groups: [[100,50,50],[100,50,50],[100,50,50],[100,50,50]] },
  { model: 'XT2529-2K', petname: '모토로라 G56 5G', red: true,
    groups: [[100,50,50],[100,50,50],[100,50,50],[100,50,50]] },
  { model: 'SM-A185NK-KP', petname: '산리오캐릭터즈 키즈폰', red: false,
    groups: [[100,50,50],[100,50,50],[100,50,50],[100,50,50]] },
  { model: 'SM-A185NK', petname: '갤럭시 A18', red: false,
    groups: [[100,50,50],[100,50,50],[100,50,50],[100,50,50]] },
  { model: 'SM-A175NK-KP', petname: '폼폼푸린 키즈폰', red: false,
    groups: [[100,50,50],[100,50,50],[100,50,50],[100,50,50]] },
  { model: 'SM-A175NK', petname: '갤럭시 A17', red: false,
    groups: [[100,50,50],[100,50,50],[100,50,50],[100,50,50]] },
  { model: 'AT-M130K', petname: '시나모롤 키즈폰', red: false,
    groups: [[100,50,50],[100,50,50],[100,50,50],[100,50,50]] },
  { model: 'MI-RM14CK', petname: '레드미 14C', red: false,
    groups: [[100,50,50],[100,50,50],[100,50,50],[100,50,50]] },
  { model: 'Z2339K', petname: 'ZTE 블레이드 폴더', red: false,
    groups: [[100,50,50],[100,50,50],[100,50,50],[100,50,50]] }
];

/* 사진 단가(천 원) → 저장 단가(원). 매장 차감(010 −4만 · MNP/기변 −3만)을 뺍니다. */
function dec2026Unit(photoValue, joinType) {
  const cut = DEC_2026_MRA01_CUTS[joinType] != null ? DEC_2026_MRA01_CUTS[joinType] : DEC_2026_MRA01_CUT;
  return Math.round(Number(photoValue) || 0) * 1000 - cut;
}

/* MODEL_MASTER(상수) 에서 같은 기기를 찾습니다 — K 표기·코드만 다른 같은 모델도 포함 */
function modelMasterSeed(model, petname) {
  const key = modelCodeKey(model || petname);
  const exact = MODEL_MASTER.find(function (m) { return modelCodeKey(m.model) === key; });
  if (exact) return exact;
  let hit = null;
  let best = 0;
  let tied = false;
  MODEL_MASTER.forEach(function (m) {
    const s = modelMatchScore(model || '', petname || '', m);
    if (s > best) { best = s; hit = m; tied = false; }
    else if (s && s === best) tied = true;
  });
  return best >= 70 && !tied ? hit : null;
}

/* 예시 정책·단가를 DB에 채웁니다. (이미 있으면 건드리지 않음) */
function seedPolicyCards(db) {
  db = db || DB;
  if (!db) return;
  const month = monthKey(todayISO());
  if (!Array.isArray(db.policies)) db.policies = [];
  if (!Array.isArray(db.unitPrices)) db.unitPrices = [];
  if (db.policies.some(function (p) { return p.code === 'MRA-03'; })) return;

  const now = new Date().toISOString();
  const start = month + '-01';
  POLICY_CARDS.forEach(function (p, i) {
    db.policies.push({
      id: 'pol-' + p.code, code: p.code, name: p.name, channel: p.channel,
      startDate: p.code === '2611-서부-소매-02-01' ? '2026-11-24' : start,
      endDate: p.code === '2611-서부-소매-02-01' ? '2026-11-30' : '',
      joinTypes: p.code === '2611-서부-소매-02-01' ? ['MNP', '기변'] : ['010', 'MNP', '기변'],
      contract: p.contract, supportTypes: p.supportTypes, planLimit: '', confirmCondition: '',
      guide: p.guide, extraSupportTiers: [], order: i + 1,
      createdAt: now, updatedAt: now, demo: true
    });
  });
  ensurePolicyUnitSeed(db, true);
}

/*
 * 실제 단가 시드를 DB에 채웁니다.
 *   · 이미 있는 행(같은 달·정책·구간·모델)은 절대 덮어쓰지 않습니다. → 사용자가 고친 단가가 남습니다.
 *   · 기본 정책(MRA-03 · MRA-01 · MRA-00-01)이 없을 때만 새로 넣습니다.
 *   · 한 번 채우면 unitSeedVersion 으로 다시 채우지 않습니다.
 */
function ensurePolicyUnitSeed(db, demoRows) {
  db = db || DB;
  if (!db) return 0;
  if (Number(db.unitSeedVersion || 0) >= POLICY_UNIT_SEED_VERSION) return 0;
  // 이 시드의 단가는 telnara-SC 2026-11 화면에서 읽은 값입니다. 달이 바뀌어도 2026-11 자리에 남깁니다.
  const month = POLICY_UNIT_SEED_MONTH;
  const now = new Date().toISOString();
  if (!Array.isArray(db.policies)) db.policies = [];
  if (!Array.isArray(db.unitPrices)) db.unitPrices = [];

  POLICY_CARDS.forEach(function (p) {
    if (db.policies.some(function (x) { return x && x.code === p.code; })) return;
    db.policies.push({
      id: 'pol-' + p.code, code: p.code, name: p.name, channel: p.channel,
      startDate: p.code === '2611-서부-소매-02-01' ? '2026-11-24' : month + '-01',
      endDate: p.code === '2611-서부-소매-02-01' ? '2026-11-30' : '',
      joinTypes: p.code === '2611-서부-소매-02-01' ? ['MNP', '기변'] : ['010', 'MNP', '기변'],
      contract: p.contract, supportTypes: p.supportTypes, planLimit: '', confirmCondition: '',
      guide: p.guide, extraSupportTiers: [], order: (db.policies.length || 0) + 1,
      createdAt: now, updatedAt: now, demo: demoRows === true, source: 'telnara-2026-11'
    });
  });

  const byKey = {};
  db.unitPrices.forEach(function (r) {
    if (!r) return;
    byKey[[r.month, r.code, r.segment, String(r.model || '').toUpperCase()].join('|')] = r;
  });
  let added = 0;
  const put = function (code, model, petname, values, disabled, updateDemo) {
    SEGMENT_KEYS.forEach(function (seg, i) {
      const key = [month, code, seg, String(model).toUpperCase()].join('|');
      const v = values[i] || [0, 0, 0];
      const existing = byKey[key];
      if (existing) {
        // 예전 예시(데모) 단가만 실제 값으로 맞춥니다. 사용자가 고친 행(demo=false)은 그대로 둡니다.
        if (updateDemo && existing.demo === true && !existing.disabled) {
          existing.p010 = Number(v[0]) || 0;
          existing.mnp = Number(v[1]) || 0;
          existing.change = Number(v[2]) || 0;
          existing.source = 'telnara-2026-11';
        }
        return;
      }
      db.unitPrices.push({
        id: uid('up'), month: month, code: code, segment: seg, model: model, petname: petname,
        p010: Number(v[0]) || 0, mnp: Number(v[1]) || 0, change: Number(v[2]) || 0,
        disabled: !!disabled, source: 'telnara-2026-11', demo: demoRows === true, createdAt: now
      });
      byKey[key] = true;
      added += 1;
    });
  };

  Object.keys(POLICY_UNIT_SEED).forEach(function (model) {
    const m = POLICY_UNIT_SEED[model];
    Object.keys(m.policies).forEach(function (code) {
      put(code, model, m.petname, m.policies[code], false, true);
    });
  });
  // 단가가 확인되지 않은 아이폰 라인업 — 모델·구간만 잡아 두고 미운영(0)으로 비워 둡니다.
  const zeroTiers = SEGMENT_KEYS.map(function () { return [0, 0, 0]; });
  UNPRICED_MODELS.forEach(function (model) {
    const master = modelMasterSeed(model) || {};
    put('MRA-03', model, master.petname || '', zeroTiers, true);
    put('MRA-01', model, master.petname || '', zeroTiers, true);
  });

  db.unitSeedVersion = POLICY_UNIT_SEED_VERSION;
  return added;
}

/*
 * 2026-12 MRA-01 단가를 DB에 채웁니다.
 *   · 이미 있는 행은 그대로 둡니다(사용자가 고친 값 보호). 시스템이 깔아 둔 예시 행(demo)만 12월 값으로 맞춥니다.
 *   · 다른 달(2026-11 등)의 단가는 건드리지 않습니다.
 *   · 정책 카드(MRA-01)가 없으면 만들고, 시스템이 만든 카드면 12월 기준으로 기간·지급기준을 맞춥니다.
 */
function ensureDecemberMRA01Seed(db) {
  db = db || DB;
  if (!db) return 0;
  if (Number(db.decSeedVersion || 0) >= DEC_2026_MRA01_SEED_VERSION) return 0;
  const month = DEC_2026_MRA01_MONTH;
  const code = DEC_2026_MRA01_CODE;
  const now = new Date().toISOString();
  if (!Array.isArray(db.policies)) db.policies = [];
  if (!Array.isArray(db.unitPrices)) db.unitPrices = [];

  const card = db.policies.find(function (p) { return p && p.code === code; });
  if (!card) {
    db.policies.push({
      id: 'pol-' + code, code: code, name: '소매 기본 정책', channel: '소매',
      startDate: month + '-01', endDate: '', joinTypes: ['010', 'MNP', '기변'],
      contract: '12/24', supportTypes: ['단말할인', '요금할인'], planLimit: '', confirmCondition: '',
      guide: DEC_2026_MRA01_GUIDE, extraSupportTiers: [], order: (db.policies.length || 0) + 1,
      createdAt: now, updatedAt: now, demo: true, source: 'telnara-2026-12'
    });
  } else if (card.demo === true) {
    // 시스템이 깔아 둔 카드만 12월 기준으로 맞춥니다. (사용자가 고친 카드는 그대로)
    card.startDate = month + '-01';
    card.guide = DEC_2026_MRA01_GUIDE;
    card.supportTypes = ['단말할인', '요금할인'];
    card.joinTypes = ['010', 'MNP', '기변'];
    card.source = 'telnara-2026-12';
    card.updatedAt = now;
  }

  const byKey = {};
  db.unitPrices.forEach(function (r) {
    if (!r) return;
    byKey[[r.month, r.code, r.segment, String(r.model || '').toUpperCase()].join('|')] = r;
  });
  let added = 0;
  DEC_2026_MRA01_ROWS.forEach(function (item) {
    const note = item.red ? DEC_2026_MRA01_NOTE : '';
    SEGMENT_KEYS.forEach(function (seg, i) {
      const group = item.groups[DEC_2026_MRA01_SEG_MAP[i]] || [0, 0, 0];
      const v = [dec2026Unit(group[0], '010'), dec2026Unit(group[1], 'MNP'), dec2026Unit(group[2], '기변')];
      const key = [month, code, seg, String(item.model).toUpperCase()].join('|');
      const existing = byKey[key];
      if (existing) {
        if (existing.demo === true) {
          existing.p010 = v[0]; existing.mnp = v[1]; existing.change = v[2];
          if (!existing.petname) existing.petname = item.petname;
          existing.memo = note;
          existing.disabled = false;
          existing.source = 'telnara-2026-12';
        }
        return;
      }
      db.unitPrices.push({
        id: uid('up'), month: month, code: code, segment: seg, model: item.model, petname: item.petname,
        p010: v[0], mnp: v[1], change: v[2], memo: note, disabled: false,
        source: 'telnara-2026-12', demo: true, createdAt: now
      });
      byKey[key] = true;
      added += 1;
    });
  });

  // 모델 마스터 — 단가표에 있는 모델은 목록에서 고를 수 있게 이름만 올려 둡니다. (출고가는 확인 전까지 0)
  if (!Array.isArray(db.modelMaster)) db.modelMaster = [];
  const have = {};
  db.modelMaster.forEach(function (m) { if (m && m.model) have[modelCodeKey(m.model)] = true; });
  DEC_2026_MRA01_ROWS.forEach(function (item) {
    const key = modelCodeKey(item.model);
    if (have[key]) return;
    const src = modelMasterSeed(item.model, item.petname) || {};
    db.modelMaster.push({
      model: item.model, petname: item.petname,
      listPrice: amountNum(src.listPrice) || 0,
      priceSource: src.priceSource || '출고가 미확인 (2026-12 정책표)',
      source: 'telnara-2026-12'
    });
    have[key] = true;
  });

  db.decSeedVersion = DEC_2026_MRA01_SEED_VERSION;
  return added;
}

/* 모델 마스터 — 한 행에 여러 모델이 묶인 항목을 모델별로 나누고, K 표기만 다른 같은 모델을 하나로
   합친 뒤, MODEL_MASTER 에서 확인한 출고가를 채웁니다.
   · 시스템이 넣어 둔 항목(source 가 telnara- 로 시작하거나 비어 있음)은 확인된 값으로 맞춥니다.
   · 사용자가 넣은 출고가(0 이 아닌 값)는 그대로 둡니다. */
function ensureModelMaster(db) {
  db = db || DB;
  if (!db) return 0;
  if (!Array.isArray(db.modelMaster)) db.modelMaster = [];
  let changed = 0;
  // ① 그룹 표기 항목 → 모델별 항목
  const split = [];
  db.modelMaster.forEach(function (m) {
    if (!m || typeof m !== 'object') return;
    const model = String(m.model || '').trim();
    if (model && /[(),]/.test(model)) {
      const known = MODEL_GROUP_SPLIT[model.replace(/[\s\u00a0]/g, '').toUpperCase()];
      const parts = known || expandGroupModelCode(model).map(function (code) { return { model: code, petname: '' }; });
      if (parts.length > 1) {
        parts.forEach(function (p) {
          split.push(Object.assign({}, m, { model: p.model, petname: p.petname || '' }));
        });
        changed += 1;
        return;
      }
    }
    split.push(m);
  });
  // ② K 표기만 다른 같은 모델은 한 항목으로 (출고가가 확인된 쪽을 대표로)
  const merged = [];
  const pos = {};
  split.forEach(function (m) {
    if (!m || typeof m !== 'object') return;
    const model = String(m.model || '').trim();
    if (!model) { merged.push(m); return; }
    const key = modelCodeKey(model);
    if (pos[key] === undefined) { pos[key] = merged.length; merged.push(m); return; }
    const keep = merged[pos[key]];
    changed += 1;
    if (!amountNum(keep.listPrice) && amountNum(m.listPrice)) {
      m.petname = String(m.petname || keep.petname || '').trim();
      merged[pos[key]] = m;
      return;
    }
    if (!String(keep.petname || '').trim() && m.petname) keep.petname = m.petname;
    if (!String(keep.priceSource || '').trim() && m.priceSource) keep.priceSource = m.priceSource;
  });
  db.modelMaster = merged;
  // ③ MODEL_MASTER 의 확인된 출고가·출처 채우기 (없는 모델은 목록에 추가)
  const idx = {};
  db.modelMaster.forEach(function (m, i) {
    if (!m || !m.model) return;
    const k = modelCodeKey(m.model);
    if (idx[k] === undefined) idx[k] = i;
  });
  MODEL_MASTER.forEach(function (src) {
    const key = modelCodeKey(src.model);
    const want = amountNum(src.listPrice) || 0;
    const at = idx[key];
    if (at === undefined) {
      db.modelMaster.push({ model: src.model, petname: src.petname, listPrice: want, priceSource: src.priceSource || '', source: 'telnara-2026-12' });
      idx[key] = db.modelMaster.length - 1;
      changed += 1;
      return;
    }
    const m = db.modelMaster[at];
    if (!m) return;
    if (!String(m.petname || '').trim() && src.petname) { m.petname = src.petname; changed += 1; }
    const system = !String(m.source || '').trim() || String(m.source).indexOf('telnara-') === 0;
    if (system) {
      if (amountNum(m.listPrice) !== want || String(m.priceSource || '') !== String(src.priceSource || '')) {
        m.listPrice = want;
        m.priceSource = src.priceSource || '';
        changed += 1;
      }
    } else if (!amountNum(m.listPrice) && want) {
      m.listPrice = want;
      m.priceSource = src.priceSource || '';
      changed += 1;
    }
  });
  return changed;
}

/* -------------------------------- 조회/집계 -------------------------------- */
/* ---------------------- 고객 표시 도우미 (통신사·가입유형·개통횟수) ---------------------- */
const CARRIER_OPTIONS = [{ value: '', label: '선택 안 함' }].concat(CARRIERS.map(function (c) { return { value: c, label: c }; }));
function carrierOptionsHtml(selected, placeholder) {
  let html = '<option value="">' + esc(placeholder || '선택 안 함') + '</option>';
  CARRIERS.forEach(function (c) {
    html += '<option value="' + esc(c) + '"' + (c === selected ? ' selected' : '') + '>' + esc(c) + '</option>';
  });
  return html;
}
function carrierOf(c) { return String((c && (c.currentCarrier || c.carrier)) || '').trim(); }
function prevCarrierOf(c) { return String((c && c.prevCarrier) || '').trim(); }
/* 이전 → 현 통신사 (같거나 한쪽만 있으면 하나만) */
function carrierPath(c) {
  const prev = prevCarrierOf(c);
  const cur = carrierOf(c);
  if (prev && cur && prev !== cur) return prev + ' → ' + cur;
  return cur || prev || '—';
}
function customerJoinType(c) {
  const jt = String((c && c.joinType) || '');
  return JOIN_TYPES.indexOf(jt) !== -1 ? jt : '';
}
function joinTypeTone(jt) {
  return jt === '010' ? 'info' : (jt === 'MNP' ? 'violet' : (jt === '기변' ? 'warn' : 'muted'));
}
function customerActivationCount(customerId) {
  if (!customerId) return 0;
  return (DB.activations || []).filter(function (a) { return a && a.customerId === customerId; }).length;
}
/* 고객관리 월별·연간 보기 — 한 달의 신규 고객과 방문(상담·개통·예약) 고객 */
function customerMonthStats(key) {
  const newIds = {};
  const visitIds = {};
  DB.customers.forEach(function (c) {
    const d = c.joinDate || (c.createdAt || '').slice(0, 10);
    if (monthKey(d) === key) newIds[c.id] = true;
  });
  DB.consultations.forEach(function (s) { if (s && monthKey(s.date) === key) visitIds[s.customerId] = true; });
  DB.activations.forEach(function (a) { if (a && monthKey(a.date) === key) visitIds[a.customerId] = true; });
  DB.reservations.forEach(function (r) { if (r && r.status !== '취소' && monthKey(r.date) === key) visitIds[r.customerId] = true; });
  const ids = {};
  Object.keys(newIds).forEach(function (id) { if (id) ids[id] = true; });
  Object.keys(visitIds).forEach(function (id) { if (id) ids[id] = true; });
  return {
    newCount: Object.keys(newIds).length,
    visitCount: Object.keys(visitIds).length,
    newIds: newIds,
    visitIds: visitIds,
    ids: ids,
    count: Object.keys(ids).length
  };
}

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

/* ==========================================================================
   v22 — 생년월일 검색 · 다회 개통(재개통) 고객 강조 · 가족 고객 연결
   ========================================================================== */
/* 자주 쓰는 가족 관계 — 고객 등록/수정의 ‘관계’ 칸 */
const CUSTOMER_RELATIONS = ['부모', '자녀', '배우자', '형제·자매', '친인척', '기타'];

/* 예전 한 칸(c.family) 호환 — 사람이 읽기 좋은 ‘이름 (관계)’ 문자열을 만듭니다. */
function customerFamilyText(name, relation) {
  const n = String(name == null ? '' : name).trim();
  const r = String(relation == null ? '' : relation).trim();
  if (!n) return '';
  return r ? n + ' (' + r + ')' : n;
}
/* 연결된 가족 고객 — 지워졌거나 없으면 null */
function familyCustomerOf(c) {
  const id = c && c.familyCustomerId ? String(c.familyCustomerId) : '';
  return id ? customerById(id) : null;
}
/* 생년월일 검색 — YYYY-MM-DD · YYYYMMDD · YYMMDD · MMDD */
function customerBirthDigits(birth) {
  const d = digits(birth);
  if (d.length === 8) return d;
  if (d.length === 6) return '19' + d;   // 820708 처럼 두 자리 연도로 적힌 자료도 8자리로 맞춥니다.
  return '';
}
function birthQueryMatches(birth, query) {
  const b = customerBirthDigits(birth);
  if (!b) return false;
  const raw = String(query == null ? '' : query).trim();
  if (!raw || /[^0-9\-./\s]/.test(raw)) return false;   // 숫자·구분자만 (이름 검색과 겹치지 않게)
  const q = digits(raw);
  if (!q) return false;
  if (q.length === 8) return b === q;          // 1982-07-08 · 19820708
  if (q.length === 6) return b.slice(2) === q; // 820708 (YYMMDD)
  if (q.length === 4) return b.slice(4) === q; // 0708 (MMDD)
  return false;
}

/* 가족 고객 자동완성 — 이름·번호·생년월일로 기존 고객을 찾습니다. (본인 제외) */
function familySuggestCandidates(query, excludeId) {
  const q = String(query == null ? '' : query).trim();
  const dq = digits(q);
  const list = (DB.customers || []).filter(function (c) {
    if (!c || c.id === excludeId) return false;
    if (!q) return true;
    if (String(c.name || '').indexOf(q) !== -1) return true;
    if (dq && digits(c.phone).indexOf(dq) !== -1) return true;
    return birthQueryMatches(c.birth, q);
  });
  list.sort(function (a, b) {
    const d = customerActivationCount(b.id) - customerActivationCount(a.id);
    if (d) return d;
    return String(a.name || '').localeCompare(String(b.name || ''), 'ko');
  });
  return list;
}
function familyRelationOptionsHtml(selected) {
  const cur = String(selected == null ? '' : selected).trim();
  const list = [''].concat(CUSTOMER_RELATIONS);
  if (cur && list.indexOf(cur) === -1) list.push(cur);   // 예전에 직접 적어 둔 관계도 그대로 보여 줍니다.
  return list.map(function (r) {
    return '<option value="' + esc(r) + '"' + (r === cur ? ' selected' : '') + '>' + (r ? esc(r) : '선택 안 함') + '</option>';
  }).join('');
}
function familySuggestOptionsHtml(query, excludeId) {
  const list = familySuggestCandidates(query, excludeId);
  if (!list.length) {
    return '<div class="plan-suggest-empty">‘' + esc(query) + '’에 맞는 기존 고객이 없습니다. 이름만 적어 두어도 저장됩니다.</div>';
  }
  const shown = list.slice(0, 12);
  return shown.map(function (c) {
    const n = customerActivationCount(c.id);
    return '<button type="button" class="family-option' + (n >= 2 ? ' repeat' : '') + '" data-action="family-pick" data-id="' + esc(c.id) + '">' +
      '<strong>' + esc(c.name) + '</strong>' +
      '<span>' + esc(formatPhone(c.phone)) + '</span>' +
      (c.birth ? '<em>' + esc(fmtDate(c.birth)) + '</em>' : '') +
      '<i>' + n + '회</i></button>';
  }).join('') +
    (list.length > shown.length ? '<div class="plan-suggest-more">외 ' + (list.length - shown.length) + '명 · 검색어를 더 넣어 좁혀 보세요</div>' : '');
}
function familyLinkHtml(linked, typedName) {
  if (linked) {
    return '<span class="family-linked">✓ 기존 고객 연결됨 · ' + esc(linked.name) + ' · ' + esc(formatPhone(linked.phone)) +
      (linked.birth ? ' · ' + esc(fmtDate(linked.birth)) : '') + ' · 개통 ' + customerActivationCount(linked.id) + '회</span>' +
      '<button type="button" class="btn ghost small" data-action="family-unlink">연결 해제</button>';
  }
  if (String(typedName == null ? '' : typedName).trim()) {
    return '<span class="family-unlinked">직접 입력 · 기존 고객과 연결하지 않고 이름만 저장합니다</span>';
  }
  return '<span class="muted-text">기존 고객과 연결하지 않고 이름만 저장해도 됩니다.</span>';
}
/* 가족 고객 선택 + 관계 — 고객 등록/수정 창과 개통 창 안 신규 고객 등록이 같은 모양을 씁니다. */
function familyPickerHtml(opts) {
  opts = opts || {};
  const inputName = opts.inputName || 'familyName';
  const idName = opts.idName || 'familyCustomerId';
  const relName = opts.relationName || 'familyRelation';
  const linked = opts.customerId ? customerById(opts.customerId) : null;
  const name = linked ? linked.name : String(opts.name == null ? '' : opts.name);
  return '<div class="field full" data-family-picker' +
      ' data-name-input="' + esc(inputName) + '" data-id-input="' + esc(idName) + '" data-rel-input="' + esc(relName) + '"' +
      ' data-self-id="' + esc(opts.selfId || '') + '">' +
      '<span>' + esc(opts.label || '기고객 · 가족 관계') + '</span>' +
      '<div class="family-grid">' +
        '<div class="family-pick">' +
          '<input type="text" class="family-input" name="' + esc(inputName) + '" autocomplete="off" value="' + esc(name) + '"' +
            ' placeholder="이름 · 번호 · 생년월일로 기존 고객 찾기" aria-label="가족 고객 선택">' +
          '<input type="hidden" name="' + esc(idName) + '" value="' + esc(linked ? linked.id : '') + '">' +
        '</div>' +
        '<label class="family-relation"><span>관계</span><select name="' + esc(relName) + '" aria-label="가족 관계">' +
          familyRelationOptionsHtml(opts.relation) + '</select></label>' +
      '</div>' +
      '<div class="plan-suggest family-suggest" data-family-suggest hidden></div>' +
      '<div class="family-link" data-family-link>' + familyLinkHtml(linked, name) + '</div>' +
      '<span class="hint">이름을 치면 기존 고객이 쭉 뜨고, 고르면 그 고객과 정확히 연결됩니다. 목록에 없으면 이름만 적어 두어도 됩니다.</span>' +
    '</div>';
}

/* --- 가족 선택 칸 동작 (입력·선택·해제) --- */
function familyPickerOf(root) {
  if (!root) return null;
  if (root.getAttribute && root.getAttribute('data-family-picker') != null) return root;
  return root.querySelector ? root.querySelector('[data-family-picker]') : null;
}
function familyPickerFields(box) {
  return {
    name: (box && box.getAttribute('data-name-input')) || 'familyName',
    id: (box && box.getAttribute('data-id-input')) || 'familyCustomerId',
    rel: (box && box.getAttribute('data-rel-input')) || 'familyRelation'
  };
}
function familyLinkRender(root) {
  const box = familyPickerOf(root);
  if (!box) return;
  const f = familyPickerFields(box);
  const link = box.querySelector('[data-family-link]');
  const inp = box.querySelector('[name="' + f.name + '"]');
  const hid = box.querySelector('[name="' + f.id + '"]');
  if (!link) return;
  const linked = hid && hid.value ? customerById(hid.value) : null;
  link.innerHTML = familyLinkHtml(linked, inp ? inp.value : '');
}
function familySuggestRender(root) {
  const box = familyPickerOf(root);
  if (!box) return;
  const f = familyPickerFields(box);
  const inp = box.querySelector('[name="' + f.name + '"]');
  const sug = box.querySelector('[data-family-suggest]');
  if (!inp || !sug) return;
  sug.innerHTML = familySuggestOptionsHtml(inp.value, box.getAttribute('data-self-id') || '');
  sug.hidden = false;
}
function familyApplyPick(root, id) {
  const box = familyPickerOf(root);
  const c = customerById(id);
  if (!box || !c) return;
  const f = familyPickerFields(box);
  const inp = box.querySelector('[name="' + f.name + '"]');
  const hid = box.querySelector('[name="' + f.id + '"]');
  const sug = box.querySelector('[data-family-suggest]');
  if (inp) inp.value = c.name;
  if (hid) hid.value = c.id;
  if (sug) sug.hidden = true;
  familyLinkRender(root);
}
function familyPickerReset(root) {
  const box = familyPickerOf(root);
  if (!box) return;
  const f = familyPickerFields(box);
  ['[name="' + f.name + '"]', '[name="' + f.id + '"]', '[name="' + f.rel + '"]'].forEach(function (sel) {
    const el = box.querySelector(sel);
    if (el) el.value = '';
  });
  const sug = box.querySelector('[data-family-suggest]');
  if (sug) { sug.innerHTML = ''; sug.hidden = true; }
  familyLinkRender(root);
}
function familyPickerBind(root) {
  const box = familyPickerOf(root);
  if (!box || box.dataset.bound === '1') return;
  const f = familyPickerFields(box);
  const inp = box.querySelector('[name="' + f.name + '"]');
  const hid = box.querySelector('[name="' + f.id + '"]');
  const sug = box.querySelector('[data-family-suggest]');
  if (!inp || !sug) return;
  box.dataset.bound = '1';
  // 목록 항목은 mousedown 순간에 바로 선택합니다. (입력칸 blur 로 목록이 닫혀도 선택이 빠지지 않음)
  sug.addEventListener('mousedown', function (e) {
    e.preventDefault();
    const opt = e.target.closest ? e.target.closest('.family-option') : null;
    if (opt && opt.dataset.id) familyApplyPick(root, opt.dataset.id);
  });
  inp.addEventListener('focus', function () { familySuggestRender(root); });
  inp.addEventListener('input', function () {
    const linked = hid && hid.value ? customerById(hid.value) : null;
    if (hid && hid.value && (!linked || linked.name !== inp.value.trim())) hid.value = '';
    familySuggestRender(root);
    familyLinkRender(root);
  });
  inp.addEventListener('keydown', function (e) { if (e.key === 'Escape') sug.hidden = true; });
  inp.addEventListener('blur', function () { setTimeout(function () { sug.hidden = true; }, 200); });
}
ACTIONS['family-pick'] = function (el) {
  familyApplyPick(el.closest('form') || el.closest('[data-family-picker]'), el.dataset.id);
};
ACTIONS['family-unlink'] = function (el) {
  const root = el.closest('form') || el.closest('[data-family-picker]');
  const box = familyPickerOf(root);
  if (!box) return;
  const hid = box.querySelector('[name="' + familyPickerFields(box).id + '"]');
  if (hid) hid.value = '';
  familyLinkRender(root);
};

/* 직전 개통일로부터 지난 날수 (180일 이내 기변 · 730일 초과 장기기변 판정)
   · 지금 고치는 건(excludeId)은 빼고, 개통일보다 앞선 가장 최근 개통을 봅니다. */
function prevActivationDays(customerId, excludeId, dateISO) {
  const id = String(customerId || '');
  if (!id) return null;
  const base = String(dateISO || todayISO()).slice(0, 10);
  let best = '';
  (DB.activations || []).forEach(function (a) {
    if (!a || a.customerId !== id || a.id === excludeId) return;
    const d = String(a.date || '').slice(0, 10);
    if (!d || d > base) return;
    if (d > best) best = d;
  });
  if (!best) return null;
  return Math.max(0, Math.round((parseISO(base) - parseISO(best)) / 86400000));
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

/* ------------------------- 중고폰 매입·매출 정산 ------------------------- */
const USED_SETTLE_METHODS = ['송금', '할부수납'];

function isUsedPhone(c) { return !!c && c.kind === '중고폰'; }
function usedPhoneMoney(c, key) {
  const v = Number(c && c[key]);
  return isFinite(v) ? Math.round(v) : 0;
}
function usedPhoneBuy(c) { return usedPhoneMoney(c, 'buyPrice'); }
function usedPhoneSettle(c) { return usedPhoneMoney(c, 'settleAmount'); }
/* 차액 = 수납·송금 금액(매출) − 매입단가 */
function usedPhoneDiff(c) { return usedPhoneSettle(c) - usedPhoneBuy(c); }
function usedPhoneMethod(c) {
  return c && USED_SETTLE_METHODS.indexOf(c.settleMethod) !== -1 ? c.settleMethod : '';
}
function usedPhoneTotals() {
  const list = DB.cards.filter(isUsedPhone);
  const t = { count: list.length, done: 0, buy: 0, settle: 0, send: 0, install: 0, missing: 0 };
  list.forEach(function (c) {
    const buy = usedPhoneBuy(c);
    const settle = usedPhoneSettle(c);
    t.buy += buy;
    t.settle += settle;
    if (usedPhoneMethod(c) === '송금') t.send += settle;
    else if (usedPhoneMethod(c) === '할부수납') t.install += settle;
    if (!buy && !settle) t.missing += 1;
    if (c.status === '완료') t.done += 1;
  });
  t.diff = t.settle - t.buy;
  t.rate = t.buy > 0 ? Math.round(t.diff / t.buy * 1000) / 10 : 0;
  return t;
}

function monthlyStats(key) {
  const inMonth = function (iso) { return iso && monthKey(iso) === key; };
  const newCustomers = DB.customers.filter(function (c) {
    const d = c.joinDate || (c.createdAt || '').slice(0, 10);
    return inMonth(d);
  }).length;
  const wireless = DB.activations.filter(function (a) { return a.type === '무선' && inMonth(a.date); }).length;
  const wiredList = DB.activations.filter(function (a) { return a.type === '유선' && actInMonth(a, key); });
  const wiredT = actTotals(wiredList);
  const wired = wiredT.count;
  const wiredPending = DB.activations.filter(function (a) { return a.type === '유선' && !wiredIsDone(a); }).length;
  const consults = DB.consultations.filter(function (s) { return inMonth(s.date); }).length;
  return {
    newCustomers: newCustomers, wireless: wireless, wired: wired,
    wiredScore: wiredT.score, wiredMargin: wiredT.margin, wiredPending: wiredPending,
    consults: consults
  };
}

function dayItems(iso) {
  const items = [];
  // 개통 건의 요금제 변경 가능일 (개통일 + 124/184일) — 건을 고치거나 지우면 달력도 함께 바뀝니다.
  DB.activations.forEach(function (a) {
    const info = planChangeInfo(a);
    if (info.keep !== '변경' || info.date !== iso) return;
    items.push({
      kind: 'plan', id: a.id, time: '', title: '요금제 변경 가능',
      customerId: a.customerId,
      memo: [a.device, a.plan, a.planChangePlan ? '변경 예정 ' + a.planChangePlan : ''].filter(Boolean).join(' · ')
    });
  });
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
  if (typeof closeAskPop === 'function') closeAskPop();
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

/* ------------------------------ 확인 팝업(작은 창) ------------------------------
   · 개통 등록 창(<dialog>) 위에서도 눌리도록, 열려 있는 대화상자 안에 붙입니다.
   · 물어보기만 하고, 고르면 onYes / onNo 를 부릅니다. (화면을 닫지 않음)
   ------------------------------------------------------------------------------ */
function closeAskPop() {
  const el = document.getElementById('ask-pop');
  if (el && el.parentNode) el.parentNode.removeChild(el);
}
function askPop(opts) {
  opts = opts || {};
  if (typeof document === 'undefined' || !document.body) return;
  closeAskPop();
  const dlg = document.getElementById('modal');
  const host = dlg && dlg.open ? dlg : document.body;
  const el = document.createElement('div');
  el.id = 'ask-pop';
  el.className = 'ask-pop';
  el.innerHTML = '<div class="ask-card" role="dialog" aria-modal="true" aria-labelledby="ask-title">' +
      '<h3 id="ask-title">' + esc(opts.title || '확인') + '</h3>' +
      (opts.body ? '<div class="ask-body">' + opts.body + '</div>' : '') +
      '<div class="ask-actions">' +
        '<button type="button" class="btn ghost" data-ask="no">' + esc(opts.noLabel || '아니오') + '</button>' +
        '<button type="button" class="btn primary" data-ask="yes">' + esc(opts.yesLabel || '예') + '</button>' +
      '</div>' +
    '</div>';
  el.addEventListener('click', function (e) {
    if (e.target === el) { closeAskPop(); return; }
    const btn = e.target.closest ? e.target.closest('[data-ask]') : null;
    if (!btn) return;
    const yes = btn.getAttribute('data-ask') === 'yes';
    closeAskPop();
    if (yes && typeof opts.onYes === 'function') opts.onYes();
    if (!yes && typeof opts.onNo === 'function') opts.onNo();
  });
  host.appendChild(el);
  const first = el.querySelector('[data-ask="yes"]');
  if (first) setTimeout(function () { try { first.focus({ preventScroll: true }); } catch (e) { try { first.focus(); } catch (e2) {} } }, 20);
  return el;
}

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
  const headers = ['이름', '연락처', '이전통신사', '현통신사', '가입유형', '개통횟수', '기고객·가족관계', '상태', '성향태그', '성향·주의사항', '최근 개통 단말기', '가입일', '최근 상담일', '진행 중 업무'];
  const rows = DB.customers.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'ko'); }).map(function (c) {
    const snap = customerSnapshot(c);
    return [
      c.name, formatPhone(c.phone), prevCarrierOf(c), carrierOf(c), customerJoinType(c), customerActivationCount(c.id) + '회', c.family || '', c.status, (c.tags || []).join(' '), c.memo || '',
      snap.lastDevice ? snap.lastDevice.device + ' (' + fmtDate(snap.lastDevice.date) + ')' : '',
      c.joinDate || '', snap.consults[0] ? fmtDate(snap.consults[0].date) : '', snap.pendingCount + '건'
    ];
  });
  const lines = [headers].concat(rows).map(function (row) { return row.map(csvCell).join(','); });
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  downloadBlob(blob, '고객목록_' + todayISO() + '.csv');
}

/* ==========================================================================
   엑셀(.xlsx) 내보내기 — 라이브러리 없이 OOXML(zip)을 직접 만듭니다.
   · 시트(표) 11개를 워크시트로 나눠 담습니다. (구글 시트 백업과 같은 순서·열)
   · 전화번호·날짜처럼 0으로 시작하거나 글자로 보여야 하는 값은 텍스트(문자열) 셀,
     금액·점수는 숫자 셀로 넣습니다. (엑셀에서 합계·정렬이 됩니다)
   · zip 은 무압축(store) 방식이라 브라우저 압축 API 없이도 오프라인·PWA에서 그대로 동작합니다.
   · 자료는 읽기만 합니다. (DB 값을 하나도 바꾸지 않음)
   ========================================================================== */
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/* 내보내는 표의 열 이름 — apps-script/Code.gs 의 SHEETS 와 같은 순서입니다. */
const XLSX_SHEETS = {
  '고객': ['ID', '고객명', '전화번호', '이전통신사', '현통신사', '가입유형', '개통횟수', '기고객·가족관계', '상태', '성향태그', '성향메모', '최근단말기', '가입일', '생년월일', '주소'],
  '개통': [
    'ID', '구분', '고객ID', '고객명', '단말기/상품', '요금제', '번호', '개통일', '상태', '메모',
    '모델명', '펫네임', '가입유형', '지원금유형', '요금제구간', '출고가', '공통지원금', '추가지원금', '고객결제',
    '할부금매장추가지원', '할부원금', '유심비', '추가대납', '리베합계', '세금', '세전마진', '총마진', '판매자', '점수', '정책',
    '요금제유지/변경', '요금제기준일', '요금제변경가능일', '변경예정요금제', '대납송금구분', '대납송금금액',
    '연동중고폰모델', '연동중고폰매입', '연동중고폰매출', '연동중고폰차액', '기본점수', '가점', '개통마진(세후)', '합산총마진', '개통유형',
    '실적구분', '부가서비스', '보험', '제휴카드완료', '제휴카드완료일',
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
  '모델마스터': ['모델명', '펫네임', '출고가', '출고가출처', '비고']
};
/* 금액 열 — 엑셀에서 천 단위 쉼표로 보이게(합계·정렬 가능) */
const XLSX_MONEY_COLS = {
  '개통': ['출고가', '공통지원금', '추가지원금', '고객결제', '할부금매장추가지원', '할부원금', '유심비', '추가대납', '리베합계', '세금', '세전마진', '총마진',
    '대납송금금액', '연동중고폰매입', '연동중고폰매출', '연동중고폰차액', '개통마진(세후)', '합산총마진',
    '유선리베1', '유선리베2', '유선리베3', '유선리베4', '유선리베5', '사은품금액', '사은품돌려받기', '현금입금', '위약금지원'],
  '변경대납': ['금액'],
  '악세사리': ['금액'],
  '제휴중고폰': ['매입단가', '수납·송금금액'],
  '정책단가': ['010', 'MNP', '기변'],
  '모델마스터': ['출고가']
};
/* 점수 열 — 소수(2.5점 등)가 잘리지 않게 따로 서식 */
const XLSX_SCORE_COLS = {
  '개통': ['점수', '기본점수', '가점', '유선점수']
};

function xlsxAmount(v) {
  if (v === '' || v == null) return '';
  const n = Number(v);
  return isFinite(n) ? n : '';
}

/* 화면에 있는 지금 자료로 표 11개를 만듭니다. (DB 는 읽기만 함) */
function xlsxTables() {
  const customers = DB.customers || [];
  const activations = DB.activations || [];
  const changes = DB.changes || [];
  const accessories = DB.accessories || [];
  const cards = DB.cards || [];
  const consults = DB.consultations || [];
  const reservations = DB.reservations || [];
  const events = DB.events || [];
  const policies = DB.policies || [];
  const unitPrices = DB.unitPrices || [];
  const modelMaster = DB.modelMaster || [];

  const nameById = {};
  customers.forEach(function (c) { if (c && c.id) nameById[c.id] = c.name || ''; });
  const actCountById = {};
  activations.forEach(function (a) { if (a && a.customerId) actCountById[a.customerId] = (actCountById[a.customerId] || 0) + 1; });
  const nameOf = function (id) { return id ? (nameById[id] || '고객 미지정') : '고객 미지정'; };
  const s = function (v) { return v == null ? '' : String(v); };
  const todayKey = todayISO();
  const policyNameByCode = {};
  policies.forEach(function (p) { if (p && p.code) policyNameByCode[p.code] = p.name || ''; });

  const lastDevice = function (c) {
    const list = activations.filter(function (a) { return a && a.customerId === c.id; }).sort(byDateDesc('date'));
    if (list.length && s(list[0].device)) return s(list[0].device) + (list[0].date ? ' (' + s(list[0].date) + ')' : '');
    if (c.deviceName) return s(c.deviceName) + (c.deviceDate ? ' (' + s(c.deviceDate) + ')' : '');
    return '';
  };

  const rows = {};

  rows['고객'] = customers.slice().sort(function (a, b) { return s(a.name).localeCompare(s(b.name), 'ko'); }).map(function (c) {
    return [
      s(c.id), s(c.name), formatPhone(c.phone),
      prevCarrierOf(c), carrierOf(c), customerJoinType(c),
      actCountById[c.id] || 0, s(c.family), s(c.status),
      Array.isArray(c.tags) ? c.tags.join(' / ') : s(c.tags),
      s(c.memo), lastDevice(c), s(c.joinDate), s(c.birth), s(c.address)
    ];
  });

  rows['개통'] = activations.slice().sort(function (a, b) { return s(b.date).localeCompare(s(a.date)); }).map(function (a) {
    const codes = Array.isArray(a.policyCodes) ? a.policyCodes : [];
    const names = codes.map(function (code) {
      return code ? code + (policyNameByCode[code] ? ' ' + policyNameByCode[code] : '') : '';
    }).filter(function (v) { return !!v; });
    const reb = wiredRebatesOf(a);
    return [
      s(a.id), s(a.type), s(a.customerId), s(a.wiredCustomerName) || nameOf(a.customerId),
      s(a.device), s(a.plan), formatPhone(a.number), s(a.date), s(a.status), s(a.memo),
      s(a.model), s(a.petname), s(a.joinType), s(a.supportType), s(a.segment),
      xlsxAmount(a.listPrice), xlsxAmount(a.commonSupport), xlsxAmount(a.extraSupport), xlsxAmount(a.customerPay),
      xlsxAmount(a.storeExtraInstallment), xlsxAmount(a.principal), xlsxAmount(a.usimFee), xlsxAmount(a.extraDaenap),
      xlsxAmount(a.rebateSum), xlsxAmount(a.tax), xlsxAmount(a.marginBeforeTax), xlsxAmount(a.margin), s(a.seller), xlsxAmount(a.score),
      names.join(' / '),
      a.planKeep === '변경' ? '변경' : '유지', s(a.planBasis),
      s(a.planChangeDate), s(a.planChangePlan), s(a.payKind), xlsxAmount(a.payAmount),
      s(a.usedPhoneModel), xlsxAmount(a.usedPhoneBuy), xlsxAmount(a.usedPhoneSell),
      xlsxAmount((Number(a.usedPhoneSell) || 0) - (Number(a.usedPhoneBuy) || 0)),
      xlsxAmount(a.baseScore), xlsxAmount(a.bonusScore),
      xlsxAmount(a.margin),
      xlsxAmount((Number(a.margin) || 0) + ((Number(a.usedPhoneSell) || 0) - (Number(a.usedPhoneBuy) || 0))),
      a.deviceKind === '2nd' ? '2nd Device' : '단말',
      s(a.bizType || '휴대폰'),
      Array.isArray(a.addons) ? a.addons.join(' / ') : s(a.addons),
      s(a.insurance),
      a.cardDone ? '완료' : '',
      s(a.cardDoneDate),
      s(a.simulCustomerName), s(a.customerId ? (customerFamilyOf(a.customerId)) : ''),
      s(a.receivedDate), s(a.installDate), s(a.accessNo), s(a.internet), s(a.wifi), s(a.family),
      s(a.tv), s(a.stb), s(a.tvAdd1), s(a.tvAdd2), s(a.tvAdd3), s(a.stbAdd1), s(a.stbAdd2), s(a.stbAdd3),
      a.type === '유선' ? '36개월 (3년)' : '', s(a.contractEnd), s(a.changeDate), s(a.changeProduct),
      a.type === '유선' ? xlsxAmount(reb[0]) : '', a.type === '유선' ? xlsxAmount(reb[1]) : '',
      a.type === '유선' ? xlsxAmount(reb[2]) : '', a.type === '유선' ? xlsxAmount(reb[3]) : '',
      a.type === '유선' ? xlsxAmount(reb[4]) : '',
      a.type === '유선' ? xlsxAmount(a.score) : '',
      s(a.giftName), xlsxAmount(a.giftAmount), xlsxAmount(a.giftBack), xlsxAmount(a.cashIn), xlsxAmount(a.penaltySupport)
    ];
  });

  rows['변경대납'] = changes.slice().sort(function (a, b) { return s(b.dueDate).localeCompare(s(a.dueDate)); }).map(function (c) {
    return [
      s(c.id), s(c.kind), s(c.customerId), nameOf(c.customerId), s(c.title),
      xlsxAmount(c.amount), s(c.dueDate), s(c.status), s(c.doneAt || (c.status === '완료' ? c.dueDate : '')), s(c.memo)
    ];
  });

  rows['악세사리'] = accessories.slice().sort(function (a, b) { return s(b.orderDate).localeCompare(s(a.orderDate)); }).map(function (x) {
    return [s(x.id), s(x.customerId), nameOf(x.customerId), s(x.item), xlsxAmount(x.price), s(x.orderDate), s(x.status), s(x.memo)];
  });

  rows['제휴중고폰'] = cards.slice().sort(function (a, b) { return s(b.date).localeCompare(s(a.date)); }).map(function (x) {
    return [
      s(x.id), s(x.kind), s(x.customerId), nameOf(x.customerId),
      s(x.title), s(x.model), s(x.date),
      xlsxAmount(x.buyPrice), s(x.settleMethod), xlsxAmount(x.settleAmount),
      s(x.status), s(x.memo), s(x.linkedActivationId)
    ];
  });

  rows['상담이력'] = consults.slice().sort(function (a, b) { return s(b.date).localeCompare(s(a.date)); }).map(function (x) {
    return [s(x.id), s(x.customerId), nameOf(x.customerId), s(x.date), s(x.channel), s(x.content), s(x.nextAction)];
  });

  rows['방문예약'] = reservations.slice().sort(function (a, b) { return (s(b.date) + s(b.time)).localeCompare(s(a.date) + s(a.time)); }).map(function (x) {
    return [s(x.id), s(x.customerId), nameOf(x.customerId), s(x.date), s(x.time), s(x.purpose), s(x.status), s(x.memo)];
  });

  rows['달력일정'] = events.slice().sort(function (a, b) { return (s(b.date) + s(b.time)).localeCompare(s(a.date) + s(a.time)); }).map(function (x) {
    return [s(x.id), s(x.date), s(x.time), s(x.title), s(x.type), x.customerId ? nameOf(x.customerId) : '', s(x.memo)];
  });

  rows['정책'] = policies.slice().sort(function (a, b) { return (Number(a.order) || 0) - (Number(b.order) || 0); }).map(function (p) {
    return [
      s(p.code), s(p.name), s(p.startDate), s(p.endDate),
      Array.isArray(p.joinTypes) ? p.joinTypes.join(' · ') : s(p.joinTypes),
      s(p.channel), s(p.contract),
      Array.isArray(p.supportTypes) ? p.supportTypes.join('/') : s(p.supportTypes),
      s(p.planLimit), s(p.confirmCondition), s(p.guide),
      p.endDate && p.endDate < todayKey ? '종료' : '사용'
    ];
  });

  rows['정책단가'] = unitPrices.slice().sort(function (a, b) {
    return (s(b.month) + s(a.code) + s(a.segment)).localeCompare(s(a.month) + s(b.code) + s(b.segment));
  }).map(function (r) {
    return [
      s(r.month), s(r.code), s(r.segment), s(r.model), s(r.petname),
      xlsxAmount(r.p010), xlsxAmount(r.mnp), xlsxAmount(r.change), r.disabled ? '미운영' : '', s(r.memo)
    ];
  });

  rows['모델마스터'] = modelMaster.slice().sort(function (a, b) { return s(a.petname).localeCompare(s(b.petname), 'ko'); }).map(function (m) {
    return [s(m.model), s(m.petname), xlsxAmount(m.listPrice), s(m.priceSource), m.listPrice ? '' : '출고가 미확인'];
  });

  return Object.keys(XLSX_SHEETS).map(function (name) {
    return {
      name: name,
      header: XLSX_SHEETS[name],
      rows: rows[name] || [],
      money: XLSX_MONEY_COLS[name] || [],
      score: XLSX_SCORE_COLS[name] || []
    };
  });
}

/* 가족·기고객 관계 — 유선 개통의 '연결가족' 칸에 씁니다. */
function customerFamilyOf(id) {
  const c = (DB.customers || []).find(function (x) { return x && x.id === id; });
  return c ? String(c.family || '') : '';
}

/* ------------------------------- xlsx 유틸 ------------------------------- */
function xlsxColName(i) {
  let s = '';
  let n = Number(i) || 0;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s || 'A';
}
function xlsxXmlText(v) {
  return String(v == null ? '' : v)
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
/* 글자 폭(한글·한자·일본어는 두 칸) — 열 너비를 정할 때 씁니다. */
function xlsxTextWidth(v) {
  const s = String(v == null ? '' : v);
  let w = 0;
  for (let i = 0; i < s.length && w < 80; i += 1) {
    const c = s.charCodeAt(i);
    if (c === 10) break;
    w += c >= 0x1100 ? 2 : 1;
  }
  return w;
}
function xlsxCellXml(ref, value, style) {
  const st = ' s="' + (style || 0) + '"';
  if (typeof value === 'number' && isFinite(value)) {
    return '<c r="' + ref + '"' + st + '><v>' + value + '</v></c>';
  }
  const text = value == null ? '' : String(value);
  if (!text) return '';
  // 엑셀 셀 하나는 32,767자까지 — 넘으면 자릅니다. (파일이 열리지 않는 일 방지)
  const safe = text.length > 32000 ? text.slice(0, 32000) + '…' : text;
  return '<c r="' + ref + '"' + st + ' t="inlineStr"><is><t xml:space="preserve">' + xlsxXmlText(safe) + '</t></is></c>';
}
function xlsxSheetXml(spec) {
  const header = spec.header;
  const rows = spec.rows || [];
  const width = header.length;
  const money = {};
  const score = {};
  (spec.money || []).forEach(function (h) { const i = header.indexOf(h); if (i !== -1) money[i] = true; });
  (spec.score || []).forEach(function (h) { const i = header.indexOf(h); if (i !== -1) score[i] = true; });

  const widths = header.map(function (h) { return xlsxTextWidth(h); });
  rows.slice(0, 300).forEach(function (r) {
    for (let i = 0; i < width; i += 1) {
      const w = xlsxTextWidth(r[i]);
      if (w > widths[i]) widths[i] = w;
    }
  });
  const cols = '<cols>' + widths.map(function (w, i) {
    const px = Math.max(8, Math.min(40, Math.round(w * 1.15) + 2));
    return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + px + '" customWidth="1"/>';
  }).join('') + '</cols>';

  const headRow = '<row r="1">' + header.map(function (h, i) {
    return xlsxCellXml(xlsxColName(i + 1) + '1', h, 1);
  }).join('') + '</row>';

  const bodyRows = rows.map(function (r, ri) {
    const rowNum = ri + 2;
    let cells = '';
    for (let i = 0; i < width; i += 1) {
      const style = money[i] ? 2 : (score[i] ? 3 : 0);
      cells += xlsxCellXml(xlsxColName(i + 1) + rowNum, r[i], style);
    }
    return '<row r="' + rowNum + '">' + cells + '</row>';
  }).join('');

  const lastCol = xlsxColName(width);
  const lastRow = Math.max(1, rows.length + 1);
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<dimension ref="A1:' + lastCol + lastRow + '"/>' +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' +
    '<selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>' +
    '<sheetFormatPr defaultRowHeight="15"/>' +
    cols +
    '<sheetData>' + headRow + bodyRows + '</sheetData>' +
    '<autoFilter ref="A1:' + lastCol + lastRow + '"/>' +
    '</worksheet>';
}

function xlsxStylesXml() {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.0#"/></numFmts>' +
    '<fonts count="3">' +
      '<font><sz val="11"/><name val="맑은 고딕"/><family val="2"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="맑은 고딕"/><family val="2"/></font>' +
      '<font><sz val="10"/><name val="맑은 고딕"/><family val="2"/></font>' +
    '</fonts>' +
    '<fills count="3">' +
      '<fill><patternFill patternType="none"/></fill>' +
      '<fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF1F3A8A"/><bgColor indexed="64"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="4">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
      '<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
      '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '</cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>';
}

/* xlsx 안에 들어갈 파일들 — [Content_Types].xml 부터 워크시트까지 */
function xlsxParts(specs) {
  const n = specs.length;
  const parts = [];
  let ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>';
  let sheets = '';
  let rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
  specs.forEach(function (spec, i) {
    const id = i + 1;
    ct += '<Override PartName="/xl/worksheets/sheet' + id + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
    sheets += '<sheet name="' + xlsxXmlText(spec.name) + '" sheetId="' + id + '" r:id="rId' + id + '"/>';
    rels += '<Relationship Id="rId' + id + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + id + '.xml"/>';
    parts.push({ name: 'xl/worksheets/sheet' + id + '.xml', data: xlsxSheetXml(spec) });
  });
  ct += '</Types>';
  rels += '<Relationship Id="rId' + (n + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>';
  rels += '</Relationships>';

  const workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets>' + sheets + '</sheets></workbook>';
  const rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';

  return [
    { name: '[Content_Types].xml', data: ct },
    { name: '_rels/.rels', data: rootRels },
    { name: 'xl/workbook.xml', data: workbook },
    { name: 'xl/_rels/workbook.xml.rels', data: rels },
    { name: 'xl/styles.xml', data: xlsxStylesXml() }
  ].concat(parts);
}

/* 문자열 → UTF-8 바이트 (TextEncoder 없이 동작) */
function utf8Bytes(str) {
  const s = String(str == null ? '' : str);
  let len = 0;
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    if (c < 0x80) len += 1;
    else if (c < 0x800) len += 2;
    else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length && s.charCodeAt(i + 1) >= 0xDC00 && s.charCodeAt(i + 1) <= 0xDFFF) { len += 4; i += 1; }
    else len += 3;
  }
  const out = new Uint8Array(len);
  let p = 0;
  for (let i = 0; i < s.length; i += 1) {
    let c = s.charCodeAt(i);
    if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length) {
      const c2 = s.charCodeAt(i + 1);
      if (c2 >= 0xDC00 && c2 <= 0xDFFF) { c = 0x10000 + ((c - 0xD800) << 10) + (c2 - 0xDC00); i += 1; }
    }
    if (c < 0x80) out[p++] = c;
    else if (c < 0x800) { out[p++] = 0xC0 | (c >> 6); out[p++] = 0x80 | (c & 0x3F); }
    else if (c < 0x10000) { out[p++] = 0xE0 | (c >> 12); out[p++] = 0x80 | ((c >> 6) & 0x3F); out[p++] = 0x80 | (c & 0x3F); }
    else { out[p++] = 0xF0 | (c >> 18); out[p++] = 0x80 | ((c >> 12) & 0x3F); out[p++] = 0x80 | ((c >> 6) & 0x3F); out[p++] = 0x80 | (c & 0x3F); }
  }
  return out;
}

let xlsxCrcTable = null;
function crc32Of(bytes) {
  if (!xlsxCrcTable) {
    xlsxCrcTable = [];
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      xlsxCrcTable[n] = c >>> 0;
    }
  }
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i += 1) crc = xlsxCrcTable[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

/* zip 만들기 — 압축 없이(store) 담습니다. 브라우저 압축 API 가 없어도 됩니다. */
function zipStore(entries) {
  const now = new Date();
  const dosTime = (((now.getHours() & 0x1F) << 11) | ((now.getMinutes() & 0x3F) << 5) | (Math.floor(now.getSeconds() / 2) & 0x1F)) & 0xFFFF;
  const dosDate = ((((now.getFullYear() - 1980) & 0x7F) << 9) | (((now.getMonth() + 1) & 0x0F) << 5) | (now.getDate() & 0x1F)) & 0xFFFF;
  const FLAGS = 0x0800; // 파일 이름 UTF-8
  const list = entries.map(function (e) {
    return { name: utf8Bytes(e.name), data: utf8Bytes(e.data), crc: 0 };
  });
  let localSize = 0;
  let cdSize = 0;
  list.forEach(function (e) {
    e.crc = crc32Of(e.data);
    localSize += 30 + e.name.length + e.data.length;
    cdSize += 46 + e.name.length;
  });
  const out = new Uint8Array(localSize + cdSize + 22);
  const u16 = function (off, v) { out[off] = v & 0xFF; out[off + 1] = (v >>> 8) & 0xFF; };
  const u32 = function (off, v) { out[off] = v & 0xFF; out[off + 1] = (v >>> 8) & 0xFF; out[off + 2] = (v >>> 16) & 0xFF; out[off + 3] = (v >>> 24) & 0xFF; };

  let off = 0;
  const offsets = [];
  list.forEach(function (e) {
    offsets.push(off);
    u32(off, 0x04034B50);
    u16(off + 4, 20);
    u16(off + 6, FLAGS);
    u16(off + 8, 0);
    u16(off + 10, dosTime);
    u16(off + 12, dosDate);
    u32(off + 14, e.crc);
    u32(off + 18, e.data.length);
    u32(off + 22, e.data.length);
    u16(off + 26, e.name.length);
    u16(off + 28, 0);
    off += 30;
    out.set(e.name, off); off += e.name.length;
    out.set(e.data, off); off += e.data.length;
  });

  const cdStart = off;
  list.forEach(function (e, i) {
    u32(off, 0x02014B50);
    u16(off + 4, 20);
    u16(off + 6, 20);
    u16(off + 8, FLAGS);
    u16(off + 10, 0);
    u16(off + 12, dosTime);
    u16(off + 14, dosDate);
    u32(off + 16, e.crc);
    u32(off + 20, e.data.length);
    u32(off + 24, e.data.length);
    u16(off + 28, e.name.length);
    u16(off + 30, 0);
    u16(off + 32, 0);
    u16(off + 34, 0);
    u16(off + 36, 0);
    u32(off + 38, 0);
    u32(off + 42, offsets[i]);
    off += 46;
    out.set(e.name, off); off += e.name.length;
  });

  u32(off, 0x06054B50);
  u16(off + 4, 0);
  u16(off + 6, 0);
  u16(off + 8, list.length);
  u16(off + 10, list.length);
  u32(off + 12, off - cdStart);
  u32(off + 16, cdStart);
  u16(off + 20, 0);
  return out;
}

/* 표 11개 → .xlsx 파일 바이트 */
function xlsxBytes() {
  return zipStore(xlsxParts(xlsxTables()));
}
function exportExcel() {
  const bytes = xlsxBytes();
  downloadBlob(new Blob([bytes], { type: XLSX_MIME }), 'CRM자료_' + todayISO() + '.xlsx');
  return bytes.length;
}

/* -------------------------------- 공용 폼 조각 -------------------------------- */
function field(label, name, value, opts) {
  opts = opts || {};
  const type = opts.type || 'text';
  const required = opts.required ? ' required' : '';
  const ph = opts.placeholder ? ' placeholder="' + esc(opts.placeholder) + '"' : '';
  const extra = opts.extra || '';
  return '<label class="field' + (opts.full ? ' full' : '') + '"><span>' + esc(label) + (opts.required ? ' <em>*</em>' : '') + '</span>' +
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
/* 가입유형(기변 · 010 · MNP) 선택 칩 — 하나만 선택, 다시 누르면 해제 */
function joinTypeChips(inputName, value, opts) {
  opts = opts || {};
  const cur = JOIN_TYPES.indexOf(String(value || '')) !== -1 ? String(value) : '';
  return '<div class="field' + (opts.full ? ' full' : '') + '"><span>' + esc(opts.label || '가입유형') + '</span>' +
    '<div class="join-chips" data-join-chips>' +
      JOIN_TYPES.map(function (j) {
        return '<button type="button" class="check-chip' + (j === cur ? ' on' : '') + '" data-action="join-type-pick" data-value="' + esc(j) + '">' + esc(j) + '</button>';
      }).join('') +
      '<input type="hidden" name="' + esc(inputName) + '" value="' + esc(cur) + '">' +
    '</div>' +
    (opts.hint ? '<span class="hint">' + esc(opts.hint) + '</span>' : '') + '</div>';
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
window.LIVES = LIVES;
window.App = App;
