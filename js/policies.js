'use strict';
/* ==========================================================================
   정책 · 단가 관리 (#/policies)
   · 요금제 7구간 × 가입유형(010/MNP/기변) 단가표
   · 정책 코드·조건 관리 (적용기간, 약정, 지원금유형, 지급기준, 확인조건)
   · 정책지 단가표 인라인 편집 (행 추가·5행 추가·일괄 입력·TSV 붙여넣기)
   · 월별 버전 이력 · 단가 변동 비교
   ========================================================================== */

VIEWS.policies = { render: renderPolicies, after: afterPolicies };

/* ------------------------------- 상태 정리 ------------------------------- */
function polMonth(params) {
  const want = (params && params.month) || App.polMonth;
  if (want && /^\d{4}-\d{2}$/.test(String(want))) return String(want);
  return monthKey(todayISO());
}
/* 선택한 달 바로 앞에서 단가가 있는 가장 가까운 달 */
function prevMonthWithData(month) {
  const list = (DB.unitPrices || []).map(function (r) { return r.month; })
    .filter(function (m) { return m && m < month; })
    .sort().reverse();
  return list[0] || '';
}
function polCode(params) {
  const list = policiesOf();
  if (!list.length) return '';
  const want = (params && params.code) || App.polCode;
  if (want && list.some(function (p) { return p.code === want; })) return want;
  // 그 달에 단가가 있는 정책을 먼저 보여 줍니다. (12월처럼 일부 정책만 준비된 달)
  const month = (params && params.month) || App.polMonth || monthKey(todayISO());
  if (/^\d{4}-\d{2}$/.test(String(month || ''))) {
    const ready = list.find(function (p) {
      return (DB.unitPrices || []).some(function (r) { return r.month === month && r.code === p.code; });
    });
    if (ready) return ready.code;
  }
  return list[0].code;
}
function polSegment(params) {
  const want = (params && params.segment) || App.polSegment;
  return SEGMENT_KEYS.indexOf(want) === -1 ? SEGMENT_KEYS[2] : want;
}
function demoPolicyCount() {
  return (DB.policies || []).filter(function (p) { return p.demo === true; }).length;
}

/* -------------------------------- 화면 렌더 -------------------------------- */
function renderPolicies(params) {
  const month = polMonth(params);
  const code = polCode(params);
  const segment = polSegment(params);
  App.polMonth = month;
  App.polCode = code;
  App.polSegment = segment;
  if (typeof params.q === 'string') App.polQuery = params.q;

  const months = policyMonths(month);
  const policies = policiesOf();
  const demoN = demoPolicyCount();

  const monthField = '<input type="month" class="month-select" id="pol-month" value="' + esc(month) + '" data-change="pol-month" aria-label="적용 월">';

  const policyChips = policies.length
    ? policies.map(function (p) {
        return '<button class="chip' + (p.code === code ? ' active' : '') + '" data-action="pol-pick" data-code="' + esc(p.code) + '">' +
          esc(p.code) + '<span class="cnt">' + (p.name || '') + '</span></button>';
      }).join('')
    : '<span class="muted-text">등록된 정책이 없습니다. [+ 정책 추가]로 먼저 정책을 만들어 주세요.</span>';

  const segmentChips = SEGMENT_KEYS.map(function (k) {
    const n = code ? unitRowsOf(month, code, k).length : 0;
    return '<button class="chip' + (k === segment ? ' active' : '') + '" data-action="pol-seg" data-segment="' + k + '">' +
      segmentLabel(k) + '<span class="cnt">' + n + '</span></button>';
  }).join('');

  return '' +
    '<section class="page-head">' +
      '<div><h2>정책 · 단가 관리</h2><p class="page-sub">요금제 7구간 × 010/MNP/기변 단가표와 정책 조건을 관리합니다. 여기 단가는 개통 등록의 [금액·정책] 탭에 그대로 연결됩니다.</p></div>' +
      '<div class="head-actions">' +
        monthField +
        '<button class="btn small" data-action="pol-this-month">이번 달</button>' +
        '<button class="btn small" data-action="pol-copy-month">이전 달 단가 복사</button>' +
        '<button class="btn small" data-action="pol-diff">단가 변동 비교</button>' +
        '<button class="btn primary small" data-action="pol-add">+ 정책 추가</button>' +
      '</div>' +
    '</section>' +

    (demoN
      ? '<div class="inline-warning" style="margin-bottom:14px">🧪 <b>기본 정책·단가가 들어 있습니다.</b> ' + demoN +
        '개 정책(MRA-01 소매 기본 등)과 2026-11·2026-12 단가표를 기본으로 넣어 두었습니다. 실제 단가표로 고쳐 쓰시고, ' +
        (isAdmin()
          ? '필요 없으면 [기본 정책·단가 비우기]를 누르세요. ' +
            '<button class="btn ghost small" data-action="pol-clear-demo" style="margin-left:8px">기본 정책·단가 비우기</button>'
          : '필요 없는 기본 정책·단가는 관리자만 비울 수 있습니다.') +
        '</div>'
      : '') +

    '<div class="stat-grid stat-grid-4">' +
      '<div class="stat-card"><div><span class="stat-label">정책</span><strong class="stat-value">' + policies.length + '<span>개</span></strong></div></div>' +
      '<div class="stat-card"><div><span class="stat-label">' + monthLabel(month) + ' 단가 데이터</span><strong class="stat-value">' + unitCountForMonth(month) + '<span>행</span></strong></div></div>' +
      '<div class="stat-card"><div><span class="stat-label">정책 구간 커버리지</span><strong class="stat-value">' + policyCountForMonth(month) + '<span>개 정책</span></strong></div></div>' +
      '<div class="stat-card"><div><span class="stat-label">세율 (개통 정산)</span><strong class="stat-value">' + taxRatePct() + '<span>%</span></strong></div></div>' +
    '</div>' +

    '<section class="card" style="margin-bottom:16px">' +
      '<div class="card-head"><h3>정책 코드 · 조건 관리</h3><span class="sub">정책 1건 = 1레코드</span>' +
        '<div class="right"><span class="badge muted">적용 채널 · 소매 기준</span></div></div>' +
      '<div class="table-wrap">' + policyTableHtml() + '</div>' +
    '</section>' +

    '<section class="card" style="margin-bottom:16px">' +
      '<div class="card-head"><h3>정책지 단가표 · 인라인 입력</h3><span class="sub">' + policySubLabel(code) + '</span>' +
        '<div class="right"><span class="badge info">' + monthLabel(month) + '</span></div></div>' +
      '<div class="data-body" style="padding:14px 16px 0">' +
        '<p class="muted-text" style="margin-bottom:10px">정책 코드와 요금제 구간을 고르면 그 구간의 기종별 단가가 아래에 나옵니다. 칸을 고치면 바로 저장됩니다. <b>Tab/Enter</b>로 옆 칸 · 아래 칸으로 이동하고, 엑셀에서 여러 줄을 복사해 [여러 줄 붙여넣기]로 한 번에 넣을 수도 있습니다.</p>' +
        '<div class="filter-chips" style="margin-bottom:8px">' + policyChips + '</div>' +
        '<div class="filter-chips" style="margin-bottom:12px">' + segmentChips + '</div>' +
      '</div>' +
      '<div class="unit-tools">' +
        '<div class="unit-tools-left">' +
          '<input class="search-input" id="pol-search" type="search" placeholder="이 구간에서 모델·펫네임 검색" value="' + esc(App.polQuery || '') + '" aria-label="단가 검색">' +
          '<button class="btn small" data-action="pol-add-row" data-count="1"' + (code ? '' : ' disabled') + '>+ 행 추가</button>' +
          '<button class="btn small" data-action="pol-add-row" data-count="5"' + (code ? '' : ' disabled') + '>+ 5행 추가</button>' +
        '</div>' +
        '<div class="unit-tools-right">' +
          '<button class="btn ghost small" data-action="pol-tsv"' + (code ? '' : ' disabled') + '>여러 줄 붙여넣기</button>' +
        '</div>' +
      '</div>' +
      '<div class="bulk-bar">' +
        '<strong>한 줄 일괄 입력</strong>' +
        '<label>010 <input id="bulk-010" class="in-cell" inputmode="numeric" placeholder="빈칸이면 그대로"></label>' +
        '<label>MNP <input id="bulk-mnp" class="in-cell" inputmode="numeric" placeholder="빈칸이면 그대로"></label>' +
        '<label>기변 <input id="bulk-change" class="in-cell" inputmode="numeric" placeholder="빈칸이면 그대로"></label>' +
        '<button class="btn small" data-action="pol-bulk" data-mode="empty">빈칸만 채우기</button>' +
        '<button class="btn small" data-action="pol-bulk" data-mode="overwrite">전체 덮어쓰기</button>' +
      '</div>' +
      '<div class="table-wrap" id="unit-table-host">' + unitTableHtml() + '</div>' +
      '<div class="unit-foot">' +
        '<span class="muted-text" id="unit-foot-note">' + unitFootNote() + '</span>' +
        '<button class="btn primary small" data-action="pol-save">이 구간 단가 저장</button>' +
      '</div>' +
    '</section>' +

    '<section class="card">' +
      '<div class="card-head"><h3>월별 버전 이력</h3><span class="sub">월이 바뀌면 단가표를 새 버전으로 남깁니다</span></div>' +
      '<div class="table-wrap">' + monthHistoryHtml() + '</div>' +
    '</section>';
}

