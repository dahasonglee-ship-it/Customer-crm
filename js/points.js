'use strict';
/* ==========================================================================
   MRA-00-01 무선Point · 구간별 포인트 자동 계산
   · 기본 포인트: 요금제 구간만으로 결정 (010 / MNP / 기변 모두 같음)
   · 가점: MNP(+1) · 모델 가점(1개만) · 스쿨덤·Y덤(+1) · 2nd Device(010 0.2)
   · 기준: telnara-SC 「MRA-00-01 무선Point」 (2026-11 확인)
   ========================================================================== */

/* 요금제 구간 → 기본 포인트 (5단계 · 69K 는 61K, 55K 는 37K 로 계산) */
const MRA_BASE_TIERS = [
  { min: 120000, points: 2.0 },
  { min: 110000, points: 1.5 },
  { min: 90000, points: 1.2 },
  { min: 61000, points: 0.8 },
  { min: 37000, points: 0.5 }
];

/*
 * 모델 가점 (위에서부터 먼저 맞는 1개만 적용)
 *   minSeg: 이 점을 받으려면 필요한 요금제 구간(원)
 *   p010 / mnp / change: 가입유형별 가점
 */
const MRA_MODEL_RULES = [
  {
    id: 'iphone-air', name: 'iPhone Air', minSeg: 90000,
    p010: 0, mnp: 2.0, change: 2.0,
    keys: ['IPHONE AIR', 'AIP-AIR', '아이폰 에어']
  },
  {
    id: 'aip18-s26', name: 'iPhone 18 Pro·Pro Max / 폴더블8 / S26', minSeg: 110000,
    p010: 1.0, mnp: 0, change: 1.0,
    keys: ['AIP18P', 'AIP18PM', 'IPHONE 18 PRO', 'SM-F776', 'SM-F971', 'SM-F976', 'SM-S942', 'SM-S947', 'SM-S948', 'S26']
  },
  {
    id: 'iphone17p', name: 'iPhone 17 Pro·Pro Max', minSeg: 90000,
    p010: 0, mnp: 0, change: 0.5,
    keys: ['AIP17P', 'AIP17PM', 'IPHONE 17 PRO']
  },
  {
    id: 'iphone17e-s25fe', name: 'iPhone 17e / 갤럭시 S25 FE', minSeg: 61000,
    p010: 0, mnp: 0, change: 1.0,
    keys: ['AIP17E', 'IPHONE 17E', 'SM-S731', 'S25 FE']
  },
  {
    id: 'kids', name: '시나모롤 키즈폰', minSeg: 37000,
    p010: 1.5, mnp: 0.5, change: 1.5,
    keys: ['AT-M130', 'M130K', '시나모롤']
  },
  {
    id: 'budget', name: '레드미 노트14 5G / 엣지70·g77·G56 5G', minSeg: 37000,
    p010: 1.0, mnp: 0, change: 1.0,
    keys: ['MI-RMN14', 'RMN14K', '레드미 노트 14', 'XT2601', '엣지 70', 'XT2621', 'G77', 'XT2529', 'G56']
  }
];

/* 2nd Device 로 보는 단말기·요금제 낱말 */
const SECOND_DEVICE_WORDS = ['세컨', '워치', '태블릿', '기가지니', '에그', '모뎀'];
const SECOND_PLAN_WORDS = ['데이터투게더', '스마트워치', '키즈워치', '태블릿'];

function mraNorm(v) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().toUpperCase();
}
function mraBasePoints(segMin, outOfTarget) {
  if (outOfTarget) return 0;
  const min = Number(segMin) || 0;
  for (let i = 0; i < MRA_BASE_TIERS.length; i += 1) {
    if (min >= MRA_BASE_TIERS[i].min) return MRA_BASE_TIERS[i].points;
  }
  return 0;
}
/* 단말기 이름에서 모델 가점 규칙 찾기 (여러 개 맞아도 첫 1개) */
function mraModelRule(deviceLabelText) {
  const text = mraNorm(deviceLabelText);
  if (!text) return null;
  for (let i = 0; i < MRA_MODEL_RULES.length; i += 1) {
    const rule = MRA_MODEL_RULES[i];
    for (let j = 0; j < rule.keys.length; j += 1) {
      if (text.indexOf(mraNorm(rule.keys[j])) !== -1) return rule;
    }
  }
  return null;
}
function mraIsIphoneAir(deviceLabelText) {
  const rule = mraModelRule(deviceLabelText);
  return !!rule && rule.id === 'iphone-air';
}
/* 2nd Device 판정 — 개통 유형, 요금제, 단말기 이름에서 찾습니다. */
function isSecondDevice(rec) {
  rec = rec || {};
  if (rec.deviceKind === '2nd') return true;
  if (String(rec.sisterStore || rec.storeType || '') === '세컨') return true;
  const devText = mraNorm([rec.device, rec.petname, rec.model].join(' '));
  if (devText) {
    for (let i = 0; i < SECOND_DEVICE_WORDS.length; i += 1) {
      if (devText.indexOf(mraNorm(SECOND_DEVICE_WORDS[i])) !== -1) return true;
    }
  }
  const netText = mraNorm([rec.network, rec.plan].join(' '));
  if (netText) {
    for (let i = 0; i < SECOND_PLAN_WORDS.length; i += 1) {
      if (netText.indexOf(mraNorm(SECOND_PLAN_WORDS[i])) !== -1) return true;
    }
  }
  return false;
}

