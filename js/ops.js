'use strict';
/* ==========================================================================
   개통 · 변경·해지·대납 · 악세사리 · 제휴카드/중고폰
   + 개통 정산 원장 (단가표 연동 · 정책 8슬롯 · 마진/세금 자동계산)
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
function isActTab(tab) { return tab === '무선 개통' || tab === '유선 개통'; }
function hasSettle(a) {
  return !!a && (a.listPrice != null || (Array.isArray(a.rebates) && a.rebates.length > 0));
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
  const actType = tab === '유선 개통' ? '유선' : '무선';

  return '' +
    '<section class="page-head">' +
      '<div><h2>개통·변경·악세사리</h2><p class="page-sub">매장에서 처리할 업무를 한 곳에서 등록하고 상태를 바꿔 보세요. 개통 건은 단가표·정책과 연결해 마진까지 자동으로 계산합니다.</p></div>' +
      '<div class="head-actions">' +
        (isActTab(tab)
          ? '<button class="btn small" data-action="ops-export" data-type="' + actType + '">정산 엑셀(CSV) 내보내기</button>' +
            '<a class="btn small ghost" href="#/policies">정책·단가 보기</a>'
          : '<button class="btn" data-action="go" data-route="dashboard" data-params=\'{}\'>오늘 현황 보기</button>') +
        '<button class="btn primary" data-action="ops-add" data-kind="' + addKind + '" data-type="' + actType + '">' + addLabel + '</button>' +
      '</div>' +
    '</section>' +

    '<div class="tabs">' + tabsHtml + '</div>' +

    (isActTab(tab) ? activationSummaryHtml(actType) : '') +

    (tab === '변경·해지·대납'
      ? '<div class="stat-grid stat-grid-3">' +
          '<div class="stat-card"><div><span class="stat-label">대납 대기</span><strong class="stat-value">' + counts.debtWait + '<span>건</span></strong></div></div>' +
          '<div class="stat-card"><div><span class="stat-label">기한 초과</span><strong class="stat-value" style="color:var(--danger)">' + counts.debtOverdue + '<span>건</span></strong></div></div>' +
          '<div class="stat-card"><div><span class="stat-label">요금제 변경·해지 대기</span><strong class="stat-value">' + (counts.changePlan + counts.changeCancel) + '<span>건</span></strong></div></div>' +
        '</div>'
      : '') +

    (tab === '제휴카드·중고폰' ? usedPhoneSummaryHtml() : '') +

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

/* ----------------------------- 정산 요약 카드 ----------------------------- */
function activationSummaryHtml(type) {
  const list = DB.activations.filter(function (a) { return (a.type || '무선') === type; });
  const t = actTotals(list);
  const settled = list.filter(hasSettle).length;
  const avg = t.count ? Math.round(t.margin / t.count) : 0;
  return '<div class="stat-grid">' +
    '<div class="stat-card"><div><span class="stat-label">' + type + ' 개통 건수</span><strong class="stat-value">' + t.count + '<span>건</span></strong>' +
      '<span class="stat-delta">정산 입력 ' + settled + '건</span></div></div>' +
    '<div class="stat-card"><div><span class="stat-label">점수</span><strong class="stat-value">' + t.score + '<span>점</span></strong>' +
      '<span class="stat-delta">건당 평균 ' + (t.count ? (Math.round(t.score / t.count * 10) / 10) : 0) + '점</span></div></div>' +
    '<div class="stat-card"><div><span class="stat-label">총 마진 합계 (세후)</span><strong class="stat-value ' + (t.margin < 0 ? 'neg' : '') + '">' + Number(t.margin).toLocaleString('ko-KR') + '<span>원</span></strong>' +
      '<span class="stat-delta">세전 ' + Number(t.beforeTax).toLocaleString('ko-KR') + '원</span></div></div>' +
    '<div class="stat-card"><div><span class="stat-label">세금 합계 (' + taxRatePct() + '%)</span><strong class="stat-value">' + Number(t.tax).toLocaleString('ko-KR') + '<span>원</span></strong>' +
      '<span class="stat-delta">리베 합계 ' + Number(t.rebate).toLocaleString('ko-KR') + '원</span></div></div>' +
    '</div>';
}