function policySubLabel(code) {
  const p = policyByCode(code);
  if (!p) return '정책을 먼저 추가해 주세요';
  return p.code + ' · ' + p.name;
}

function policyTableHtml() {
  const list = policiesOf();
  if (!list.length) {
    return '<div style="padding:0">' + emptyState('🧾', '등록된 정책이 없습니다', '정책 코드와 조건을 먼저 등록하면 단가표를 입력할 수 있습니다.',
      '<button class="btn primary small" data-action="pol-add">+ 정책 추가</button>') + '</div>';
  }
  const rows = list.map(function (p, i) {
    const active = policyActive(p);
    const period = fmtDate(p.startDate) + ' ~ ' + (p.endDate ? fmtDate(p.endDate) : '미정');
    return '<tr' + (active ? '' : ' class="row-done"') + '>' +
      '<td class="cell-main" data-label="정책 코드"><strong>' + esc(p.code) + '</strong></td>' +
      '<td data-label="정책명">' + esc(p.name || '—') + '</td>' +
      '<td data-label="적용 기간" class="nowrap">' + period + '</td>' +
      '<td data-label="가입유형" class="nowrap">' + esc((p.joinTypes || []).join(' · ') || '전체') + '</td>' +
      '<td data-label="채널·약정·지원금" class="nowrap muted-text">' + esc(p.channel || '소매') + ' · ' +
        esc(p.contract || '12/24') + '개월 · ' + esc((p.supportTypes || []).join('/') || '—') + '</td>' +
      '<td data-label="상태">' + (active ? '<span class="badge ok">사용</span>' : '<span class="badge muted">종료</span>') + '</td>' +
      '<td class="row-actions-cell" data-label=""><div class="row-actions">' +
        '<button class="icon-mini" data-action="pol-move" data-id="' + esc(p.id) + '" data-delta="-1" title="위로"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
        '<button class="icon-mini" data-action="pol-move" data-id="' + esc(p.id) + '" data-delta="1" title="아래로"' + (i === list.length - 1 ? ' disabled' : '') + '>↓</button>' +
        '<button class="btn ghost small" data-action="pol-edit" data-id="' + esc(p.id) + '">수정</button>' +
        (isAdmin() ? '<button class="btn ghost small" data-action="pol-del" data-id="' + esc(p.id) + '">삭제</button>' : '') +
      '</div></td>' +
    '</tr>';
  }).join('');
  return '<table class="table table-stack"><thead><tr>' +
    ['정책 코드', '정책명', '적용 기간', '가입유형', '채널·약정·지원금', '상태', ''].map(function (h, i) {
      return '<th' + (i === 6 ? ' style="text-align:right"' : '') + '>' + h + '</th>';
    }).join('') + '</tr></thead><tbody>' + rows + '</tbody></table>';
}