/*
 * 예상 점수 계산
 *   rec: { segment, plan, device, petname, model, joinType, school, deviceKind }
 *   → { base, bonus, total, segment, segMin, outOfTarget, second, joinType,
 *       modelName, detail[], summary }
 */
function mraPoints(rec) {
  rec = rec || {};
  const joinType = ['010', 'MNP', '기변'].indexOf(rec.joinType) !== -1 ? rec.joinType : '010';
  const outOfTarget = typeof planOutOfTarget === 'function' ? planOutOfTarget(rec.plan) : false;
  const segment = rec.segment || (typeof planSegment === 'function' ? planSegment(rec.plan) : '');
  const segMin = typeof segmentMin === 'function' ? segmentMin(segment) : 0;
  const deviceText = rec.device || (typeof deviceLabel === 'function' ? deviceLabel(rec.petname, rec.model) : '') || rec.model || '';
  const second = isSecondDevice(rec);

  const out = {
    base: 0, bonus: 0, total: 0, segment: segment, segMin: segMin,
    outOfTarget: outOfTarget, second: second, joinType: joinType,
    modelName: '', detail: [], summary: ''
  };

  if (second) {
    out.base = 0;
    out.bonus = joinType === '010' ? 0.2 : 0;
    out.total = Math.round(out.bonus * 10) / 10;
    out.detail.push('2nd Device' + (joinType === '010' ? ' 010 +0.2' : ' (010 외 가점 없음)'));
    out.summary = '2nd Device · ' + joinType + ' · ' + out.total + '점';
    return out;
  }

  if (!segment) {
    out.summary = '요금제를 고르면 계산됩니다';
    return out;
  }

  const base = mraBasePoints(segMin, outOfTarget);
  out.base = base;
  out.detail.push('기본 ' + base + (outOfTarget ? ' (대상 외 요금제)' : ''));

  let bonus = 0;

  // ① MNP 개통 +1.0 (37K 이상, iPhone Air 제외)
  if (joinType === 'MNP' && segMin >= 37000 && !outOfTarget && !mraIsIphoneAir(deviceText)) {
    bonus += 1.0;
    out.detail.push('MNP +1.0');
  }

  // ② 모델 가점 (여러 개 해당해도 1개만)
  const rule = mraModelRule(deviceText);
  if (rule) {
    out.modelName = rule.name;
    if (segMin >= rule.minSeg && !outOfTarget) {
      const p = joinType === '010' ? rule.p010 : (joinType === 'MNP' ? rule.mnp : rule.change);
      if (p) {
        bonus += p;
        out.detail.push(rule.name + ' ' + joinType + ' +' + p);
      } else {
        out.detail.push(rule.name + ' · ' + joinType + ' 가점 없음');
      }
    } else if (segMin < rule.minSeg) {
      out.detail.push(rule.name + ' 은 ' + Math.round(rule.minSeg / 1000) + 'K 이상부터');
    }
  }

  // ③ 스쿨덤 · Y덤 +1.0 (37K 이상)
  if (rec.school && segMin >= 37000 && !outOfTarget) {
    bonus += 1.0;
    out.detail.push('스쿨덤·Y덤 +1.0');
  }

  out.bonus = Math.round(bonus * 10) / 10;
  out.total = Math.round((out.base + out.bonus) * 10) / 10;
  const segText = segment ? segment + ' 이상' : '—';
  out.summary = '기본 ' + out.base + ' + 가점 ' + out.bonus + ' = ' + out.total + '점 · ' +
    segText + ' · ' + joinType + (rec.school ? ' · 스쿨덤·Y덤' : '');
  return out;
}
