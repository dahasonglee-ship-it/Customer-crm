'use strict';
/* ==========================================================================
   단가표 (#/pricebook) — 상담 중에 바로 두드려 보는 수수료 계산기
   --------------------------------------------------------------------------
   · 기기 · 요금제(구간) · 개통유형 · 지원금유형 · 결합 · 장기기변을 넣으면
     2026-12 정책표의 정책별 수수료(MRA-01 차감 후 · MRA-02 · MRA-02-01 · MRA-03 ·
     MRA-04 · MRA-05 · MBA-02-01/02 · MBA-05 · MBA-06)와 무선 Point 를 바로 보여 줍니다.
   · 여기서 고친 것은 없습니다. (조회 전용 — 자료를 저장하지 않음)
   · 금액은 정책·단가표(DB)의 2026-12 행을 먼저 보고, 없으면 전사 자료(dec-policy.js)를 씁니다.
   ========================================================================== */

VIEWS.pricebook = { render: renderPricebook, after: afterPricebook };

const PB_JOINS = ['010', 'MNP', '기변'];
const PB_SUPPORTS = ['공시지원금', '선택약정'];
const PB_SEGMENTS = SEGMENT_KEYS.concat(['below37K']);

function pbState() {
  if (!App.pb) {
    App.pb = {
      month: DEC_POLICY_MONTH, device: '', model: '', petname: '', capacity: '',
      plan: '', segment: '', join: '기변', support: '공시지원금',
      bundle: false, usedSim: false, longTerm: false, within180: false, contract: 24,
      deviceKind: '단말', asked: false
    };
  }
  return App.pb;
}
function pbSegmentLabel(k) { return k === 'below37K' ? '37K 미만' : segmentLabel(k); }
function pbDeviceQuery(st) { return String((st && (st.model || st.device)) || '').trim(); }

