'use strict';
/* ==========================================================================
   고객관리 · 빠른 고객 조회, 고객 목록, 등록/수정/보관, CSV 내보내기
   ========================================================================== */

VIEWS.customers = { render: renderCustomers, after: afterCustomers };

function clip(s, n) {
  s = String(s == null ? '' : s);
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

/* 검색어 하나로 고객 찾기 — 이름 · 전화번호(숫자/하이픈 무관) · 생년월일 · 성향 태그.
   점수(rank)를 같이 돌려줘서, 이름·번호가 맞은 고객이 생년월일만 걸린 고객보다 위에 오게 합니다. */
function customerMatchRank(c, q) {
  const s = String(q || '').trim();
  if (!c || !s) return 0;
  let rank = 0;
  const name = String(c.name || '');
  if (name === s) rank = 60;
  else if (name.indexOf(s) === 0) rank = 50;
  else if (name.indexOf(s) !== -1) rank = 40;
  const d = digits(s);
  if (d) {
    const phone = digits(c.phone);
    if (phone && phone === d) rank = Math.max(rank, 55);
    else if (phone && phone.indexOf(d) !== -1) rank = Math.max(rank, 30);
  }
  if (birthQueryMatches(c.birth, s)) rank = Math.max(rank, 20);
  if ((c.tags || []).some(function (t) { return String(t).indexOf(s) !== -1; })) rank = Math.max(rank, 10);
  return rank;
}
function matchesQuery(c, q) {
  return customerMatchRank(c, q) > 0;
}

/* 다회 개통(재개통·단골) 고객 — 2회 이상 개통한 고객을 화면에서 눈에 띄게 표시합니다. */
function isRepeatCustomer(c) {
  return !!c && customerActivationCount(c.id) >= 2;
}
function customerRepeatClass(c) {
  return isRepeatCustomer(c) ? ' is-repeat-customer' : '';
}
function actCountBadgeHtml(c) {
  const n = customerActivationCount(c && c.id);
  if (n >= 2) return '<span class="badge repeat no-dot act-count" title="이 고객에게 ' + n + '번 개통해 주셨습니다">★ 재개통 · ' + n + '회</span>';
  return '<span class="badge muted no-dot act-count">개통 ' + n + '회</span>';
}

function pendingChips(snap) {
  const chips = [];
  snap.debts.forEach(function (d) {
    chips.push('<span class="badge warn no-dot">대납 ' + won(d.amount) + ' · ' + ddayInfo(d.dueDate).text + '</span>');
  });
  snap.changes.forEach(function (c) {
    chips.push('<span class="badge info no-dot">' + esc(c.kind) + ' · ' + ddayInfo(c.dueDate).text + '</span>');
  });
  snap.accessories.forEach(function (a) {
    chips.push('<span class="badge ' + pickTone(a.status) + ' no-dot">악세사리 ' + esc(clip(a.item, 14)) + ' · ' + esc(a.status) + '</span>');
  });
  snap.reservations.slice(0, 2).forEach(function (r) {
    chips.push('<span class="badge violet no-dot">예약 ' + fmtShort(r.date) + ' ' + esc(r.time || '') + '</span>');
  });
  snap.cards.forEach(function (c) {
    chips.push('<span class="badge warn no-dot">' + esc(c.kind) + ' 미완료</span>');
  });
  return chips.length ? chips.join('') : '<span class="muted-text">진행 중인 업무가 없습니다</span>';
}

function profileCard(c) {
  const snap = customerSnapshot(c);
  const device = snap.lastDevice;
  return '<article class="profile-card' + customerRepeatClass(c) + '">' +
    '<div class="pc-head">' +
      '<div class="avatar">' + avatarOf(c.name) + '</div>' +
      '<div class="pc-title">' +
        '<div class="pc-name">' + esc(c.name) + ' ' + statusBadge(c.status) +
          (customerJoinType(c) ? ' <span class="badge ' + joinTypeTone(customerJoinType(c)) + ' no-dot">' + esc(customerJoinType(c)) + '</span>' : '') +
          ' ' + actCountBadgeHtml(c) + '</div>' +
        '<div class="pc-phone">' + esc(formatPhone(c.phone)) + (c.birth ? ' · ' + esc(fmtDate(c.birth)) : '') + ' · ' + esc(carrierPath(c)) + '</div>' +
        (c.family ? '<div class="pc-family">👥 ' + esc(c.family) + '</div>' : '') +
        '<div class="tag-row">' + ((c.tags || []).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') || '<span class="muted-text">태그 없음</span>') + '</div>' +
      '</div>' +
      '<button class="btn small ghost nowrap" data-action="customer-detail" data-id="' + c.id + '">전체 이력</button>' +
    '</div>' +
    '<div class="pc-grid">' +
      '<div class="pc-block memo"><h4>성향 · 주의사항</h4><p>' + (c.memo ? nl2br(c.memo) : '등록된 메모가 없습니다.') + '</p></div>' +
      '<div class="pc-block"><h4>마지막 개통 단말기</h4>' + (device
        ? '<p><strong>' + esc(device.device) + '</strong><span>' + esc(device.type) + ' · ' + fmtDate(device.date) + (device.plan ? ' · ' + esc(device.plan) : '') + '</span></p>'
        : '<p class="muted-text">개통 이력이 없습니다.</p>') + '</div>' +
      '<div class="pc-block"><h4>진행 중 업무</h4><div class="pc-pending">' + pendingChips(snap) + '</div></div>' +
    '</div>' +
    '<div class="pc-actions">' +
      '<a class="btn small" href="tel:' + esc(digits(c.phone)) + '">📞 전화</a>' +
      '<a class="btn small" href="sms:' + esc(digits(c.phone)) + '">✉️ 문자</a>' +
      '<button class="btn small soft" data-action="consult-add" data-customer="' + c.id + '">상담 기록</button>' +
      '<button class="btn small" data-action="reservation-add" data-customer="' + c.id + '">방문 예약</button>' +
      '<button class="btn small" data-action="customer-edit" data-id="' + c.id + '">정보 수정</button>' +
      (isAdmin() ? '<button class="btn small danger ghost" data-action="customer-delete" data-id="' + c.id + '" title="삭제" aria-label="삭제">🗑️ 삭제</button>' : '') +
    '</div>' +
  '</article>';
}

function renderQuickResults(q) {
  const box = document.getElementById('quick-results');
  if (!box) return;
  const query = String(q || '').trim();
  if (!query) {
    const recent = DB.customers.slice().sort(function (a, b) {
      return String(b.joinDate || '').localeCompare(String(a.joinDate || ''));
    }).slice(0, 5);
    box.innerHTML = recent.length
      ? '<div class="quick-chips"><span>최근 등록 고객</span>' + recent.map(function (c) {
          return '<button class="quick-chip" data-action="quick-fill" data-q="' + esc(c.name) + '">' + esc(c.name) + '</button>';
        }).join('') + '</div>'
      : '<div class="quick-chips"><span>아직 등록된 고객이 없습니다. 오른쪽 위 ‘고객 등록’으로 시작해 보세요.</span></div>';
    return;
  }
  const found = DB.customers.filter(function (c) { return matchesQuery(c, query); });
  if (!found.length) {
    box.innerHTML = '<div class="quick-empty"><strong>‘' + esc(query) + '’ 고객을 찾지 못했습니다.</strong>' +
      '이름이나 번호를 다시 확인하거나 새 고객으로 등록해 주세요.' +
      '<div><button class="btn primary small" data-action="customer-add" data-name="' + esc(query) + '">+ 새 고객으로 등록</button></div></div>';
    return;
  }
  found.sort(function (a, b) {
    const r = customerMatchRank(b, query) - customerMatchRank(a, query);
    if (r) return r;
    if (isRepeatCustomer(a) !== isRepeatCustomer(b)) return isRepeatCustomer(a) ? -1 : 1;
    if (a.status !== b.status) return a.status === '정상' ? -1 : 1;
    return a.name.localeCompare(b.name, 'ko');
  });
  const shown = found.slice(0, 5);
  box.innerHTML = shown.map(profileCard).join('') +
    (found.length > shown.length ? '<div class="quick-empty">외 ' + (found.length - shown.length) + '명이 더 있습니다. 아래 목록에서 확인해 주세요.</div>' : '');
}

const CUSTOMER_VIEWS = [
  { key: '전체', label: '전체' },
  { key: '월별', label: '월별' },
  { key: '연간', label: '1년치' }
];

function customerViewNavHtml(view, month) {
  const year = String(month || '').slice(0, 4);
  let nav = '';
  if (view === '월별') {
    nav = '<div class="month-nav">' +
      '<button data-action="customer-month" data-delta="-1" aria-label="이전 달">‹</button>' +
      '<strong>' + monthLabel(month) + '</strong>' +
      '<button data-action="customer-month" data-delta="1" aria-label="다음 달">›</button>' +
      '<input class="month-input" type="month" data-change="customer-month-pick" value="' + esc(month) + '" aria-label="월 선택">' +
      '<button class="today-btn" data-action="customer-this-month">이번 달</button>' +
    '</div>';
  } else if (view === '연간') {
    nav = '<div class="month-nav">' +
      '<button data-action="customer-year" data-delta="-1" aria-label="이전 해">‹</button>' +
      '<strong>' + year + '년</strong>' +
      '<button data-action="customer-year" data-delta="1" aria-label="다음 해">›</button>' +
      '<span class="muted-text nowrap" style="font-size:11.5px">월을 누르면 그 달 보기로 이동합니다</span>' +
    '</div>';
  }
  return '<section class="view-bar">' +
    '<div class="view-switch">' + CUSTOMER_VIEWS.map(function (v) {
      return '<button class="chip' + (view === v.key ? ' active' : '') + '" data-action="customer-view" data-view="' + v.key + '">' + v.label + '</button>';
    }).join('') + '</div>' + nav + '</section>';
}

function customerMonthSummaryHtml(month) {
  const st = customerMonthStats(month);
  return '<div class="stat-grid stat-grid-3">' +
    '<div class="stat-card"><div><span class="stat-label">신규 고객</span><strong class="stat-value">' + st.newCount + '<span>명</span></strong><span class="stat-delta">' + monthLabel(month) + ' 가입 기준</span></div></div>' +
    '<div class="stat-card"><div><span class="stat-label">방문 고객</span><strong class="stat-value">' + st.visitCount + '<span>명</span></strong><span class="stat-delta">상담·개통·예약 기준</span></div></div>' +
    '<div class="stat-card"><div><span class="stat-label">이 달 고객</span><strong class="stat-value">' + st.count + '<span>명</span></strong><span class="stat-delta">신규 + 방문 (중복 제외)</span></div></div>' +
  '</div>';
}

function customerAnnualTableHtml(year) {
  let rows = '';
  for (let m = 1; m <= 12; m += 1) {
    const key = year + '-' + pad2(m);
    const st = customerMonthStats(key);
    const acts = DB.activations.filter(function (a) { return monthKey(a.date) === key; }).length;
    rows += '<tr class="row-click" data-action="customer-month-open" data-month="' + key + '">' +
      '<td class="nowrap"><strong>' + m + '월</strong></td>' +
      '<td class="num">' + st.newCount + '명</td>' +
      '<td class="num">' + st.visitCount + '명</td>' +
      '<td class="num">' + acts + '건</td>' +
    '</tr>';
  }
  return '<section class="card">' +
    '<div class="card-head"><h3>' + esc(year) + '년 월별 요약</h3><span class="sub">신규·방문 고객과 개통 건수</span></div>' +
    '<div class="table-wrap"><table class="table annual-table"><thead><tr><th>월</th><th>신규 고객</th><th>방문 고객</th><th>개통</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
  '</section>';
}

function renderCustomers(params) {
  App.customerFilter = params.filter || '전체';
  const filter = App.customerFilter;
  App.customerListQuery = typeof params.q === 'string' ? params.q : '';

  const view = params.view && CUSTOMER_VIEWS.some(function (v) { return v.key === params.view; })
    ? params.view
    : (App.customerView || '전체');
  App.customerView = view;
  const month = /^\d{4}-\d{2}$/.test(String(params.month || '')) ? params.month : (App.customerMonth || monthKey(todayISO()));
  App.customerMonth = month;

  const total = DB.customers.length;
  const countOf = function (s) { return DB.customers.filter(function (c) { return c.status === s; }).length; };
  const filters = [
    { key: '전체', count: total },
    { key: '정상', count: countOf('정상') },
    { key: '이탈', count: countOf('이탈') },
    { key: '보관', count: countOf('보관') }
  ];

  const listCard = '<section class="card">' +
      '<div class="list-toolbar">' +
        '<div class="filter-chips">' + filters.map(function (f) {
          return '<button class="chip' + (filter === f.key ? ' active' : '') + '" data-action="customer-filter" data-filter="' + f.key + '">' + f.key + ' <span class="cnt">' + f.count + '</span></button>';
        }).join('') + '</div>' +
        '<div class="toolbar-right">' +
          '<input class="search-input" id="customer-list-search" type="search" placeholder="목록 검색 (이름·번호·생년월일·태그)" value="' + esc(App.customerListQuery || '') + '" aria-label="고객 목록 검색">' +
          '<span class="muted-text nowrap" id="table-count">' + total + '명</span>' +
        '</div>' +
      '</div>' +
      '<div class="table-wrap">' +
        '<table class="table table-stack">' +
          '<thead><tr><th>고객</th><th>연락처</th><th>통신사 (이전 → 현)</th><th>최근 개통</th><th>진행 중</th><th>상태 · 개통횟수</th><th style="text-align:right">관리</th></tr></thead>' +
          '<tbody id="customer-rows">' + customerRows() + '</tbody>' +
        '</table>' +
      '</div>' +
    '</section>';

  return '' +
    '<section class="page-head">' +
      '<div><h2>고객관리</h2><p class="page-sub">고객이 오면 이름이나 번호 뒷자리만 입력하세요. 성향과 진행 중인 업무가 바로 보입니다.</p></div>' +
      '<div class="head-actions">' +
        '<button class="btn" data-action="customer-csv"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/></svg>CSV 내보내기</button>' +
        '<button class="btn primary" data-action="customer-add"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>신규 고객</button>' +
      '</div>' +
    '</section>' +

    customerViewNavHtml(view, month) +

    '<section class="quick-card">' +
      '<div class="quick-head"><div><h3>빠른 고객 조회</h3><p>이름 · 전화번호 뒷자리 · 생년월일(0708 · 820708) · 성향 태그로 즉시 찾기</p></div>' +
        '<span class="quick-badge">고객 ' + total + '명 등록됨</span></div>' +
      '<div class="search-box">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
        '<input id="quick-search" type="search" autocomplete="off" placeholder="예) 김민수 · 6789 · 0708" value="' + esc(App.quickQuery || '') + '" aria-label="고객 빠른 조회">' +
        '<button type="button" class="clear-btn" data-action="quick-clear" aria-label="검색어 지우기" ' + (App.quickQuery ? '' : 'hidden') + '>✕</button>' +
      '</div>' +
      '<div class="quick-hint"><span>💡 이름 일부·번호 뒷자리·생년월일(월일만도) 입력해도 됩니다</span><span>·</span><span>★ 재개통 고객은 맨 위에 강조해 보여 드립니다</span></div>' +
      '<div class="quick-results" id="quick-results"></div>' +
    '</section>' +

    (view === '연간'
      ? customerAnnualTableHtml(String(month).slice(0, 4))
      : (view === '월별' ? customerMonthSummaryHtml(month) : '') + listCard);
}

function filteredCustomers() {
  const q = String(App.customerListQuery || '').trim();
  const monthIds = App.customerView === '월별' ? customerMonthStats(App.customerMonth).ids : null;
  return DB.customers.filter(function (c) {
    if (App.customerFilter && App.customerFilter !== '전체' && c.status !== App.customerFilter) return false;
    if (monthIds && !monthIds[c.id]) return false;
    if (!q) return true;
    return matchesQuery(c, q);
  }).sort(function (a, b) {
    const r = customerMatchRank(b, q) - customerMatchRank(a, q);
    if (r) return r;
    const order = { '정상': 0, '보관': 1, '이탈': 2 };
    const d = (order[a.status] == null ? 3 : order[a.status]) - (order[b.status] == null ? 3 : order[b.status]);
    if (d) return d;
    return a.name.localeCompare(b.name, 'ko');
  });
}

function customerRows() {
  const list = filteredCustomers();
  const total = DB.customers.length;
  const countEl = document.getElementById('table-count');
  if (countEl) countEl.textContent = list.length + '명' + (list.length !== total ? ' / ' + total : '');

  if (!list.length) {
    return '<tr><td colspan="7" style="padding:0">' + emptyState('👥',
      total ? '조건에 맞는 고객이 없습니다' : '아직 등록된 고객이 없습니다',
      total ? '검색어나 상태 필터를 바꿔 보세요.' : '첫 고객을 등록하면 성향과 업무를 한 곳에서 관리할 수 있습니다.',
      '<button class="btn primary small" data-action="customer-add">+ 고객 등록</button>') + '</td></tr>';
  }

  return list.map(function (c) {
    const snap = customerSnapshot(c);
    const device = snap.lastDevice;
    return '<tr' + (isRepeatCustomer(c) ? ' class="is-repeat-customer"' : '') + '>' +
      '<td class="cell-main" data-label=""><div class="cell-customer">' +
        '<div class="avatar sm">' + avatarOf(c.name) + '</div>' +
        '<div><div class="cc-name">' + esc(c.name) + '</div>' +
        '<div class="cc-tags">' + ((c.tags || []).slice(0, 2).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') || '') + '</div></div>' +
      '</div></td>' +
      '<td data-label="연락처"><a href="tel:' + esc(digits(c.phone)) + '" style="font-variant-numeric:tabular-nums">' + esc(formatPhone(c.phone)) + '</a>' +
        (c.birth ? '<div class="muted-text" style="font-size:11px">' + esc(fmtDate(c.birth)) + '</div>' : '') + '</td>' +
      '<td data-label="통신사">' + esc(carrierPath(c)) +
        (customerJoinType(c) ? '<div><span class="badge ' + joinTypeTone(customerJoinType(c)) + ' no-dot" style="font-size:10px">' + esc(customerJoinType(c)) + '</span></div>' : '') + '</td>' +
      '<td data-label="최근 개통">' + (device ? '<span class="nowrap">' + esc(clip(device.device, 16)) + '</span><br><span class="muted-text">' + fmtDate(device.date) + ' · ' + esc(device.type) + '</span>' : '<span class="muted-text">—</span>') + '</td>' +
      '<td data-label="진행 중">' + (snap.pendingCount ? '<span class="badge warn">' + snap.pendingCount + '건</span>' : '<span class="muted-text">—</span>') + '</td>' +
      '<td data-label="상태"><div class="status-cell">' + statusBadge(c.status) + actCountBadgeHtml(c) + '</div></td>' +
      '<td class="row-actions-cell" data-label=""><div class="row-actions">' +
        '<button class="icon-mini" data-action="customer-detail" data-id="' + c.id + '" title="전체 이력" aria-label="전체 이력"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v4h1"/></svg></button>' +
        '<button class="icon-mini" data-action="customer-edit" data-id="' + c.id + '" title="수정" aria-label="수정"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg></button>' +
        '<button class="icon-mini" data-action="customer-archive" data-id="' + c.id + '" title="보관" aria-label="보관"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8"/><path d="M10 12h4"/></svg></button>' +
        (isAdmin() ? '<button class="icon-mini" data-action="customer-delete" data-id="' + c.id + '" title="삭제" aria-label="삭제">' + iconTrash() + '</button>' : '') +
      '</div></td>' +
    '</tr>';
  }).join('');
}

function afterCustomers() {
  const input = document.getElementById('quick-search');
  if (input) {
    input.oninput = function () {
      App.quickQuery = input.value;
      const clear = document.querySelector('[data-action="quick-clear"]');
      if (clear) clear.hidden = !input.value;
      renderQuickResults(input.value);
    };
    input.onkeydown = function (e) {
      if (e.key === 'Escape') {
        input.value = '';
        App.quickQuery = '';
        renderQuickResults('');
      }
    };
  }
  renderQuickResults(App.quickQuery || '');

  const listSearch = document.getElementById('customer-list-search');
  if (listSearch) {
    listSearch.oninput = function () {
      App.customerListQuery = listSearch.value;
      const rows = document.getElementById('customer-rows');
      if (rows) rows.innerHTML = customerRows();
    };
  }
}

/* ------------------------------ 고객 폼/상세 ------------------------------ */
/* 고객 등록/수정 창의 내용 — 화면에 그리기 전에 검사할 수 있게 함수로 나눠 둡니다. */
function customerFamilyValues(c) {
  const linked = familyCustomerOf(c);
  return {
    customerId: linked ? linked.id : '',
    name: c ? String(c.familyName || (linked ? linked.name : c.family) || '') : '',
    relation: c ? String(c.familyRelation || '') : ''
  };
}
function customerFormHtml(id, prefillName) {
  const c = id ? customerById(id) : null;
  const title = c ? '고객 정보 수정' : '신규 고객 등록';
  const sub = c ? c.name + ' 고객의 정보를 수정합니다.' : '이름과 연락처만 있어도 등록할 수 있습니다.';
  const fam = customerFamilyValues(c);

  return '' +
    '<div class="modal-head"><div style="flex:1"><h3>' + esc(title) + '</h3><p>' + esc(sub) + '</p></div>' +
      '<button type="button" class="modal-close" data-close aria-label="닫기">✕</button></div>' +
    '<form data-form="customer-save"' + (c ? ' data-id="' + c.id + '"' : '') + '>' +
      '<div class="modal-body">' +
        '<div class="form-grid">' +
          field('이름', 'name', c ? c.name : (prefillName || ''), { required: true, placeholder: '예) 김민수' }) +
          field('연락처', 'phone', c ? c.phone : '', { required: true, type: 'tel', placeholder: '010-0000-0000' }) +
          field('생년월일', 'birth', c ? c.birth : '', { type: 'date' }) +
          '<label class="field"><span>이전 통신사</span><select name="prevCarrier">' + carrierOptionsHtml(c ? prevCarrierOf(c) : '', '선택 안 함 (신규 010)') + '</select>' +
            '<span class="hint">번호이동 전에 쓰던 통신사</span></label>' +
          '<label class="field"><span>현 통신사</span><select name="currentCarrier">' + carrierOptionsHtml(c ? carrierOf(c) : 'SKT', '선택 안 함') + '</select>' +
            '<span class="hint">지금(개통 후) 쓰는 통신사</span></label>' +
          joinTypeChips('joinType', c ? customerJoinType(c) : '', { hint: '하나만 선택 · 개통 등록의 기본 가입유형으로 이어집니다.' }) +
          selectField('상태', 'status', c ? c.status : '정상', CUSTOMER_STATUSES) +
          field('가입일', 'joinDate', c ? c.joinDate : todayISO(), { type: 'date' }) +
          familyPickerHtml({
            label: '기고객 · 가족 관계',
            name: fam.name,
            relation: fam.relation,
            customerId: fam.customerId,
            selfId: c ? c.id : ''
          }) +
        '</div>' +
        '<label class="field"><span>성향 태그</span>' +
          '<input name="tags" aria-label="성향 태그" value="' + esc(c && c.tags ? c.tags.join(', ') : '') + '" placeholder="예) VIP, 기계변경 잦음, 어르신">' +
          '<div class="tag-suggest">' + TAG_SUGGESTIONS.map(function (t) {
            return '<button type="button" data-action="tag-suggest" data-tag="' + esc(t) + '">+ ' + esc(t) + '</button>';
          }).join('') + '</div>' +
          '<span class="hint">쉼표로 구분해 여러 개를 넣을 수 있습니다.</span>' +
        '</label>' +
        textareaField('성향 · 주의사항 메모', 'memo', c ? c.memo : '', { rows: 3, placeholder: '예) 삼성 제품 선호, 기기 변경 때 사은품 챙겨달라고 하심. 전화 상담 선호.' }) +
        '<div class="form-grid">' +
          field('최근 개통 단말기 (직접 입력)', 'deviceName', c ? c.deviceName : '', { placeholder: '예) 갤럭시 S24 울트라' }) +
          field('개통일', 'deviceDate', c ? c.deviceDate : '', { type: 'date' }) +
        '</div>' +
        field('주소 (선택)', 'address', c ? c.address : '', { placeholder: '예) 서울 마포구' }) +
        '<p class="muted-text" style="margin-top:10px">💡 개통 이력은 ‘개통고객’ 메뉴에 등록하면 자동으로 최신 단말기가 표시됩니다.</p>' +
      '</div>' +
      '<div class="modal-foot">' +
        '<button type="button" class="btn ghost" data-close>취소</button>' +
        '<button type="submit" class="btn primary">' + (c ? '수정 저장' : '고객 등록') + '</button>' +
      '</div>' +
    '</form>';
}

function openCustomerForm(id, prefillName) {
  openModal(customerFormHtml(id, prefillName), { wide: false });
  const root = document.getElementById('modal');
  if (root) familyPickerBind(root);
}

function openCustomerDetail(id) {
  const c = customerById(id);
  if (!c) return;
  openModal(customerDetailHtml(c), { wide: true });
}

function customerDetailHtml(c) {
  if (!c) return '';
  const snap = customerSnapshot(c);
  const device = snap.lastDevice;

  const list = function (items, emptyText) {
    if (!items.length) return '<div class="empty-mini">' + esc(emptyText) + '</div>';
    return '<ul class="detail-list">' + items.join('') + '</ul>';
  };

  const pending = [];
  snap.debts.forEach(function (d) {
    pending.push('<li><span class="dl-date">' + ddayInfo(d.dueDate).text + '</span><div class="dl-main"><strong>대납 ' + won(d.amount) + '</strong><span>' + esc(d.title) + ' · 예정일 ' + fmtDate(d.dueDate) + '</span></div>' + statusBadge(d.status) + '</li>');
  });
  snap.changes.forEach(function (x) {
    pending.push('<li><span class="dl-date">' + ddayInfo(x.dueDate).text + '</span><div class="dl-main"><strong>' + esc(x.kind) + '</strong><span>' + esc(x.title) + ' · ' + fmtDate(x.dueDate) + '</span></div>' + statusBadge(x.status) + '</li>');
  });
  snap.accessories.forEach(function (a) {
    pending.push('<li><span class="dl-date">' + fmtShort(a.orderDate) + '</span><div class="dl-main"><strong>' + esc(a.item) + '</strong><span>악세사리 · ' + won(a.price) + '</span></div>' + statusBadge(a.status) + '</li>');
  });
  snap.cards.forEach(function (x) {
    pending.push('<li><span class="dl-date">' + fmtShort(x.date) + '</span><div class="dl-main"><strong>' + esc(x.kind) + '</strong><span>' + esc(x.title) + '</span></div>' + statusBadge(x.status) + '</li>');
  });
  snap.reservations.forEach(function (r) {
    pending.push('<li><span class="dl-date">' + fmtShort(r.date) + '</span><div class="dl-main"><strong>방문 예약</strong><span>' + esc(r.time || '') + ' · ' + esc(r.purpose) + '</span></div>' + statusBadge(r.status) + '</li>');
  });

  const activations = snap.activations.map(function (a) {
    return '<li><span class="dl-date">' + fmtDate(a.date) + '</span><div class="dl-main"><strong>' + esc(a.device) + '</strong><span>' + esc(a.type) + ' · ' + esc(a.plan || '') + (a.memo ? ' · ' + esc(a.memo) : '') + '</span></div>' + statusBadge(a.status || '개통완료') + '</li>';
  });

  const consults = snap.consults.slice(0, 6).map(function (s) {
    return '<li><span class="dl-date">' + fmtDate(s.date) + '</span><div class="dl-main"><strong>' + esc(s.channel) + '</strong><span>' + esc(s.content) + (s.nextAction ? ' · 다음: ' + esc(s.nextAction) : '') + '</span></div></li>';
  });

  /* 가족 관계 — 기존 고객과 연결돼 있으면 그 고객 상세로 바로 갈 수 있게 합니다. */
  const famLinked = familyCustomerOf(c);
  const familyTitle = famLinked ? customerFamilyText(famLinked.name, c.familyRelation) : String(c.family || '').trim();
  const familySection = famLinked
    ? '<div class="memo-box family-detail">' +
        '<div class="fd-line">👥 ' + esc(familyTitle) + ' <span class="badge ok no-dot">기존 고객 연결됨</span></div>' +
        '<div class="fd-sub">' + esc(formatPhone(famLinked.phone)) + (famLinked.birth ? ' · ' + esc(fmtDate(famLinked.birth)) : '') +
          ' · ' + esc(famLinked.status) + ' · ' + actCountBadgeHtml(famLinked) + '</div>' +
        '<button type="button" class="btn small soft" data-action="customer-detail" data-id="' + esc(famLinked.id) + '">' +
          esc(famLinked.name) + ' 고객 상세 보기 →</button>' +
      '</div>'
    : '<div class="memo-box">' + (familyTitle ? '👥 ' + esc(familyTitle) : '등록된 가족 관계가 없습니다.') + '</div>';

  const html = '' +
    '<div class="modal-head"><div style="flex:1"><h3>고객 상세</h3><p>성향부터 상담·개통 이력까지 한 번에 확인하세요.</p></div>' +
      '<button type="button" class="modal-close" data-close aria-label="닫기">✕</button></div>' +
    '<div class="modal-body">' +
      '<div class="profile-summary' + customerRepeatClass(c) + '">' +
        '<div class="avatar">' + avatarOf(c.name) + '</div>' +
        '<div class="ps-main"><div class="ps-name">' + esc(c.name) + ' ' + statusBadge(c.status) +
          (customerJoinType(c) ? ' <span class="badge ' + joinTypeTone(customerJoinType(c)) + ' no-dot">' + esc(customerJoinType(c)) + '</span>' : '') +
          ' ' + actCountBadgeHtml(c) + '</div>' +
          '<div class="ps-sub">' + esc(formatPhone(c.phone)) + (c.birth ? ' · ' + esc(fmtDate(c.birth)) : '') + ' · ' + esc(carrierPath(c)) + (c.joinDate ? ' · 가입 ' + fmtDate(c.joinDate) : '') + '</div>' +
          '<div class="tag-row" style="margin-top:5px">' + ((c.tags || []).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') || '<span class="muted-text">태그 없음</span>') + '</div>' +
        '</div>' +
        '<a class="btn small" href="tel:' + esc(digits(c.phone)) + '">📞 전화</a>' +
      '</div>' +

      '<div class="detail-section"><h4>성향 · 주의사항</h4><div class="memo-box">' + (c.memo ? esc(c.memo) : '등록된 메모가 없습니다.') + '</div></div>' +

      '<div class="detail-section"><h4>기고객 · 가족 관계</h4>' + familySection + '</div>' +

      '<div class="detail-section"><h4>마지막 개통 단말기</h4>' + (device
        ? '<ul class="detail-list"><li><span class="dl-date">' + fmtDate(device.date) + '</span><div class="dl-main"><strong>' + esc(device.device) + '</strong><span>' + esc(device.type) + (device.plan ? ' · ' + esc(device.plan) : '') + '</span></div></li></ul>'
        : '<div class="empty-mini">개통 이력이 없습니다.</div>') + '</div>' +

      '<div class="detail-section"><h4>진행 중 업무 (' + pending.length + ')</h4>' + list(pending, '진행 중인 업무가 없습니다.') + '</div>' +
      '<div class="detail-section"><h4>상담 이력</h4>' + list(consults, '상담 기록이 없습니다.') + '</div>' +
      '<div class="detail-section"><h4>개통 이력 (' + snap.activations.length + '회)</h4>' + list(activations, '개통 이력이 없습니다.') + '</div>' +
      '<div class="detail-section"><h4>메모</h4><p class="muted-text">' + (c.address ? '주소: ' + esc(c.address) + ' · ' : '') + (c.birth ? '생년월일: ' + fmtDate(c.birth) : '') + '</p></div>' +
    '</div>' +
    '<div class="modal-foot">' +
      (isAdmin() ? '<button class="btn danger left" data-action="customer-delete" data-id="' + c.id + '">삭제</button>' : '') +
      '<button class="btn" data-action="reservation-add" data-customer="' + c.id + '">방문 예약</button>' +
      '<button class="btn" data-action="consult-add" data-customer="' + c.id + '">상담 기록</button>' +
      '<button class="btn primary" data-action="customer-edit" data-id="' + c.id + '">정보 수정</button>' +
    '</div>';
  return html;
}

/* ------------------------------- 액션/폼 ------------------------------- */
ACTIONS['customer-add'] = function (el) {
  openCustomerForm(null, el.dataset.name || '');
};
ACTIONS['customer-edit'] = function (el) {
  const id = el.dataset.id;
  const c = customerById(id);
  if (!c) return;
  App.quickQuery = App.quickQuery || '';
  openCustomerForm(id);
};
ACTIONS['customer-detail'] = function (el) {
  openCustomerDetail(el.dataset.id);
};
ACTIONS['customer-detail-top'] = function (el) {
  openCustomerDetail(el.dataset.id);
};
ACTIONS['customer-filter'] = function (el) {
  App.customerFilter = el.dataset.filter || '전체';
  navigate('customers', { filter: App.customerFilter, view: App.customerView, month: App.customerMonth });
};
ACTIONS['join-type-pick'] = function (el) {
  const box = el.closest('[data-join-chips]');
  if (!box) return;
  const input = box.querySelector('input[type="hidden"]');
  const next = input && input.value === el.dataset.value ? '' : (el.dataset.value || '');
  if (input) input.value = next;
  box.querySelectorAll('[data-action="join-type-pick"]').forEach(function (b) {
    b.classList.toggle('on', b.dataset.value === next);
  });
};
ACTIONS['customer-view'] = function (el) {
  App.customerView = el.dataset.view || '전체';
  navigate('customers', { view: App.customerView, month: App.customerMonth, filter: App.customerFilter });
};
ACTIONS['customer-month'] = function (el) {
  App.customerView = '월별';
  App.customerMonth = shiftMonth(App.customerMonth || monthKey(todayISO()), Number(el.dataset.delta) || 0);
  navigate('customers', { view: '월별', month: App.customerMonth, filter: App.customerFilter });
};
ACTIONS['customer-year'] = function (el) {
  const cur = Number(String(App.customerMonth || monthKey(todayISO())).slice(0, 4));
  const year = cur + (Number(el.dataset.delta) || 0);
  App.customerView = '연간';
  App.customerMonth = year + '-' + String(App.customerMonth || monthKey(todayISO())).slice(5, 7);
  navigate('customers', { view: '연간', month: App.customerMonth, filter: App.customerFilter });
};
ACTIONS['customer-this-month'] = function () {
  App.customerView = '월별';
  App.customerMonth = monthKey(todayISO());
  navigate('customers', { view: '월별', month: App.customerMonth, filter: App.customerFilter });
};
ACTIONS['customer-month-open'] = function (el) {
  App.customerView = '월별';
  App.customerMonth = el.dataset.month || monthKey(todayISO());
  navigate('customers', { view: '월별', month: App.customerMonth, filter: App.customerFilter });
};
CHANGES['customer-month-pick'] = function (el) {
  if (!el.value) return;
  App.customerView = '월별';
  App.customerMonth = el.value;
  navigate('customers', { view: '월별', month: el.value, filter: App.customerFilter });
};
ACTIONS['customer-csv'] = function () {
  if (!DB.customers.length) { toast('내보낼 고객이 없습니다.', 'error'); return; }
  exportCustomersCSV();
  toast('고객 목록 CSV를 내려받았습니다.', 'ok');
};
ACTIONS['quick-clear'] = function () {
  App.quickQuery = '';
  const input = document.getElementById('quick-search');
  if (input) input.value = '';
  const clear = document.querySelector('[data-action="quick-clear"]');
  if (clear) clear.hidden = true;
  renderQuickResults('');
};
ACTIONS['quick-fill'] = function (el) {
  const q = el.dataset.q || '';
  App.quickQuery = q;
  const input = document.getElementById('quick-search');
  if (input) { input.value = q; input.focus(); }
  renderQuickResults(q);
};
ACTIONS['tag-suggest'] = function (el) {
  const form = el.closest('form');
  if (!form) return;
  const input = form.querySelector('input[name="tags"]');
  if (!input) return;
  const tags = splitTags(input.value);
  const tag = el.dataset.tag || '';
  if (tags.indexOf(tag) === -1) tags.push(tag);
  input.value = tags.join(', ');
};
ACTIONS['customer-archive'] = function (el) {
  const c = customerById(el.dataset.id);
  if (!c) return;
  if (c.status === '보관') {
    c.status = '정상';
    c.updatedAt = new Date().toISOString();
    persist(true); closeModal(); renderRoute();
    toast(c.name + ' 고객을 정상으로 되돌렸습니다.', 'ok');
    return;
  }
  if (!confirmDo(c.name + ' 고객을 보관 처리할까요?\n보관하면 목록에서 ‘보관’ 상태로 표시되고, 필요할 때 다시 되돌릴 수 있습니다.')) return;
  c.status = '보관';
  c.updatedAt = new Date().toISOString();
  persist(true); closeModal(); renderRoute();
  toast(c.name + ' 고객을 보관 처리했습니다.', 'ok');
};
ACTIONS['customer-delete'] = function (el) {
  if (!adminOnly('고객 삭제')) return;
  const c = customerById(el.dataset.id);
  if (!c) return;
  if (!confirmDo('[' + c.name + '] 고객을 완전히 삭제할까요?\n개통·상담·예약 등 연결된 기록도 함께 삭제되며 되돌릴 수 없습니다.')) return;
  DB.customers = DB.customers.filter(function (x) { return x.id !== c.id; });
  ['activations', 'changes', 'accessories', 'cards', 'reservations', 'consultations', 'events'].forEach(function (k) {
    DB[k] = DB[k].filter(function (x) { return x.customerId !== c.id; });
  });
  persist(true); closeModal(); renderRoute();
  toast(c.name + ' 고객과 연결 기록을 삭제했습니다.', 'ok');
};

/* 신규 고객 1명 저장 (고객 정보는 개통 건과 별개로 남습니다) */
function createCustomerRecord(vals) {
  vals = vals || {};
  const name = String(vals.name || '').trim();
  const phone = String(vals.phone || '').trim();
  if (!name || !phone) return null;
  const dup = DB.customers.find(function (c) { return digits(c.phone) === digits(phone); });
  if (dup && !confirmDo('같은 번호로 등록된 고객이 있습니다: ' + dup.name + ' 고객\n그래도 저장할까요?')) return null;
  const fam = familySaveValues(vals);
  const rec = {
    id: uid('c'),
    name: name,
    phone: formatPhone(phone),
    carrier: String(vals.currentCarrier || vals.carrier || 'SKT'),
    currentCarrier: String(vals.currentCarrier || vals.carrier || 'SKT'),
    prevCarrier: String(vals.prevCarrier || ''),
    joinType: JOIN_TYPES.indexOf(String(vals.joinType || '')) !== -1 ? String(vals.joinType) : '',
    family: fam.family,
    familyName: fam.familyName,
    familyRelation: fam.familyRelation,
    familyCustomerId: fam.familyCustomerId,
    status: '정상',
    tags: splitTags(vals.tags),
    memo: String(vals.memo || '').trim(),
    joinDate: String(vals.joinDate || todayISO()),
    birth: String(vals.birth || ''),
    address: String(vals.address || '').trim(),
    deviceName: String(vals.deviceName || '').trim(),
    deviceDate: String(vals.deviceDate || ''),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  DB.customers.push(rec);
  return rec;
}

/* 가족 고객 값 정리 — 연결된 고객이 있으면 그 이름을 쓰고, 기존 한 칸(c.family) 문자열도 같이 만듭니다.
   (구글 시트 백업·엑셀의 ‘기고객·가족관계’ 열은 지금처럼 이 글자를 그대로 씁니다.) */
function familySaveValues(vals) {
  vals = vals || {};
  const linked = vals.familyCustomerId ? customerById(String(vals.familyCustomerId)) : null;
  const relation = String(vals.familyRelation || '').trim();
  const typed = String(vals.familyName != null ? vals.familyName : (vals.family || '')).trim();
  const name = linked ? linked.name : typed;
  return {
    familyName: name,
    familyRelation: relation,
    familyCustomerId: linked ? linked.id : '',
    family: customerFamilyText(name, relation)
  };
}

/* 신규 고객 저장 직후 — 개통으로 이어가거나 상담만 기록합니다. */
function openCustomerNextStep(customer) {
  if (!customer) return;
  const name = esc(customer.name);
  const html = '' +
    '<div class="modal-head"><div style="flex:1"><h3>' + name + ' 고객을 등록했습니다</h3>' +
      '<p>이어서 할 일을 골라 주세요. 고객 정보는 이미 따로 저장되어 있습니다.</p></div>' +
      '<button type="button" class="modal-close" data-close aria-label="닫기">✕</button></div>' +
    '<div class="modal-body">' +
      '<div class="stack" style="gap:10px">' +
        '<div class="merge-option"><strong>📱 개통 등록으로 이어가기</strong>' +
          '<span>요금제·점수·기기·정산을 입력하는 개통 등록 화면이 열리고, 고객은 <b>' + name + '</b> 님으로 미리 선택됩니다.</span>' +
          '<button class="btn primary small" data-action="cust-next-activation" data-id="' + esc(customer.id) + '">개통 등록하기</button></div>' +
        '<div class="merge-option"><strong>💬 상담만 기록</strong>' +
          '<span>상담 메모를 적으면 오늘 날짜와 메모가 <b>상담·예약 → 상담 이력</b>에 자동으로 기록됩니다.</span>' +
          '<button class="btn small" data-action="cust-next-consult" data-id="' + esc(customer.id) + '">상담 메모 적기</button></div>' +
      '</div>' +
      '<p class="muted-text" style="margin-top:12px">지금 고르지 않고 [나중에]를 눌러도 고객은 저장된 상태로 남습니다.</p>' +
    '</div>' +
    '<div class="modal-foot"><button type="button" class="btn ghost" data-action="cust-next-later">나중에</button></div>';
  openModal(html, { focus: false });
}

ACTIONS['cust-next-activation'] = function (el) {
  const id = el.dataset.id || '';
  closeModal();
  openActivationForm(null, '무선', id);
};
ACTIONS['cust-next-consult'] = function (el) {
  const id = el.dataset.id || '';
  closeModal();
  openConsultForm(null, id, { focusContent: true });
};
ACTIONS['cust-next-later'] = function () {
  closeModal();
  navigate('customers', {});
};

FORMS['customer-save'] = function (form) {
  const fd = new FormData(form);
  const id = form.dataset.id || '';
  const name = String(fd.get('name') || '').trim();
  const phone = String(fd.get('phone') || '').trim();
  if (!name || !phone) { toast('이름과 연락처는 꼭 필요합니다.', 'error'); return; }
  const dup = DB.customers.find(function (c) { return c.id !== id && digits(c.phone) === digits(phone); });
  if (dup && !confirmDo('같은 번호로 등록된 고객이 있습니다: ' + dup.name + ' 고객\n그래도 저장할까요?')) return;

  const currentCarrier = String(fd.get('currentCarrier') || '');
  const fam = familySaveValues({
    familyName: fd.get('familyName'),
    familyRelation: fd.get('familyRelation'),
    familyCustomerId: fd.get('familyCustomerId')
  });
  const payload = {
    name: name,
    phone: formatPhone(phone),
    carrier: currentCarrier,
    currentCarrier: currentCarrier,
    prevCarrier: String(fd.get('prevCarrier') || ''),
    joinType: JOIN_TYPES.indexOf(String(fd.get('joinType') || '')) !== -1 ? String(fd.get('joinType')) : '',
    family: fam.family,
    familyName: fam.familyName,
    familyRelation: fam.familyRelation,
    familyCustomerId: fam.familyCustomerId,
    status: String(fd.get('status') || '정상'),
    tags: splitTags(fd.get('tags')),
    memo: String(fd.get('memo') || '').trim(),
    joinDate: String(fd.get('joinDate') || ''),
    birth: String(fd.get('birth') || ''),
    address: String(fd.get('address') || '').trim(),
    deviceName: String(fd.get('deviceName') || '').trim(),
    deviceDate: String(fd.get('deviceDate') || ''),
    updatedAt: new Date().toISOString()
  };

  if (id) {
    const c = customerById(id);
    if (!c) return;
    Object.assign(c, payload);
  } else {
    payload.id = uid('c');
    payload.createdAt = new Date().toISOString();
    DB.customers.push(payload);
  }
  persist(true);
  closeModal();
  if (!id) {
    // ① 고객 정보는 따로 저장 ② 저장 직후 개통 / 상담 중 하나를 고르게 합니다.
    const created = customerById(payload.id);
    App.quickQuery = name;
    App.customerFilter = '전체';
    App.customerListQuery = '';
    navigate('customers', {});
    toast(name + ' 고객을 등록했습니다.', 'ok');
    if (created) openCustomerNextStep(created);
    return;
  }
  renderRoute();
  toast('고객 정보를 수정했습니다.', 'ok');
};