/* ------------------------- 중고폰 매입·매출 요약 카드 ------------------------- */
function usedPhoneSummaryHtml() {
  const t = usedPhoneTotals();
  const money = function (v) { return Number(v).toLocaleString('ko-KR'); };
  const rateText = t.buy > 0
    ? '매입 대비 ' + t.rate + '%' + (t.diff < 0 ? ' (손실)' : ' (이익)')
    : '매입단가를 넣으면 마진율이 계산됩니다';
  const missingText = t.missing
    ? '매입단가·수납 금액을 채워 주세요'
    : (t.count ? '모든 건에 금액이 들어 있습니다' : '중고폰을 등록하면 여기에 합계가 나옵니다');
  return '<div class="stat-grid stat-grid-4">' +
    '<div class="stat-card"><span class="stat-ico green">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v11"/><path d="M7.5 10L12 14.5 16.5 10"/><path d="M4 20h16"/></svg>' +
    '</span><div><span class="stat-label">중고폰 매입 합계</span>' +
      '<strong class="stat-value">' + money(t.buy) + '<span>원</span></strong>' +
      '<span class="stat-delta">중고폰 ' + t.count + '건 · 완료 ' + t.done + '건</span></div></div>' +
    '<div class="stat-card"><span class="stat-ico violet">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/></svg>' +
    '</span><div><span class="stat-label">수납·송금 합계 (매출)</span>' +
      '<strong class="stat-value">' + money(t.settle) + '<span>원</span></strong>' +
      '<span class="stat-delta">송금 ' + money(t.send) + '원 · 할부수납 ' + money(t.install) + '원</span></div></div>' +
    '<div class="stat-card"><span class="stat-ico amber">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 7-7"/><path d="M17 8h4v4"/></svg>' +
    '</span><div><span class="stat-label">차액 (매출 − 매입)</span>' +
      '<strong class="stat-value' + (t.diff < 0 ? ' neg' : '') + '">' + money(t.diff) + '<span>원</span></strong>' +
      '<span class="stat-delta">' + rateText + '</span></div></div>' +
    '<div class="stat-card"><span class="stat-ico">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5"/><path d="M12 16.5h.01"/></svg>' +
    '</span><div><span class="stat-label">금액 미입력</span>' +
      '<strong class="stat-value">' + t.missing + '<span>건</span></strong>' +
      '<span class="stat-delta">' + missingText + '</span></div></div>' +
    '</div>';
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

/* ----------------------------- 개통 목록(정산 열) ----------------------------- */
function activationList(type) {
  const status = App.opsStatus || '전체';
  const q = String(App.opsQuery || '').trim();
  return DB.activations.filter(function (a) { return (a.type || '무선') === type; })
    .filter(function (a) { return status === '전체' || (a.status || '개통완료') === status; })
    .filter(function (a) {
      if (!q) return true;
      const hay = [
        customerName(a.customerId), a.device, a.plan, a.number, a.model, a.petname, a.seller, a.memo
      ].join(' ');
      return hay.indexOf(q) !== -1;
    })
    .sort(byDateDesc('date'));
}

function moneyCell(n, mark) {
  const v = Number(n) || 0;
  if (!mark) return v ? won(v) : '<span class="muted-text">—</span>';
  return '<span class="money ' + (v < 0 ? 'neg' : (v > 0 ? 'pos' : 'zero')) + '">' + (v < 0 ? '-' : '') + Math.abs(v).toLocaleString('ko-KR') + '원</span>';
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
    const list = activationList(type);

    if (!list.length) return '<tr><td colspan="11" style="padding:0">' + emptyState('📱', '등록된 ' + tab + '이 없습니다', tab + '을 등록하면 정산 마진과 월별 현황에 자동으로 집계됩니다.', '<button class="btn primary small" data-action="ops-add" data-kind="activation" data-type="' + type + '">+ ' + tab + ' 등록</button>') + '</td></tr>';

    return list.map(function (a) {
      const s = settleOf(a);
      const settled = hasSettle(a);
      const jt = a.joinType || '';
      return '<tr>' +
        '<td class="cell-main" data-label=""><div class="cell-customer"><div class="avatar sm">' + avatarOf(customerName(a.customerId)) + '</div>' +
          '<div><div class="cc-name">' + esc(customerName(a.customerId)) + '</div><div class="muted-text" style="font-size:11px">' + esc(formatPhone((customerById(a.customerId) || {}).phone || '')) + '</div></div></div></td>' +
        '<td data-label="단말기"><strong>' + esc(a.device) + '</strong>' +
          (a.model ? '<div class="muted-text" style="font-size:11px">' + esc(a.model) + (a.petname ? ' · ' + esc(a.petname) : '') + '</div>' : '') +
          (jt ? ' <span class="badge ' + (jt === '010' ? 'info' : jt === 'MNP' ? 'violet' : 'warn') + ' no-dot" style="font-size:10px">' + esc(jt) + '</span>' : '') + '</td>' +
        '<td data-label="요금제">' + esc(a.plan || '—') +
          (a.segment ? '<div class="muted-text" style="font-size:11px">' + segmentLabel(a.segment) + '</div>' : '') + '</td>' +
        '<td data-label="개통일" class="nowrap">' + fmtDate(a.date) + '</td>' +
        '<td data-label="할부원금" class="nowrap num">' + (settled ? moneyCell(s.principal) : '<span class="muted-text">—</span>') + '</td>' +
        '<td data-label="리베 합계" class="nowrap num">' + (settled ? moneyCell(s.rebateSum) : '<span class="muted-text">—</span>') + '</td>' +
        '<td data-label="세금" class="nowrap num">' + (settled ? moneyCell(s.tax) : '<span class="muted-text">—</span>') + '</td>' +
        '<td data-label="총 마진" class="nowrap num">' + (settled ? moneyCell(s.margin, true) : '<span class="muted-text">—</span>') + '</td>' +
        '<td data-label="판매자·점수" class="nowrap">' + esc(a.seller || '—') + '<span class="muted-text" style="font-size:11px"> · ' + (Number(a.score) || 0) + '점</span></td>' +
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

  if (!list.length) return '<tr><td colspan="9" style="padding:0">' + emptyState('💳', '등록된 제휴카드·중고폰 업무가 없습니다', '발급 신청이나 매입 견적을 등록하고 완료 여부를 관리하세요. 중고폰은 매입단가와 수납·송금 금액까지 적을 수 있습니다.', '<button class="btn primary small" data-action="ops-add" data-kind="card">+ 제휴카드·중고폰</button>') + '</td></tr>';

  return list.map(function (c) {
    const used = isUsedPhone(c);
    const dash = '<span class="muted-text">—</span>';
    return '<tr' + (c.status === '완료' ? ' class="row-done"' : '') + '>' +
      '<td class="cell-main" data-label=""><div class="cell-customer"><div class="avatar sm">' + avatarOf(customerName(c.customerId)) + '</div>' +
        '<div><div class="cc-name">' + esc(customerName(c.customerId)) + '</div><div class="muted-text" style="font-size:11px">' + esc((customerById(c.customerId) || {}).carrier || '') + '</div></div></div></td>' +
      '<td data-label="구분">' + statusBadge(c.kind) + '</td>' +
      '<td data-label="내용"><strong>' + esc(c.title) + '</strong>' + (c.memo ? '<br><span class="muted-text" style="font-size:11px">' + esc(c.memo) + '</span>' : '') + '</td>' +
      '<td data-label="매입단가" class="nowrap num">' + (used ? moneyCell(usedPhoneBuy(c)) : dash) + '</td>' +
      '<td data-label="정산방식" class="nowrap">' + (used ? settleMethodBadge(usedPhoneMethod(c)) : dash) + '</td>' +
      '<td data-label="수납·송금" class="nowrap num">' + (used ? moneyCell(usedPhoneSettle(c)) : dash) + '</td>' +
      '<td data-label="등록일">' + fmtDate(c.date) + '</td>' +
      '<td data-label="상태">' + statusSelect('card', c.id, c.status, ['미완료', '완료']) + '</td>' +
      '<td class="row-actions-cell" data-label=""><div class="row-actions">' +
        '<button class="icon-mini" data-action="ops-edit" data-kind="card" data-id="' + c.id + '" title="수정">' + iconEdit() + '</button>' +
        '<button class="icon-mini" data-action="ops-delete" data-kind="card" data-id="' + c.id + '" title="삭제">' + iconTrash() + '</button>' +
      '</div></td>' +
    '</tr>';
  }).join('');
}

function settleMethodBadge(method) {
  if (method === '송금') return '<span class="badge info no-dot">송금</span>';
  if (method === '할부수납') return '<span class="badge violet no-dot">할부수납</span>';
  return '<span class="muted-text">—</span>';
}

function opsTable(tab) {
  const head = {
    '무선 개통': ['고객', '단말기', '요금제', '개통일', '할부원금', '리베 합계', '세금', '총 마진', '판매자·점수', '상태', ''],
    '유선 개통': ['고객', '상품', '요금제', '개통일', '할부원금', '리베 합계', '세금', '총 마진', '판매자·점수', '상태', ''],
    '변경·해지·대납': ['고객', '구분', '내용', '예정일', '금액', '상태', ''],
    '악세사리': ['고객', '품목', '주문일', '금액', '상태', ''],
    '제휴카드·중고폰': ['고객', '구분', '내용', '매입단가', '정산방식', '수납·송금', '등록일', '상태', '']
  }[tab];
  return '<table class="table table-stack' + (isActTab(tab) ? ' ledger-table' : '') + '"><thead><tr>' + head.map(function (h, i) {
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

/* ------------------------------- 등록/수정 ------------------------------- */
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

  if (isActivation) {
    openActivationForm(rec, type || (rec ? rec.type : '무선') || '무선');
    return;
  }

  const title = rec ? '수정' : '등록';
  let headTitle = '';
  let fields = '';

  if (kind === 'change') {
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
    const kindVal = rec ? rec.kind : '제휴카드';
    fields = '<div class="form-grid">' +
        '<label class="field"><span>고객 <em>*</em></span><select name="customerId" required>' + customerOptions(rec ? rec.customerId : '') + '</select></label>' +
        '<label class="field"><span>구분</span><select name="kind" data-change="card-kind">' +
          ['제휴카드', '중고폰'].map(function (k) {
            return '<option value="' + esc(k) + '"' + (k === kindVal ? ' selected' : '') + '>' + esc(k) + '</option>';
          }).join('') +
        '</select></label>' +
        field('내용', 'title', rec ? rec.title : '', { required: true, placeholder: '예) 우리카드 발급 신청 / 아이폰 13 매입' }) +
        field('등록일', 'date', rec ? rec.date : todayISO(), { type: 'date', required: true }) +
        selectField('상태', 'status', rec ? rec.status : '미완료', ['미완료', '완료']) +
      '</div>' +
      usedPhoneFieldsHtml(rec) +
      textareaField('메모', 'memo', rec ? rec.memo : '', { rows: 2, placeholder: '필요 서류·확인 사항' });
  }

  const body = '' +
    '<div class="modal-head"><div style="flex:1"><h3>' + esc(headTitle) + '</h3><p>등록하면 대시보드와 오늘 알림에 바로 반영됩니다.</p></div>' +
      '<button type="button" class="modal-close" data-close aria-label="닫기">✕</button></div>' +
    '<form data-form="ops-save" data-kind="' + kind + '" data-id="' + (rec ? rec.id : '') + '">' +
      '<div class="modal-body">' + fields + '</div>' +
      '<div class="modal-foot">' +
        '<button type="button" class="btn ghost" data-close>취소</button>' +
        '<button type="submit" class="btn primary">저장</button>' +
      '</div>' +
    '</form>';
  openModal(body);
  const cardForm = document.querySelector('#modal form[data-form="ops-save"]');
  if (cardForm) {
    const block = cardForm.querySelector('[data-used-block]');
    if (block && !block.hidden) usedFormRefresh(cardForm);
  }
}

/* 구분이 중고폰일 때만 보이는 매입단가·정산방식·수납·송금 금액 칸 */
function usedPhoneFieldsHtml(rec) {
  const r = rec || {};
  const method = usedPhoneMethod(r) || '송금';
  const value = function (v) { return v == null || Number(v) === 0 || v === '' ? '' : esc(v); };
  return '<div data-used-block' + (isUsedPhone(rec) ? '' : ' hidden') + '>' +
    '<p class="section-label">중고폰 매입 · 매출 정산</p>' +
    '<div class="form-grid">' +
      '<label class="field"><span>매입단가 (원)</span>' +
        '<input type="text" name="buyPrice" value="' + value(r.buyPrice) + '" inputmode="numeric" data-live="used" placeholder="예) 320,000">' +
        '<span class="hint">중고폰을 사들인 가격 (비용)</span></label>' +
      '<label class="field"><span>정산 방식</span>' +
        '<select name="settleMethod" data-live="used">' +
          USED_SETTLE_METHODS.map(function (m) {
            return '<option value="' + esc(m) + '"' + (m === method ? ' selected' : '') + '>' + esc(m) + '</option>';
          }).join('') +
        '</select><span class="hint">송금 = 고객에게 송금 · 할부수납 = 남은 할부 수납</span></label>' +
      '<label class="field"><span>수납·송금 금액 (원)</span>' +
        '<input type="text" name="settleAmount" value="' + value(r.settleAmount) + '" inputmode="numeric" data-live="used" placeholder="예) 350,000">' +
        '<span class="hint">매출로 잡히는 금액</span></label>' +
      '<label class="field"><span>차액 (매출 − 매입)</span>' +
        '<span class="calc-value" id="used-diff">0원</span>' +
        '<span class="hint">수납·송금 금액에서 매입단가를 뺀 금액</span></label>' +
    '</div>' +
  '</div>';
}

function usedFormRefresh(form) {
  if (!form) return;
  const fd = new FormData(form);
  const buy = amountNum(fd.get('buyPrice'));
  const settle = amountNum(fd.get('settleAmount'));
  moneySpan(document.getElementById('used-diff'), settle - buy);
}

CHANGES['card-kind'] = function (el) {
  const form = el.closest('form[data-form="ops-save"]');
  if (!form) return;
  const block = form.querySelector('[data-used-block]');
  if (!block) return;
  const used = el.value === '중고폰';
  block.hidden = !used;
  if (used) usedFormRefresh(form);
};

LIVES['used'] = function (el) {
  const form = el.closest('form[data-form="ops-save"]');
  if (!form) return;
  usedFormRefresh(form);
};

/* --------------------------- 개통 등록/수정 모달 --------------------------- */
function moneyFieldLive(label, name, value, opts) {
  opts = opts || {};
  return '<label class="field"><span>' + esc(label) + '</span>' +
    '<input type="text" name="' + esc(name) + '" value="' + esc(value == null ? '' : value) + '" inputmode="numeric" data-live="act"' +
    (opts.placeholder ? ' placeholder="' + esc(opts.placeholder) + '"' : '') + '>' +
    (opts.hint ? '<span class="hint">' + esc(opts.hint) + '</span>' : '') + '</label>';
}

function readOnlyField(label, id, hint) {
  return '<label class="field"><span>' + esc(label) + '</span>' +
    '<span class="calc-value" id="' + id + '">0원</span>' +
    (hint ? '<span class="hint">' + esc(hint) + '</span>' : '') + '</label>';
}

function policySlotHtml(codes, rebates) {
  const opts = '<option value="">정책 선택 안 함</option>' + policiesOf().map(function (p) {
    return '<option value="' + esc(p.code) + '">' + esc(p.code) + ' · ' + esc(p.name) + '</option>';
  }).join('');
  let html = '';
  for (let i = 0; i < POLICY_SLOTS; i += 1) {
    const code = codes[i] || '';
    const reb = rebates[i];
    html += '<tr>' +
      '<td class="slot-no">' + (i + 1) + '</td>' +
      '<td><select class="slot-select" name="policy' + i + '" data-live="act" aria-label="정책 ' + (i + 1) + '">' +
        opts.replace('value="' + esc(code) + '"', 'value="' + esc(code) + '" selected') + '</select></td>' +
      '<td><input class="in-cell num" type="text" name="rebate' + i + '" value="' + esc(reb == null ? '' : reb) + '" inputmode="numeric" data-live="act" aria-label="리베 ' + (i + 1) + '"></td>' +
      '</tr>';
  }
  return '<table class="slot-table"><thead><tr><th class="slot-no">#</th><th>정책</th><th>리베 (원)</th></tr></thead><tbody>' + html + '</tbody></table>';
}

function openActivationForm(rec, type) {
  const a = rec || {};
  const month = App.polMonth || polMonth({});
  const segment = a.segment || planSegment(a.plan) || '';
  const joinType = JOIN_TYPES.indexOf(a.joinType) !== -1 ? a.joinType : '010';
  const rebates = [];
  const codes = [];
  for (let i = 0; i < POLICY_SLOTS; i += 1) {
    rebates.push(Array.isArray(a.rebates) && a.rebates[i] != null ? a.rebates[i] : '');
    codes.push(Array.isArray(a.policyCodes) && a.policyCodes[i] ? a.policyCodes[i] : '');
  }
  const segmentOpts = '<option value="">구간 자동 (요금제에서 계산)</option>' + SEGMENT_KEYS.map(function (k) {
    return '<option value="' + k + '"' + (k === segment ? ' selected' : '') + '>' + segmentLabel(k) + '</option>';
  }).join('');

  const body = '' +
    '<div class="modal-head"><div style="flex:1"><h3>' + esc(type + ' 개통 ' + (rec ? '수정' : '등록')) + '</h3>' +
      '<p>' + monthLabel(month) + ' 단가표 · 세율 ' + taxRatePct() + '% 기준으로 마진을 계산합니다.</p></div>' +
      '<button type="button" class="modal-close" data-close aria-label="닫기">✕</button></div>' +
    '<form data-form="ops-save" data-kind="activation" data-type="' + esc(type) + '" data-id="' + (rec ? rec.id : '') + '">' +
      '<div class="modal-tabs tabs">' +
        '<button type="button" class="tab active" data-action="act-tab" data-tab="base">기본·단말기</button>' +
        '<button type="button" class="tab" data-action="act-tab" data-tab="money">금액·정책 <span class="cnt" id="act-slot-count">0</span></button>' +
      '</div>' +
      '<div class="modal-body">' +

        '<div data-act-panel="base">' +
          '<div class="form-grid">' +
            '<label class="field"><span>고객 <em>*</em></span><select name="customerId" required>' + customerOptions(rec ? rec.customerId : '') + '</select></label>' +
            field('단말기 / 상품', 'device', a.device, { required: true, placeholder: type === '유선' ? '예) 기가 인터넷 + TV' : '예) 갤럭시 S26' }) +
            field('모델명', 'model', a.model, { placeholder: '예) SM-S942N', hint: '단가표의 모델명과 같아야 정책 단가가 자동으로 잡힙니다.' }) +
            field('펫네임', 'petname', a.petname, { placeholder: '예) 갤럭시 S26' }) +
            field('요금제', 'plan', a.plan, { placeholder: '예) 초이스 110', extra: ' data-live="act"', hint: '요금제에 숫자가 있으면 구간이 자동으로 잡힙니다.' }) +
            '<label class="field"><span>요금제 구간</span><select name="segment" data-live="act">' + segmentOpts + '</select></label>' +
            '<label class="field"><span>가입유형</span><select name="joinType" data-live="act">' +
              JOIN_TYPES.map(function (j) { return '<option value="' + j + '"' + (j === joinType ? ' selected' : '') + '>' + j + '</option>'; }).join('') +
            '</select></label>' +
            field('번호', 'number', a.number, { placeholder: '010-0000-0000' }) +
            field('개통일', 'date', a.date || todayISO(), { type: 'date', required: true }) +
            selectField('상태', 'status', a.status || '개통완료', ['진행중', '개통완료']) +
            field('판매자', 'seller', a.seller, { placeholder: '예) 김유진' }) +
            field('점수', 'score', a.score == null ? '' : a.score, { placeholder: '예) 8', hint: '무선 기본 점수 + 가점' }) +
          '</div>' +
          textareaField('메모', 'memo', a.memo, { rows: 2, placeholder: '사은품·약속 사항, 부가서비스 등' }) +
        '</div>' +

        '<div data-act-panel="money" hidden>' +
          '<div class="settle-grid">' +
            '<div class="settle-form">' +
              '<p class="section-label">금액</p>' +
              '<div class="form-grid three">' +
                moneyFieldLive('출고가', 'listPrice', a.listPrice, { placeholder: '1,250,000' }) +
                moneyFieldLive('공통지원금', 'commonSupport', a.commonSupport, { placeholder: '500,000', hint: '공시지원금' }) +
                moneyFieldLive('추가지원금', 'extraSupport', a.extraSupport, { placeholder: '100,000' }) +
                moneyFieldLive('고객결제', 'customerPay', a.customerPay, { placeholder: '250,000', hint: '고객수납·제휴카드·중고 할인' }) +
                moneyFieldLive('할부금매장추가지원', 'storeExtraInstallment', a.storeExtraInstallment, { placeholder: '0' }) +
                readOnlyField('할부원금 · 자동계산', 'act-principal', '출고가 − 공통 − 추가 − 고객결제 − 매장추가') +
                moneyFieldLive('유심비', 'usimFee', a.usimFee, { placeholder: '7,700' }) +
                moneyFieldLive('추가대납', 'extraDaenap', a.extraDaenap, { placeholder: '0', hint: '대납사유가 있으면 금액만 적습니다.' }) +
                readOnlyField('세금 · 자동계산', 'act-tax', '리베 합계 − 추가지원금의 ' + taxRatePct() + '%') +
              '</div>' +
              '<p class="section-label">정책 · 리베 <span class="muted" style="font-weight:500">(한 건에 정책 8장까지)</span></p>' +
              '<div class="slot-tools">' +
                '<button type="button" class="btn small primary" data-action="act-fill-all">조건에 맞는 정책 자동 넣기</button>' +
                '<button type="button" class="btn ghost small" data-action="act-clear-slots">정책·리베 비우기</button>' +
              '</div>' +
              policySlotHtml(codes, rebates) +
            '</div>' +
            '<aside class="settle-aside">' +
              '<div class="calc-box">' +
                '<p class="section-label">예상 정산</p>' +
                '<div class="calc-row big"><span>예상 총 마진 (세후)</span><b id="act-margin">0원</b></div>' +
                '<div class="calc-row"><span>세전 마진</span><b id="act-before">0원</b></div>' +
                '<div class="calc-row"><span>세금 (' + taxRatePct() + '%)</span><b id="act-tax2">0원</b></div>' +
                '<div class="calc-row"><span>리베 합계</span><b id="act-rebate">0원</b></div>' +
                '<hr>' +
                '<ul class="calc-list" id="act-calc-list"></ul>' +
              '</div>' +
              '<div class="reco-box" id="act-reco"></div>' +
            '</aside>' +
          '</div>' +
        '</div>' +

      '</div>' +
      '<div class="modal-foot">' +
        '<span class="muted-text left" id="act-foot-note">금액은 숫자만 입력해도 됩니다.</span>' +
        '<button type="button" class="btn ghost" data-close>취소</button>' +
        '<button type="submit" class="btn primary">저장</button>' +
      '</div>' +
    '</form>';

  openModal(body, { wide: true, focus: false });
  const form = document.querySelector('#modal form[data-form="ops-save"]');
  if (form) actRefresh(form, true);
}

/* ---- 모달 실시간 계산 ---- */
function actFormValues(form) {
  const fd = new FormData(form);
  const rec = {
    listPrice: fd.get('listPrice'), commonSupport: fd.get('commonSupport'),
    extraSupport: fd.get('extraSupport'), customerPay: fd.get('customerPay'),
    storeExtraInstallment: fd.get('storeExtraInstallment'), usimFee: fd.get('usimFee'),
    extraDaenap: fd.get('extraDaenap'), rebates: []
  };
  for (let i = 0; i < POLICY_SLOTS; i += 1) rec.rebates.push(fd.get('rebate' + i));
  rec.plan = String(fd.get('plan') || '');
  rec.model = String(fd.get('model') || '').trim();
  rec.joinType = String(fd.get('joinType') || '010');
  rec.segment = String(fd.get('segment') || '') || planSegment(rec.plan);
  rec.codes = [];
  for (let i = 0; i < POLICY_SLOTS; i += 1) rec.codes.push(String(fd.get('policy' + i) || ''));
  return rec;
}

function moneySpan(el, n) {
  if (!el) return;
  const v = Number(n) || 0;
  el.textContent = (v < 0 ? '-' : '') + Math.abs(v).toLocaleString('ko-KR') + '원';
  el.className = 'calc-value' + (v < 0 ? ' neg' : (v > 0 ? ' pos' : ''));
}

function actRefresh(form, refreshReco) {
  const v = actFormValues(form);
  const s = calcSettlement(v);
  const q = function (id) { return document.getElementById(id); };
  const pEl = q('act-principal');
  if (pEl) pEl.textContent = (s.principal < 0 ? '-' : '') + Math.abs(s.principal).toLocaleString('ko-KR') + '원';
  moneySpan(q('act-tax'), s.tax);
  moneySpan(q('act-tax2'), s.tax);
  moneySpan(q('act-before'), s.marginBeforeTax);
  moneySpan(q('act-margin'), s.margin);
  moneySpan(q('act-rebate'), s.rebateSum);

  const list = q('act-calc-list');
  if (list) {
    list.innerHTML =
      '<li><span>+ 리베 합계</span><b>' + s.rebateSum.toLocaleString('ko-KR') + '</b></li>' +
      '<li><span>− 유심비</span><b>' + s.usimFee.toLocaleString('ko-KR') + '</b></li>' +
      '<li><span>− 추가지원금</span><b>' + s.extraSupport.toLocaleString('ko-KR') + '</b></li>' +
      '<li><span>− 할부금매장추가지원</span><b>' + s.storeExtra.toLocaleString('ko-KR') + '</b></li>' +
      '<li><span>− 추가대납</span><b>' + s.extraDaenap.toLocaleString('ko-KR') + '</b></li>' +
      '<li><span>− 세금</span><b>' + s.tax.toLocaleString('ko-KR') + '</b></li>' +
      '<li class="total"><span>= 총 마진</span><b>' + s.margin.toLocaleString('ko-KR') + '</b></li>';
  }
  const cnt = q('act-slot-count');
  if (cnt) {
    const n = v.codes.filter(Boolean).length;
    cnt.textContent = String(n);
    cnt.className = 'cnt' + (n ? ' hot' : '');
  }
  if (refreshReco) {
    const host = q('act-reco');
    if (host) host.innerHTML = actRecoHtml(v);
  }
}

function actRecoHtml(v) {
  if (!v.segment) {
    return '<p class="section-label">조건에 맞는 정책 단가</p><p class="reco-hint">요금제(예: 초이스 110)나 요금제 구간을 먼저 골라 주세요.</p>';
  }
  if (!v.model) {
    return '<p class="section-label">조건에 맞는 정책 단가</p><p class="reco-hint">모델명(SM-S942N 등)을 입력하면 ' +
      segmentLabel(v.segment) + ' · ' + esc(v.joinType) + ' 조건의 정책 단가가 나옵니다.</p>';
  }
  const month = App.polMonth || polMonth({});
  const list = recommendPolicies(month, v.segment, v.joinType, v.model);
  if (!list.length) {
    return '<p class="section-label">조건에 맞는 정책 단가</p><p class="reco-hint">' + esc(v.model) + ' · ' +
      segmentLabel(v.segment) + ' · ' + esc(v.joinType) + ' 조건에 맞는 정책 단가가 없습니다. [정책·단가]에서 단가표를 확인해 주세요.</p>';
  }
  return '<p class="section-label">조건에 맞는 정책 단가 <span class="badge info">' + list.length + '</span></p>' +
    list.map(function (r) {
      const segments = SEGMENT_KEYS.map(function (k) {
        const row = unitRowFor(month, r.policy.code, k, v.model);
        const val = row ? unitValue(row, v.joinType) : null;
        return '<tr' + (k === v.segment ? ' class="on"' : '') + '><td>' + segmentLabel(k) + '</td><td class="num">' +
          (val == null ? '—' : val.toLocaleString('ko-KR')) + '</td></tr>';
      }).join('');
      return '<div class="reco-card' + (r.amount > 0 ? '' : ' zero') + '">' +
        '<div class="reco-head"><div><strong>' + esc(r.policy.code) + '</strong><span>' + esc(r.policy.name) + '</span></div>' +
          '<b>' + Number(r.amount).toLocaleString('ko-KR') + '원</b></div>' +
        (r.policy.guide ? '<p class="reco-guide">' + esc(policyGuideShort(r.policy.guide)) + '</p>' : '') +
        '<div class="reco-actions">' +
          '<button type="button" class="btn primary small" data-action="act-fill" data-code="' + esc(r.policy.code) + '" data-amount="' + r.amount + '">정책 넣기</button>' +
          '<details class="reco-more"><summary>요금제별 단가표</summary>' +
            '<table class="mini-price"><tbody>' + segments + '</tbody></table>' +
          '</details>' +
        '</div>' +
      '</div>';
    }).join('');
}

function fillSlot(form, code, amount) {
  const selects = form.querySelectorAll('select[name^="policy"]');
  let target = null;
  for (let i = 0; i < selects.length; i += 1) {
    if (!selects[i].value) { target = selects[i]; break; }
  }
  if (!target) { toast('정책 칸 8개가 모두 찼습니다. 빈 칸을 만들고 다시 눌러 주세요.', 'error'); return; }
  target.value = code;
  const input = form.querySelector('input[name="rebate' + target.name.replace('policy', '') + '"]');
  if (input && !amountNum(input.value)) input.value = String(Number(amount) || 0);
}

ACTIONS['act-fill'] = function (el) {
  const form = el.closest('form[data-form="ops-save"]');
  if (!form) return;
  fillSlot(form, el.dataset.code, el.dataset.amount);
  actRefresh(form, false);
  actRefresh(form, true);
};
ACTIONS['act-fill-all'] = function (el) {
  const form = el.closest('form[data-form="ops-save"]');
  if (!form) return;
  const v = actFormValues(form);
  if (!v.segment || !v.model) { toast('모델명과 요금제 구간을 먼저 입력해 주세요.', 'error'); return; }
  const list = recommendPolicies(App.polMonth || polMonth({}), v.segment, v.joinType, v.model);
  if (!list.length) { toast('조건에 맞는 정책 단가가 없습니다.', 'error'); return; }
  form.querySelectorAll('input[name^="rebate"]').forEach(function (inp) { inp.value = ''; });
  form.querySelectorAll('select[name^="policy"]').forEach(function (sel) { sel.value = ''; });
  list.slice(0, POLICY_SLOTS).forEach(function (r) { fillSlot(form, r.policy.code, r.amount); });
  actRefresh(form, false);
  actRefresh(form, true);
  toast(list.length + '개 정책을 넣었습니다. 필요 없는 정책은 빼 주세요.', 'ok');
};
ACTIONS['act-clear-slots'] = function (el) {
  const form = el.closest('form[data-form="ops-save"]');
  if (!form) return;
  form.querySelectorAll('input[name^="rebate"]').forEach(function (inp) { inp.value = ''; });
  form.querySelectorAll('select[name^="policy"]').forEach(function (sel) { sel.value = ''; });
  actRefresh(form, false);
};

ACTIONS['act-tab'] = function (el) {
  const form = el.closest('form');
  if (!form) return;
  const tab = el.dataset.tab;
  form.querySelectorAll('[data-act-panel]').forEach(function (p) {
    p.hidden = p.getAttribute('data-act-panel') !== tab;
  });
  form.querySelectorAll('.modal-tabs .tab').forEach(function (t) {
    t.classList.toggle('active', t.getAttribute('data-tab') === tab);
  });
};

LIVES['act'] = function (el) {
  const form = el.closest('form[data-form="ops-save"]');
  if (!form) return;
  if (el.name === 'plan') {
    const seg = planSegment(el.value);
    const segSel = form.querySelector('select[name="segment"]');
    if (seg && segSel && !segSel.dataset.touched) segSel.value = seg;
  }
  if (el.name === 'segment') el.dataset.touched = '1';
  if (/^policy\d+$/.test(el.name || '') && el.value) {
    // 정책을 고르면 그 정책의 단가를 리베 칸에 자동으로 넣습니다. (이미 값이 있으면 그대로)
    const idx = el.name.replace('policy', '');
    const reb = form.querySelector('input[name="rebate' + idx + '"]');
    const v = actFormValues(form);
    if (reb && !amountNum(reb.value) && v.model && v.segment) {
      const row = unitRowFor(App.polMonth || polMonth({}), el.value, v.segment, v.model);
      if (row) reb.value = String(unitValue(row, v.joinType));
    }
  }
  const needsReco = ['plan', 'model', 'joinType', 'segment'].indexOf(el.name) !== -1;
  actRefresh(form, needsReco);
};

/* ------------------------------- 저장 ------------------------------- */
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

function policySnapshotOf(codes, rebates) {
  const out = [];
  for (let i = 0; i < codes.length; i += 1) {
    if (!codes[i]) continue;
    const p = policyByCode(codes[i]);
    out.push({ code: codes[i], name: p ? p.name : '', amount: amountNum(rebates[i]) });
  }
  return out;
}

FORMS['ops-save'] = function (form) {
  const fd = new FormData(form);
  const kind = form.dataset.kind;
  const id = form.dataset.id || '';
  const customerId = String(fd.get('customerId') || '');
  if (!customerId) { toast('고객을 선택해 주세요.', 'error'); return; }

  if (kind === 'activation') {
    const type = form.dataset.type || '무선';
    const rebates = [];
    const codes = [];
    for (let i = 0; i < POLICY_SLOTS; i += 1) {
      rebates.push(amountNum(fd.get('rebate' + i)));
      codes.push(String(fd.get('policy' + i) || ''));
    }
    const payload = {
      customerId: customerId,
      type: type,
      device: String(fd.get('device') || '').trim(),
      model: String(fd.get('model') || '').trim(),
      petname: String(fd.get('petname') || '').trim(),
      plan: String(fd.get('plan') || '').trim(),
      segment: String(fd.get('segment') || '') || planSegment(fd.get('plan')),
      joinType: String(fd.get('joinType') || '010'),
      number: formatPhone(String(fd.get('number') || '')),
      date: String(fd.get('date') || todayISO()),
      status: String(fd.get('status') || '개통완료'),
      seller: String(fd.get('seller') || '').trim(),
      score: amountNum(fd.get('score')),
      memo: String(fd.get('memo') || '').trim(),
      listPrice: amountNum(fd.get('listPrice')),
      commonSupport: amountNum(fd.get('commonSupport')),
      extraSupport: amountNum(fd.get('extraSupport')),
      customerPay: amountNum(fd.get('customerPay')),
      storeExtraInstallment: amountNum(fd.get('storeExtraInstallment')),
      usimFee: amountNum(fd.get('usimFee')),
      extraDaenap: amountNum(fd.get('extraDaenap')),
      policyCodes: codes,
      rebates: rebates,
      policySnapshot: policySnapshotOf(codes, rebates)
    };
    if (!payload.device) { toast('단말기(상품)를 입력해 주세요.', 'error'); return; }
    const calc = calcSettlement(payload);
    payload.principal = calc.principal;
    payload.rebateSum = calc.rebateSum;
    payload.tax = calc.tax;
    payload.marginBeforeTax = calc.marginBeforeTax;
    payload.margin = calc.margin;
    payload.taxRate = calc.taxRate;
    payload.settledAt = new Date().toISOString();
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
    const cardKind = String(fd.get('kind') || '제휴카드');
    const used = cardKind === '중고폰';
    const method = String(fd.get('settleMethod') || '');
    const payload = {
      customerId: customerId,
      kind: cardKind,
      title: String(fd.get('title') || '').trim(),
      date: String(fd.get('date') || todayISO()),
      status: String(fd.get('status') || '미완료'),
      memo: String(fd.get('memo') || '').trim(),
      buyPrice: used ? amountNum(fd.get('buyPrice')) : 0,
      settleMethod: used ? (USED_SETTLE_METHODS.indexOf(method) !== -1 ? method : '송금') : '',
      settleAmount: used ? amountNum(fd.get('settleAmount')) : 0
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

/* --------------------------- 정산 엑셀(CSV) 내보내기 --------------------------- */
ACTIONS['ops-export'] = function (el) {
  const type = el.dataset.type === '유선' ? '유선' : '무선';
  const list = activationList(type);
  if (!list.length) { toast('내보낼 개통 건이 없습니다.', 'error'); return; }
  exportActivationsCSV(type, list);
  toast(type + ' 개통 ' + list.length + '건을 CSV로 내려받았습니다.', 'ok');
};

function exportActivationsCSV(type, list) {
  const head = [
    '개통일', '구분', '점수', '판매자', '고객명', '연락처', '통신사', '단말기', '모델명', '펫네임', '가입유형',
    '요금제', '요금제구간', '출고가', '공통지원금', '추가지원금', '고객결제', '할부금매장추가지원', '할부원금',
    '유심비', '추가대납'
  ];
  for (let i = 1; i <= POLICY_SLOTS; i += 1) head.push('정책' + i);
  for (let i = 1; i <= POLICY_SLOTS; i += 1) head.push('리베' + i);
  head.push('리베합계', '세금', '세전마진', '총마진(세후)', '상태', '메모');

  const rows = list.map(function (a) {
    const s = settleOf(a);
    const c = customerById(a.customerId) || {};
    const codes = Array.isArray(a.policyCodes) ? a.policyCodes : [];
    const rebates = Array.isArray(a.rebates) ? a.rebates : [];
    const row = [
      a.date || '', a.type || '', Number(a.score) || 0, a.seller || '', customerName(a.customerId),
      formatPhone(c.phone || a.number || ''), c.carrier || '', a.device || '', a.model || '', a.petname || '', a.joinType || '',
      a.plan || '', a.segment ? segmentLabel(a.segment) : '',
      amountNum(a.listPrice), amountNum(a.commonSupport), amountNum(a.extraSupport), amountNum(a.customerPay),
      amountNum(a.storeExtraInstallment), s.principal, amountNum(a.usimFee), amountNum(a.extraDaenap)
    ];
    for (let i = 0; i < POLICY_SLOTS; i += 1) row.push(codes[i] || '');
    for (let i = 0; i < POLICY_SLOTS; i += 1) row.push(amountNum(rebates[i]));
    row.push(s.rebateSum, s.tax, s.marginBeforeTax, s.margin, a.status || '개통완료', a.memo || '');
    return row;
  });

  const lines = [head].concat(rows).map(function (row) { return row.map(csvCell).join(','); });
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  downloadBlob(blob, type + '개통관리_' + todayISO() + '.csv');
}