/* ------------------------------- 단가표 표 ------------------------------- */
function unitTableHtml() {
  const code = App.polCode;
  const segment = App.polSegment;
  const month = App.polMonth || polMonth({});
  const q = String(App.polQuery || '').trim().toUpperCase();
  if (!code) {
    return emptyState('🗂️', '정책을 먼저 골라 주세요', '위 [정책 코드 · 조건 관리]에서 정책을 추가하면 구간별 단가표를 입력할 수 있습니다.');
  }
  let rows = unitRowsOf(month, code, segment);
  if (q) {
    rows = rows.filter(function (r) {
      return String(r.model || '').toUpperCase().indexOf(q) !== -1 ||
        String(r.petname || '').toUpperCase().indexOf(q) !== -1;
    });
  }
  if (!rows.length) {
    const decOnly = typeof DEC_POLICY_DATA !== 'undefined' && (DEC_POLICY_DATA.policies || {})[code] &&
      !(DB.unitPrices || []).some(function (r) { return r.month === month && r.code === code; });
    if (decOnly) {
      return '<div style="padding:0">' + emptyState('🧾', code + ' 는 기기와 상관없는 정책입니다',
        '이 정책은 기기별 단가 행 대신 요금제 구간·가입유형으로 금액이 정해집니다. [단가표] 메뉴에서 조건을 넣어 확인하세요.',
        '<a class="btn primary small" href="#/pricebook">단가표에서 확인</a>') + '</div>';
    }
    return '<div style="padding:0">' + emptyState('📋', segmentLabel(segment) + ' 단가가 없습니다',
      '이 구간에 기종별 단가를 추가해 주세요. 엑셀에서 복사한 여러 줄을 붙여넣을 수도 있습니다.',
      '<button class="btn primary small" data-action="pol-add-row" data-count="5">+ 5행 추가</button>') + '</div>';
  }
  const body = rows.map(function (r) {
    const memo = String(r.memo || '');
    const hint = unitMatchHintHtml(r);
    return '<tr' + (r.disabled ? ' class="row-done"' : (memo ? ' class="row-warn"' : '')) + '>' +
      '<td data-label="모델명"><input class="in-cell" data-change="pol-unit" data-id="' + esc(r.id) + '" data-field="model" value="' + esc(r.model || '') + '" placeholder="예) SM-S942N" aria-label="모델명">' +
        (r.capacity ? '<div class="unit-cap">용량 ' + esc(r.capacity) + '</div>' : '') +
        (hint ? '<div class="unit-match-hint">' + hint + '</div>' : '') + '</td>' +
      '<td data-label="펫네임"><input class="in-cell" data-change="pol-unit" data-id="' + esc(r.id) + '" data-field="petname" value="' + esc(r.petname || '') + '" placeholder="예) 갤럭시 S26" aria-label="펫네임"></td>' +
      '<td data-label="010"><input class="in-cell num" data-change="pol-unit" data-id="' + esc(r.id) + '" data-field="p010" value="' + esc(r.p010 === 0 || r.p010 ? r.p010 : '') + '" inputmode="numeric" aria-label="010 단가"></td>' +
      '<td data-label="MNP"><input class="in-cell num" data-change="pol-unit" data-id="' + esc(r.id) + '" data-field="mnp" value="' + esc(r.mnp === 0 || r.mnp ? r.mnp : '') + '" inputmode="numeric" aria-label="MNP 단가"></td>' +
      '<td data-label="기변"><input class="in-cell num" data-change="pol-unit" data-id="' + esc(r.id) + '" data-field="change" value="' + esc(r.change === 0 || r.change ? r.change : '') + '" inputmode="numeric" aria-label="기변 단가"></td>' +
      '<td data-label="비고"><input class="in-cell note-cell" data-change="pol-unit" data-id="' + esc(r.id) + '" data-field="memo" value="' + esc(memo) + '" placeholder="비고" aria-label="비고"></td>' +
      '<td data-label="미운영" class="center-cell"><input type="checkbox" data-change="pol-unit" data-id="' + esc(r.id) + '" data-field="disabled"' + (r.disabled ? ' checked' : '') + ' aria-label="미운영"></td>' +
      '<td class="row-actions-cell" data-label=""><div class="row-actions">' +
        '<button class="icon-mini" data-action="pol-row-move" data-id="' + esc(r.id) + '" data-delta="-1" title="위로">↑</button>' +
        '<button class="icon-mini" data-action="pol-row-move" data-id="' + esc(r.id) + '" data-delta="1" title="아래로">↓</button>' +
        (isAdmin() ? '<button class="icon-mini" data-action="pol-row-del" data-id="' + esc(r.id) + '" title="삭제">' + iconTrash() + '</button>' : '') +
      '</div></td>' +
    '</tr>';
  }).join('');

  return '<table class="table table-stack unit-table"><thead><tr>' +
    '<th style="min-width:150px">모델명</th><th style="min-width:150px">펫네임</th><th class="num">010</th><th class="num">MNP</th><th class="num">기변</th>' +
    '<th style="min-width:170px">비고</th>' +
    '<th style="text-align:center">미운영</th><th></th></tr></thead><tbody>' + body + '</tbody></table>';
}

function unitFootNote() {
  const code = App.polCode;
  const segment = App.polSegment;
  const month = App.polMonth || polMonth({});
  const n = code ? unitRowsOf(month, code, segment).length : 0;
  return '이 구간 ' + n + '행 · ' + monthLabel(month) + ' ' + segmentLabel(segment) +
    ' · 금액은 숫자만 입력하세요 (예: 240000). 이미 저장된 개통 건의 금액은 바뀌지 않습니다.';
}

function refreshUnitTable() {
  const host = document.getElementById('unit-table-host');
  if (host) host.innerHTML = unitTableHtml();
  const note = document.getElementById('unit-foot-note');
  if (note) note.textContent = unitFootNote();
}

/* -------------------- 펫네임 ↔ 모델명 자동 채움 (v20) -------------------- */
/* 확정되지 않은(여러 기기가 맞는) 행에 보여 줄 안내 — 비고 칸이 아니라 모델명 칸 아래에 붙입니다. */
function unitMatchHintHtml(row) {
  const h = row && App.polMatchHints ? App.polMatchHints[row.id] : null;
  if (!h || !Array.isArray(h.options) || !h.options.length) return '';
  return '<span class="unit-match-msg">여러 기기가 맞습니다 — 골라 주세요</span>' +
    h.options.map(function (o, i) {
      return '<button type="button" class="btn ghost small" data-action="pol-pick-device" data-id="' + esc(row.id) + '" data-index="' + i + '">' +
        esc(deviceLabel(o.petname, o.model)) + '</button>';
    }).join('');
}

