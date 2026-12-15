'use strict';
/* ==========================================================================
   실력지표 관리 (MRA/MWA-00-02) · 대시보드 카드 · 기준표 · 상세 모달
   --------------------------------------------------------------------------
   · telnara-SC 화면/코드 조사 결과(downloads/customer-crm/ref-skill-metrics-spec.md)를
     그대로 옮겨 와 우리 자료 구조에 맞춰 계산합니다.
   · 모수(분모)는 그 달 무선 개통 실적 중 아래 조건을 통과한 건수입니다.
   · 기준표는 달마다 1개. 2026-11 및 그 이전은 4개 항목 기본 기준표로 고정(수정 불가),
     2026-12 부터는 12월 MRA-00-02 기준표(5개 항목)를 바로 적용하고, 저장본이 있으면
     그 달 저장본을 씁니다. (DB.skillCriteria → localStorage 저장)
   ========================================================================== */

const SKILL_BUILTIN_THROUGH_MONTH = '2026-11';
/* 2026-12 부터 새로 생긴 지표 — 캐치콜플러스 유치율 (50%↑ 5P / 55%↑ 10P, M+4개월 차 유지) */
const SKILL_FIRST_EXTRA_MONTH = '2026-12';
const SKILL_INDICATOR_KEYS = ['choice110', 'essentialL', 'phoneCare', 'affiliateLife'];
const SKILL_INDICATOR_LABELS = {
  choice110: '110K 이상 초이스',
  essentialL: '필수팩L 유치율',
  catchCallPlus: '캐치콜플러스 유치율',
  phoneCare: '365폰케어',
  affiliateLife: '제휴카드+상조'
};

/* 개통 '구분' — 실력지표 모수 판정에 쓰입니다. */
const SKILL_BIZ_TYPES = ['휴대폰', '세컨디바이스', '중고/자급/선불/USIM', '키즈'];
/* 부가서비스 빠른 선택 — 110K 가중치(1.2/1.5/1.7)와 필수팩L 유치율 판정에 쓰입니다. */
const SKILL_ADDON_OPTIONS = ['필수팩L', '캐치콜플러스', '글로벌FREE', '유튜브', '디바이스', '삼성', '가전', '넷플릭스', '구글AI'];
const SKILL_INSURANCE_OPTIONS = [
  { value: '', label: '미가입' },
  { value: '365폰케어', label: '365폰케어' },
  { value: '기타 보험', label: '기타 보험' }
];

/* 옛 자료 호환 — 실력지표 필드가 없던 개통 건은 휴대폰 · 부가서비스 없음 · 보험 없음으로 채웁니다. */
function normalizeActivationSkillFields(a) {
  if (!a || typeof a !== 'object') return a;
  a.bizType = SKILL_BIZ_TYPES.indexOf(String(a.bizType || '')) !== -1 ? String(a.bizType) : '휴대폰';
  const addons = Array.isArray(a.addons) ? a.addons : [];
  const seen = {};
  a.addons = addons.map(function (v) { return String(v == null ? '' : v).trim(); }).filter(function (v) {
    if (!v || seen[v]) return false;
    seen[v] = true;
    return true;
  });
  a.insurance = String(a.insurance || '').trim();
  a.cardDone = a.cardDone === true;
  a.cardDoneDate = String(a.cardDoneDate || '').slice(0, 10);
  return a;
}

/* 기본 기준표 (2026-11 및 그 이전 달에 고정 적용) */
const DEFAULT_SKILL_CONFIG = {
  targetPoints: 105,
  minPerfCount: 20,
  gradeTable: [
    { minPoints: 125, rewardPerBase: 45 },
    { minPoints: 115, rewardPerBase: 40 },
    { minPoints: 105, rewardPerBase: 35 },
    { minPoints: 95, rewardPerBase: 30 },
    { minPoints: 85, rewardPerBase: 25 },
    { minPoints: 75, rewardPerBase: 20 },
    { minPoints: 65, rewardPerBase: 15 },
    { minPoints: 55, rewardPerBase: 10 }
  ],
  indicators: {
    choice110: { maxPoints: 80, tiers: [
      { minRate: 95, points: 80 }, { minRate: 90, points: 75 }, { minRate: 85, points: 70 },
      { minRate: 80, points: 65 }, { minRate: 75, points: 60 }, { minRate: 70, points: 55 },
      { minRate: 65, points: 50 }, { minRate: 60, points: 45 }, { minRate: 55, points: 40 }
    ] },
    essentialL: { maxPoints: 10, tiers: [{ minRate: 55, points: 10 }, { minRate: 50, points: 5 }] },
    phoneCare: { maxPoints: 10, tiers: [{ minRate: 55, points: 10 }, { minRate: 50, points: 5 }] },
    affiliateLife: { maxPoints: 10, tiers: [{ minRate: 23, points: 10 }, { minRate: 18, points: 5 }] }
  }
};

/* 2026-12 부터 쓰는 캐치콜플러스 유치율 기본 구간 — 50% 이상 5P / 55% 이상 10P */
const SKILL_CATCH_CALL_INDICATOR = { maxPoints: 10, tiers: [{ minRate: 55, points: 10 }, { minRate: 50, points: 5 }] };
/* 항목별 기본 구간 — 기준표에 그 항목이 비어 있으면 이 값으로 채웁니다. */
const SKILL_INDICATOR_DEFAULTS = {
  choice110: DEFAULT_SKILL_CONFIG.indicators.choice110,
  essentialL: DEFAULT_SKILL_CONFIG.indicators.essentialL,
  phoneCare: DEFAULT_SKILL_CONFIG.indicators.phoneCare,
  affiliateLife: DEFAULT_SKILL_CONFIG.indicators.affiliateLife,
  catchCallPlus: SKILL_CATCH_CALL_INDICATOR
};
/* 2026-12 MRA-00-02 기본 기준표 — 11월 표에 캐치콜플러스 유치율을 더한 5개 항목입니다. */
const SKILL_BUILTIN_2026_12 = {
  targetPoints: DEFAULT_SKILL_CONFIG.targetPoints,
  minPerfCount: DEFAULT_SKILL_CONFIG.minPerfCount,
  gradeTable: DEFAULT_SKILL_CONFIG.gradeTable,
  indicators: Object.assign({}, DEFAULT_SKILL_CONFIG.indicators, { catchCallPlus: SKILL_CATCH_CALL_INDICATOR })
};
/* 그 달에 쓰는 지표 항목 — 2026-11 이하는 4개, 2026-12 부터는 캐치콜플러스를 더한 5개
   (MRA-00-02 표 순서: 110K 초이스 → 필수팩L → 캐치콜플러스 → 365폰케어 → 제휴카드+상조) */
function skillIndicatorKeysForMonth(month) {
  const t = skillMonthKeyOnly(month);
  return (!!t && t >= SKILL_FIRST_EXTRA_MONTH)
    ? ['choice110', 'essentialL', 'catchCallPlus', 'phoneCare', 'affiliateLife']
    : SKILL_INDICATOR_KEYS.slice();
}

