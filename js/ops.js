'use strict';
/* ==========================================================================
   개통 · 변경·해지·대납 · 악세사리 · 제휴카드/중고폰
   ========================================================================== */

VIEWS.ops = { render: renderOps, after: afterOps };

const OPS_TABS = ['무선 개통', '유선 개통', '변경·해지·대납', '악세사리', '제휴카드·중고폰'];

function opsTabCount(tab) {
  if (tab === '무선 개통') return DB.activations.filter(function (a) { return a.type === '무선'; }).length;
  if (tab === '유선 개통') return DB.activations.filter(function (a) { return a.type === '유선'; }).length;
  if (tab === '변경·해지·대납') return DB.changes.length;
  if (tab === '악세사리') return DB.accessories.length;
  return DB.cards.length;
}
function opsTabPending(tab) {
  if (tab === '변경·해지·대납') return DB.changes.filter(function (x) { return x.status === '대기'; }).length;
  if (tab === '악세사리') return DB.accessories.filter(function (x) { return x.status !== '전달완료'; }).length;
  if (tab === '제휴카드·중고폰') return DB.cards.filter(function (x) { return x.status === '미완료'; }).length;
  return 0;
}

function renderOps(params) {
  const tab = params.tab && OPS_TABS.indexOf(params.tab) !== -1 ? params.tab : (App.opsTab || '무선 개통');
  App.opsTab = tab;
  App.opsStatus = params.status || '전체';
  if (typeof params.kind === 'string') App.opsKind = params.kind;
  if (!App.opsKind) App.opsKind = '전체';
  if (tab !== '제휴카드·중고폰') App.opsKind = '전체';

  const tabsHtml = OPS_TABS.map(function (t) {
    const pending = opsTabPending(t);
    return '<button class="tab' + (t === tab ? ' active' : '') + '" data-action="ops-tab" data-tab="' + t + '">' + t +
      '<span class="cnt' + (pending ? ' hot' : '') + '">' + opsTabCount(t) + '</span></button>';
  }).join('');

  const addLabel = {
    '무선 개통': '+ 무선 개통',
    '유선 개통': '+ 유선 개통',
    '변경·해지·대납': '+ 변경·대납',
    '악세사리': '+ 악세사리 주문',
    '제휴카드·중고폰': '+ 제휴카드·중고폰'
  }[tab];

  const addKind = {
    '무선 개통': 'activation',
    '유선 개통': 'activation',
    '변경·해지·대납': 'change',
    '악세사리': 'accessory',
    '제휴카드·중고폰': 'card'
  }[tab];

  const counts = opsCounts();

  return '' +
    '<section class="page-head">' +
      '<div><h2>개통·변경·악세사리</h2><p class="page-sub">매장에서 처리할 업무를 한 곳에서 등록하고 상태를 바꿔 보세요.</p></div>' +
      '<div class="head-actions">' +
        '<button class="btn" data-action="go" data-route="dashboard" data-params=\'{}\'>오늘 현황 보기</button>' +
        '<button class="btn primary" data-action="ops-add" data-kind="' + addKind + '" data-type="' + (tab === '유선 개통' ? '유선' : '무선') + '">' + addLabel + '</button>' +
      '</div>' +
    '</section>' +

    '<div class="tabs">' + tabsHtml + '</div>' +

    (tab === '변경·해지·대납'
      ? '<div class="stat-grid stat-grid-3">' +
          '<div class="stat-card"><div><span class="stat-label">대납 대기</span><strong class="stat-value">' + counts.debtWait + '<span>건</span></strong></div></div>' +
          '<div class="stat-card"><div><span class="stat-label">기한 초과</span><strong class="stat-value" style="color:var(--danger)">' + counts.debtOverdue + '<span>건</span></strong></div></div>' +
          '<div class="stat-card"><div><span class="stat-label">요금제 변경·해지 대기</span><strong class="stat-value">' + (counts.changePlan + counts.changeCancel) + '<span>건</span></strong></div></div>' +
        '</div>'
      : '') +

    '<section class="card">' +
      '<div class="filter-bar">' +
        opsFilters(tab) +
        '<div class="right">' +
          (tab === '제휴카드·중고폰'
            ? '<select class="status-select" data-change="ops-kind"><option value="전체"' + (App.opsKind === '전체' ? ' selected' : '') + '>전체 구분</option><option value="제휴카드"' + (App.opsKind === '제휴카드' ? ' selected' : '') + '>제휴카드</option><option value="중고폰"' + (App.opsKind === '중고폰' ? ' selected' : '') + '>중고폰</option></select>'
            : '') +
          '<input class="search-input" id="ops-search" type="search" placeholder="고객·품목 검색" value="' + esc(App.opsQuery || '') + '" aria-label="업무 검색">' +
        '</div>' +
      '</div>' +
      '<div class="table-wrap">' + opsTable(tab) + '</div>' +
    '</section>';
}