/*
 * 인라인 칸에 친 글자로 기기가 확정되면 반대쪽 칸을 그 기기에 맞춰 줍니다.
 *   · 확정되면 채우고, 애매하면 덮어쓰지 않고 안내만, 못 찾으면 조용히 둡니다.
 *   · 친 칸의 글자는 그대로 두고, 반대쪽 칸만 맞춥니다.
 *   · 칸을 잘못 골라 친 경우(펫네임을 모델명 칸에, 모델명을 펫네임 칸에)에는
 *     그 글자가 있어야 할 칸으로 옮기고 나머지 칸도 채웁니다.
 */
function autoFillUnitRow(row, field) {
  const typed = String(row[field] || '').trim();
  if (!App.polMatchHints) App.polMatchHints = {};
  if (!typed) { delete App.polMatchHints[row.id]; return false; }
  const res = resolveDeviceText(typed, DB, row.id);
  if (!res) { delete App.polMatchHints[row.id]; return false; }
  if (res.ambiguous) {
    App.polMatchHints[row.id] = { field: field, text: typed, options: res.options };
    return false;
  }
  delete App.polMatchHints[row.id];
  const parsed = parseDeviceLabel(typed);
  const typedModel = String(parsed.model || '').trim();
  const typedPetname = String(parsed.petname || '').trim();
  const isCode = !!(typedModel && !typedPetname);
  const isName = !!(typedPetname && !typedModel);
  const code = deviceModelSpelling(res.device, row.month, DB, row.id);
  const name = String(res.petname || '').trim();
  let nextModel = String(row.model || '').trim();
  let nextPetname = String(row.petname || '').trim();
  if (typedModel && typedPetname) {
    // '갤럭시 S26 (SM-S942NK)' 처럼 둘 다 적힌 경우
    nextModel = typedModel;
    nextPetname = typedPetname;
  } else if (isCode) {
    nextModel = typed;
    if (name) nextPetname = name;
  } else if (isName) {
    // 펫네임 칸에 친 이름은 그대로 두고, 모델명을 그 기기에 맞춥니다.
    nextPetname = field === 'petname' ? typed : (name || typed);
    if (code) nextModel = code;
  } else if (field === 'model') {
    if (name) nextPetname = name;
  } else if (code) {
    nextModel = code;
  }
  let changed = false;
  if (nextModel !== String(row.model || '').trim()) { row.model = nextModel; changed = true; }
  if (nextPetname !== String(row.petname || '').trim()) { row.petname = nextPetname; changed = true; }
  if (!changed) return false;
  row.demo = false;
  row.updatedAt = new Date().toISOString();
  return true;
}

/* 표를 다시 그리지 않고 그 행만 고쳐 씁니다. (Tab/Enter 로 계속 입력하던 자리를 잃지 않게) */
function paintUnitRowMatch(row, el) {
  if (!row || !el || typeof el.closest !== 'function') return;
  let tr = null;
  try { tr = el.closest('tr'); } catch (e) { tr = null; }
  if (!tr || typeof tr.querySelector !== 'function') return;
  ['model', 'petname'].forEach(function (f) {
    const inp = tr.querySelector('input[data-field="' + f + '"]');
    if (inp && inp !== el) inp.value = String(row[f] == null ? '' : row[f]);
  });
  let box = tr.querySelector('.unit-match-hint');
  const html = unitMatchHintHtml(row);
  if (!html) {
    if (box && box.parentNode) box.parentNode.removeChild(box);
    return;
  }
  if (!box) {
    const cell = tr.querySelector('td[data-label="모델명"]');
    if (!cell) return;
    box = document.createElement('div');
    box.className = 'unit-match-hint';
    cell.appendChild(box);
  }
  box.innerHTML = html;
}

/* ------------------------------ 월별 이력 표 ------------------------------ */
function monthHistoryHtml() {
  const months = policyMonths(App.polMonth);
  const rows = months.map(function (m) {
    const has = unitCountForMonth(m) > 0;
    return '<tr' + (m === App.polMonth ? ' class="row-warn"' : '') + '>' +
      '<td class="cell-main" data-label="적용 월"><strong>' + monthLabel(m) + '</strong>' + (m === monthKey(todayISO()) ? ' <span class="badge info">이번 달</span>' : '') + '</td>' +
      '<td data-label="상태">' + (has ? '<span class="badge ok">게시됨</span>' : '<span class="badge muted">비어 있음</span>') + '</td>' +
      '<td data-label="정책 수">' + policyCountForMonth(m) + '개</td>' +
      '<td data-label="단가 행">' + unitCountForMonth(m) + '행</td>' +
      '<td data-label="원본">웹 입력</td>' +
    '</tr>';
  }).join('');
  return '<table class="table table-stack"><thead><tr><th>적용 월</th><th>상태</th><th>정책 수</th><th>단가 행</th><th>원본</th></tr></thead><tbody>' + rows + '</tbody></table>';
}

/* ---------------------------------- 액션 ---------------------------------- */
ACTIONS['pol-pick'] = function (el) {
  App.polCode = el.dataset.code;
  App.polQuery = '';
  navigate('policies', { month: App.polMonth, code: App.polCode, segment: App.polSegment });
};
ACTIONS['pol-seg'] = function (el) {
  App.polSegment = el.dataset.segment;
  App.polQuery = '';
  navigate('policies', { month: App.polMonth, code: App.polCode, segment: App.polSegment });
};
CHANGES['pol-month'] = function (el) {
  const v = String(el.value || '');
  if (!/^\d{4}-\d{2}$/.test(v)) { toast('적용 월을 다시 골라 주세요.', 'error'); return; }
  App.polMonth = v;
  App.polQuery = '';
  navigate('policies', { month: v, code: App.polCode, segment: App.polSegment });
};
ACTIONS['pol-this-month'] = function () {
  App.polMonth = monthKey(todayISO());
  navigate('policies', { month: App.polMonth, code: App.polCode, segment: App.polSegment });
};

function afterPolicies() {
  const search = document.getElementById('pol-search');
  if (search) {
    search.oninput = function () {
      App.polQuery = search.value;
      refreshUnitTable();
    };
  }
}

/* ------------------------------- 정책 등록 폼 ------------------------------- */
function checkboxGroup(label, name, values, selected) {
  return '<div class="field"><span>' + esc(label) + '</span><div class="check-row">' +
    values.map(function (v) {
      const on = (selected || []).indexOf(v) !== -1;
      return '<label class="check-chip' + (on ? ' on' : '') + '"><input type="checkbox" name="' + esc(name) + '" value="' + esc(v) + '"' + (on ? ' checked' : '') + '>' + esc(v) + '</label>';
    }).join('') + '</div></div>';
}