/* ------------------------------- 기준표 정규화 ------------------------------- */
function skillRound1(v) { return Math.round(Number(v) * 10) / 10; }
function skillClamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function skillNum(v, fallback) {
  if (v === '' || v == null) return fallback;
  const n = Number(String(v).replace(/,/g, '').trim());
  return isFinite(n) ? n : fallback;
}
function skillMonthKeyOnly(v) {
  const t = String(v == null ? '' : v).trim().slice(0, 7);
  return /^\d{4}-\d{2}$/.test(t) ? t : '';
}
function skillIsBuiltinMonth(month) {
  const t = skillMonthKeyOnly(month);
  return !!t && t <= SKILL_BUILTIN_THROUGH_MONTH;
}
function skillCloneConfig(cfg) {
  const out = {
    month: String((cfg && cfg.month) || ''),
    targetPoints: cfg.targetPoints,
    minPerfCount: cfg.minPerfCount,
    gradeTable: (cfg.gradeTable || []).map(function (g) { return { minPoints: g.minPoints, rewardPerBase: g.rewardPerBase }; }),
    indicators: {},
    copiedFrom: String((cfg && cfg.copiedFrom) || '')
  };
  skillIndicatorKeysForMonth(out.month).forEach(function (k) {
    const src = (cfg.indicators && cfg.indicators[k]) || {};
    out.indicators[k] = { maxPoints: src.maxPoints, tiers: (src.tiers || []).map(function (t) { return { minRate: t.minRate, points: t.points }; }) };
  });
  return out;
}
function skillNormalizeTiers(list, fallback) {
  const rows = (Array.isArray(list) ? list : []).map(function (t) {
    return { minRate: skillNum(t && t.minRate, NaN), points: skillNum(t && t.points, NaN) };
  }).filter(function (t) {
    return isFinite(t.minRate) && isFinite(t.points);
  }).map(function (t) {
    return { minRate: skillClamp(t.minRate, 0, 100), points: skillClamp(t.points, 0, 500) };
  });
  const use = rows.length ? rows : (fallback || []).map(function (t) { return { minRate: t.minRate, points: t.points }; });
  const byRate = {};
  use.forEach(function (t) {
    const prev = byRate[t.minRate];
    if (prev === undefined || t.points > prev) byRate[t.minRate] = t.points;
  });
  return Object.keys(byRate).map(function (k) { return { minRate: Number(k), points: byRate[k] }; })
    .sort(function (a, b) { return b.minRate - a.minRate; });
}
function skillNormalizeGrades(list) {
  const rows = (Array.isArray(list) ? list : []).map(function (g) {
    return { minPoints: skillNum(g && g.minPoints, NaN), rewardPerBase: skillNum(g && g.rewardPerBase, NaN) };
  }).filter(function (g) {
    return isFinite(g.minPoints) && isFinite(g.rewardPerBase);
  }).map(function (g) {
    return { minPoints: skillClamp(Math.round(g.minPoints), 0, 1000), rewardPerBase: skillClamp(Math.round(g.rewardPerBase), 0, 1000000) };
  });
  const use = rows.length ? rows : DEFAULT_SKILL_CONFIG.gradeTable.map(function (g) { return { minPoints: g.minPoints, rewardPerBase: g.rewardPerBase }; });
  const seen = {};
  const out = [];
  use.forEach(function (g) {
    if (seen[g.minPoints]) return;
    seen[g.minPoints] = true;
    out.push(g);
  });
  return out.sort(function (a, b) { return b.minPoints - a.minPoints; });
}
function skillNormalizeConfig(raw, month) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const key = skillMonthKeyOnly(month) || skillMonthKeyOnly(src.month);
  const indicators = {};
  /* 2026-12 부터는 캐치콜플러스 유치율이 그 달 기준표에 반드시 들어갑니다. (11월 이하 저장본은 4개 그대로) */
  skillIndicatorKeysForMonth(key).forEach(function (k) {
    const base = SKILL_INDICATOR_DEFAULTS[k];
    const body = (src.indicators && typeof src.indicators === 'object' && src.indicators[k]) || {};
    const maxPoints = skillNum(body.maxPoints, base.maxPoints);
    indicators[k] = {
      maxPoints: isFinite(maxPoints) ? skillClamp(maxPoints, 0, 500) : base.maxPoints,
      tiers: skillNormalizeTiers(body.tiers, base.tiers)
    };
  });
  const target = skillNum(src.targetPoints, DEFAULT_SKILL_CONFIG.targetPoints);
  const minPerf = skillNum(src.minPerfCount, DEFAULT_SKILL_CONFIG.minPerfCount);
  return {
    month: key,
    targetPoints: isFinite(target) && target > 0 ? skillClamp(target, 1, 500) : DEFAULT_SKILL_CONFIG.targetPoints,
    minPerfCount: isFinite(minPerf) ? skillClamp(Math.round(minPerf), 0, 1000) : DEFAULT_SKILL_CONFIG.minPerfCount,
    gradeTable: skillNormalizeGrades(src.gradeTable),
    indicators: indicators,
    copiedFrom: skillMonthKeyOnly(src.copiedFrom)
  };
}
/* 그 달에 적용할 기준표 — {config, source: builtin|saved|missing, configMonth} */
function skillConfigForMonth(month) {
  const key = skillMonthKeyOnly(month);
  if (skillIsBuiltinMonth(key)) {
    return { config: skillNormalizeConfig(DEFAULT_SKILL_CONFIG, SKILL_BUILTIN_THROUGH_MONTH), source: 'builtin', configMonth: SKILL_BUILTIN_THROUGH_MONTH };
  }
  const store = (DB && DB.skillCriteria && typeof DB.skillCriteria === 'object') ? DB.skillCriteria : {};
  const saved = store[key];
  if (saved) return { config: skillNormalizeConfig(saved, key), source: 'saved', configMonth: key };
  /* 2026-12 는 12월 MRA-00-02 기본 기준표(캐치콜플러스 포함)를 따로 누르지 않아도 바로 적용합니다.
     화면에서 고쳐 저장하면 그 달 저장본이 되고, 2027-01 이후 달은 '전월 기준 가져오기'로 가져갑니다. */
  if (key === SKILL_FIRST_EXTRA_MONTH) {
    return { config: skillNormalizeConfig(SKILL_BUILTIN_2026_12, key), source: 'builtin', configMonth: key };
  }
  return { config: null, source: 'missing', configMonth: '' };
}
/* 「전월 실력지표 기준 가져오기」의 원본 — 2026-12 이후 저장본 중 조회 월보다 앞선 최근 것, 없으면 11월 기본 기준표 */
function skillConfigCopySource(month) {
  const key = skillMonthKeyOnly(month);
  const store = (DB && DB.skillCriteria && typeof DB.skillCriteria === 'object') ? DB.skillCriteria : {};
  const months = Object.keys(store)
    .filter(function (m) { return m > SKILL_BUILTIN_THROUGH_MONTH && m < key; })
    .sort().reverse();
  if (months.length) {
    const m = months[0];
    return { config: skillNormalizeConfig(store[m], key), sourceMonth: m, source: 'saved' };
  }
  /* 저장본이 없으면 2026-12 이후 달은 12월 기준표(5개 항목)를, 2026-12 는 11월 표를 바탕으로 채웁니다. */
  if (key > SKILL_FIRST_EXTRA_MONTH) {
    return { config: skillNormalizeConfig(SKILL_BUILTIN_2026_12, key), sourceMonth: SKILL_FIRST_EXTRA_MONTH, source: 'builtin' };
  }
  return { config: skillNormalizeConfig(DEFAULT_SKILL_CONFIG, key), sourceMonth: SKILL_BUILTIN_THROUGH_MONTH, source: 'builtin' };
}
function skillSaveConfig(month, raw, copiedFrom) {
  const key = skillMonthKeyOnly(month);
  if (!key) return null;
  if (!DB.skillCriteria || typeof DB.skillCriteria !== 'object') DB.skillCriteria = {};
  const cfg = skillNormalizeConfig(raw, key);
  cfg.month = key;
  cfg.copiedFrom = skillMonthKeyOnly(copiedFrom) || skillMonthKeyOnly((raw && raw.copiedFrom) || '');
  DB.skillCriteria[key] = cfg;
  return cfg;
}
/* 저장 전 검증 (telnara 와 같은 문구) */
function skillValidateConfigDraft(raw, month) {
  const errors = [];
  const src = raw && typeof raw === 'object' ? raw : {};
  const keys = skillIndicatorKeysForMonth(skillMonthKeyOnly(month) || skillMonthKeyOnly(src.month));
  const target = skillNum(src.targetPoints, NaN);
  if (!isFinite(target) || target <= 0) errors.push('목표 점수는 1P 이상이어야 합니다.');
  const minPerf = skillNum(src.minPerfCount, NaN);
  if (!isFinite(minPerf) || minPerf < 0) errors.push('최소 모수 건수는 0건 이상이어야 합니다.');
  keys.forEach(function (k) {
    const label = SKILL_INDICATOR_LABELS[k];
    const body = (src.indicators && src.indicators[k]) || {};
    const maxPoints = skillNum(body.maxPoints, NaN);
    if (!isFinite(maxPoints) || maxPoints < 0) errors.push(label + ': 항목 배점은 0P 이상이어야 합니다.');
    const tiers = Array.isArray(body.tiers) ? body.tiers : [];
    if (!tiers.length) errors.push(label + ': 구간 기준을 1개 이상 넣어 주세요.');
    tiers.forEach(function (t, i) {
      const rate = skillNum(t && t.minRate, NaN);
      const pts = skillNum(t && t.points, NaN);
      if (!isFinite(rate) || rate <= 0 || rate > 100) errors.push(label + ': ' + (i + 1) + '번째 구간의 기준 %는 1~100 사이여야 합니다.');
      if (!isFinite(pts) || pts < 0) errors.push(label + ': ' + (i + 1) + '번째 구간의 배점은 0P 이상이어야 합니다.');
    });
  });
  const grades = Array.isArray(src.gradeTable) ? src.gradeTable : [];
  if (!grades.length) errors.push('등급 기준을 1줄 이상 넣어 주세요.');
  const seen = {};
  grades.forEach(function (g, i) {
    const pts = skillNum(g && g.minPoints, NaN);
    const reward = skillNum(g && g.rewardPerBase, NaN);
    if (!isFinite(pts) || pts <= 0) errors.push('등급 ' + (i + 1) + ': 최소 점수는 1P 이상이어야 합니다.');
    if (!isFinite(reward) || reward < 0) errors.push('등급 ' + (i + 1) + ': 건당 금액은 0원 이상이어야 합니다.');
    if (isFinite(pts)) {
      if (seen[pts]) errors.push('등급 ' + (i + 1) + ': ' + pts + 'P 기준이 겹칩니다.');
      seen[pts] = true;
    }
  });
  keys.forEach(function (k) {
    const label = SKILL_INDICATOR_LABELS[k];
    const body = (src.indicators && src.indicators[k]) || {};
    const maxPoints = skillNum(body.maxPoints, NaN);
    const tiers = Array.isArray(body.tiers) ? body.tiers : [];
    if (!isFinite(maxPoints)) return;
    tiers.forEach(function (t, i) {
      const pts = skillNum(t && t.points, NaN);
      if (isFinite(pts) && pts > maxPoints) errors.push(label + ': ' + (i + 1) + '번째 구간 배점(' + pts + 'P)이 항목 배점(' + maxPoints + 'P)보다 큽니다.');
    });
  });
  return errors;
}