function opsFilters(tab) {
  const status = App.opsStatus || '전체';
  let list;
  if (tab === '무선 개통' || tab === '유선 개통') {
    const type = tab === '무선 개통' ? '무선' : '유선';
    const items = DB.activations.filter(function (a) { return a.type === type; });
    list = [
      { key: '전체', n: items.length },
      { key: '진행중', n: items.filter(function (a) { return a.status === '진행중'; }).length },
      { key: '개통완료', n: items.filter(function (a) { return a.status === '개통완료'; }).length }
    ];
  } else if (tab === '변경·해지·대납') {
    const t = todayISO();
    list = [
      { key: '전체', n: DB.changes.length },
      { key: '대기', n: DB.changes.filter(function (x) { return x.status === '대기'; }).length },
      { key: '기한 초과', n: DB.changes.filter(function (x) { return x.status === '대기' && x.dueDate && x.dueDate < t; }).length },
      { key: '완료', n: DB.changes.filter(function (x) { return x.status === '완료'; }).length }
    ];
  } else if (tab === '악세사리') {
    list = [{ key: '전체', n: DB.accessories.length }].concat(ACC_STATUSES.map(function (s) {
      return { key: s, n: DB.accessories.filter(function (a) { return a.status === s; }).length };
    }));
  } else {
    list = [
      { key: '전체', n: DB.cards.length },
      { key: '미완료', n: DB.cards.filter(function (c) { return c.status === '미완료'; }).length },
      { key: '완료', n: DB.cards.filter(function (c) { return c.status === '완료'; }).length }
    ];
  }
  return '<div class="filter-chips">' + list.map(function (f) {
    return '<button class="chip' + (status === f.key ? ' active' : '') + '" data-action="ops-filter" data-status="' + f.key + '">' + f.key + ' <span class="cnt">' + f.n + '</span></button>';
  }).join('') + '</div>';
}