function openPolicyForm(id) {
  const rec = id ? (DB.policies || []).find(function (p) { return p.id === id; }) : null;
  const p = rec || {
    code: '', name: '', channel: '소매', contract: '12/24', supportTypes: ['단말할인', '요금할인'],
    joinTypes: ['010', 'MNP', '기변'], startDate: todayISO(), endDate: '', planLimit: '',
    confirmCondition: '', guide: '', extraSupportTiers: []
  };
  const tiers = (p.extraSupportTiers || []).map(function (t, i) {
    return tierRowHtml(i, t);
  }).join('');

  const body = '' +
    '<div class="modal-head"><div style="flex:1"><h3>' + (rec ? '정책 수정' : '정책 추가') + '</h3>' +
      '<p>정책 코드와 조건을 정하면 단가표·개통 등록에 바로 쓰입니다.</p></div>' +
      '<button type="button" class="modal-close" data-close aria-label="닫기">✕</button></div>' +
    '<form data-form="pol-save" data-id="' + (rec ? rec.id : '') + '">' +
      '<div class="modal-body">' +
        '<div class="form-grid">' +
          field('정책 코드', 'code', p.code, { required: true, placeholder: '예) MRA-03' }) +
          field('정책명', 'name', p.name, { required: true, placeholder: '예) 소매 활력 정책' }) +
          field('적용 시작일', 'startDate', p.startDate, { type: 'date' }) +
          field('적용 종료일', 'endDate', p.endDate, { type: 'date', hint: '비우면 미정(계속 운영)' }) +
          selectField('적용 채널', 'channel', p.channel || '소매', POLICY_CHANNELS) +
          selectField('약정기간', 'contract', p.contract || '12/24', POLICY_CONTRACTS) +
        '</div>' +
        '<div class="form-grid">' +
          checkboxGroup('가입유형', 'joinTypes', JOIN_TYPES, p.joinTypes) +
          checkboxGroup('지원금 유형', 'supportTypes', POLICY_SUPPORTS, p.supportTypes) +
        '</div>' +
        '<div class="form-grid">' +
          field('요금제 한정', 'planLimit', p.planLimit, { placeholder: '예) 초이스 110 (비우면 제한 없음)', hint: '요금제 이름에 이 글자가 들어가야 조회됩니다.' }) +
          field('확인 조건', 'confirmCondition', p.confirmCondition, { placeholder: '예) 제휴카드 발급 확인', hint: '개통 등록 때 확인 체크를 요구합니다.' }) +
        '</div>' +
        textareaField('지급기준 & 유의사항', 'guide', p.guide, { rows: 3, placeholder: '예) 12/24개월 약정 개통 시 지급. 90K 미만 요금제는 지급되지 않습니다.' }) +
        '<div class="field"><span>추가지원금 구간 <span class="muted" style="font-weight:500">(선택)</span></span>' +
          '<div id="tier-rows" class="tier-rows">' + (tiers || '<p class="muted-text" style="font-size:12px">추가지원금에 따라 지급액이 달라지는 정책이면 구간을 추가하세요.</p>') + '</div>' +
          '<div><button type="button" class="btn ghost small" data-action="pol-tier-add">+ 구간 추가</button></div>' +
        '</div>' +
      '</div>' +
      '<div class="modal-foot">' +
        '<button type="button" class="btn ghost" data-close>취소</button>' +
        '<button type="submit" class="btn primary">저장</button>' +
      '</div>' +
    '</form>';
  openModal(body, { wide: true });
}

function tierRowHtml(i, t) {
  t = t || { from: '', to: '', amount: '' };
  return '<div class="tier-row" data-tier="' + i + '">' +
    '<input class="in-cell" name="tierFrom" value="' + esc(t.from == null ? '' : t.from) + '" inputmode="numeric" placeholder="이상">' +
    '<span>~</span>' +
    '<input class="in-cell" name="tierTo" value="' + esc(t.to == null ? '' : t.to) + '" inputmode="numeric" placeholder="미만">' +
    '<span>→</span>' +
    '<input class="in-cell" name="tierAmount" value="' + esc(t.amount == null ? '' : t.amount) + '" inputmode="numeric" placeholder="지급액">' +
    '<button type="button" class="icon-mini" data-action="pol-tier-del" title="삭제">' + iconTrash() + '</button>' +
  '</div>';
}

ACTIONS['pol-add'] = function () { openPolicyForm(null); };
ACTIONS['pol-edit'] = function (el) { openPolicyForm(el.dataset.id); };
ACTIONS['pol-tier-add'] = function () {
  const host = document.getElementById('tier-rows');
  if (!host) return;
  if (host.querySelector('p')) host.innerHTML = '';
  const n = host.querySelectorAll('.tier-row').length;
  host.insertAdjacentHTML('beforeend', tierRowHtml(n, null));
};
ACTIONS['pol-tier-del'] = function (el) {
  const row = el.closest('.tier-row');
  if (row) row.remove();
};