/* ------------------------------- 화면 ------------------------------- */
function renderPricebook() {
  const st = pbState();
  const months = policyMonths(st.month);
  const devices = deviceCatalog();
  const deviceList = devices.map(function (d) {
    return '<option value="' + esc(d.label) + '"' + (d.label === st.device ? ' selected' : '') + '></option>';
  }).join('');
  const planOptions = '<option value="">요금제 고르기 (또는 아래 구간만 골라도 됩니다)</option>' +
    KT_PLANS.map(function (p) {
      return '<option value="' + esc(p.name) + '"' + (p.name === st.plan ? ' selected' : '') + '>' +
        esc(p.name + ' · ' + Number(p.price).toLocaleString('ko-KR') + '원 · ' + p.segment + ' 이상') + '</option>';
    }).join('');
  const segOptions = PB_SEGMENTS.map(function (k) {
    return '<option value="' + esc(k) + '"' + (k === st.segment ? ' selected' : '') + '>' + esc(pbSegmentLabel(k)) + '</option>';
  }).join('');
  const capModel = (DEC_POLICY_DATA.models || {})[st.model];
  const caps = capModel && Array.isArray(capModel.capacities) ? capModel.capacities : [];
  const capOptions = ['<option value="">해당 없음</option>'].concat(caps.map(function (c) {
    return '<option value="' + esc(c) + '"' + (String(c).toUpperCase() === st.capacity ? ' selected' : '') + '>' + esc(c) + '</option>';
  })).join('');

  return '' +
    '<section class="page-head">' +
      '<div><h2>단가표</h2><p class="page-sub">상담 중에 기기 · 요금제 · 개통유형만 넣으면 정책별 수수료와 무선 Point 가 바로 나옵니다. 여기서는 저장하지 않고 보기만 합니다.</p></div>' +
      '<div class="head-actions">' +
        '<select class="month-select" data-live="pb" data-pb="month" aria-label="적용 월">' +
          months.map(function (m) { return '<option value="' + esc(m) + '"' + (m === st.month ? ' selected' : '') + '>' + monthLabel(m) + '</option>'; }).join('') +
        '</select>' +
        '<button class="btn small" data-action="pb-reset">조건 지우기</button>' +
        '<a class="btn small ghost" href="#/policies">정책·단가 관리</a>' +
      '</div>' +
    '</section>' +

    '<section class="card pb-form">' +
      '<div class="card-head"><h3>조건 넣기</h3><span class="sub">고르는 즉시 아래 결과가 바뀝니다</span></div>' +
      '<div class="data-body">' +
        '<div class="form-grid">' +
          '<label class="field"><span>기기 (펫네임 · 모델명)</span>' +
            '<input type="text" name="pbDevice" list="pb-device-list" value="' + esc(st.device) + '" data-live="pb" data-pb="device" autocomplete="off" placeholder="예) 갤럭시 S26 · SM-S942NK · 아이폰 18 프로">' +
            '<datalist id="pb-device-list">' + deviceList + '</datalist>' +
            '<span class="hint">이름 일부만 쳐도 목록이 떠요. 목록에서 고르면 모델명이 자동으로 들어갑니다.</span>' +
            '<span class="pb-device-note" id="pb-device-note"></span></label>' +
          '<label class="field"><span>용량 (저장공간)</span>' +
            '<select data-live="pb" data-pb="capacity"' + (caps.length ? '' : ' disabled') + '>' + capOptions + '</select>' +
            '<span class="hint">' + (caps.length ? '이 기기는 용량별 단가가 다릅니다 (MRA-02 · MBA-06).' : '용량별 단가가 다른 기기(폴더블8)만 고르면 됩니다.') + '</span></label>' +
          '<label class="field"><span>요금제</span>' +
            '<select data-live="pb" data-pb="plan">' + planOptions + '</select>' +
            '<span class="hint">고르면 구간이 자동으로 잡힙니다. 이름을 몰라도 아래 구간만 골라도 됩니다.</span></label>' +
          '<label class="field"><span>요금제 구간</span>' +
            '<select data-live="pb" data-pb="segment">' +
              '<option value="">구간 선택</option>' + segOptions +
            '</select><span class="hint">37K 미만(베이직 1.4GB·음성 등)은 기본지급 대상 외 30K 로 계산합니다.</span></label>' +
        '</div>' +

        '<div class="pb-chip-rows">' +
          '<div class="field"><span>개통유형</span><div class="check-row">' +
            PB_JOINS.map(function (j) {
              return '<label class="check-chip' + (st.join === j ? ' on' : '') + '"><input type="radio" name="pbJoin" value="' + esc(j) + '" data-live="pb" data-pb="join"' + (st.join === j ? ' checked' : '') + '>' + esc(j) + '</label>';
            }).join('') + '</div></div>' +
          '<div class="field"><span>지원금유형</span><div class="check-row">' +
            PB_SUPPORTS.map(function (v) {
              return '<label class="check-chip' + (st.support === v ? ' on' : '') + '"><input type="radio" name="pbSupport" value="' + esc(v) + '" data-live="pb" data-pb="support"' + (st.support === v ? ' checked' : '') + '>' + esc(SUPPORT_TYPE_LABEL[v] || v) + '</label>';
            }).join('') + '</div></div>' +
        '</div>' +

        '<div class="pb-chip-rows">' +
          '<div class="field"><span>결합</span>' +
            '<label class="check-chip' + (st.bundle ? ' on' : '') + '"><input type="checkbox" name="pbBundle" data-live="pb" data-pb="bundle"' + (st.bundle ? ' checked' : '') + '>인터넷·TV 결합</label>' +
            '<span class="hint">MBA-05(010+결합) · MBA-02-02(SIM+결합)</span></div>' +
          '<div class="field"><span>중고폰 · SIM 단독</span>' +
            '<label class="check-chip' + (st.usedSim ? ' on' : '') + '"><input type="checkbox" name="pbUsedSim" data-live="pb" data-pb="usedSim"' + (st.usedSim ? ' checked' : '') + '>중고폰·USIM 단독 (G2982·G5204)</label>' +
            '<span class="hint">MBA-02-01 · MBA-02-02</span></div>' +
          '<div class="field"><span>장기기변 (730일 초과)</span>' +
            '<label class="check-chip' + (st.longTerm ? ' on' : '') + '"><input type="checkbox" name="pbLongTerm" data-live="pb" data-pb="longTerm"' + (st.longTerm ? ' checked' : '') + '>직전 개통일 포함 730일 초과</label>' +
            '<span class="hint">선택약정 기변이면 MRA-05(10만·5만 원)</span></div>' +
        '</div>' +

        '<details class="pb-more"' + (st.within180 || st.contract === 12 || st.deviceKind === '2nd' ? ' open' : '') + '>' +
          '<summary>그 밖의 조건 (12개월 약정 · 180일 이내 기변 · 2nd Device)</summary>' +
          '<div class="pb-chip-rows" style="margin-top:10px">' +
            '<div class="field"><span>약정</span>' +
              '<label class="check-chip' + (st.contract === 12 ? ' on' : '') + '"><input type="checkbox" name="pbContract12" data-live="pb" data-pb="contract12"' + (st.contract === 12 ? ' checked' : '') + '>12개월 약정</label>' +
              '<span class="hint">12개월 약정이면 MRA-01 은 30,000원(기본지급 대상 외)으로 계산합니다.</span></div>' +
            '<div class="field"><span>직전 개통</span>' +
              '<label class="check-chip' + (st.within180 ? ' on' : '') + '"><input type="checkbox" name="pbWithin180" data-live="pb" data-pb="within180"' + (st.within180 ? ' checked' : '') + '>180일 이내 기변</label>' +
              '<span class="hint">180일 이내 기변이면 MRA-02 · MBA-06 은 지급되지 않습니다.</span></div>' +
            '<div class="field"><span>개통 유형</span>' +
              '<label class="check-chip' + (st.deviceKind === '2nd' ? ' on' : '') + '"><input type="checkbox" name="pbSecond" data-live="pb" data-pb="deviceKind"' + (st.deviceKind === '2nd' ? ' checked' : '') + '>2nd Device</label>' +
              '<span class="hint">2nd Device 는 010 개통만 0.2P 입니다.</span></div>' +
          '</div>' +
        '</details>' +
      '</div>' +
    '</section>' +

    '<div id="pb-result">' + pbResultHtml() + '</div>' +

    pbReferenceHtml();
}