function opsRows() {
  const tab = App.opsTab;
  const status = App.opsStatus || '전체';
  const kind = App.opsKind || '전체';
  const q = String(App.opsQuery || '').trim();
  const t = todayISO();

  const matchQ = function (customerId, extra) {
    if (!q) return true;
    return customerName(customerId).indexOf(q) !== -1 || String(extra || '').indexOf(q) !== -1;
  };

  if (tab === '무선 개통' || tab === '유선 개통') {
    const type = tab === '무선 개통' ? '무선' : '유선';
    const list = DB.activations.filter(function (a) { return a.type === type; })
      .filter(function (a) { return status === '전체' || (a.status || '개통완료') === status; })
      .filter(function (a) { return matchQ(a.customerId, a.device + ' ' + a.plan + ' ' + a.number); })
      .sort(byDateDesc('date'));

    if (!list.length) return '<tr><td colspan="7" style="padding:0">' + emptyState('📱', '등록된 ' + tab + '이 없습니다', tab + '을 등록하면 대시보드 월별 현황에 자동으로 집계됩니다.', '<button class="btn primary small" data-action="ops-add" data-kind="activation" data-type="' + type + '">+ ' + tab + ' 등록</button>') + '</td></tr>';

    return list.map(function (a) {
      return '<tr>' +
        '<td class="cell-main" data-label=""><div class="cell-customer"><div class="avatar sm">' + avatarOf(customerName(a.customerId)) + '</div>' +
          '<div><div class="cc-name">' + esc(customerName(a.customerId)) + '</div><div class="muted-text" style="font-size:11px">' + esc(formatPhone((customerById(a.customerId) || {}).phone || '')) + '</div></div></div></td>' +
        '<td data-label="단말기"><strong>' + esc(a.device) + '</strong></td>' +
        '<td data-label="요금제">' + esc(a.plan || '—') + '</td>' +
        '<td data-label="번호" style="font-variant-numeric:tabular-nums">' + esc(a.number || '—') + '</td>' +
        '<td data-label="개통일">' + fmtDate(a.date) + '</td>' +
        '<td data-label="상태">' + statusSelect('activation', a.id, a.status || '개통완료', ['진행중', '개통완료']) + '</td>' +
        '<td class="row-actions-cell" data-label=""><div class="row-actions">' +
          '<button class="icon-mini" data-action="ops-edit" data-kind="activation" data-id="' + a.id + '" title="수정">' + iconEdit() + '</button>' +
          '<button class="icon-mini" data-action="ops-delete" data-kind="activation" data-id="' + a.id + '" title="삭제">' + iconTrash() + '</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');
  }

  if (tab === '변경·해지·대납') {
    const list = DB.changes
      .filter(function (x) { return status === '전체' || (status === '기한 초과' ? (x.status === '대기' && x.dueDate && x.dueDate < t) : x.status === status); })
      .filter(function (x) { return matchQ(x.customerId, x.title + ' ' + x.kind + ' ' + (x.amount || '')); })
      .sort(function (a, b) {
        if (a.status !== b.status) return a.status === '대기' ? -1 : 1;
        return String(a.dueDate || '').localeCompare(String(b.dueDate || ''));
      });

    if (!list.length) return '<tr><td colspan="7" style="padding:0">' + emptyState('💸', '해당하는 변경·대납 업무가 없습니다', '요금제 변경, 해지, 대납, A/S를 등록해 두면 예정일과 기한 초과를 자동으로 알려드립니다.', '<button class="btn primary small" data-action="ops-add" data-kind="change">+ 변경·대납 등록</button>') + '</td></tr>';

    return list.map(function (x) {
      const overdue = x.status === '대기' && x.dueDate && x.dueDate < t;
      const info = ddayInfo(x.dueDate);
      return '<tr' + (overdue ? ' class="row-warn"' : '') + '>' +
        '<td class="cell-main" data-label=""><div class="cell-customer"><div class="avatar sm">' + avatarOf(customerName(x.customerId)) + '</div>' +
          '<div><div class="cc-name">' + esc(customerName(x.customerId)) + '</div><div class="muted-text" style="font-size:11px">' + esc((customerById(x.customerId) || {}).carrier || '') + '</div></div></div></td>' +
        '<td data-label="구분">' + statusBadge(x.kind) + '</td>' +
        '<td data-label="내용" class="consult-text"><div class="dl-main"><strong style="font-size:12.5px">' + esc(x.title) + '</strong>' + (x.memo ? '<span style="display:block;color:var(--muted);font-size:11.5px">' + esc(x.memo) + '</span>' : '') + '</div></td>' +
        '<td data-label="예정일"><span class="due-cell ' + dueClass(x.dueDate, x.status) + '">' + fmtDate(x.dueDate) +
          '<b>' + (x.status === '완료' ? '완료' : (overdue ? '기한 초과 · ' + info.text : info.text)) + '</b></span></td>' +
        '<td data-label="금액">' + (Number(x.amount) ? won(x.amount) : '<span class="muted-text">—</span>') + '</td>' +
        '<td data-label="상태">' + statusSelect('change', x.id, x.status, ['대기', '완료']) + '</td>' +
        '<td class="row-actions-cell" data-label=""><div class="row-actions">' +
          '<button class="icon-mini" data-action="ops-edit" data-kind="change" data-id="' + x.id + '" title="수정">' + iconEdit() + '</button>' +
          '<button class="icon-mini" data-action="ops-delete" data-kind="change" data-id="' + x.id + '" title="삭제">' + iconTrash() + '</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');
  }

  if (tab === '악세사리') {
    const list = DB.accessories
      .filter(function (a) { return status === '전체' || a.status === status; })
      .filter(function (a) { return matchQ(a.customerId, a.item); })
      .sort(function (a, b) {
        const order = { '주문접수': 0, '도착완료': 1, '전달완료': 2 };
        if (a.status !== b.status) return (order[a.status] || 9) - (order[b.status] || 9);
        return String(b.orderDate || '').localeCompare(String(a.orderDate || ''));
      });

    if (!list.length) return '<tr><td colspan="6" style="padding:0">' + emptyState('📦', '등록된 악세사리가 없습니다', '주문접수 → 도착완료 → 전달완료 순서로 상태를 관리할 수 있습니다.', '<button class="btn primary small" data-action="ops-add" data-kind="accessory">+ 악세사리 주문</button>') + '</td></tr>';

    return list.map(function (a) {
      return '<tr' + (a.status === '도착완료' ? ' class="row-warn"' : (a.status === '전달완료' ? ' class="row-done"' : '')) + '>' +
        '<td class="cell-main" data-label=""><div class="cell-customer"><div class="avatar sm">' + avatarOf(customerName(a.customerId)) + '</div>' +
          '<div><div class="cc-name">' + esc(customerName(a.customerId)) + '</div><div class="muted-text" style="font-size:11px">' + esc(formatPhone((customerById(a.customerId) || {}).phone || '')) + '</div></div></div></td>' +
        '<td data-label="품목"><strong>' + esc(a.item) + '</strong>' + (a.memo ? '<br><span class="muted-text" style="font-size:11px">' + esc(a.memo) + '</span>' : '') + '</td>' +
        '<td data-label="주문일">' + fmtDate(a.orderDate) + '</td>' +
        '<td data-label="금액">' + won(a.price) + '</td>' +
        '<td data-label="상태">' + statusSelect('accessory', a.id, a.status, ACC_STATUSES) + '</td>' +
        '<td class="row-actions-cell" data-label=""><div class="row-actions">' +
          '<button class="icon-mini" data-action="ops-edit" data-kind="accessory" data-id="' + a.id + '" title="수정">' + iconEdit() + '</button>' +
          '<button class="icon-mini" data-action="ops-delete" data-kind="accessory" data-id="' + a.id + '" title="삭제">' + iconTrash() + '</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');
  }

  const list = DB.cards
    .filter(function (c) { return status === '전체' || c.status === status; })
    .filter(function (c) { return kind === '전체' || c.kind === kind; })
    .filter(function (c) { return matchQ(c.customerId, c.title + ' ' + c.kind); })
    .sort(function (a, b) {
      if (a.status !== b.status) return a.status === '미완료' ? -1 : 1;
      return String(b.date || '').localeCompare(String(a.date || ''));
    });

  if (!list.length) return '<tr><td colspan="6" style="padding:0">' + emptyState('💳', '등록된 제휴카드·중고폰 업무가 없습니다', '발급 신청이나 매입 견적을 등록하고 완료 여부를 관리하세요.', '<button class="btn primary small" data-action="ops-add" data-kind="card">+ 제휴카드·중고폰</button>') + '</td></tr>';

  return list.map(function (c) {
    return '<tr' + (c.status === '완료' ? ' class="row-done"' : '') + '>' +
      '<td class="cell-main" data-label=""><div class="cell-customer"><div class="avatar sm">' + avatarOf(customerName(c.customerId)) + '</div>' +
        '<div><div class="cc-name">' + esc(customerName(c.customerId)) + '</div><div class="muted-text" style="font-size:11px">' + esc((customerById(c.customerId) || {}).carrier || '') + '</div></div></div></td>' +
      '<td data-label="구분">' + statusBadge(c.kind) + '</td>' +
      '<td data-label="내용"><strong>' + esc(c.title) + '</strong>' + (c.memo ? '<br><span class="muted-text" style="font-size:11px">' + esc(c.memo) + '</span>' : '') + '</td>' +
      '<td data-label="등록일">' + fmtDate(c.date) + '</td>' +
      '<td data-label="상태">' + statusSelect('card', c.id, c.status, ['미완료', '완료']) + '</td>' +
      '<td class="row-actions-cell" data-label=""><div class="row-actions">' +
        '<button class="icon-mini" data-action="ops-edit" data-kind="card" data-id="' + c.id + '" title="수정">' + iconEdit() + '</button>' +
        '<button class="icon-mini" data-action="ops-delete" data-kind="card" data-id="' + c.id + '" title="삭제">' + iconTrash() + '</button>' +
      '</div></td>' +
    '</tr>';
  }).join('');
}

function opsTable(tab) {
  const head = {
    '무선 개통': ['고객', '단말기', '요금제', '번호', '개통일', '상태', ''],
    '유선 개통': ['고객', '상품', '요금제', '번호', '개통일', '상태', ''],
    '변경·해지·대납': ['고객', '구분', '내용', '예정일', '금액', '상태', ''],
    '악세사리': ['고객', '품목', '주문일', '금액', '상태', ''],
    '제휴카드·중고폰': ['고객', '구분', '내용', '등록일', '상태', '']
  }[tab];
  return '<table class="table table-stack"><thead><tr>' + head.map(function (h, i) {
    return '<th' + (i === head.length - 1 ? ' style="text-align:right"' : '') + '>' + h + '</th>';
  }).join('') + '</tr></thead><tbody id="ops-rows">' + opsRows() + '</tbody></table>';
}

function iconEdit() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
}
function iconTrash() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>';
}
function statusSelect(kind, id, value, options) {
  return '<select class="status-select" data-change="ops-status" data-kind="' + kind + '" data-id="' + id + '">' +
    options.map(function (o) { return '<option value="' + esc(o) + '"' + (o === value ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') +
    '</select>';
}

function afterOps() {
  const search = document.getElementById('ops-search');
  if (search) {
    search.oninput = function () {
      App.opsQuery = search.value;
      const rows = document.getElementById('ops-rows');
      if (rows) rows.innerHTML = opsRows();
    };
  }
}

ACTIONS['ops-tab'] = function (el) {
  App.opsTab = el.dataset.tab;
  App.opsStatus = '전체';
  App.opsQuery = '';
  navigate('ops', { tab: el.dataset.tab });
};
ACTIONS['ops-filter'] = function (el) {
  App.opsStatus = el.dataset.status || '전체';
  navigate('ops', { tab: App.opsTab, status: App.opsStatus });
};

CHANGES['ops-status'] = function (el) {
  const kind = el.dataset.kind;
  const id = el.dataset.id;
  const value = el.value;
  let label = '';
  if (kind === 'activation') {
    const a = DB.activations.find(function (x) { return x.id === id; });
    if (!a) return;
    a.status = value;
    label = a.device;
  } else if (kind === 'change') {
    const x = DB.changes.find(function (c) { return c.id === id; });
    if (!x) return;
    x.status = value;
    x.doneAt = value === '완료' ? todayISO() : '';
    label = x.title;
  } else if (kind === 'accessory') {
    const a = DB.accessories.find(function (x) { return x.id === id; });
    if (!a) return;
    a.status = value;
    label = a.item;
  } else if (kind === 'card') {
    const c = DB.cards.find(function (x) { return x.id === id; });
    if (!c) return;
    c.status = value;
    label = c.title;
  }
  persist(true);
  renderRoute();
  toast(label + ' · ' + value + '로 변경했습니다.', 'ok');
};

CHANGES['ops-kind'] = function (el) {
  App.opsKind = el.value;
  const rows = document.getElementById('ops-rows');
  if (rows) rows.innerHTML = opsRows();
};

function openOpsForm(kind, id, type) {
  if (!DB.customers.length) {
    toast('먼저 고객을 등록해 주세요.', 'error');
    navigate('customers', {});
    return;
  }
  const isActivation = kind === 'activation';
  const rec = id
    ? (kind === 'activation' ? DB.activations : kind === 'change' ? DB.changes : kind === 'accessory' ? DB.accessories : DB.cards).find(function (x) { return x.id === id; })
    : null;
  const typeLabel = type || (rec ? rec.type : '무선') || '무선';
  const title = rec ? '수정' : '등록';
  let headTitle = '';
  let fields = '';

  if (isActivation) {
    headTitle = typeLabel + ' 개통 ' + title;
    fields = '<div class="form-grid">' +
        '<label class="field"><span>고객 <em>*</em></span><select name="customerId" required>' + customerOptions(rec ? rec.customerId : '') + '</select></label>' +
        field('단말기 / 상품', 'device', rec ? rec.device : '', { required: true, placeholder: typeLabel === '유선' ? '예) 기가 인터넷 + TV' : '예) 갤럭시 S24 울트라' }) +
        field('요금제', 'plan', rec ? rec.plan : '', { placeholder: '예) 5G 시그니처' }) +
        field('번호', 'number', rec ? rec.number : '', { placeholder: '010-0000-0000' }) +
        field('개통일', 'date', rec ? rec.date : todayISO(), { type: 'date', required: true }) +
        selectField('상태', 'status', rec ? (rec.status || '개통완료') : '개통완료', ['진행중', '개통완료']) +
      '</div>' + textareaField('메모', 'memo', rec ? rec.memo : '', { rows: 2, placeholder: '사은품·약속 사항 등' });
  } else if (kind === 'change') {
    headTitle = '변경·해지·대납 ' + title;
    fields = '<div class="form-grid">' +
        '<label class="field"><span>고객 <em>*</em></span><select name="customerId" required>' + customerOptions(rec ? rec.customerId : '') + '</select></label>' +
        selectField('구분', 'kind', rec ? rec.kind : '대납', CHANGE_KINDS) +
        field('내용', 'title', rec ? rec.title : '', { required: true, placeholder: '예) 11월 요금 대납 / 5G 슬림 → 베이직' }) +
        field('예정일', 'dueDate', rec ? rec.dueDate : addDays(todayISO(), 1), { type: 'date', required: true }) +
        field('금액 (대납)', 'amount', rec ? rec.amount : '', { type: 'number', placeholder: '0' }) +
        selectField('상태', 'status', rec ? rec.status : '대기', ['대기', '완료']) +
      '</div>' + textareaField('메모', 'memo', rec ? rec.memo : '', { rows: 2, placeholder: '처리 조건이나 안내 사항' });
  } else if (kind === 'accessory') {
    headTitle = '악세사리 주문 ' + title;
    fields = '<div class="form-grid">' +
        '<label class="field"><span>고객 <em>*</em></span><select name="customerId" required>' + customerOptions(rec ? rec.customerId : '') + '</select></label>' +
        field('품목', 'item', rec ? rec.item : '', { required: true, placeholder: '예) 갤럭시 S24 투명 케이스' }) +
        field('금액', 'price', rec ? rec.price : '', { type: 'number', placeholder: '0' }) +
        field('주문일', 'orderDate', rec ? rec.orderDate : todayISO(), { type: 'date', required: true }) +
        selectField('상태', 'status', rec ? rec.status : '주문접수', ACC_STATUSES) +
      '</div>' + textareaField('메모', 'memo', rec ? rec.memo : '', { rows: 2, placeholder: '색상·수량 등' });
  } else {
    headTitle = '제휴카드·중고폰 ' + title;
    fields = '<div class="form-grid">' +
        '<label class="field"><span>고객 <em>*</em></span><select name="customerId" required>' + customerOptions(rec ? rec.customerId : '') + '</select></label>' +
        selectField('구분', 'kind', rec ? rec.kind : '제휴카드', ['제휴카드', '중고폰']) +
        field('내용', 'title', rec ? rec.title : '', { required: true, placeholder: '예) 우리카드 발급 신청 / 아이폰 13 매입' }) +
        field('등록일', 'date', rec ? rec.date : todayISO(), { type: 'date', required: true }) +
        selectField('상태', 'status', rec ? rec.status : '미완료', ['미완료', '완료']) +
      '</div>' + textareaField('메모', 'memo', rec ? rec.memo : '', { rows: 2, placeholder: '필요 서류·확인 사항' });
  }

  const body = '' +
    '<div class="modal-head"><div style="flex:1"><h3>' + esc(headTitle) + '</h3><p>등록하면 대시보드와 오늘 알림에 바로 반영됩니다.</p></div>' +
      '<button type="button" class="modal-close" data-close aria-label="닫기">✕</button></div>' +
    '<form data-form="ops-save" data-kind="' + kind + '" data-id="' + (rec ? rec.id : '') + '"' + (isActivation ? ' data-type="' + typeLabel + '"' : '') + '>' +
      '<div class="modal-body">' + fields + '</div>' +
      '<div class="modal-foot">' +
        '<button type="button" class="btn ghost" data-close>취소</button>' +
        '<button type="submit" class="btn primary">저장</button>' +
      '</div>' +
    '</form>';
  openModal(body);
}

ACTIONS['ops-add'] = function (el) {
  openOpsForm(el.dataset.kind || 'activation', null, el.dataset.type || '무선');
};
ACTIONS['ops-edit'] = function (el) {
  const kind = el.dataset.kind;
  const type = kind === 'activation' ? (function () {
    const a = DB.activations.find(function (x) { return x.id === el.dataset.id; });
    return a ? a.type : '무선';
  })() : '';
  openOpsForm(kind, el.dataset.id, type);
};
ACTIONS['ops-delete'] = function (el) {
  const kind = el.dataset.kind;
  const id = el.dataset.id;
  const store = kind === 'activation' ? DB.activations : kind === 'change' ? DB.changes : kind === 'accessory' ? DB.accessories : DB.cards;
  const rec = store.find(function (x) { return x.id === id; });
  if (!rec) return;
  const label = rec.title || rec.device || rec.item || '항목';
  if (!confirmDo('[' + label + '] 항목을 삭제할까요?\n삭제하면 되돌릴 수 없습니다.')) return;
  if (kind === 'activation') DB.activations = DB.activations.filter(function (x) { return x.id !== id; });
  else if (kind === 'change') DB.changes = DB.changes.filter(function (x) { return x.id !== id; });
  else if (kind === 'accessory') DB.accessories = DB.accessories.filter(function (x) { return x.id !== id; });
  else DB.cards = DB.cards.filter(function (x) { return x.id !== id; });
  persist(true); closeModal(); renderRoute();
  toast('삭제했습니다.', 'ok');
};

FORMS['ops-save'] = function (form) {
  const fd = new FormData(form);
  const kind = form.dataset.kind;
  const id = form.dataset.id || '';
  const customerId = String(fd.get('customerId') || '');
  if (!customerId) { toast('고객을 선택해 주세요.', 'error'); return; }

  if (kind === 'activation') {
    const type = form.dataset.type || '무선';
    const payload = {
      customerId: customerId,
      type: type,
      device: String(fd.get('device') || '').trim(),
      plan: String(fd.get('plan') || '').trim(),
      number: formatPhone(String(fd.get('number') || '')),
      date: String(fd.get('date') || todayISO()),
      status: String(fd.get('status') || '개통완료'),
      memo: String(fd.get('memo') || '').trim()
    };
    if (!payload.device) { toast('단말기(상품)를 입력해 주세요.', 'error'); return; }
    if (id) {
      const a = DB.activations.find(function (x) { return x.id === id; });
      if (!a) return;
      Object.assign(a, payload);
    } else {
      payload.id = uid('a');
      DB.activations.push(payload);
      syncCustomerDevice(payload);
    }
  } else if (kind === 'change') {
    const payload = {
      customerId: customerId,
      kind: String(fd.get('kind') || '대납'),
      title: String(fd.get('title') || '').trim(),
      amount: Number(fd.get('amount') || 0) || 0,
      dueDate: String(fd.get('dueDate') || ''),
      status: String(fd.get('status') || '대기'),
      memo: String(fd.get('memo') || '').trim()
    };
    if (!payload.title) { toast('내용을 입력해 주세요.', 'error'); return; }
    payload.doneAt = payload.status === '완료' ? todayISO() : '';
    if (id) {
      const x = DB.changes.find(function (c) { return c.id === id; });
      if (!x) return;
      Object.assign(x, payload);
    } else {
      payload.id = uid('ch');
      payload.createdAt = new Date().toISOString();
      DB.changes.push(payload);
    }
  } else if (kind === 'accessory') {
    const payload = {
      customerId: customerId,
      item: String(fd.get('item') || '').trim(),
      price: Number(fd.get('price') || 0) || 0,
      orderDate: String(fd.get('orderDate') || todayISO()),
      status: String(fd.get('status') || '주문접수'),
      memo: String(fd.get('memo') || '').trim()
    };
    if (!payload.item) { toast('품목을 입력해 주세요.', 'error'); return; }
    if (id) {
      const a = DB.accessories.find(function (x) { return x.id === id; });
      if (!a) return;
      Object.assign(a, payload);
    } else {
      payload.id = uid('x');
      payload.createdAt = new Date().toISOString();
      DB.accessories.push(payload);
    }
  } else {
    const payload = {
      customerId: customerId,
      kind: String(fd.get('kind') || '제휴카드'),
      title: String(fd.get('title') || '').trim(),
      date: String(fd.get('date') || todayISO()),
      status: String(fd.get('status') || '미완료'),
      memo: String(fd.get('memo') || '').trim()
    };
    if (!payload.title) { toast('내용을 입력해 주세요.', 'error'); return; }
    if (id) {
      const c = DB.cards.find(function (x) { return x.id === id; });
      if (!c) return;
      Object.assign(c, payload);
    } else {
      payload.id = uid('cd');
      payload.createdAt = new Date().toISOString();
      DB.cards.push(payload);
    }
  }

  persist(true); closeModal(); renderRoute();
  toast(id ? '수정했습니다.' : '등록했습니다.', 'ok');
};

function syncCustomerDevice(activation) {
  const c = customerById(activation.customerId);
  if (!c) return;
  const latest = lastActivation(activation.customerId);
  if (latest && latest.id === activation.id) {
    c.deviceName = activation.device;
    c.deviceDate = activation.date;
    c.updatedAt = new Date().toISOString();
  }
}