FORMS['pol-save'] = function (form) {
  const fd = new FormData(form);
  const id = form.dataset.id || '';
  const code = String(fd.get('code') || '').trim().toUpperCase();
  const name = String(fd.get('name') || '').trim();
  if (!code) { toast('정책 코드를 입력해 주세요.', 'error'); return; }
  if (!name) { toast('정책명을 입력해 주세요.', 'error'); return; }
  const dup = (DB.policies || []).find(function (p) { return p.code === code && p.id !== id; });
  if (dup) { toast('이미 같은 정책 코드가 있습니다: ' + code, 'error'); return; }

  const joinTypes = fd.getAll('joinTypes').map(String);
  const supportTypes = fd.getAll('supportTypes').map(String);
  const tiers = [];
  const rows = form.querySelectorAll('.tier-row');
  const froms = fd.getAll('tierFrom');
  const tos = fd.getAll('tierTo');
  const amounts = fd.getAll('tierAmount');
  for (let i = 0; i < rows.length; i += 1) {
    const t = { from: amountNum(froms[i]), to: amountNum(tos[i]), amount: amountNum(amounts[i]) };
    if (t.amount) tiers.push(t);
  }

  const payload = {
    code: code,
    name: name,
    startDate: String(fd.get('startDate') || ''),
    endDate: String(fd.get('endDate') || ''),
    channel: String(fd.get('channel') || '소매'),
    contract: String(fd.get('contract') || '12/24'),
    joinTypes: joinTypes.length ? joinTypes : JOIN_TYPES.slice(),
    supportTypes: supportTypes.length ? supportTypes : ['단말할인'],
    planLimit: String(fd.get('planLimit') || '').trim(),
    confirmCondition: String(fd.get('confirmCondition') || '').trim(),
    guide: String(fd.get('guide') || '').trim(),
    extraSupportTiers: tiers,
    ended: false,
    demo: false,
    updatedAt: new Date().toISOString()
  };

  if (id) {
    const p = (DB.policies || []).find(function (x) { return x.id === id; });
    if (!p) return;
    const oldCode = p.code;
    Object.assign(p, payload);
    // 코드가 바뀌면 단가 행도 따라 옮깁니다.
    if (oldCode !== code) {
      DB.unitPrices.forEach(function (r) { if (r.code === oldCode) r.code = code; });
      App.polCode = code;
    }
    App.polCode = code;
  } else {
    payload.id = uid('pol');
    payload.order = (DB.policies || []).length + 1;
    payload.createdAt = new Date().toISOString();
    DB.policies.push(payload);
    App.polCode = code;
    App.polMonth = polMonth({});
    App.polSegment = SEGMENT_KEYS[2];
  }
  persist(true);
  closeModal();
  renderRoute();
  toast(id ? '정책을 수정했습니다.' : '정책을 추가했습니다.', 'ok');
};

ACTIONS['pol-del'] = function (el) {
  if (!adminOnly('정책 삭제')) return;
  const id = el.dataset.id;
  const p = (DB.policies || []).find(function (x) { return x.id === id; });
  if (!p) return;
  const n = (DB.unitPrices || []).filter(function (r) { return r.code === p.code; }).length;
  if (!confirmDo('[' + p.code + ' ' + p.name + '] 정책을 삭제할까요?\n이 정책의 단가 ' + n + '행도 함께 지워집니다.')) return;
  DB.policies = DB.policies.filter(function (x) { return x.id !== id; });
  DB.unitPrices = DB.unitPrices.filter(function (r) { return r.code !== p.code; });
  if (App.polCode === p.code) App.polCode = null;
  persist(true);
  renderRoute();
  toast('정책을 삭제했습니다.', 'ok');
};

ACTIONS['pol-move'] = function (el) {
  const list = policiesOf();
  const id = el.dataset.id;
  const delta = Number(el.dataset.delta) || 0;
  const i = list.findIndex(function (p) { return p.id === id; });
  const j = i + delta;
  if (i < 0 || j < 0 || j >= list.length) return;
  list.forEach(function (p, k) { p.order = k + 1; });
  const a = list[i], b = list[j];
  const t = a.order; a.order = b.order; b.order = t;
  persist(true);
  renderRoute();
};

CHANGES['pol-unit'] = function (el) {
  const row = (DB.unitPrices || []).find(function (r) { return r.id === el.dataset.id; });
  if (!row) return;
  const field = el.dataset.field;
  if (field === 'disabled') row.disabled = el.checked === true;
  else if (field === 'model' || field === 'petname' || field === 'memo') row[field] = String(el.value || '').trim();
  else row[field] = amountNum(el.value);
  row.demo = false;
  row.updatedAt = new Date().toISOString();
  // 모델명·펫네임은 서로 따라 들어오게 합니다. (v20)
  let filled = false;
  if (field === 'model' || field === 'petname') filled = autoFillUnitRow(row, field);
  persist(true);
  if (field === 'model' || field === 'petname') paintUnitRowMatch(row, el);
  const note = document.getElementById('pol-autosave');
  if (note) {
    const d = new Date();
    note.textContent = '저장됨 ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  if (filled) {
    toast((field === 'model' ? '펫네임' : '모델명') + ' 자동 입력 · ' + String(row[field === 'model' ? 'petname' : 'model'] || ''), 'ok');
  }
};

/* 애매한 입력에서 목록 중 하나를 골라 그 기기로 맞춥니다. */
ACTIONS['pol-pick-device'] = function (el) {
  const id = el.dataset.id;
  const idx = Number(el.dataset.index) || 0;
  const row = (DB.unitPrices || []).find(function (r) { return r.id === id; });
  const h = App.polMatchHints ? App.polMatchHints[id] : null;
  if (!row || !h || !Array.isArray(h.options) || !h.options[idx]) return;
  const dev = h.options[idx];
  row.model = deviceModelSpelling(dev, row.month, DB) || String(dev.model || '');
  row.petname = String(dev.petname || '');
  row.demo = false;
  row.updatedAt = new Date().toISOString();
  delete App.polMatchHints[id];
  persist(true);
  refreshUnitTable();
  toast('기기를 골랐습니다 · ' + deviceLabel(row.petname, row.model), 'ok');
};

ACTIONS['pol-add-row'] = function (el) {
  const count = Number(el.dataset.count) || 1;
  if (!App.polCode) return;
  const month = App.polMonth || polMonth({});
  for (let i = 0; i < count; i += 1) {
    DB.unitPrices.push({
      id: uid('up'), month: month, code: App.polCode, segment: App.polSegment,
      model: '', petname: '', p010: 0, mnp: 0, change: 0, disabled: false,
      createdAt: new Date().toISOString()
    });
  }
  persist(true);
  refreshUnitTable();
  toast(count + '행을 추가했습니다. 모델명과 단가를 입력해 주세요.', 'ok');
};

ACTIONS['pol-row-del'] = function (el) {
  if (!adminOnly('단가 행 삭제')) return;
  const id = el.dataset.id;
  DB.unitPrices = DB.unitPrices.filter(function (r) { return r.id !== id; });
  if (App.polMatchHints) delete App.polMatchHints[id];
  persist(true);
  refreshUnitTable();
};