/* ------------------------------- 결과 ------------------------------- */
function pbResultHtml() {
  const st = pbState();
  const query = pbDeviceQuery(st);
  if (!query) {
    return '<section class="card pb-result"><div class="data-body">' +
      emptyState('🧮', '기기를 골라 주세요', '기기 이름(갤럭시 S26 · SM-S942NK)과 요금제 구간을 넣으면 정책별 수수료와 무선 Point 가 바로 나옵니다.') +
      '</div></section>';
  }
  if (!st.segment) {
    return '<section class="card pb-result"><div class="data-body">' +
      emptyState('💡', '요금제 구간을 골라 주세요', '요금제를 고르면 구간이 자동으로 잡힙니다. 37K 미만 요금제는 기본지급 대상 외 30K 로 계산합니다.') +
      '</div></section>';
  }
  const ctx = {
    month: st.month, segment: st.segment, join: st.join, model: st.model, device: st.device,
    capacity: st.capacity, support: st.support, bundle: st.bundle, usedSim: st.usedSim,
    longTerm: st.longTerm, within180: st.within180, contract: st.contract,
    deviceKind: st.deviceKind, date: todayISO()
  };
  const res = decPolicyItems(ctx);
  const pts = decWirelessPoints(ctx);
  const master = modelMasterEntry(st.model || st.device);
  const label = deviceLabel(st.petname || (master && master.petname) || '', st.model) || st.device;
  const lines = res.items.map(function (it) {
    return '<li class="pb-line"><div class="pb-line-main"><strong>' + esc(it.code) + '</strong><span>' + esc(it.name) + '</span>' +
        (it.note ? '<em>' + esc(it.note) + '</em>' : '') + '</div>' +
      '<b>' + Number(it.amount).toLocaleString('ko-KR') + '원</b></li>';
  }).join('');
  const blocked = res.blocked.length
    ? '<details class="pb-blocked"><summary>적용되지 않은 정책 ' + res.blocked.length + '개 · 사유 보기</summary><ul>' +
      res.blocked.map(function (b) {
        return '<li><strong>' + esc(b.code) + '</strong> <span>' + esc(b.name) + '</span><em>' + esc(b.why) + '</em></li>';
      }).join('') + '</ul></details>'
    : '';
  const condText = [
    segmentLabel(st.segment) === '—' ? pbSegmentLabel(st.segment) : segmentLabel(st.segment),
    st.join,
    st.support,
    st.capacity ? st.capacity : '',
    st.bundle ? '결합' : '',
    st.usedSim ? '중고/SIM 단독' : '',
    st.longTerm ? '장기기변(730일 초과)' : '',
    st.within180 ? '180일 이내 기변' : '',
    st.contract === 12 ? '12개월 약정' : '',
    st.deviceKind === '2nd' ? '2nd Device' : ''
  ].filter(Boolean).join(' · ');

  return '<section class="card pb-result">' +
    '<div class="card-head"><h3>' + esc(label) + '</h3><span class="sub">' + esc(monthLabel(st.month)) + ' 정책표 · ' + esc(condText) + '</span></div>' +
    '<div class="data-body">' +
      '<div class="pb-total">' +
        '<div><span>총 수수료 (리베이트 합계)</span><b class="' + (res.total < 0 ? 'neg' : '') + '">' + Number(res.total).toLocaleString('ko-KR') + '원</b>' +
          '<em>정책 ' + res.items.length + '개' + (master && Number(master.listPrice) ? ' · 출고가 ' + Number(master.listPrice).toLocaleString('ko-KR') + '원' : '') + '</em></div>' +
        '<div class="pb-points"><span>무선 Point (MRA-00-01)</span><b>' + pts.total + 'P</b><em>' + esc((pts.detail || []).join(' · ')) + '</em></div>' +
      '</div>' +
      (res.items.length ? '<ul class="pb-lines">' + lines + '</ul>' : '<p class="muted-text">이 조건으로 받을 수 있는 정책이 없습니다. 아래 사유를 확인해 주세요.</p>') +
      blocked +
    '</div>' +
  '</section>';
}