/* ------------------------------ 개통 건 → 실력지표 ------------------------------ */
function skillBizTypeOf(a) {
  const v = String((a && a.bizType) || '').trim();
  return SKILL_BIZ_TYPES.indexOf(v) !== -1 ? v : '휴대폰';
}
function skillMonthEnd(month) {
  const p = String(month || '').split('-');
  if (p.length < 2) return '';
  return isoOf(new Date(Number(p[0]), Number(p[1]), 0));
}
function skillAgeAt(birth, iso) {
  if (!birth || !iso) return NaN;
  const b = parseISO(birth);
  const t = parseISO(iso);
  if (isNaN(b.getTime()) || isNaN(t.getTime())) return NaN;
  let age = t.getFullYear() - b.getFullYear();
  const m = t.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && t.getDate() < b.getDate())) age -= 1;
  return age;
}
/* 요금제 + 부가서비스를 공백 없이 붙인 판정용 문자열 */
function skillHay(a) {
  const parts = [String((a && a.plan) || '')];
  (Array.isArray(a && a.addons) ? a.addons : []).forEach(function (v) { parts.push(String(v)); });
  return parts.join(' ').replace(/\s+/g, '').toUpperCase();
}
const SKILL_DEVICE_EXCLUDE_WORDS = ['워치', '태블릿', '기가지니', '에그', '모뎀', '키즈워치'];
const SKILL_PLAN_EXCLUDE_WORDS = ['데이터투게더', '스마트워치', '키즈워치', '태블릿'];
const SKILL_TABLET_MODEL_RE = /^(SM-R|SM-L|SM-T|SM-P|L[3-7]\d|R[89]\d|T[25]\d|GLM)/;
const SKILL_110_MODELS = ['AIP17E', 'SMS731', 'S25FE'];
const SKILL_110K_SEGMENTS = ['110K', '120K'];

/* 모수(분모) 포함 여부와 무선실적 포함 여부 */
function skillRecordFlags(a, month) {
  a = a || {};
  const c = customerById(a.customerId) || {};
  const biz = skillBizTypeOf(a);
  const plan = String(a.plan || '');
  const model = String(a.model || parseDeviceLabel(a.device || '').model || '');
  const modelKeyStr = model.replace(/\s|-/g, '').toUpperCase();
  const devText = [a.device, a.petname, model].join(' ');
  const tabletish = (!!modelKeyStr && SKILL_TABLET_MODEL_RE.test(modelKeyStr)) ||
    SKILL_DEVICE_EXCLUDE_WORDS.some(function (w) { return devText.indexOf(w) !== -1; });
  const planDevice = SKILL_PLAN_EXCLUDE_WORDS.some(function (w) { return plan.indexOf(w) !== -1; });
  const monthEnd = skillMonthEnd(month);
  const age = skillAgeAt(c.birth, monthEnd);
  const listPrice = amountNum(a.listPrice) || deviceListPrice(a.device || deviceLabel(a.petname, a.model));
  const segment = String(a.segment || '') || planSegment(plan);

  if (biz === '세컨디바이스') return { base: false, wireless: false, reason: '세컨디바이스' };
  if (biz === '중고/자급/선불/USIM') return { base: false, wireless: false, reason: '중고·자급·선불·USIM' };
  if (tabletish || planDevice) return { base: false, wireless: false, reason: '태블릿·워치 등' };
  if (biz === '키즈' || plan.indexOf('키즈') !== -1) return { base: false, wireless: true, reason: '키즈 요금제' };
  if (isFinite(age) && age >= 75) return { base: false, wireless: true, reason: '만 75세 이상' };
  if (isFinite(age) && age >= 65 && SKILL_110K_SEGMENTS.indexOf(segment) === -1) {
    return { base: false, wireless: true, reason: '만 65세 이상 · 초이스110 미만' };
  }
  if (String(a.joinType || '') === '010' && listPrice > 0 && listPrice < 700000) {
    return { base: false, wireless: false, reason: '신규 · 출고가 70만원 미만' };
  }
  return { base: true, wireless: true, reason: '' };
}

/* 110K 이상 초이스 건별 가중치 (1.0 / 1.2 / 1.5 / 1.7) */
function skillChoice110Weight(a) {
  a = a || {};
  const listPrice = amountNum(a.listPrice) || deviceListPrice(a.device || deviceLabel(a.petname, a.model));
  const hay = skillHay(a);
  const has = function () {
    const words = Array.prototype.slice.call(arguments);
    return words.some(function (w) { return hay.indexOf(w) !== -1; });
  };
  if (listPrice > 0 && listPrice < 900000) return { weight: 0, reason: '출고가 90만원 미만' };
  if (!hay) return { weight: 0, reason: '요금제 미입력' };
  if (hay.indexOf('초이스더블') !== -1) {
    const device = has('디바이스');
    const yt = has('유튜브');
    const other = has('넷플릭스', '구글', '디즈니');
    if ((yt && device) || (device && !yt && !other)) return { weight: 1.7, reason: '초이스 더블 · 유튜브+디바이스' };
    if (yt && has('넷플릭스', '구글')) return { weight: 1.5, reason: '초이스 더블 · 유튜브+OTT' };
    return { weight: 1.0, reason: '초이스 더블' };
  }
  if (has('초이스110', '초이스130', '초이스스페셜', '초이스프리미엄')) {
    if (has('삼성', '디바이스', '가전', '유튜브')) return { weight: 1.2, reason: '초이스110 이상 · 혜택' };
    return { weight: 1.0, reason: '초이스110 이상' };
  }
  const choice90 = has('초이스90', '초이스베이직') && !has('베이직100', '베이직80');
  if (choice90) {
    const modelStr = (String(a.model || '') + ' ' + String(a.device || '')).replace(/[\s-]/g, '').toUpperCase();
    const modelHit = SKILL_110_MODELS.some(function (m) { return modelStr.indexOf(m) !== -1; });
    const ninetyish = listPrice >= 900000 && listPrice < 1000000;
    if (ninetyish || modelHit) return { weight: 1.0, reason: '초이스90 · 90만원대 단말' };
    return { weight: 0, reason: '초이스90 · 90만원대 단말 아님' };
  }
  return { weight: 0, reason: '110K 미만 요금제' };
}
function skillEssentialLOn(a) {
  const hay = skillHay(a);
  return hay.indexOf('필수팩L') !== -1 || hay.indexOf('글로벌FREE') !== -1;
}
/* 캐치콜플러스 유치 — 부가서비스에 캐치콜플러스가 들어 있으면 유치로 셉니다. */
function skillCatchCallPlusOn(a) {
  return skillHay(a).indexOf('캐치콜플러스') !== -1;
}
/* 폰케어 초이스·더블 요금제는 365폰케어 지표의 분모·분자에서 모두 빠집니다. */
function skillPhoneCareExcluded(a) {
  const plan = String((a && a.plan) || '').replace(/\s+/g, '');
  return plan.indexOf('폰케어') !== -1 && (plan.indexOf('초이스') !== -1 || plan.indexOf('더블') !== -1);
}
function skillInsuranceOn(a) {
  const v = String((a && a.insurance) || '').trim();
  return !!v && ['-', '없음', '미가입', '0'].indexOf(v) === -1;
}
/* 제휴카드 유치 — 연결된 카드(완료) → 개통 건의 완료 체크 → 옛 계약 필드 순서로 봅니다. */
function skillAffiliateInfo(a, monthEnd) {
  a = a || {};
  const dateOf = function (c) { return String((c && (c.doneDate || c.date)) || '').slice(0, 10); };
  const linked = (DB.cards || []).filter(function (c) {
    return c && c.kind === '제휴카드' && a.id && c.linkedActivationId === a.id;
  });
  if (linked.length) {
    const done = linked.filter(function (c) { return c.status === '완료'; });
    if (!done.length) return { done: false, reason: '카드 미완료', detail: '카드 ' + linked.length + '건 진행 중' };
    const inTime = done.filter(function (c) { const d = dateOf(c); return !d || d <= monthEnd; });
    if (inTime.length) {
      const d = dateOf(inTime[0]);
      return { done: true, reason: '제휴카드 완료', detail: d ? fmtDate(d) + ' 완료' : '' };
    }
    const late = dateOf(done[0]);
    return { done: false, reason: '기한 초과', detail: fmtDate(late) + ' 완료 (기한 ' + fmtDate(monthEnd) + ')' };
  }
  if (a.cardDone) {
    const d = String(a.cardDoneDate || '').slice(0, 10);
    if (!d) return { done: true, reason: '제휴카드 완료', detail: '' };
    if (d <= monthEnd) return { done: true, reason: '제휴카드 완료', detail: fmtDate(d) + ' 완료' };
    return { done: false, reason: '기한 초과', detail: fmtDate(d) + ' 완료 (기한 ' + fmtDate(monthEnd) + ')' };
  }
  if (a.affiliateDC || a.affiliateInstallment) return { done: true, reason: '계약 제휴카드', detail: '' };
  return { done: false, reason: '카드 없음', detail: '' };
}