function moveUnitRow(id, delta) {
  const idx = DB.unitPrices.findIndex(function (r) { return r.id === id; });
  if (idx < 0) return false;
  const row = DB.unitPrices[idx];
  let j = -1;
  for (let k = idx + delta; k >= 0 && k < DB.unitPrices.length; k += delta) {
    const r2 = DB.unitPrices[k];
    if (r2.month === row.month && r2.code === row.code && r2.segment === row.segment) { j = k; break; }
  }
  if (j < 0) return false;
  DB.unitPrices[idx] = DB.unitPrices[j];
  DB.unitPrices[j] = row;
  return true;
}
ACTIONS['pol-row-move'] = function (el) {
  if (moveUnitRow(el.dataset.id, Number(el.dataset.delta) || 0)) {
    persist(true);
    refreshUnitTable();
  }
};

ACTIONS['pol-bulk'] = function (el) {
  if (!App.polCode) return;
  const mode = el.dataset.mode === 'overwrite' ? 'overwrite' : 'empty';
  const v010 = document.getElementById('bulk-010').value;
  const vmnp = document.getElementById('bulk-mnp').value;
  const vchg = document.getElementById('bulk-change').value;
  const month = App.polMonth || polMonth({});
  let n = 0;
  unitRowsOf(month, App.polCode, App.polSegment).forEach(function (r) {
    [['p010', v010], ['mnp', vmnp], ['change', vchg]].forEach(function (pair) {
      const key = pair[0];
      const raw = String(pair[1] == null ? '' : pair[1]).trim();
      if (raw === '') return;
      if (mode === 'empty' && amountNum(r[key]) !== 0) return;
      r[key] = amountNum(raw);
      r.demo = false;
      n += 1;
    });
  });
  persist(true);
  refreshUnitTable();
  toast(n ? n + '칸을 채웠습니다.' : '채울 칸이 없습니다. (값을 입력했는지 확인해 주세요)', n ? 'ok' : 'error');
};

ACTIONS['pol-save'] = function () {
  // 행을 추가해 입력했거나 붙여넣은 뒤 저장할 때도 한쪽만 적힌 행을 맞춰 줍니다. (금액은 그대로)
  const month = App.polMonth || polMonth({});
  const n = App.polCode ? fillUnitTableNames(unitRowsOf(month, App.polCode, App.polSegment), DB) : 0;
  persist(true);
  if (n) refreshUnitTable();
  toast(n ? '단가표를 저장했습니다. (모델명·펫네임 ' + n + '행 자동 입력)' : '단가표를 저장했습니다.', 'ok');
};

ACTIONS['pol-tsv'] = function () {
  if (!App.polCode) return;
  const body = '' +
    '<div class="modal-head"><div style="flex:1"><h3>여러 줄 붙여넣기</h3>' +
      '<p>엑셀에서 <b>모델명 · 펫네임 · 010 · MNP · 기변</b> 순서로 복사해 붙여넣으세요. (탭 또는 쉼표 구분)</p></div>' +
      '<button type="button" class="modal-close" data-close aria-label="닫기">✕</button></div>' +
    '<form data-form="pol-tsv">' +
      '<div class="modal-body">' +
        '<p class="muted-text" style="margin-bottom:8px">' + monthLabel(App.polMonth) + ' · ' + esc(App.polCode) + ' · ' + segmentLabel(App.polSegment) + ' 구간에 들어갑니다.</p>' +
        '<label class="field"><span>붙여넣기</span><textarea name="tsv" rows="9" placeholder="SM-S942N&#9;갤럭시 S26&#9;240000&#9;230000&#9;220000"></textarea></label>' +
        '<div class="check-row"><label class="check-chip on"><input type="checkbox" name="replace" value="1"> 같은 모델은 덮어쓰기</label></div>' +
      '</div>' +
      '<div class="modal-foot"><button type="button" class="btn ghost" data-close>취소</button>' +
        '<button type="submit" class="btn primary">붙여넣기</button></div>' +
    '</form>';
  openModal(body);
};

FORMS['pol-tsv'] = function (form) {
  const fd = new FormData(form);
  const raw = String(fd.get('tsv') || '');
  const replace = fd.get('replace') === '1';
  const month = App.polMonth || polMonth({});
  const code = App.polCode;
  const segment = App.polSegment;
  let added = 0, updated = 0;
  raw.split(/\r?\n/).forEach(function (line) {
    if (!line.trim()) return;
    const parts = line.indexOf('\t') !== -1 ? line.split('\t') : line.split(',');
    let model = String(parts[0] || '').trim();
    if (!model) return;
    let petname = String(parts[1] || '').trim();
    // 모델명만 붙여넣었으면 펫네임을, 첫 칸이 펫네임이면 모델명을 기기 목록에서 채웁니다. (v20)
    const typed = { month: month, model: model, petname: petname };
    fillUnitRowNames(typed, DB);
    model = String(typed.model || '').trim();
    petname = String(typed.petname || '').trim();
    const p010 = amountNum(parts[2]);
    const mnp = amountNum(parts[3]);
    const change = amountNum(parts[4]);
    const exist = replace ? unitRowFor(month, code, segment, model) : null;
    if (exist) {
      exist.petname = petname || exist.petname;
      exist.p010 = p010; exist.mnp = mnp; exist.change = change;
      exist.demo = false;
      updated += 1;
    } else {
      DB.unitPrices.push({
        id: uid('up'), month: month, code: code, segment: segment, model: model, petname: petname,
        p010: p010, mnp: mnp, change: change, disabled: false, createdAt: new Date().toISOString()
      });
      added += 1;
    }
  });
  persist(true);
  closeModal();
  refreshUnitTable();
  toast(added || updated ? '붙여넣었습니다 · 추가 ' + added + '행 · 덮어쓰기 ' + updated + '행' : '붙여넣을 줄을 찾지 못했습니다.', added || updated ? 'ok' : 'error');
};

ACTIONS['pol-clear-demo'] = function () {
  if (!adminOnly('기본 정책·단가 비우기')) return;
  if (!confirmDo('기본으로 넣어 둔 정책과 단가를 모두 지울까요?\n직접 입력한 정책·단가는 그대로 남습니다.')) return;
  DB.policies = (DB.policies || []).filter(function (p) { return p.demo !== true; });
  DB.unitPrices = (DB.unitPrices || []).filter(function (r) { return r.demo !== true; });
  // 정책이 지워진 단가 행이 남지 않게 정리합니다.
  const codes = {};
  DB.policies.forEach(function (p) { if (p && p.code) codes[p.code] = true; });
  DB.unitPrices = DB.unitPrices.filter(function (r) { return r && codes[r.code]; });
  App.polCode = null;
  persist(true);
  renderRoute();
  toast('기본 정책·단가를 비웠습니다.', 'ok');
};