/* ------------------------------ 참고 자료 ------------------------------ */
function pbReferenceHtml() {
  const wired = decWiredPointRows();
  const wiredRows = wired.map(function (r) {
    const v = function (x) { return x == null ? '—' : Number(x) + 'P'; };
    return '<tr><td>' + esc(r.sub) + '</td><td>' + esc(r.detail) + '</td>' +
      '<td class="num">' + v(r['신규']) + '</td><td class="num">' + v(r['추가']) + '</td><td class="num">' + v(r['약정갱신']) + '</td></tr>';
  }).join('');
  return '<details class="card pb-ref"><summary>유선 Point · 정책 운영 테이블 (2026-12 참고)</summary>' +
      '<div class="data-body">' +
        '<p class="section-label">MRA-00-01 유선 Point</p>' +
        '<div class="table-wrap"><table class="table mini-price"><thead><tr><th>구분</th><th>상품</th><th class="num">신규</th><th class="num">추가</th><th class="num">약정갱신</th></tr></thead><tbody>' + wiredRows + '</tbody></table></div>' +
        '<p class="muted-text">인터넷·TV 회선 120일 이상 유지 · TV 디즈니+모던G 제외 · 윈스톱은 +1.0P</p>' +
        '<p class="section-label" style="margin-top:14px">정책 운영 테이블 (천원, VAT 포함)</p>' +
        pbOperationTableHtml() +
      '</div>' +
    '</details>';
}
function pbOperationTableHtml() {
  const ot = decOperationTable();
  const cols = ot.columns || [];
  const rows = ot.rows || {};
  if (!cols.length) return '<p class="muted-text">자료가 없습니다.</p>';
  const head = '<tr><th>Grade(Point)</th>' + cols.map(function (c) { return '<th class="num">' + c + '↑</th>'; }).join('') + '</tr>';
  const body = Object.keys(rows).map(function (g) {
    const vals = rows[g] || [];
    return '<tr><td>' + esc(g) + '↑</td>' + cols.map(function (_, i) {
      const v = Number(vals[i]);
      return '<td class="num">' + (isFinite(v) ? Number(v).toLocaleString('ko-KR') : '—') + '</td>';
    }).join('') + '</tr>';
  }).join('');
  return '<div class="table-wrap pb-op-table"><table class="table mini-price"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>';
}