/* 월별 실력지표 계산 — 화면·테스트가 함께 씁니다. */
function skillSummary(month, opts) {
  opts = opts || {};
  const key = skillMonthKeyOnly(month);
  const extraLife = Math.max(0, Math.round(Number(opts.extraLife) || 0));
  const resolved = skillConfigForMonth(key);
  const config = resolved.config;
  const monthEnd = skillMonthEnd(key);

  const acts = (DB.activations || []).filter(function (a) {
    return a && a.type !== '유선' && monthKey(a.date) === key;
  });
  const rows = acts.map(function (a) {
    const flags = skillRecordFlags(a, key);
    return { a: a, customer: customerById(a.customerId) || null, base: flags.base, wireless: flags.wireless, reason: flags.reason };
  });
  const baseRows = rows.filter(function (r) { return r.base; });
  const h = baseRows.length;
  const wirelessPerfCount = rows.filter(function (r) { return r.wireless; }).length;

  const itemRows = { choice110: [], essentialL: [], catchCallPlus: [], phoneCare: [], affiliateLife: [] };
  let weightSum = 0;
  let essentialCount = 0;
  let catchCallCount = 0;
  baseRows.forEach(function (r) {
    const w = skillChoice110Weight(r.a);
    weightSum += w.weight;
    itemRows.choice110.push({ row: r, ok: w.weight > 0, weight: w.weight, reason: w.reason });
    const ess = skillEssentialLOn(r.a);
    if (ess) essentialCount += 1;
    itemRows.essentialL.push({ row: r, ok: ess, reason: ess ? '필수팩L 가입' : '필수팩L 미가입' });
    const cc = skillCatchCallPlusOn(r.a);
    if (cc) catchCallCount += 1;
    itemRows.catchCallPlus.push({ row: r, ok: cc, reason: cc ? '캐치콜플러스 가입' : '캐치콜플러스 미가입' });
    const aff = skillAffiliateInfo(r.a, monthEnd);
    itemRows.affiliateLife.push({ row: r, ok: aff.done, reason: aff.reason, detail: aff.detail || '' });
  });
  const pcExcluded = baseRows.filter(function (r) { return skillPhoneCareExcluded(r.a); });
  const pcRows = baseRows.filter(function (r) { return !skillPhoneCareExcluded(r.a); });
  let insuranceCount = 0;
  pcRows.forEach(function (r) {
    const on = skillInsuranceOn(r.a);
    if (on) insuranceCount += 1;
    itemRows.phoneCare.push({ row: r, ok: on, reason: on ? '보험 가입' : '보험 미가입' });
  });
  const cardCount = itemRows.affiliateLife.filter(function (r) { return r.ok; }).length;

  const defs = {
    choice110: { den: h, num: weightSum, label: SKILL_INDICATOR_LABELS.choice110, unit: 'weight' },
    essentialL: { den: h, num: essentialCount, label: SKILL_INDICATOR_LABELS.essentialL, unit: 'count' },
    catchCallPlus: { den: h, num: catchCallCount, label: SKILL_INDICATOR_LABELS.catchCallPlus, unit: 'count' },
    phoneCare: { den: pcRows.length, num: insuranceCount, label: SKILL_INDICATOR_LABELS.phoneCare, unit: 'count' },
    affiliateLife: { den: h, num: cardCount + extraLife, label: SKILL_INDICATOR_LABELS.affiliateLife, unit: 'count' }
  };

  /* 그 달 기준표의 항목 — 2026-11 이하는 4개, 2026-12 부터는 캐치콜플러스를 더한 5개 */
  const itemKeys = skillIndicatorKeysForMonth(key);
  const items = {};
  let total = 0;
  itemKeys.forEach(function (k) {
    const def = defs[k];
    const rate = def.den > 0 ? skillRound1(def.num / def.den * 100) : 0;
    const body = config ? (config.indicators[k] || SKILL_INDICATOR_DEFAULTS[k]) : SKILL_INDICATOR_DEFAULTS[k];
    const tier = config ? (body.tiers.find(function (t) { return rate >= t.minRate; }) || null) : null;
    const points = tier ? tier.points : 0;
    if (config) total += points;
    const next = config ? (body.tiers.slice().sort(function (a, b) { return a.minRate - b.minRate; }).find(function (t) { return rate < t.minRate; }) || null) : null;
    let nextNeed = 0;
    if (next) {
      const raw = next.minRate / 100 * def.den - def.num;
      nextNeed = k === 'choice110' ? Math.max(0, skillRound1(raw)) : Math.max(0, Math.ceil(raw));
    }
    items[k] = {
      key: k, label: def.label, den: def.den, num: Math.round(def.num * 10) / 10,
      rate: rate, points: points, maxPoints: body.maxPoints, tier: tier,
      next: next ? { minRate: next.minRate, points: next.points, need: nextNeed } : null,
      rows: itemRows[k], unit: def.unit, cardCount: k === 'affiliateLife' ? cardCount : 0,
      extraLife: k === 'affiliateLife' ? extraLife : 0
    };
  });

  const gradeTable = config ? config.gradeTable : [];
  const grade = gradeTable.find(function (g) { return total >= g.minPoints; }) || null;
  const targetPoints = config ? config.targetPoints : DEFAULT_SKILL_CONFIG.targetPoints;
  const achieved = config ? total >= targetPoints : false;
  const short = Math.max(0, Math.round((targetPoints - total) * 10) / 10);
  const gaugePct = config ? Math.min(100, Math.round(total / targetPoints * 100)) : 0;

  return {
    month: key,
    config: config,
    source: resolved.source,
    configMonth: resolved.configMonth,
    rows: rows,
    baseCount: h,
    wirelessPerfCount: wirelessPerfCount,
    wirelessAll: rows.length,
    excludedCount: rows.length - h,
    minPerfCount: config ? config.minPerfCount : DEFAULT_SKILL_CONFIG.minPerfCount,
    minPerfMet: config ? h >= config.minPerfCount : false,
    items: items,
    itemKeys: itemKeys,
    phoneCareExcluded: pcExcluded.length,
    total: Math.round(total * 10) / 10,
    targetPoints: targetPoints,
    achieved: achieved,
    short: short,
    gaugePct: gaugePct,
    grade: grade,
    gradeLabel: config ? (grade ? grade.minPoints + 'P↑' : (gradeTable.length ? gradeTable[gradeTable.length - 1].minPoints + 'P 미만' : '—')) : '기준 없음',
    perBase: grade ? grade.rewardPerBase : 0,
    expectedPay: grade ? grade.rewardPerBase * h : 0,
    extraLife: extraLife
  };
}