ACTIONS['pol-copy-month'] = function () {
  const month = App.polMonth || monthKey(todayISO());
  const prev = prevMonthWithData(month);
  if (!prev) {
    toast('복사할 이전 달 단가표가 없습니다.', 'error');
    return;
  }
  if (!confirmDo(monthLabel(prev) + ' 단가표를 ' + monthLabel(month) + '(으)로 복사할까요?\n이미 있는 모델은 그대로 두고 빈 곳만 채웁니다.')) return;
  let n = 0;
  (DB.unitPrices || []).filter(function (r) { return r.month === prev; }).forEach(function (r) {
    const exist = unitRowFor(month, r.code, r.segment, r.model);
    if (exist) return;
    DB.unitPrices.push(Object.assign({}, r, { id: uid('up'), month: month, demo: false, createdAt: new Date().toISOString() }));
    n += 1;
  });
  persist(true);
  renderRoute();
  toast(n ? monthLabel(prev) + ' → ' + monthLabel(month) + ' · ' + n + '행을 복사했습니다.' : '복사할 새 단가가 없습니다.', n ? 'ok' : 'error');
};

/* ------------------------------ 단가 변동 비교 ------------------------------ */
function unitKey(r) { return [r.code, r.segment, String(r.model || '').toUpperCase()].join('|'); }
function unitMapOf(month) {
  const map = {};
  (DB.unitPrices || []).forEach(function (r) {
    if (r.month !== month) return;
    map[unitKey(r)] = r;
  });
  return map;
}

ACTIONS['pol-diff'] = function () {
  const month = App.polMonth || monthKey(todayISO());
  const prev = prevMonthWithData(month);
  const cur = unitMapOf(month);
  const before = prev ? unitMapOf(prev) : {};
  const keys = {};
  Object.keys(cur).forEach(function (k) { keys[k] = true; });
  Object.keys(before).forEach(function (k) { keys[k] = true; });

  const sum = { up: 0, down: 0, mix: 0, added: 0, removed: 0, same: 0, cellsUp: 0, cellsDown: 0 };
  const rows = [];
  Object.keys(keys).forEach(function (k) {
    const a = cur[k], b = before[k];
    if (!b && a) { sum.added += 1; return; }
    if (b && !a) { sum.removed += 1; return; }
    const fields = [
      { key: 'p010', label: '010' },
      { key: 'mnp', label: 'MNP' },
      { key: 'change', label: '기변' }
    ];
    const deltas = fields.map(function (f) {
      return { label: f.label, from: amountNum(b[f.key]), to: amountNum(a[f.key]) };
    });
    const changed = deltas.filter(function (d) { return d.from !== d.to; });
    if (!changed.length) { sum.same += 1; return; }
    const ups = changed.filter(function (d) { return d.to > d.from; }).length;
    const downs = changed.filter(function (d) { return d.to < d.from; }).length;
    if (ups && downs) sum.mix += 1;
    else if (ups) sum.up += 1;
    else sum.down += 1;
    sum.cellsUp += ups;
    sum.cellsDown += downs;
    rows.push({ code: a.code, segment: a.segment, model: a.model, petname: a.petname, deltas: changed });
  });

  const win = '<span class="diff-chip up">상승 ' + sum.up + '</span>' +
    '<span class="diff-chip down">하락 ' + sum.down + '</span>' +
    '<span class="diff-chip mix">오르고내림 ' + sum.mix + '</span>' +
    '<span class="diff-chip add">신규 ' + sum.added + '</span>' +
    '<span class="diff-chip del">제외 ' + sum.removed + '</span>' +
    '<span class="diff-chip same">변동 없음 ' + sum.same + '</span>';

  const listHtml = rows.length
    ? '<table class="table diff-table"><thead><tr><th>정책</th><th>구간</th><th>모델</th><th>변동</th></tr></thead><tbody>' +
      rows.slice(0, 120).map(function (r) {
        return '<tr><td class="nowrap"><strong>' + esc(r.code) + '</strong></td>' +
          '<td class="nowrap">' + segmentLabel(r.segment) + '</td>' +
          '<td><strong>' + esc(r.model || '—') + '</strong>' + (r.petname ? '<br><span class="muted" style="font-size:11px">' + esc(r.petname) + '</span>' : '') + '</td>' +
          '<td class="nowrap">' + r.deltas.map(function (d) {
            const diff = d.to - d.from;
            return '<span class="diff-cell ' + (diff > 0 ? 'up' : 'down') + '">' + d.label + ' ' +
              Number(d.from).toLocaleString('ko-KR') + ' → ' + Number(d.to).toLocaleString('ko-KR') +
              ' (' + (diff > 0 ? '+' : '') + Number(diff).toLocaleString('ko-KR') + ')</span>';
          }).join(' ') + '</td></tr>';
      }).join('') + '</tbody></table>'
    : '<p class="muted-text" style="padding:14px 0">' + (prev ? '두 달의 단가가 같습니다.' : '비교할 이전 달이 없습니다.') + '</p>';

  const body = '' +
    '<div class="modal-head"><div style="flex:1"><h3>단가 변동 비교</h3>' +
      '<p>기준: ' + (prev ? monthLabel(prev) : '이전 달 없음') + ' → ' + monthLabel(month) + '</p></div>' +
      '<button type="button" class="modal-close" data-close aria-label="닫기">✕</button></div>' +
    '<div class="modal-body">' +
      '<div class="diff-summary">' + win + '</div>' +
      '<p class="muted-text" style="margin:10px 0">셀 기준 상승 ' + sum.cellsUp + '칸 · 하락 ' + sum.cellsDown + '칸 · 변경된 모델 ' + rows.length + '개</p>' +
      listHtml +
      (rows.length > 120 ? '<p class="muted-text">… 외 ' + (rows.length - 120) + '개는 표시하지 않았습니다.</p>' : '') +
    '</div>' +
    '<div class="modal-foot"><span class="muted-text left">' + monthLabel(month) + ' 단가 기준</span>' +
      '<button type="button" class="btn" data-close>닫기</button></div>';
  openModal(body, { wide: true, focus: false });
};

/* 개통 등록 모달에서 쓰는 정책 추천 카드 (ops.js 공용) */
function policyGuideShort(text, n) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  const max = n || 92;
  return s.length > max ? s.slice(0, max) + '…' : s;
}