/* ------------------------------- 동작 ------------------------------- */
function pbApplyState(el) {
  const st = pbState();
  const key = el.getAttribute('data-pb');
  if (!key) return;
  if (key === 'device') {
    st.device = String(el.value || '');
    const parsed = parseDeviceLabel(st.device);
    const res = typeof resolveDeviceText === 'function' ? resolveDeviceText(st.device) : null;
    if (res && !res.ambiguous && res.device) {
      st.model = String(res.device.model || parsed.model || '');
      st.petname = String(res.device.petname || parsed.petname || '');
    } else {
      st.model = parsed.model || '';
      st.petname = parsed.petname || '';
    }
    const mm = (DEC_POLICY_DATA.models || {})[st.model];
    if (mm && Array.isArray(mm.capacities) && mm.capacities.length) {
      if (!mm.capacities.some(function (c) { return String(c).toUpperCase() === st.capacity; })) {
        st.capacity = String(mm.capacities[0]).toUpperCase();
      }
    } else {
      st.capacity = '';
    }
    return;
  }
  if (key === 'plan') {
    st.plan = String(el.value || '');
    const plan = ktPlanByName(st.plan);
    if (plan) st.segment = plan.segment;
    else if (st.plan) st.segment = planSegment(st.plan) || st.segment;
    return;
  }
  if (key === 'segment') { st.segment = String(el.value || ''); return; }
  if (key === 'capacity') { st.capacity = String(el.value || '').toUpperCase(); return; }
  if (key === 'month') { st.month = /^\d{4}-\d{2}$/.test(String(el.value)) ? el.value : st.month; return; }
  if (key === 'join') { st.join = PB_JOINS.indexOf(el.value) !== -1 ? el.value : '010'; return; }
  if (key === 'support') { st.support = PB_SUPPORTS.indexOf(el.value) !== -1 ? el.value : '공시지원금'; return; }
  if (key === 'bundle') { st.bundle = !!el.checked; return; }
  if (key === 'usedSim') { st.usedSim = !!el.checked; return; }
  if (key === 'longTerm') { st.longTerm = !!el.checked; return; }
  if (key === 'within180') { st.within180 = !!el.checked; return; }
  if (key === 'contract12') { st.contract = el.checked ? 12 : 24; return; }
  if (key === 'deviceKind') { st.deviceKind = el.checked ? '2nd' : '단말'; return; }
}

/* 기기를 바꾸면 용량 칸의 선택지를 그 기기에 맞춰 바꿉니다. (256G/512G) */
function pbSyncCapacitySelect() {
  const st = pbState();
  const sel = document.querySelector ? document.querySelector('[data-pb="capacity"]') : null;
  const mm = (DEC_POLICY_DATA.models || {})[st.model];
  const caps = mm && Array.isArray(mm.capacities) ? mm.capacities.map(function (c) { return String(c).toUpperCase(); }) : [];
  if (caps.length) {
    if (caps.indexOf(st.capacity) === -1) st.capacity = caps[0];
  } else {
    st.capacity = '';
  }
  if (!sel) return;
  const want = caps.length ? caps : [''];
  const html = ['<option value="">해당 없음</option>'].concat(caps.map(function (c) {
    return '<option value="' + esc(c) + '">' + esc(c) + '</option>';
  })).join('');
  sel.innerHTML = html;
  sel.disabled = !caps.length;
  sel.value = caps.length ? st.capacity : '';
  if (want.length && caps.length) sel.value = st.capacity;
}