/* --------------------------------- 화면 조각 --------------------------------- */
function skillPctText(v) { return (Math.round(v * 10) / 10).toLocaleString('ko-KR'); }
function skillNumText(v) {
  const n = Math.round(Number(v) * 10) / 10;
  return n.toLocaleString('ko-KR', { maximumFractionDigits: 1 });
}
function skillExtraLifeOf(month) {
  const key = skillMonthKeyOnly(month);
  const map = (App.skillExtra && typeof App.skillExtra === 'object') ? App.skillExtra : {};
  return Math.max(0, Math.round(Number(map[key]) || 0));
}
function skillSetExtraLife(month, value) {
  const key = skillMonthKeyOnly(month);
  if (!App.skillExtra || typeof App.skillExtra !== 'object') App.skillExtra = {};
  App.skillExtra[key] = Math.max(0, Math.round(Number(value) || 0));
}
function skillSummaryLine(s) {
  const base = '모수실적 ' + s.baseCount + '건 (무선실적 ' + s.wirelessPerfCount + '건 · ' + s.minPerfCount + '건 ' + (s.minPerfMet ? '충족' : '미달') + ') · ' + s.itemKeys.length + '개 항목 기준 · ';
  if (!s.config) return base + '<strong class="skill-missing-word">기준 없음</strong>';
  return base + '등급 ' + s.gradeLabel + (s.perBase > 0 ? ' (건당 ' + s.perBase + ')' : '');
}
function skillScoreHtml(s) {
  if (!s.config) {
    return '<span class="skill-score-big">—</span><span class="skill-score-goal">/ 목표 —</span>';
  }
  const goal = '<span class="skill-score-goal' + (s.achieved ? ' is-achieved' : '') + '">/ 목표 ' + s.targetPoints + 'P ' +
    (s.achieved ? '(달성)' : '(−' + skillNumText(s.short) + 'P 남음)') + '</span>';
  return '<span class="skill-score-big">' + skillNumText(s.total) + 'P</span>' + goal;
}
function skillBarHtml(s) {
  const color = s.achieved ? '#16a34a' : '#2f6fb3';
  return '<div class="skill-bar-track"><div class="skill-bar-fill" style="width:' + s.gaugePct + '%;background:' + color + '"></div></div>';
}
function skillItemHtml(s, key) {
  const it = s.items[key];
  const pts = s.config ? (it.points + 'P / ' + it.maxPoints + 'P') : '—';
  const sub = it.unit === 'weight'
    ? skillPctText(it.rate) + '% (' + skillNumText(it.num) + ' / ' + it.den + '건)'
    : skillPctText(it.rate) + '% (' + it.num + ' / ' + it.den + '건)';
  const next = (s.config && it.next)
    ? '<span class="skill-item-next">' + it.next.minRate + '%(' + it.next.points + 'P)까지 +' + skillNumText(it.next.need) + '건</span>'
    : '<span class="skill-item-next muted">' + (s.config ? '최고 구간' : '기준표 없음') + '</span>';
  return '<button type="button" class="skill-item" data-action="skill-detail" data-key="' + key + '" aria-label="' + esc(it.label) + ' 대상 고객 보기">' +
    '<span class="skill-item-top"><span>' + esc(it.label) + '</span><span class="skill-item-pts">' + esc(pts) + '</span></span>' +
    '<span class="skill-item-sub">' + esc(sub) + '</span>' +
    next +
    '</button>';
}
function skillGridHtml(s) {
  return '<div class="skill-grid' + (s.itemKeys.length > 4 ? ' is-5' : '') + '">' + s.itemKeys.map(function (k) { return skillItemHtml(s, k); }).join('') + '</div>';
}
/* 기준 없음 안내 상자 */
function skillMissingHtml(month) {
  return '<div class="skill-config-missing">' +
    '<strong>이번 달 실력지표 기준이 없습니다</strong>' +
    '<p>' + esc(monthLabel(month)) + '에는 적용할 실력지표 기준표가 아직 저장되지 않았습니다. 기준표를 저장하면 점수·등급·건당 금액을 계산합니다. 위 모수실적과 항목별 유치율은 기준표 없이도 그대로 집계됩니다.</p>' +
    '<div class="skill-config-missing-actions">' +
      '<button type="button" class="btn soft small" data-action="skill-copy">전월 실력지표 기준 가져오기</button>' +
      '<button type="button" class="btn ghost small" data-action="skill-new">새로 입력</button>' +
    '</div></div>';
}
function skillAdjustHtml(s) {
  if (!s.config) return '';
  const open = App.skillAdjustOpen === true;
  return '<div class="skill-adjust"' + (open ? '' : ' hidden') + '>' +
    '<label>상조 추가 건수(교원·보람·웅진)' +
      '<input type="number" min="0" step="1" value="' + s.extraLife + '" data-live="skill-life" data-skill-life aria-label="상조 추가 건수">' +
    '</label>' +
    '<span class="muted">※ 별도 시트의 상조 건수가 있으면 더해 바로 ' + s.targetPoints + 'P 달성 여부를 볼 수 있습니다.</span>' +
    '</div>';
}
function skillCardHtml(month) {
  const key = skillMonthKeyOnly(month) || monthKey(todayISO());
  const s = skillSummary(key, { extraLife: skillExtraLifeOf(key) });
  const notice = (App.skillNotice && App.skillNotice.month === key)
    ? '<div class="skill-config-saved">' + esc(App.skillNotice.text) + '</div>' : '';
  const canAdjust = !!s.config;
  return '<section class="card skill-panel" data-month="' + esc(key) + '">' +
    '<div class="skill-head">' +
      '<div class="skill-head-text">' +
        '<h3>실력지표 관리 (MRA/MWA-00-02 · ' + esc(monthLabel(key)) + ')</h3>' +
        '<p class="skill-sub" id="skill-sub">' + skillSummaryLine(s) + '</p>' +
      '</div>' +
      '<div class="skill-head-right">' +
        '<span class="skill-score-wrap" id="skill-score">' + skillScoreHtml(s) + '</span>' +
        (canAdjust ? '<button type="button" class="btn ghost small" data-action="skill-adjust">' + (App.skillAdjustOpen ? '세부 닫기' : '세부 조정') + '</button>' : '') +
        '<button type="button" class="btn ghost small" data-action="skill-criteria">기준 수정</button>' +
      '</div>' +
    '</div>' +
    '<div id="skill-gauge">' + skillBarHtml(s) + '</div>' +
    '<div id="skill-live">' + skillGridHtml(s) + '</div>' +
    skillAdjustHtml(s) +
    (s.config ? '' : skillMissingHtml(key)) +
    notice +
    '</section>';
}
/* 세부 조정 입력 때 점수·게이지·항목 카드만 다시 그립니다. (입력칸 focus 유지) */
function skillApplyLive(month) {
  const key = skillMonthKeyOnly(month) || monthKey(todayISO());
  const s = skillSummary(key, { extraLife: skillExtraLifeOf(key) });
  const sub = document.getElementById('skill-sub');
  if (sub) sub.innerHTML = skillSummaryLine(s);
  const score = document.getElementById('skill-score');
  if (score) score.innerHTML = skillScoreHtml(s);
  const gauge = document.getElementById('skill-gauge');
  if (gauge) gauge.innerHTML = skillBarHtml(s);
  const live = document.getElementById('skill-live');
  if (live) live.innerHTML = skillGridHtml(s);
  const adjust = document.querySelector('.skill-adjust');
  if (adjust) {
    const hint = adjust.querySelector('.muted');
    if (hint) hint.textContent = '※ 별도 시트의 상조 건수가 있으면 더해 바로 ' + s.targetPoints + 'P 달성 여부를 볼 수 있습니다.';
  }
}

ACTIONS['skill-adjust'] = function () {
  App.skillAdjustOpen = App.skillAdjustOpen !== true;
  renderRoute();
};
LIVES['skill-life'] = function (el) {
  const panel = el.closest('[data-month]');
  const key = panel ? panel.dataset.month : monthKey(todayISO());
  const next = Math.max(0, Math.round(Number(el.value) || 0));
  // 이미 반영된 값이면 다시 그리지 않습니다. (blur 때 change 가 한 번 더 들어와 방금 누른 버튼을 지우는 일 방지)
  if (skillExtraLifeOf(key) === next) return;
  skillSetExtraLife(key, next);
  skillApplyLive(key);
};