function pbRefresh() {
  pbSyncCapacitySelect();
  /* 요금제를 고르면 구간 칸도 같이 맞춥니다. (화면과 계산이 어긋나지 않게) */
  const st0 = pbState();
  const segSel = document.querySelector ? document.querySelector('[data-pb="segment"]') : null;
  if (segSel && segSel.value !== (st0.segment || '')) segSel.value = st0.segment || '';
  const planSel = document.querySelector ? document.querySelector('[data-pb="plan"]') : null;
  if (planSel && st0.plan && planSel.value !== st0.plan) planSel.value = st0.plan;
  const host = document.getElementById('pb-result');
  if (host) host.innerHTML = pbResultHtml();
  const st = pbState();
  const note = document.getElementById('pb-device-note');
  if (note) {
    const master = st.model ? modelMasterEntry(st.model) : null;
    note.textContent = master && master.petname
      ? deviceLabel(master.petname, master.model) + (Number(master.listPrice) ? ' · 출고가 ' + Number(master.listPrice).toLocaleString('ko-KR') + '원' : ' · 출고가 미확인')
      : '';
  }
}

LIVES['pb'] = function (el) {
  const key = el.getAttribute('data-pb');
  pbApplyState(el);
  const chip = el.closest ? el.closest('.check-chip') : null;
  if (chip) {
    const name = el.name || '';
    if (/^pbJoin$/.test(name) || /^pbSupport$/.test(name)) {
      const row = chip.parentNode;
      if (row && row.querySelectorAll) {
        Array.prototype.forEach.call(row.querySelectorAll('.check-chip'), function (c) { c.classList.remove('on'); });
      }
      chip.classList.add('on');
    } else {
      chip.classList.toggle('on', !!el.checked);
    }
  }
  if (key === 'join' || key === 'support') {
    // 선택약정 + 기변이면 장기기변(730일 초과)인지 한 번 물어봅니다.
    const st = pbState();
    if (st.support === '선택약정' && st.join === '기변' && !st.asked) {
      st.asked = true;
      pbAskLongTerm();
    }
  }
  if (key === 'longTerm') pbState().asked = true;
  pbRefresh();
};

function pbAskLongTerm() {
  const st = pbState();
  askPop({
    title: '장기기변(730일 초과) 고객인가요?',
    body: '<p>선택약정(요금할인) <b>기변</b>입니다. 직전 개통일 포함 <b>730일(24개월)을 넘긴 고객</b>이면 ' +
      '<b>MRA-05</b> 수수료(90K 이상 · 고가 기종 100,000원, 그 외 50,000원)가 더해집니다.</p>',
    yesLabel: '예 · 730일 초과',
    noLabel: '아니오 · 해당 없음',
    onYes: function () {
      st.longTerm = true;
      st.asked = true;
      const cb = document.querySelector('input[data-pb="longTerm"]');
      if (cb) { cb.checked = true; const chip = cb.closest('.check-chip'); if (chip) chip.classList.add('on'); }
      pbRefresh();
    },
    onNo: function () {
      st.longTerm = false;
      st.asked = true;
      const cb = document.querySelector('input[data-pb="longTerm"]');
      if (cb) { cb.checked = false; const chip = cb.closest('.check-chip'); if (chip) chip.classList.remove('on'); }
      pbRefresh();
    }
  });
}

ACTIONS['pb-ask-longterm'] = function () {
  pbState().asked = true;
  pbAskLongTerm();
};
ACTIONS['pb-reset'] = function () {
  App.pb = null;
  renderRoute();
};

function afterPricebook() {
  pbRefresh();
}