/* ------------------------------- 기준 수정 모달 ------------------------------- */
function skillTierRowHtml(k, tier, idx, readonly) {
  const dis = readonly ? ' disabled' : '';
  return '<div class="skill-config-tier" data-tier-row>' +
    '<input type="number" min="1" max="100" step="1" data-idx="' + idx + '" name="tier_' + k + '_' + idx + '_rate" value="' + esc(tier.minRate) + '" aria-label="기준 %"' + dis + '>' +
    '<em>% 이상</em>' +
    '<input type="number" min="0" step="1" data-idx="' + idx + '" name="tier_' + k + '_' + idx + '_points" value="' + esc(tier.points) + '" aria-label="배점"' + dis + '>' +
    '<em>P</em>' +
    (readonly ? '' : '<button type="button" class="skill-config-remove" data-action="skill-tier-remove">지우기</button>') +
    '</div>';
}
function skillIndicatorBlockHtml(k, cfg, readonly, offset) {
  const body = cfg.indicators[k];
  const dis = readonly ? ' disabled' : '';
  const tiers = body.tiers.map(function (t, i) { return skillTierRowHtml(k, t, offset + i, readonly); }).join('');
  return '<div class="skill-config-indicator">' +
    '<div class="skill-config-indicator-head"><strong>' + esc(SKILL_INDICATOR_LABELS[k]) + '</strong>' +
      '<span class="skill-config-input-unit"><label>항목 배점</label>' +
        '<input type="number" min="0" step="1" name="max_' + k + '" value="' + esc(body.maxPoints) + '"' + dis + ' aria-label="' + esc(SKILL_INDICATOR_LABELS[k]) + ' 항목 배점"><em>P</em></span></div>' +
    '<div class="skill-config-tiers" data-tier-list="' + k + '">' + tiers + '</div>' +
    (readonly ? '' : '<button type="button" class="skill-config-add" data-action="skill-tier-add" data-key="' + k + '">+ 구간 추가</button>') +
    '</div>';
}
function skillGradeRowHtml(grade, idx, readonly) {
  const dis = readonly ? ' disabled' : '';
  return '<div class="skill-config-tier" data-grade-row>' +
    '<input type="number" min="1" step="1" name="grade_' + idx + '_points" value="' + esc(grade.minPoints) + '"' + dis + ' aria-label="최소 점수">' +
    '<em>P 이상</em>' +
    '<input type="number" min="0" step="1" name="grade_' + idx + '_reward" value="' + esc(grade.rewardPerBase) + '"' + dis + ' aria-label="건당 금액">' +
    '<em>건당</em>' +
    (readonly ? '' : '<button type="button" class="skill-config-remove" data-action="skill-grade-remove">지우기</button>') +
    '</div>';
}
/* 모달 안의 구간·등급 줄 번호가 겹치지 않게 하는 카운터 */
function skillNextRowIndex(form) {
  let max = 0;
  form.querySelectorAll('input[data-idx]').forEach(function (inp) {
    const n = Number(inp.dataset.idx);
    if (isFinite(n) && n > max) max = n;
  });
  return max + 1;
}
function skillNextGradeIndex(form) {
  let max = -1;
  form.querySelectorAll('input[name^="grade_"]').forEach(function (inp) {
    const m = /^grade_(\d+)_/.exec(inp.name);
    if (m && Number(m[1]) > max) max = Number(m[1]);
  });
  return max + 1;
}

/*
 * 기준 수정 모달
 *   mode 'view'  : 2026-11 이하 — 기본 기준표 고정(읽기 전용)
 *   mode 'edit'  : 2026-12 이후 — 저장본 또는 전월 초안을 고쳐 저장
 */
function openSkillCriteria(month, mode, draft) {
  const key = skillMonthKeyOnly(month);
  const resolved = skillConfigForMonth(key);
  const keys = skillIndicatorKeysForMonth(key);
  const readonly = skillIsBuiltinMonth(key) || mode === 'view';
  const copySource = skillConfigCopySource(key);
  let cfg = null;
  let sub = '';
  let copiedFrom = '';
  if (readonly) {
    cfg = skillNormalizeConfig(DEFAULT_SKILL_CONFIG, SKILL_BUILTIN_THROUGH_MONTH);
    sub = SKILL_BUILTIN_THROUGH_MONTH + ' 기본 기준표';
  } else if (draft) {
    cfg = skillNormalizeConfig(draft, key);
    sub = key + ' 에서 고진 초안';
    copiedFrom = copySource.sourceMonth;
  } else if (resolved.source === 'saved' && resolved.config) {
    /* 저장본을 고치는 경우에는 원래 copiedFrom 을 유지합니다. */
    cfg = resolved.config;
    sub = key + ' 저장 기준표';
    copiedFrom = String((resolved.config && resolved.config.copiedFrom) || '');
  } else if (resolved.config) {
    /* 2026-12 — 12월 MRA-00-02 기본 기준표(5개 항목)를 그대로 고집니다. */
    cfg = resolved.config;
    sub = key + ' 기본 기준표 (MRA-00-02)';
  } else {
    cfg = skillNormalizeConfig(copySource.config, key);
    sub = copySource.source === 'builtin'
      ? copySource.sourceMonth + ' 기본 기준표를 바탕으로 채운 초안'
      : copySource.sourceMonth + ' 기준표를 바탕으로 채운 초안';
    copiedFrom = copySource.sourceMonth;
  }
  const notice = readonly
    ? '<p class="skill-config-note">2026-11 및 그 이전 달은 기존 11월 기본 기준표로 고정되어 있습니다. 이 기준은 수정할 수 없고, 2026-12 이후 달의 기준표를 만들 때 참고하세요.</p>'
    : '<p class="skill-config-note">저장하면 이 달 카드가 새 기준으로 바로 다시 계산됩니다. 닫기만 하면 저장되지 않습니다.</p>';

  const body = '' +
    '<div class="modal-head"><div style="flex:1"><h3>실력지표 기준 (' + esc(monthLabel(key)) + ')</h3>' +
      '<p>MRA/MWA-00-02 · ' + esc(sub) + '</p></div>' +
      '<button type="button" class="modal-close" data-close aria-label="닫기">✕</button></div>' +
    '<form data-form="skill-criteria-save" novalidate data-month="' + esc(key) + '" data-copied-from="' + esc(copiedFrom) + '">' +
      '<div class="modal-body">' +
        notice +
        '<div class="skill-config-body">' +
          '<div class="skill-config-section">' +
            '<h3>기본 기준</h3>' +
            '<div class="skill-config-row">' +
              '<label>목표 점수<span class="skill-config-input-unit"><input type="number" min="1" step="1" name="targetPoints" value="' + esc(cfg.targetPoints) + '"' + (readonly ? ' disabled' : '') + ' aria-label="목표 점수"><em>P</em></span></label>' +
              '<label>최소 모수 건수<span class="skill-config-input-unit"><input type="number" min="0" step="1" name="minPerfCount" value="' + esc(cfg.minPerfCount) + '"' + (readonly ? ' disabled' : '') + ' aria-label="최소 모수 건수"><em>건</em></span></label>' +
            '</div>' +
          '</div>' +
          '<div class="skill-config-section">' +
            '<h3>' + keys.length + '개 항목 구간별 기준 · 배점</h3>' +
            '<p class="skill-config-help">유치율이 기준 % 이상 이면 그 줄의 배점을 받습니다. 기준이 높은 줄부터 먼저 맞춰 봅니다.</p>' +
            keys.map(function (k, i) { return skillIndicatorBlockHtml(k, cfg, readonly, i * 100); }).join('') +
          '</div>' +
          '<div class="skill-config-section">' +
            '<h3>등급 기준 (포인트 합산)</h3>' +
            '<p class="skill-config-help">합산 점수가 최소 점수 이상 이면 그 줄의 건당 금액을 씁니다. 가장 낮은 줄보다 낮으면 지급액 0원입니다.</p>' +
            '<div class="skill-config-tiers" data-grade-list>' +
              cfg.gradeTable.map(function (g, i) { return skillGradeRowHtml(g, i, readonly); }).join('') +
            '</div>' +
            (readonly ? '' : '<button type="button" class="skill-config-add" data-action="skill-grade-add">+ 등급 추가</button>') +
          '</div>' +
          '<ul class="skill-config-errors" hidden></ul>' +
        '</div>' +
      '</div>' +
      '<div class="modal-foot">' +
        '<span class="muted-text left">' + (readonly ? '기본 기준표는 수정할 수 없습니다.' : '건당 금액 단위는 만원입니다.') + '</span>' +
        '<button type="button" class="btn ghost" data-close>닫기</button>' +
        (readonly ? '' : '<button type="submit" class="btn primary">저장</button>') +
      '</div>' +
    '</form>';

  openModal(body, { focus: false });
  const form = document.querySelector('#modal form[data-form="skill-criteria-save"]');
  if (form) {
    form.addEventListener('input', function () {
      const box = form.querySelector('.skill-config-errors');
      if (box) box.hidden = true;
    });
  }
}

ACTIONS['skill-criteria'] = function (el) {
  const panel = el.closest('[data-month]');
  const key = panel ? panel.dataset.month : (App.dashMonth || monthKey(todayISO()));
  openSkillCriteria(key, skillIsBuiltinMonth(key) ? 'view' : 'edit');
};
ACTIONS['skill-new'] = function (el) {
  const panel = el.closest('[data-month]');
  const key = panel ? panel.dataset.month : monthKey(todayISO());
  openSkillCriteria(key, 'edit');
};
ACTIONS['skill-copy'] = function (el) {
  const panel = el.closest('[data-month]');
  const key = panel ? panel.dataset.month : monthKey(todayISO());
  const src = skillConfigCopySource(key);
  const from = src.source === 'builtin' ? src.sourceMonth + ' 기본 기준표' : src.sourceMonth + ' 기준표';
  if (!confirmDo(from + '를 ' + key + '에 적용할까요?')) return;
  skillSaveConfig(key, src.config, src.sourceMonth);
  persist(true);
  App.skillNotice = { month: key, text: monthLabel(key) + ' 실력지표 기준을 저장했습니다.' };
  renderRoute();
  toast(src.sourceMonth + ' 기준표를 ' + key + ' 기준으로 저장했습니다.', 'ok');
};
ACTIONS['skill-tier-add'] = function (el) {
  const form = el.closest('form');
  const k = el.dataset.key;
  const list = form ? form.querySelector('[data-tier-list="' + k + '"]') : null;
  if (!list) return;
  const idx = skillNextRowIndex(form);
  list.insertAdjacentHTML('beforeend', skillTierRowHtml(k, { minRate: '', points: '' }, idx, false));
};
ACTIONS['skill-tier-remove'] = function (el) {
  const row = el.closest('[data-tier-row]');
  if (row) row.remove();
};
ACTIONS['skill-grade-add'] = function (el) {
  const form = el.closest('form');
  const list = form ? form.querySelector('[data-grade-list]') : null;
  if (!list) return;
  list.insertAdjacentHTML('beforeend', skillGradeRowHtml({ minPoints: '', rewardPerBase: '' }, skillNextGradeIndex(form), false));
};
ACTIONS['skill-grade-remove'] = function (el) {
  const row = el.closest('[data-grade-row]');
  if (row) row.remove();
};

/* 모달 입력값 → 기준표 초안 */
function skillDraftFromForm(form) {
  const fd = new FormData(form);
  const keys = skillIndicatorKeysForMonth((form && form.dataset && form.dataset.month) || '');
  const out = { targetPoints: fd.get('targetPoints'), minPerfCount: fd.get('minPerfCount'), gradeTable: [], indicators: {} };
  const tiers = {};
  const grades = {};
  keys.forEach(function (k) {
    out.indicators[k] = { maxPoints: fd.get('max_' + k), tiers: [] };
  });
  fd.forEach(function (value, name) {
    let m = /^tier_([A-Za-z0-9]+)_(\d+)_(rate|points)$/.exec(String(name));
    if (m) {
      const k = m[1];
      if (!out.indicators[k]) return;
      const idx = m[2];
      if (!tiers[k]) tiers[k] = {};
      if (!tiers[k][idx]) tiers[k][idx] = { minRate: '', points: '' };
      tiers[k][idx][m[3] === 'rate' ? 'minRate' : 'points'] = value;
      return;
    }
    m = /^grade_(\d+)_(points|reward)$/.exec(String(name));
    if (m) {
      const idx = m[1];
      if (!grades[idx]) grades[idx] = { minPoints: '', rewardPerBase: '' };
      grades[idx][m[2] === 'points' ? 'minPoints' : 'rewardPerBase'] = value;
    }
  });
  keys.forEach(function (k) {
    const map = tiers[k] || {};
    if (!out.indicators[k]) return;
    out.indicators[k].tiers = Object.keys(map)
      .sort(function (a, b) { return Number(a) - Number(b); })
      .map(function (i) { return map[i]; })
      .filter(function (t) { return String(t.minRate).trim() !== '' || String(t.points).trim() !== ''; });
  });
  out.gradeTable = Object.keys(grades)
    .sort(function (a, b) { return Number(a) - Number(b); })
    .map(function (i) { return grades[i]; })
    .filter(function (g) { return String(g.minPoints).trim() !== '' || String(g.rewardPerBase).trim() !== ''; });
  return out;
}

FORMS['skill-criteria-save'] = function (form) {
  const key = form.dataset.month || monthKey(todayISO());
  const draft = skillDraftFromForm(form);
  const errors = skillValidateConfigDraft(draft, key);
  const box = form.querySelector('.skill-config-errors');
  if (errors.length) {
    if (box) {
      box.hidden = false;
      box.innerHTML = errors.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('');
    }
    toast('기준표를 저장하지 못했습니다. 입력을 확인해 주세요.', 'error');
    return;
  }
  skillSaveConfig(key, draft, form.dataset.copiedFrom || '');
  persist(true);
  App.skillNotice = { month: key, text: monthLabel(key) + ' 실력지표 기준을 저장했습니다.' };
  closeModal();
  renderRoute();
  toast(monthLabel(key) + ' 실력지표 기준을 저장했습니다.', 'ok');
};

/* ------------------------------ 항목 상세 모달 ------------------------------ */
function skillDetailNoteHtml(s, key) {
  const it = s.items[key];
  const lines = [];
  if (key === 'choice110') lines.push('계약별 가중치(1.7x / 1.5x / 1.2x / 1.0x)의 합을 모수 건수로 나눠 계산합니다.');
  if (key === 'phoneCare' && s.phoneCareExcluded > 0) lines.push('폰케어 초이스·폰케어 더블 요금제 ' + s.phoneCareExcluded + '건은 이 지표 모수에서 제외됩니다.');
  if (key === 'catchCallPlus') {
    lines.push('부가서비스에 캐치콜플러스를 넣은 개통 건을 셉니다. (50%↑ 5P / 55%↑ 10P)');
    lines.push('지급 조건은 M+4개월 차 유지입니다.');
  }
  if (key === 'affiliateLife') {
    lines.push('모수실적 ' + it.den + '건 기준 · 계약에서 확인된 제휴카드 ' + it.cardCount + '건' + (it.extraLife > 0 ? ' (+ 상조 추가 ' + it.extraLife + '건(수기))' : ''));
  }
  if (!s.config) lines.push('이번 달 실력지표 기준표가 없어 점수는 계산하지 않습니다. (유치율·건수는 그대로 집계)');
  lines.push('모수 제외 ' + s.excludedCount + '건 (중고·유심·키즈·만65세↑ 등)');
  return '<div class="skill-detail-note">' + lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</div>';
}
function skillDetailRowHtml(s, key, r) {
  const a = r.row.a;
  const c = r.row.customer || {};
  const item = s.items[key];
  const weight = (key === 'choice110' && r.ok) ? '<span class="badge ok no-dot">' + skillNumText(r.weight) + 'x</span>' : '';
  const statusBadgeHtml = r.ok
    ? '<span class="skill-detail-status is-achieved">유치 ' + weight + '</span>'
    : '<span class="skill-detail-status is-unachieved">미유치</span>';
  const planText = [a.plan || '요금제 미입력', a.plan && a.segment ? segmentLabel(a.segment) : ''].filter(Boolean).join(' · ');
  const meta = [formatPhone(a.number || c.phone || ''), a.device || '', planText, a.seller ? '판매자 ' + a.seller : '', fmtDate(a.date)].filter(Boolean).join(' · ');
  return '<li class="skill-detail-row">' +
    '<div class="skill-detail-row-top"><span class="skill-detail-name">' + esc(c.name || customerName(a.customerId)) + '</span>' + statusBadgeHtml + '</div>' +
    '<div class="skill-detail-meta">' + esc(meta) + '</div>' +
    '<div class="skill-detail-meta is-faint">' + esc(r.reason + (r.detail ? ' · ' + r.detail : '')) + '</div>' +
    '</li>';
}
function openSkillDetail(month, key, tab) {
  const s = skillSummary(month, { extraLife: skillExtraLifeOf(month) });
  const it = s.items[key];
  if (!it) return;
  const cur = tab || '전체';
  const rows = it.rows;
  const achieved = rows.filter(function (r) { return r.ok; });
  const missed = rows.filter(function (r) { return !r.ok; });
  const shown = cur === '유치' ? achieved : (cur === '미유치' ? missed : rows);
  const chips = [] +
    '<span class="skill-detail-chip"><b>' + skillPctText(it.rate) + '%</b><em>유치율</em></span>' +
    (key === 'choice110' ? '<span class="skill-detail-chip"><b>' + skillNumText(it.num) + '</b><em>가중치 합</em></span>' : '') +
    '<span class="skill-detail-chip is-ok"><b>' + achieved.length + '</b><em>유치</em></span>' +
    '<span class="skill-detail-chip is-miss"><b>' + missed.length + '</b><em>미유치</em></span>' +
    (it.next ? '<span class="skill-detail-chip is-next"><b>+' + skillNumText(it.next.need) + '</b><em>' + it.next.minRate + '%(' + it.next.points + 'P)까지</em></span>' : '') +
    '<span class="skill-detail-chip"><b>' + (s.config ? it.points + 'P' : '—') + '</b><em>/ ' + it.maxPoints + 'P</em></span>';
  const tabs = [['전체', rows.length], ['미유치', missed.length], ['유치', achieved.length]].map(function (t) {
    return '<button type="button" class="skill-detail-tab' + (t[0] === cur ? ' is-active' : '') + '" data-action="skill-detail-tab" data-tab="' + esc(t[0]) + '">' + esc(t[0]) + ' <b>' + t[1] + '</b></button>';
  }).join('');
  const body = '' +
    '<div class="modal-head"><div style="flex:1"><h3>' + esc(it.label) + ' 대상 고객</h3>' +
      '<p>' + esc(monthLabel(s.month)) + ' · 모수 ' + it.den + '건 · ' + skillPctText(it.rate) + '% · ' + (s.config ? it.points + 'P / ' + it.maxPoints + 'P' : '—') + '</p></div>' +
      '<button type="button" class="modal-close" data-close aria-label="닫기">✕</button></div>' +
    '<div class="modal-body">' +
      '<div class="skill-detail-chips">' + chips + '</div>' +
      '<div class="skill-detail-tabs">' + tabs + '</div>' +
      (shown.length
        ? '<ul class="skill-detail-list">' + shown.map(function (r) { return skillDetailRowHtml(s, key, r); }).join('') + '</ul>'
        : '<p class="skill-detail-empty">해당하는 건이 없습니다.</p>') +
      skillDetailNoteHtml(s, key) +
    '</div>' +
    '<div class="modal-foot"><span class="muted-text left">항목 배점 ' + it.maxPoints + 'P · 기준표 ' + (s.config ? (s.source === 'builtin' ? s.configMonth + ' 기본' : s.configMonth + ' 저장') : '없음') + '</span>' +
      '<button type="button" class="btn ghost" data-close>닫기</button></div>';
  App.skillDetail = { month: s.month, key: key, tab: cur };
  openModal(body, { focus: false });
}
ACTIONS['skill-detail'] = function (el) {
  const panel = el.closest('[data-month]');
  const month = panel ? panel.dataset.month : (App.dashMonth || monthKey(todayISO()));
  openSkillDetail(month, el.dataset.key, '전체');
};
ACTIONS['skill-detail-tab'] = function (el) {
  const st = App.skillDetail || {};
  openSkillDetail(st.month || monthKey(todayISO()), st.key, el.dataset.tab || '전체');
};

/* ==========================================================================
   중고폰 제품(모델명) 선택 — 펫네임 + 모델명 검색 + 직접 입력
   ========================================================================== */
/* 단가표·모델마스터에 없는 예전 기종도 바로 고를 수 있게 자주 쓰는 중고폰을 함께 보여 줍니다. */
const USED_PHONE_PRESETS = [
  '아이폰 16 프로 256GB', '아이폰 16 128GB', '아이폰 15 프로 256GB', '아이폰 15 128GB',
  '아이폰 14 프로 256GB', '아이폰 14 128GB', '아이폰 13 128GB', '아이폰 13 미니 128GB',
  '아이폰 12 128GB', '아이폰 SE 3세대 64GB',
  '갤럭시 S25 256GB', '갤럭시 S24 울트라 256GB', '갤럭시 S24 256GB', '갤럭시 S23 256GB',
  '갤럭시 S22 256GB', '갤럭시 Z 플립6 256GB', '갤럭시 Z 플립5 256GB', '갤럭시 Z 폴드5 256GB',
  '갤럭시 A54 128GB', '갤럭시 A34 128GB', '갤럭시 점프3 128GB',
  '레드미 노트 14 5G 128GB', '갤럭시 워치7 44mm'
];
function usedPhoneModelList(query) {
  const out = [];
  const seen = {};
  const put = function (label, group, model, petname, price) {
    const key = String(label || '').replace(/\s+/g, '').toUpperCase();
    if (!key || seen[key]) return;
    seen[key] = true;
    out.push({ label: label, group: group, model: model || '', petname: petname || '', price: Number(price) || 0 });
  };
  deviceCatalog().forEach(function (d) { put(d.label, '단가표', d.model, d.petname, d.listPrice); });
  USED_PHONE_PRESETS.forEach(function (v) { put(v, '자주 쓰는 중고폰', '', '', 0); });
  const tokens = String(query == null ? '' : query).trim().toUpperCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return out;
  return out.filter(function (o) {
    const hay = (o.label + ' ' + o.model + ' ' + o.petname).toUpperCase().replace(/[\s,]/g, '');
    return tokens.every(function (t) { return hay.indexOf(t.replace(/[\s,]/g, '')) !== -1; });
  });
}
function usedModelSuggestHtml(field) {
  return '<div class="model-suggest" data-model-suggest="' + esc(field) + '" hidden></div>';
}
function usedModelOptionsHtml(query, field) {
  const list = usedPhoneModelList(query);
  if (!list.length) {
    return '<div class="plan-suggest-empty">‘' + esc(query) + '’에 맞는 모델이 없습니다. 입력한 이름을 그대로 쓸 수 있습니다.</div>';
  }
  const shown = list.slice(0, 16);
  return shown.map(function (o) {
    return '<button type="button" class="plan-option" data-action="used-model-pick" data-field="' + esc(field) + '" data-value="' + esc(o.label) + '">' +
      '<strong>' + esc(o.label) + '</strong>' +
      '<span>' + (o.price ? Number(o.price).toLocaleString('ko-KR') + '원' : '—') + '</span>' +
      '<em>' + esc(o.group) + '</em></button>';
  }).join('') +
    (list.length > shown.length ? '<div class="plan-suggest-more">외 ' + (list.length - shown.length) + '개 · 검색어를 더 넣어 좁혀 보세요</div>' : '');
}
function usedModelSuggestRender(form, field) {
  if (!form) return;
  const input = form.querySelector('[data-model-input="' + field + '"]');
  const box = form.querySelector('[data-model-suggest="' + field + '"]');
  if (!input || !box) return;
  box.innerHTML = usedModelOptionsHtml(input.value, field);
  box.hidden = false;
}
function usedModelSuggestBind(form) {
  if (!form) return;
  form.querySelectorAll('[data-model-input]').forEach(function (inp) {
    const field = inp.dataset.modelInput;
    const box = form.querySelector('[data-model-suggest="' + field + '"]');
    if (box) {
      box.addEventListener('mousedown', function (e) {
        e.preventDefault();
        const btn = e.target.closest('.plan-option');
        if (btn) usedModelPick(btn, form);
      });
    }
    inp.addEventListener('focus', function () { usedModelSuggestRender(form, field); });
    inp.addEventListener('input', function () { usedModelSuggestRender(form, field); });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Escape' && box) box.hidden = true; });
    inp.addEventListener('blur', function () {
      setTimeout(function () { if (box) box.hidden = true; }, 200);
    });
  });
}
function usedModelPick(btn, form) {
  if (!btn || !form) return;
  const field = btn.dataset.field;
  const value = btn.dataset.value;
  const input = form.querySelector('[data-model-input="' + field + '"]');
  const box = form.querySelector('[data-model-suggest="' + field + '"]');
  if (input) {
    input.value = value;
    try { input.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
  }
  if (box) box.hidden = true;
  // 제휴카드·중고폰 등록 창: 내용이 비어 있으면 '모델 매입'으로 채워 줍니다.
  if (field === 'card') {
    const title = form.querySelector('input[name="title"]');
    if (title && !String(title.value || '').trim()) title.value = value + ' 매입';
  }
}
ACTIONS['used-model-pick'] = function (el) {
  usedModelPick(el, el.closest('form'));
};
