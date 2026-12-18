'use strict';
/* ==========================================================================
   개통고객 (무선·유선 개통 정산 · 변경·해지·대납 · 제휴카드·중고폰)
   + 악세사리 전용 화면(별도 메뉴)
   + 개통 정산 원장 (단가표 연동 · 정책 8슬롯 · 마진/세금 자동계산)
   ========================================================================== */

VIEWS.ops = { render: renderOps, after: afterOps };
VIEWS.accessories = { render: renderAccessories, after: afterOps };

/* 개통고객 메뉴에서 보이는 탭 — 악세사리는 별도 메뉴로 분리되었습니다. */
const OPS_MENU_TABS = ['무선 개통', '유선 개통', '유선 약갱관리', '변경·해지·대납', '제휴카드·중고폰'];
const WIRED_TAB = '유선 개통';
const WIRED_RENEWAL_TAB = '유선 약갱관리';
const ACC_TAB = '악세사리';
const OPS_VIEWS = [
  { key: '전체', label: '전체' },
  { key: '월별', label: '월별' },
  { key: '연간', label: '1년치' }
];

/* 전체 / 월별 보기에서 쓸 개통 목록 (월별이면 그 달만) */
function activationsFor(type) {
  let list = DB.activations.filter(function (a) { return (a.type || '무선') === type; });
  if (App.opsView === '월별') list = list.filter(function (a) { return monthKey(a.date) === App.opsMonth; });
  return list;
}

function activationsForYear(type, year) {
  return DB.activations.filter(function (a) {
    return (a.type || '무선') === type && String(a.date || '').slice(0, 4) === String(year);
  });
}

function opsViewNavHtml(view, month) {
  const year = String(month || '').slice(0, 4);
  let nav = '';
  if (view === '월별') {
    nav = '<div class="month-nav">' +
      '<button data-action="ops-month" data-delta="-1" aria-label="이전 달">‹</button>' +
      '<strong>' + monthLabel(month) + '</strong>' +
      '<button data-action="ops-month" data-delta="1" aria-label="다음 달">›</button>' +
      '<input class="month-input" type="month" data-change="ops-month-pick" value="' + esc(month) + '" aria-label="월 선택">' +
      '<button class="today-btn" data-action="ops-this-month">이번 달</button>' +
    '</div>';
  } else if (view === '연간') {
    nav = '<div class="month-nav">' +
      '<button data-action="ops-year" data-delta="-1" aria-label="이전 해">‹</button>' +
      '<strong>' + year + '년</strong>' +
      '<button data-action="ops-year" data-delta="1" aria-label="다음 해">›</button>' +
      '<span class="muted-text nowrap" style="font-size:11.5px">월을 누르면 그 달 보기로 이동합니다</span>' +
    '</div>';
  }
  return '<section class="view-bar">' +
    '<div class="view-switch">' + OPS_VIEWS.map(function (v) {
      return '<button class="chip' + (view === v.key ? ' active' : '') + '" data-action="ops-view" data-view="' + v.key + '">' + v.label + '</button>';
    }).join('') + '</div>' + nav + '</section>';
}

/* 1년치 요약 — 1월~12월 건수·점수·총마진 */
function opsAnnualTableHtml(type, year) {
  let rows = '';
  for (let m = 1; m <= 12; m += 1) {
    const key = year + '-' + pad2(m);
    const list = DB.activations.filter(function (a) { return (a.type || '무선') === type && monthKey(a.date) === key; });
    const t = actTotals(list);
    rows += '<tr class="row-click" data-action="ops-month-open" data-month="' + key + '">' +
      '<td class="nowrap"><strong>' + m + '월</strong></td>' +
      '<td class="num">' + t.count + '건</td>' +
      '<td class="num">' + (Math.round(t.score * 10) / 10) + '점</td>' +
      '<td class="num ' + (t.totalMargin < 0 ? 'neg' : '') + '">' + Number(t.totalMargin).toLocaleString('ko-KR') + '원</td>' +
    '</tr>';
  }
  return '<section class="card">' +
    '<div class="card-head"><h3>' + esc(year) + '년 ' + type + ' 개통 요약</h3><span class="sub">건수 · 점수 · 합산 총 마진(세후)</span></div>' +
    '<div class="table-wrap"><table class="table annual-table"><thead><tr><th>월</th><th>건수</th><th>점수</th><th>총 마진</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
  '</section>';
}

function opsTabCount(tab) {
  if (tab === '무선 개통') return DB.activations.filter(function (a) { return a.type === '무선'; }).length;
  if (tab === '유선 개통') return DB.activations.filter(function (a) { return a.type === '유선'; }).length;
  if (tab === WIRED_RENEWAL_TAB) return wiredRenewalList().length;
  if (tab === '변경·해지·대납') return DB.changes.length;
  if (tab === '악세사리') return DB.accessories.length;
  return DB.cards.length;
}
function opsTabPending(tab) {
  if (tab === '변경·해지·대납') return DB.changes.filter(function (x) { return x.status === '대기'; }).length;
  if (tab === '악세사리') return DB.accessories.filter(function (x) { return x.status !== '전달완료'; }).length;
  if (tab === '제휴카드·중고폰') return DB.cards.filter(function (x) { return x.status === '미완료'; }).length;
  if (tab === WIRED_RENEWAL_TAB) return wiredRenewalList().filter(function (a) { return wiredRenewalInfo(a).state === '만료'; }).length;
  return 0;
}
function isActTab(tab) { return tab === '무선 개통' || tab === '유선 개통'; }
function hasSettle(a) {
  return !!a && (a.listPrice != null || (Array.isArray(a.rebates) && a.rebates.length > 0));
}

function renderOps(params) {
  const accScreen = App.route === 'accessories' || params.tab === ACC_TAB;
  let tab;
  if (accScreen) {
    tab = ACC_TAB;
  } else if (params.tab && OPS_MENU_TABS.indexOf(params.tab) !== -1) {
    tab = params.tab;
  } else {
    tab = OPS_MENU_TABS.indexOf(App.opsTab) !== -1 ? App.opsTab : '무선 개통';
  }
  App.opsTab = tab;
  App.opsStatus = params.status || '전체';
  if (typeof params.kind === 'string') App.opsKind = params.kind;
  if (!App.opsKind) App.opsKind = '전체';
  if (tab !== '제휴카드·중고폰') App.opsKind = '전체';

  const tabsHtml = OPS_MENU_TABS.map(function (t) {
    const pending = opsTabPending(t);
    return '<button class="tab' + (t === tab ? ' active' : '') + '" data-action="ops-tab" data-tab="' + t + '">' + t +
      '<span class="cnt' + (pending ? ' hot' : '') + '">' + opsTabCount(t) + '</span></button>';
  }).join('');

  // 유선은 무선과 다른 전용 화면을 씁니다. (목록·폼·약갱관리 모두 별도)
  if (tab === WIRED_TAB) return renderWiredOps(tabsHtml, params);
  if (tab === WIRED_RENEWAL_TAB) return renderWiredRenewal(tabsHtml, params);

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
  const view = params.view && OPS_VIEWS.some(function (v) { return v.key === params.view; })
    ? params.view
    : (App.opsView || '전체');
  App.opsView = view;
  const month = /^\d{4}-\d{2}$/.test(String(params.month || '')) ? params.month : (App.opsMonth || monthKey(todayISO()));
  App.opsMonth = month;

  const summaryList = isActTab(tab)
    ? (view === '연간' ? activationsForYear(actType, String(month).slice(0, 4)) : activationsFor(actType))
    : [];

  const listSection = '<section class="card">' +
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

  const headText = tab === ACC_TAB
    ? { title: '악세사리', sub: '악세사리 주문을 받고 입고·전달 상태를 바꿔 보세요. 주문접수 → 도착완료 → 전달완료 순서로 관리합니다.' }
    : { title: '개통고객', sub: '무선·유선 개통과 정산, 변경·해지·대납, 제휴카드·중고폰 업무를 한 곳에서 처리하세요. 개통 건은 단가표·정책과 연결해 마진까지 자동으로 계산합니다.' };

  return '' +
    '<section class="page-head">' +
      '<div><h2>' + headText.title + '</h2><p class="page-sub">' + headText.sub + '</p></div>' +
      '<div class="head-actions">' +
        (isActTab(tab)
          ? '<button class="btn small" data-action="ops-export" data-type="' + actType + '">정산 엑셀(CSV) 내보내기</button>' +
            '<a class="btn small ghost" href="#/policies">정책·단가 보기</a>'
          : '<button class="btn" data-action="go" data-route="dashboard" data-params=\'{}\'>오늘 현황 보기</button>') +
        '<button class="btn primary" data-action="ops-add" data-kind="' + addKind + '" data-type="' + actType + '">' + addLabel + '</button>' +
      '</div>' +
    '</section>' +

    (tab === ACC_TAB ? '' : '<div class="tabs">' + tabsHtml + '</div>') +

    (isActTab(tab) ? opsViewNavHtml(view, month) : '') +

    (isActTab(tab) ? activationSummaryHtml(actType, summaryList) : '') +

    (tab === '변경·해지·대납'
      ? '<div class="stat-grid stat-grid-3">' +
          '<div class="stat-card"><div><span class="stat-label">대납 대기</span><strong class="stat-value">' + counts.debtWait + '<span>건</span></strong></div></div>' +
          '<div class="stat-card"><div><span class="stat-label">기한 초과</span><strong class="stat-value" style="color:var(--danger)">' + counts.debtOverdue + '<span>건</span></strong></div></div>' +
          '<div class="stat-card"><div><span class="stat-label">요금제 변경·해지 대기</span><strong class="stat-value">' + (counts.changePlan + counts.changeCancel) + '<span>건</span></strong></div></div>' +
        '</div>'
      : '') +

    (tab === '제휴카드·중고폰' ? usedPhoneSummaryHtml() : '') +

    (isActTab(tab) && view === '연간' ? opsAnnualTableHtml(actType, String(month).slice(0, 4)) : listSection);
}

/* 악세사리 메뉴 — 개통고객과 분리된 전용 화면 (같은 화면 코드를 악세사리 탭으로 열기만 합니다) */
function renderAccessories(params) {
  const p = {};
  Object.keys(params || {}).forEach(function (k) { p[k] = params[k]; });
  p.tab = ACC_TAB;
  return renderOps(p);
}

/* ----------------------------- 정산 요약 카드 ----------------------------- */
function activationSummaryHtml(type, list) {
  if (!Array.isArray(list)) list = activationsFor(type);
  const t = actTotals(list);
  const settled = list.filter(hasSettle).length;
  const avg = t.count ? Math.round(t.margin / t.count) : 0;
  return '<div class="stat-grid">' +
    '<div class="stat-card"><div><span class="stat-label">' + type + ' 개통 건수</span><strong class="stat-value">' + t.count + '<span>건</span></strong>' +
      '<span class="stat-delta">정산 입력 ' + settled + '건</span></div></div>' +
    '<div class="stat-card"><div><span class="stat-label">점수</span><strong class="stat-value">' + Math.round(t.score * 10) / 10 + '<span>점</span></strong>' +
      '<span class="stat-delta">기본 ' + Math.round(t.baseScore * 10) / 10 + ' + 가점 ' + Math.round(t.bonusScore * 10) / 10 + ' · 건당 평균 ' + (t.count ? (Math.round(t.score / t.count * 10) / 10) : 0) + '점</span></div></div>' +
    '<div class="stat-card"><div><span class="stat-label">합산 총 마진 (세후)</span><strong class="stat-value ' + (t.totalMargin < 0 ? 'neg' : '') + '">' + Number(t.totalMargin).toLocaleString('ko-KR') + '<span>원</span></strong>' +
      '<span class="stat-delta">개통 ' + Number(t.margin).toLocaleString('ko-KR') + '원' + (t.usedDiff ? ' + 중고폰 ' + Number(t.usedDiff).toLocaleString('ko-KR') + '원(비과세)' : '') + '</span></div></div>' +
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
    const items = activationsFor(type);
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
  return activationsFor(type)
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
      const u = activationUsedPhone(a);
      const keep = planChangeInfo(a);
      const jt = a.joinType || '';
      const total = s.margin + u.diff;
      return '<tr>' +
        '<td class="cell-main" data-label=""><div class="cell-customer"><div class="avatar sm">' + avatarOf(customerName(a.customerId)) + '</div>' +
          '<div><div class="cc-name">' + esc(customerName(a.customerId)) + '</div><div class="muted-text" style="font-size:11px">' + esc(formatPhone((customerById(a.customerId) || {}).phone || '')) + '</div></div></div></td>' +
        '<td data-label="단말기"><strong>' + esc(a.device) + '</strong>' +
          (a.model && String(a.device || '').indexOf(a.model) === -1 ? '<div class="muted-text" style="font-size:11px">' + esc(a.model) + (a.petname ? ' · ' + esc(a.petname) : '') + '</div>' : '') +
          (u.has ? '<div class="muted-text" style="font-size:11px">중고폰 ' + esc(u.model || '매입·매출') + '</div>' : '') +
          (jt ? ' <span class="badge ' + (jt === '010' ? 'info' : jt === 'MNP' ? 'violet' : 'warn') + ' no-dot" style="font-size:10px">' + esc(jt) + '</span>' : '') +
          (a.supportType ? ' <span class="badge ' + (a.supportType === '공시지원금' ? 'info' : 'ok') + ' no-dot" style="font-size:10px">' + (a.supportType === '공시지원금' ? '공시' : '선약') + '</span>' : '') + '</td>' +
        '<td data-label="요금제">' + esc(a.plan || '—') +
          (a.segment ? '<div class="muted-text" style="font-size:11px">' + segmentLabel(a.segment) + '</div>' : '') +
          (type === '무선'
            ? (keep.keep === '변경' && keep.date
              ? '<div style="font-size:11px;color:var(--brand-700);font-weight:600">변경 ' + keep.basis + '일 · ' + fmtDate(keep.date) + '</div>' +
                (a.planChangePlan ? '<div class="muted-text" style="font-size:11px">예정 ' + esc(a.planChangePlan) + '</div>' : '')
              : '<div class="muted-text" style="font-size:11px">요금제 유지</div>')
            : '') + '</td>' +
        '<td data-label="개통일" class="nowrap">' + fmtDate(a.date) + '</td>' +
        '<td data-label="할부원금" class="nowrap num">' + (settled ? moneyCell(s.principal) : '<span class="muted-text">—</span>') + '</td>' +
        '<td data-label="리베 합계" class="nowrap num">' + (settled ? moneyCell(s.rebateSum) : '<span class="muted-text">—</span>') + '</td>' +
        '<td data-label="세금" class="nowrap num">' + (settled ? moneyCell(s.tax) : '<span class="muted-text">—</span>') +
          (s.payKind === '대납' && s.payAmount ? '<div class="muted-text" style="font-size:11px">대납 ' + s.payAmount.toLocaleString('ko-KR') + '</div>' : '') +
          (s.payKind === '송금' && s.payAmount ? '<div class="muted-text" style="font-size:11px">송금 ' + s.payAmount.toLocaleString('ko-KR') + '</div>' : '') + '</td>' +
        '<td data-label="총 마진" class="nowrap num">' + (settled ? moneyCell(s.margin, true) : '<span class="muted-text">—</span>') +
          (u.has && settled ? '<div class="muted-text" style="font-size:11px">중고 ' + (u.diff > 0 ? '+' : '') + u.diff.toLocaleString('ko-KR') + ' · 합산 ' + total.toLocaleString('ko-KR') + '</div>' : '') + '</td>' +
        '<td data-label="판매자·점수" class="nowrap">' + esc(a.seller || '—') + '<span class="muted-text" style="font-size:11px"> · ' + actTotalScore(a) + '점</span>' +
          ((a.baseScore != null || a.bonusScore != null) ? '<div class="muted-text" style="font-size:11px">기본 ' + actBaseScore(a) + ' + 가점 ' + actBonusScore(a) + '</div>' : '') + '</td>' +
        '<td data-label="상태">' + statusSelect('activation', a.id, a.status || '개통완료', ['진행중', '개통완료']) + '</td>' +
        '<td class="row-actions-cell" data-label=""><div class="row-actions">' +
          '<button class="icon-mini" data-action="ops-edit" data-kind="activation" data-id="' + a.id + '" title="수정">' + iconEdit() + '</button>' +
          (isAdmin() ? '<button class="icon-mini" data-action="ops-delete" data-kind="activation" data-id="' + a.id + '" title="삭제">' + iconTrash() + '</button>' : '') +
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
          (isAdmin() ? '<button class="icon-mini" data-action="ops-delete" data-kind="change" data-id="' + x.id + '" title="삭제">' + iconTrash() + '</button>' : '') +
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
          (isAdmin() ? '<button class="icon-mini" data-action="ops-delete" data-kind="accessory" data-id="' + a.id + '" title="삭제">' + iconTrash() + '</button>' : '') +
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
      '<td data-label="내용"><strong>' + esc(c.title) + '</strong>' + (c.memo ? '<br><span class="muted-text" style="font-size:11px">' + esc(c.memo) + '</span>' : '') +
        (used && c.model && String(c.title || '').indexOf(c.model) === -1 ? '<div class="muted-text" style="font-size:11px">' + esc(c.model) + '</div>' : '') +
        (c.linkedActivationId ? '<div class="muted-text" style="font-size:11px"><span class="badge info no-dot">개통 연동</span> ' + esc(((DB.activations.find(function (x) { return x.id === c.linkedActivationId; }) || {}).device) || '') + '</div>' : '') + '</td>' +
      '<td data-label="매입단가" class="nowrap num">' + (used ? moneyCell(usedPhoneBuy(c)) : dash) + '</td>' +
      '<td data-label="정산방식" class="nowrap">' + (used ? settleMethodBadge(usedPhoneMethod(c)) : dash) + '</td>' +
      '<td data-label="수납·송금" class="nowrap num">' + (used ? moneyCell(usedPhoneSettle(c)) : dash) + '</td>' +
      '<td data-label="등록일">' + fmtDate(c.date) + '</td>' +
      '<td data-label="상태">' + statusSelect('card', c.id, c.status, ['미완료', '완료']) + '</td>' +
      '<td class="row-actions-cell" data-label=""><div class="row-actions">' +
        '<button class="icon-mini" data-action="ops-edit" data-kind="card" data-id="' + c.id + '" title="수정">' + iconEdit() + '</button>' +
        (isAdmin() ? '<button class="icon-mini" data-action="ops-delete" data-kind="card" data-id="' + c.id + '" title="삭제">' + iconTrash() + '</button>' : '') +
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
      if (!rows) return;
      rows.innerHTML = App.opsTab === WIRED_TAB ? wiredRowsHtml() : opsRows();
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
  navigate('ops', { tab: App.opsTab, status: App.opsStatus, view: App.opsView, month: App.opsMonth });
};
ACTIONS['ops-view'] = function (el) {
  App.opsView = el.dataset.view || '전체';
  navigate('ops', { tab: App.opsTab, view: App.opsView, month: App.opsMonth });
};
ACTIONS['ops-month'] = function (el) {
  App.opsView = '월별';
  App.opsMonth = shiftMonth(App.opsMonth || monthKey(todayISO()), Number(el.dataset.delta) || 0);
  navigate('ops', { tab: App.opsTab, view: '월별', month: App.opsMonth });
};
ACTIONS['ops-year'] = function (el) {
  const cur = String(App.opsMonth || monthKey(todayISO()));
  const year = Number(cur.slice(0, 4)) + (Number(el.dataset.delta) || 0);
  App.opsView = '연간';
  App.opsMonth = year + '-' + cur.slice(5, 7);
  navigate('ops', { tab: App.opsTab, view: '연간', month: App.opsMonth });
};
ACTIONS['ops-this-month'] = function () {
  App.opsView = '월별';
  App.opsMonth = monthKey(todayISO());
  navigate('ops', { tab: App.opsTab, view: '월별', month: App.opsMonth });
};
ACTIONS['ops-month-open'] = function (el) {
  App.opsView = '월별';
  App.opsMonth = el.dataset.month || monthKey(todayISO());
  navigate('ops', { tab: App.opsTab, view: '월별', month: App.opsMonth });
};
CHANGES['ops-month-pick'] = function (el) {
  if (!el.value) return;
  App.opsView = '월별';
  App.opsMonth = el.value;
  navigate('ops', { tab: App.opsTab, view: '월별', month: el.value });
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
  const isActivation = kind === 'activation';
  const rec = id
    ? (kind === 'activation' ? DB.activations : kind === 'change' ? DB.changes : kind === 'accessory' ? DB.accessories : DB.cards).find(function (x) { return x.id === id; })
    : null;

  if (isActivation) {
    const actType = type || (rec ? rec.type : '무선') || '무선';
    if (actType === '유선') { openWiredForm(rec); return; }
    openActivationForm(rec, actType);
    return;
  }

  if (!DB.customers.length) {
    toast('먼저 고객을 등록해 주세요.', 'error');
    navigate('customers', {});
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
      '<div data-card-link-block' + (kindVal === '중고폰' ? ' hidden' : '') + '>' +
        '<label class="field"><span>연결 개통 건 <span class="muted" style="font-weight:500">(제휴카드 실적 연결)</span></span>' +
          '<select name="linkedActivationId">' + cardLinkOptionsHtml(rec ? rec.linkedActivationId : '') + '</select>' +
          '<span class="hint">연결한 개통 건의 ‘제휴카드+상조’ 실력지표 유치 1건으로 잡힙니다. 완료일이 그 달 말일을 넘으면 미유치입니다.</span></label>' +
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
    if (typeof usedModelSuggestBind === 'function') usedModelSuggestBind(cardForm);
  }
}

/* 제휴카드에 연결할 개통 건 목록 (최근 100건) */
function cardLinkOptionsHtml(selectedId) {
  const list = (DB.activations || []).slice().sort(byDateDesc('date')).slice(0, 100);
  let html = '<option value="">연결 안 함 (고객만 연결)</option>';
  list.forEach(function (a) {
    html += '<option value="' + esc(a.id) + '"' + (a.id === selectedId ? ' selected' : '') + '>' +
      esc(customerName(a.customerId) + ' · ' + fmtDate(a.date) + ' · ' + (a.device || '단말기 미입력')) + '</option>';
  });
  return html;
}

/* 구분이 중고폰일 때만 보이는 매입단가·정산방식·수납·송금 금액 칸 */
function usedPhoneFieldsHtml(rec) {
  const r = rec || {};
  const method = usedPhoneMethod(r) || '송금';
  const value = function (v) { return v == null || Number(v) === 0 || v === '' ? '' : esc(v); };
  return '<div data-used-block' + (isUsedPhone(rec) ? '' : ' hidden') + '>' +
    '<p class="section-label">중고폰 매입 · 매출 정산</p>' +
    '<div class="form-grid">' +
      '<label class="field"><span>중고폰 제품(모델)</span>' +
        '<input type="text" name="model" value="' + esc(r.model || '') + '" data-model-input="card" autocomplete="off" placeholder="예) 아이폰 14 프로 256GB">' +
        usedModelSuggestHtml('card') +
        '<span class="hint">단가표 기종이나 자주 쓰는 중고폰에서 고르세요. 직접 입력도 됩니다.</span></label>' +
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
  const used = el.value === '중고폰';
  const block = form.querySelector('[data-used-block]');
  if (block) {
    block.hidden = !used;
    if (used) usedFormRefresh(form);
  }
  const linkBlock = form.querySelector('[data-card-link-block]');
  if (linkBlock) linkBlock.hidden = used;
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

function deviceOptionsHtml(selectedLabel) {
  const list = deviceCatalog();
  const sel = String(selectedLabel || '');
  if (!list.length) return '<option value="">단가표에 등록된 단말기가 없습니다</option>';
  return list.map(function (d) {
    const tail = d.priceKnown ? '' : ' · 출고가 미확인';
    return '<option value="' + esc(d.label) + '"' + (d.label === sel ? ' selected' : '') + '>' + esc(d.label + tail) + '</option>';
  }).join('');
}

/* ---------- KT 요금제 검색·자동완성 ---------- */
function planSuggestHtml(field) {
  return '<div class="plan-suggest" data-plan-suggest="' + esc(field) + '" hidden></div>';
}
function planSuggestOptionsHtml(query, field) {
  const list = searchKtPlans(query);
  if (!list.length) {
    return '<div class="plan-suggest-empty">‘' + esc(query) + '’에 맞는 요금제가 없습니다. 입력한 이름을 그대로 쓸 수 있습니다.</div>';
  }
  const shown = list.slice(0, 14);
  return shown.map(function (p) {
    return '<button type="button" class="plan-option" data-action="act-plan-pick" data-field="' + esc(field) + '" data-plan="' + esc(p.name) + '">' +
      '<strong>' + esc(p.name) + '</strong>' +
      '<span>' + Number(p.price).toLocaleString('ko-KR') + '원</span>' +
      '<em>' + esc(p.segment) + ' 이상</em></button>';
  }).join('') +
    (list.length > shown.length ? '<div class="plan-suggest-more">외 ' + (list.length - shown.length) + '개 · 검색어를 더 넣어 좁혀 보세요</div>' : '');
}
function planSuggestRender(form, field) {
  if (!form) return;
  const input = form.querySelector('input[name="' + (field === 'next' ? 'planChangePlan' : 'plan') + '"]');
  const box = form.querySelector('[data-plan-suggest="' + field + '"]');
  if (!input || !box) return;
  box.innerHTML = planSuggestOptionsHtml(input.value, field);
  box.hidden = false;
}
function planSuggestBind(form) {
  if (!form) return;
  form.querySelectorAll('[data-plan-input]').forEach(function (inp) {
    const field = inp.dataset.planInput === 'next' ? 'next' : 'main';
    const box = form.querySelector('[data-plan-suggest="' + field + '"]');
    // 목록 항목은 mousedown 순간에 바로 선택합니다. (입력칸 focus/blur 로 목록이 다시 그려져도 선택이 빠지지 않음)
    if (box) {
      box.addEventListener('mousedown', function (e) {
        e.preventDefault();
        const btn = e.target.closest('.plan-option');
        if (btn) planPickOption(btn, form);
      });
    }
    inp.addEventListener('focus', function () { planSuggestRender(form, field); });
    inp.addEventListener('input', function () { planSuggestRender(form, field); });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Escape' && box) box.hidden = true; });
    // 목록을 누를 시간을 주고 닫습니다.
    inp.addEventListener('blur', function () {
      setTimeout(function () { if (box) box.hidden = true; }, 200);
    });
  });
}

function deviceDatalistHtml() {
  const list = deviceCatalog();
  if (!list.length) return '';
  return '<datalist id="act-device-list">' + list.map(function (d) {
    return '<option value="' + esc(d.label) + '"></option>';
  }).join('') + '</datalist>';
}

/* 부가서비스 빠른 선택 칩 (여러 개 선택) */
function activationAddons(a) {
  return Array.isArray(a && a.addons) ? a.addons.map(function (v) { return String(v || '').trim(); }).filter(Boolean) : [];
}
function addonKey(v) { return String(v == null ? '' : v).replace(/\s/g, '').toUpperCase(); }
function addonChipsHtml(a) {
  const list = activationAddons(a).map(addonKey);
  return SKILL_ADDON_OPTIONS.map(function (o) {
    const on = list.indexOf(addonKey(o)) !== -1;
    return '<label class="check-chip' + (on ? ' on' : '') + '"><input type="checkbox" name="addons" value="' + esc(o) + '" data-live="addon-chip"' + (on ? ' checked' : '') + '>' + esc(o) + '</label>';
  }).join('');
}
/* 칩에 없는 부가서비스(직접 입력)만 골라 보여 줍니다. */
function addonExtraText(a) {
  const known = SKILL_ADDON_OPTIONS.map(addonKey);
  return activationAddons(a).filter(function (v) { return known.indexOf(addonKey(v)) === -1; }).join(', ');
}
LIVES['addon-chip'] = function (el) {
  const chip = el.closest('.check-chip');
  if (chip) chip.classList.toggle('on', !!el.checked);
};
function addonsOfFD(fd) {
  const picked = (typeof fd.getAll === 'function' ? fd.getAll('addons') : []).map(function (v) { return String(v || '').trim(); });
  const extra = String(fd.get('addonsExtra') || '').split(/[,，、\n]/).map(function (v) { return v.trim(); }).filter(Boolean);
  const seen = {};
  return picked.concat(extra).filter(function (v) {
    const k = addonKey(v);
    if (!k || seen[k]) return false;
    seen[k] = true;
    return true;
  });
}

function openActivationForm(rec, type, presetCustomerId) {
  const a = rec || {};
  const month = App.polMonth || polMonth({});
  const segment = a.segment || planSegment(a.plan) || '';
  const presetCustomer = !rec && presetCustomerId ? customerById(presetCustomerId) : null;
  const presetJoin = presetCustomer ? customerJoinType(presetCustomer) : '';
  const joinType = JOIN_TYPES.indexOf(a.joinType) !== -1
    ? a.joinType
    : (JOIN_TYPES.indexOf(presetJoin) !== -1 ? presetJoin : '010');
  const deviceKind = a.deviceKind === '2nd' ? '2nd' : '단말';
  const capacity = String(a.capacity || '').toUpperCase();
  const bundle = !!a.bundle;
  const usedSim = !!a.usedSim;
  const longTerm = !!a.longTermChange;
  const supportType = supportTypeOf(a) || SUPPORT_TYPES[0];
  const planKeep = planKeepOf(a);
  const autoBasis = planBasisForSupport(supportType) || 124;
  const planBasis = PLAN_BASE_DAYS.indexOf(Number(a.planBasis)) !== -1 ? Number(a.planBasis) : autoBasis;
  const customerId = rec ? rec.customerId : (presetCustomerId || '');
  const changeDate = planKeep === '변경' ? planChangeDate(a.date || todayISO(), planBasis) : '';
  const devText = String(a.device || deviceLabel(a.petname, a.model) || '');
  const scoreManual = !!(rec && rec.scoreAuto !== true && (rec.score != null || rec.baseScore != null));
  const baseScoreVal = rec ? (rec.baseScore != null ? rec.baseScore : (rec.score != null ? rec.score : '')) : '';
  const bonusScoreVal = rec ? (rec.bonusScore != null ? rec.bonusScore : '') : '';
  const used = activationUsedPhone(a);
  const rebates = [];
  const codes = [];
  for (let i = 0; i < POLICY_SLOTS; i += 1) {
    rebates.push(Array.isArray(a.rebates) && a.rebates[i] != null ? a.rebates[i] : '');
    codes.push(Array.isArray(a.policyCodes) && a.policyCodes[i] ? a.policyCodes[i] : '');
  }
  const segmentOpts = '<option value="">구간 자동 (요금제에서 계산)</option>' + SEGMENT_KEYS.map(function (k) {
    return '<option value="' + k + '"' + (k === segment ? ' selected' : '') + '>' + segmentLabel(k) + '</option>';
  }).join('');
  const payKind = payKindOf(a);
  const payAmount = amountNum(a.payAmount) || (payKind === '대납' ? amountNum(a.extraDaenap) : 0);

  const body = '' +
    '<div class="modal-head"><div style="flex:1"><h3>' + esc(type + ' 개통 ' + (rec ? '수정' : '등록')) + '</h3>' +
      '<p>' + monthLabel(month) + ' 단가표 · 세율 ' + taxRatePct() + '% 기준으로 마진과 MRA 점수를 계산합니다.</p></div>' +
      '<button type="button" class="modal-close" data-close aria-label="닫기">✕</button></div>' +
    '<form data-form="ops-save" data-kind="activation" data-type="' + esc(type) + '" data-id="' + (rec ? rec.id : '') + '">' +
      '<div class="modal-tabs tabs">' +
        '<button type="button" class="tab active" data-action="act-tab" data-tab="base">기본·단말기</button>' +
        '<button type="button" class="tab" data-action="act-tab" data-tab="plan">요금제·점수</button>' +
        '<button type="button" class="tab" data-action="act-tab" data-tab="money">금액·정책 <span class="cnt" id="act-slot-count">0</span></button>' +
      '</div>' +
      '<div class="modal-body">' +

        '<div data-act-panel="base">' +
          '<div class="form-grid">' +
            '<label class="field"><span>고객 <em>*</em></span><select name="customerId" required>' + customerOptions(customerId) + '</select>' +
              '<span class="hint">목록에 없으면 <button type="button" class="btn ghost small inline-btn" data-action="act-new-customer">+ 이 자리에서 새 고객 등록</button></span></label>' +
          '</div>' +
          '<div class="inline-new-customer" id="act-new-customer" hidden>' +
            '<p class="section-label">신규 고객 등록 <span class="muted" style="font-weight:500">(개통 창을 닫지 않고 저장)</span></p>' +
            '<div class="form-grid three">' +
              '<label class="field"><span>이름 <em>*</em></span><input type="text" name="newCustomerName" autocomplete="off" placeholder="예) 김민수"></label>' +
              '<label class="field"><span>연락처 <em>*</em></span><input type="tel" name="newCustomerPhone" autocomplete="off" placeholder="010-0000-0000"></label>' +
              '<label class="field"><span>생년월일</span><input type="date" name="newCustomerBirth"></label>' +
            '</div>' +
            '<div class="form-grid three">' +
              '<label class="field"><span>이전 통신사</span><select name="newCustomerPrevCarrier">' + carrierOptionsHtml('', '선택 안 함 (신규 010)') + '</select></label>' +
              '<label class="field"><span>현 통신사</span><select name="newCustomerCurrentCarrier">' + carrierOptionsHtml('', '선택 안 함') + '</select></label>' +
            '</div>' +
            familyPickerHtml({ label: '기고객 · 가족 관계', inputName: 'newCustomerFamilyName', idName: 'newCustomerFamilyId', relationName: 'newCustomerFamilyRelation' }) +
            joinTypeChips('newCustomerJoinType', '', { hint: '이 개통 건의 가입유형 기본값으로도 쓰입니다.' }) +
            '<div class="row">' +
              '<button type="button" class="btn primary small" data-action="act-save-customer">고객 저장</button>' +
              '<button type="button" class="btn ghost small" data-action="act-cancel-customer">닫기</button>' +
              '<span class="muted-text">저장하면 이 개통 건의 고객으로 바로 선택됩니다.</span>' +
            '</div>' +
          '</div>' +
          '<div class="form-grid">' +
            '<label class="field"><span>단말기 빠른 선택 <span class="muted" style="font-weight:500">(정책·단가표)</span></span>' +
              '<select data-change="act-device-pick" aria-label="단말기 빠른 선택"><option value="">목록에서 선택</option>' + deviceOptionsHtml(devText) + '</select>' +
              '<span class="hint">고르면 단말기 칸에 ‘펫네임 (모델명)’으로 들어갑니다.</span></label>' +
            '<label class="field"><span>단말기 / 상품 <em>*</em></span>' +
              '<input type="text" name="device" value="' + esc(devText) + '" list="act-device-list" data-live="act" autocomplete="off" placeholder="' +
                esc(type === '유선' ? '예) 기가 인터넷 + TV' : '예) 갤럭시 S25 (SM-S931N)') + '" required>' +
              '<span class="hint">직접 입력하거나 목록에서 고르세요. 목록은 정책·단가표에 있는 단말기입니다.</span></label>' +
            '<label class="field"><span>모델명</span>' +
              '<input type="text" name="model" value="' + esc(a.model || '') + '" data-live="act" placeholder="예) SM-S931N" autocomplete="off">' +
              '<span class="hint">단말기 이름에서 자동으로 채워집니다.</span></label>' +
            '<label class="field"><span>펫네임</span><input type="text" name="petname" value="' + esc(a.petname || '') + '" data-live="act" placeholder="예) 갤럭시 S25" autocomplete="off"></label>' +
            '<label class="field"><span>구분</span><select name="bizType" data-live="act">' +
              SKILL_BIZ_TYPES.map(function (b) {
                return '<option value="' + esc(b) + '"' + (b === skillBizTypeOf(a) ? ' selected' : '') + '>' + esc(b) + '</option>';
              }).join('') +
            '</select><span class="hint">세컨디바이스·중고/자급·키즈는 실력지표 모수에서 빠집니다.</span></label>' +
            field('번호', 'number', a.number, { placeholder: '010-0000-0000' }) +
            field('개통일', 'date', a.date || todayISO(), { type: 'date', required: true, extra: ' data-live="act"' }) +
            selectField('상태', 'status', a.status || '개통완료', ['진행중', '개통완료']) +
            field('판매자', 'seller', a.seller, { placeholder: '예) 김유진' }) +
          '</div>' +
          deviceDatalistHtml() +
          textareaField('메모', 'memo', a.memo, { rows: 2, placeholder: '사은품·약속 사항, 부가서비스 등' }) +
        '</div>' +

        '<div data-act-panel="plan" hidden>' +
          '<p class="section-label">요금제 · 가입 조건</p>' +
          '<div class="form-grid">' +
            '<label class="field"><span>요금제</span>' +
              '<input type="text" name="plan" value="' + esc(a.plan || '') + '" data-live="act" data-plan-input="main" placeholder="예) 베이직30GB · 유튜브 · 80" autocomplete="off">' +
              planSuggestHtml('main') +
              '<span class="hint">이름·혜택(유튜브·넷플릭스)·금액 일부만 쳐도 목록이 뜨고, 고르면 구간·점수·단가가 바로 적용됩니다.</span></label>' +
            '<label class="field"><span>요금제 구간</span><select name="segment" data-live="act">' + segmentOpts + '</select></label>' +
            '<label class="field"><span>가입유형</span><select name="joinType" data-live="act">' +
              JOIN_TYPES.map(function (j) { return '<option value="' + j + '"' + (j === joinType ? ' selected' : '') + '>' + j + '</option>'; }).join('') +
            '</select></label>' +
            '<label class="field"><span>지원금 유형</span><select name="supportType" data-live="act">' +
              SUPPORT_TYPES.map(function (s) {
                return '<option value="' + esc(s) + '"' + (s === supportType ? ' selected' : '') + '>' + esc(SUPPORT_TYPE_LABEL[s] || s) + '</option>';
              }).join('') +
            '</select><span class="hint">공시지원금 = 단말할인 정책 · 선택약정 = 요금할인 정책이 기본 적용됩니다.</span></label>' +
            '<label class="field"><span>개통 유형</span><select name="deviceKind" data-live="act">' +
              [{ value: '단말', label: '단말 개통' }, { value: '2nd', label: '2nd Device' }].map(function (o) {
                return '<option value="' + esc(o.value) + '"' + (o.value === deviceKind ? ' selected' : '') + '>' + esc(o.label) + '</option>';
              }).join('') +
            '</select><span class="hint">2nd Device 는 010 개통만 0.2점입니다.</span></label>' +
            '<label class="field"><span>용량 (저장공간)</span><select name="capacity" data-live="act">' +
              [{ value: '', label: '해당 없음' }, { value: '256G', label: '256G' }, { value: '512G', label: '512G' }].map(function (o) {
                return '<option value="' + esc(o.value) + '"' + (o.value === capacity ? ' selected' : '') + '>' + esc(o.label) + '</option>';
              }).join('') +
            '</select><span class="hint">폴더블8처럼 용량별 단가가 다른 기기만 고르세요. (MRA-02 · MBA-06)</span></label>' +
            '<div class="field"><span>결합 여부</span>' +
              '<label class="check-chip' + (bundle ? ' on' : '') + '" style="height:38px;justify-content:center"><input type="checkbox" name="bundle" value="1" data-live="act"' + (bundle ? ' checked' : '') + '>인터넷·TV 결합</label>' +
              '<span class="hint">MBA-05(010+결합) · MBA-02-02(SIM+결합) 정책 대상입니다.</span></div>' +
            '<div class="field"><span>중고폰 · SIM 단독</span>' +
              '<label class="check-chip' + (usedSim ? ' on' : '') + '" style="height:38px;justify-content:center"><input type="checkbox" name="usedSim" value="1" data-live="act"' + (usedSim ? ' checked' : '') + '>중고폰·USIM 단독 (G2982·G5204)</label>' +
              '<span class="hint">MBA-02-01 · MBA-02-02 SIMple 후불 정책 대상입니다.</span></div>' +
            '<div class="field"><span>장기기변 (730일 초과)</span>' +
              '<label class="check-chip' + (longTerm ? ' on' : '') + '" style="height:38px;justify-content:center"><input type="checkbox" name="longTermChange" value="1" data-live="act"' + (longTerm ? ' checked' : '') + '>직전 개통일 포함 730일 초과 기변</label>' +
              '<button type="button" class="btn ghost small" data-action="act-ask-longterm" style="align-self:flex-start">장기기변 확인 팝업</button>' +
              '<span class="hint" id="act-longterm-hint">선택약정으로 기변할 때 MRA-05(10만·5만 원) 대상인지 함께 확인합니다.</span></div>' +
            '<div class="field"><span>스쿨덤 · Y덤</span>' +
              '<label class="check-chip' + (a.school ? ' on' : '') + '" style="height:38px;justify-content:center"><input type="checkbox" name="school" value="1" data-live="act"' + (a.school ? ' checked' : '') + '>스쿨덤 · Y덤 고객 (+1점)</label>' +
              '<span class="hint">37K 이상 요금제에서 +1.0P</span></div>' +
          '</div>' +
          '<p class="section-label">요금제 유지 / 변경</p>' +
          '<div class="form-grid">' +
            '<label class="field"><span>유지 여부</span><select name="planKeep" data-live="act">' +
              PLAN_KEEP_OPTIONS.map(function (k) { return '<option value="' + k + '"' + (k === planKeep ? ' selected' : '') + '>' + k + '</option>'; }).join('') +
            '</select><span class="hint">변경이면 지원금 유형에 맞춰 기준일이 자동으로 잡힙니다(공시 184일 · 선택약정 124일).</span></label>' +
            '<label class="field" data-plan-basis' + (planKeep === '변경' ? '' : ' hidden') + '><span>변경 기준일</span>' +
              '<select name="planBasis" data-live="act">' +
                '<option value="">기준 선택</option>' +
                PLAN_BASE_DAYS.map(function (d) { return '<option value="' + d + '"' + (d === planBasis ? ' selected' : '') + '>' + d + '일</option>'; }).join('') +
              '</select><span class="hint">지원금 유형으로 자동 선택 · 직접 바꾸면 그 값이 우선입니다.</span></label>' +
            '<label class="field" data-plan-change-box' + (planKeep === '변경' ? '' : ' hidden') + '><span>변경 예정 요금제</span>' +
              '<input type="text" name="planChangePlan" value="' + esc(a.planChangePlan || '') + '" data-live="act" data-plan-input="next" placeholder="예) 초이스90 · 유튜브·베이직" autocomplete="off">' +
              planSuggestHtml('next') +
              '<span class="hint">검색해서 고르면 달력의 요금제 변경 일정에 함께 표시됩니다.</span></label>' +
            '<label class="field"><span>변경 가능일</span><span class="calc-value" id="act-change-date">' + (changeDate ? fmtDate(changeDate) + ' (' + fmtDow(changeDate) + ')' : '—') + '</span>' +
              '<span class="hint">요금제 유지/변경과 기준일로 자동 계산됩니다.</span></label>' +
          '</div>' +
          '<p class="section-label">실력지표 항목 (MRA/MWA-00-02)</p>' +
          '<div class="form-grid">' +
            '<div class="field full"><span>부가서비스</span>' +
              '<div class="addon-chips">' + addonChipsHtml(a) + '</div>' +
              '<input type="text" name="addonsExtra" value="' + esc(addonExtraText(a)) + '" data-live="act" autocomplete="off" placeholder="목록에 없는 부가서비스 (쉼표로 구분)">' +
              '<span class="hint">필수팩L·글로벌FREE는 필수팩L 유치율, 캐치콜플러스는 캐치콜플러스 유치율(12월부터), 유튜브·디바이스·넷플릭스·구글AI는 110K 초이스 가중치(1.2 · 1.5 · 1.7) 판정에 쓰입니다.</span></div>' +
            '<label class="field"><span>보험</span><select name="insurance" data-live="act">' +
              SKILL_INSURANCE_OPTIONS.map(function (o) {
                return '<option value="' + esc(o.value) + '"' + (o.value === String(a.insurance || '') ? ' selected' : '') + '>' + esc(o.label) + '</option>';
              }).join('') +
            '</select><span class="hint">365폰케어(또는 다른 보험) 가입이면 365폰케어 항목 유치 1건입니다.</span></label>' +
            '<div class="field"><span>제휴카드</span>' +
              '<label class="check-chip' + (a.cardDone ? ' on' : '') + '" style="height:38px;justify-content:center"><input type="checkbox" name="cardDone" value="1" data-live="act"' + (a.cardDone ? ' checked' : '') + '>제휴카드 완료</label>' +
              '<span class="hint">완료일이 그 달 말일 이내면 제휴카드+상조 유치 1건입니다.</span></div>' +
            '<label class="field"><span>제휴카드 완료일</span>' +
              '<input type="date" name="cardDoneDate" value="' + esc(String(a.cardDoneDate || '').slice(0, 10)) + '" data-live="act">' +
              '<span class="hint">비워 두면 저장할 때 오늘로 들어갑니다.</span></label>' +
          '</div>' +
          '<p class="section-label">MRA-00-01 무선Point</p>' +
          '<div class="score-box">' +
            '<div class="score-head"><strong>예상 점수</strong><span class="score-total"><b id="act-point-preview">–</b></span></div>' +
            '<div class="score-row">' +
              '<label>기본 <input type="text" name="baseScore" value="' + esc(baseScoreVal) + '" inputmode="decimal" data-live="act"' + (scoreManual ? ' data-manual="1"' : '') + ' autocomplete="off"></label>' +
              '<label>가점 <input type="text" name="bonusScore" value="' + esc(bonusScoreVal) + '" inputmode="decimal" data-live="act"' + (scoreManual ? ' data-manual="1"' : '') + ' autocomplete="off"></label>' +
              '<button type="button" class="btn ghost small" data-action="act-recalc-points">자동점수 다시 계산</button>' +
            '</div>' +
            '<p class="hint" id="act-point-detail">요금제·단말기·가입유형을 고르면 자동으로 계산됩니다. 직접 고치면 수기 입력이 우선입니다.</p>' +
            '<input type="hidden" name="scoreManual" value="' + (scoreManual ? '1' : '') + '">' +
          '</div>' +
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
                '<p class="muted-text" id="act-list-price-note" style="grid-column:1/-1;margin:-4px 0 0">단말기를 고르면 모델 출고가가 자동으로 들어갑니다. 직접 고쳐도 됩니다.</p>' +
                moneyFieldLive('유심비', 'usimFee', a.usimFee, { placeholder: '7,700' }) +
                '<label class="field"><span>대납 / 송금</span><select name="payKind" data-live="act">' +
                  PAY_KINDS.map(function (k) { return '<option value="' + k + '"' + (k === payKind ? ' selected' : '') + '>' + (k === '없음' ? '없음 (미대납)' : k) + '</option>'; }).join('') +
                '</select><span class="hint">대납은 대납금액을 뺀 최초단가에만 세금, 송금은 최초단가 전체에 세금</span></label>' +
                moneyFieldLive('대납 · 송금 금액', 'payAmount', payAmount, { placeholder: '0' }) +
                readOnlyField('세금 · 자동계산', 'act-tax', '대납: (최초단가 − 대납) × 세율 · 송금·미대납: 최초단가 × 세율') +
              '</div>' +
              '<p class="section-label">중고폰 매입 · 매출 <span class="muted" style="font-weight:500">(차액은 세금 없음)</span></p>' +
              '<div class="form-grid three">' +
                '<label class="field"><span>중고폰 제품(모델)</span>' +
                  '<input type="text" name="usedPhoneModel" value="' + esc(a.usedPhoneModel || '') + '" data-live="act" data-model-input="used" autocomplete="off" placeholder="예) 아이폰 14 프로 256GB">' +
                  usedModelSuggestHtml('used') +
                  '<span class="hint">단가표 기종·자주 쓰는 중고폰에서 고르거나 직접 입력하세요. 고객과 연결되어 [제휴카드·중고폰]에 자동 등록됩니다.</span></label>' +
                moneyFieldLive('매입금액', 'usedPhoneBuy', a.usedPhoneBuy, { placeholder: '400,000' }) +
                moneyFieldLive('매출금액', 'usedPhoneSell', a.usedPhoneSell, { placeholder: '500,000' }) +
                readOnlyField('중고폰 차액 (비과세)', 'act-used-diff', '매출 − 매입 · 세금 없음') +
              '</div>' +
              '<p class="section-label">정책 · 리베 <span class="muted" style="font-weight:500">(한 건에 정책 8장까지)</span></p>' +
              '<div class="slot-tools">' +
                '<button type="button" class="btn small primary" data-action="act-fill-all">정책 자동 적용</button>' +
                (isAdmin() ? '<button type="button" class="btn ghost small" data-action="act-clear-slots">정책·리베 비우기</button>' : '') +
              '</div>' +
              '<p class="muted-text" id="act-auto-note">단말기 · 요금제 구간 · 가입유형 · 지원금 유형을 고르면 조건에 맞는 정책 단가가 기본으로 들어갑니다. 넣은 뒤에는 자유롭게 고치거나 지울 수 있습니다.</p>' +
              policySlotHtml(codes, rebates) +
            '</div>' +
            '<aside class="settle-aside">' +
              '<div class="calc-box">' +
                '<p class="section-label">예상 정산</p>' +
                '<div class="calc-row big"><span>개통 마진 (세후)</span><b id="act-margin">0원</b></div>' +
                '<div class="calc-row"><span>세전 마진</span><b id="act-before">0원</b></div>' +
                '<div class="calc-row"><span>세금 (' + taxRatePct() + '%)</span><b id="act-tax2">0원</b></div>' +
                '<div class="calc-row"><span>최초단가합계 (리베)</span><b id="act-rebate">0원</b></div>' +
                '<hr>' +
                '<div class="calc-row"><span>중고폰 차액 (비과세)</span><b id="act-used-diff2">0원</b></div>' +
                '<div class="calc-row big"><span>합산 총 마진</span><b id="act-total">0원</b></div>' +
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
  if (form) {
    planSuggestBind(form);
    if (typeof familyPickerBind === 'function') familyPickerBind(form);
    if (typeof usedModelSuggestBind === 'function') usedModelSuggestBind(form);
    // 저장된 정책이 있는 건은 그 값을 그대로 두고, 새 건은 조건이 차면 기본 정책을 자동 적용합니다.
    form.dataset.policyAuto = codes.some(function (c) { return !!c; }) ? 'manual' : '';
    actApplyPoints(form, false);
    actFillListPrice(form, false);
    if (form.dataset.policyAuto !== 'manual') actAutoPolicies(form, false);
    actRefresh(form, true);
  }
}

/* ------------------- 요금할인(선택약정) · 장기기변 확인 팝업 -------------------
   관보님 요청: "요금할인선택시 장기기변 고객일수있으니 그관련팝업 하나만들어야하고"
   · 지원금유형을 선택약정으로 고르고 가입유형이 기변이면, 730일 초과 장기기변(MRA-05)
     대상인지 한 번 물어보고, 고르는 즉시 장기기변 체크와 MRA-05 수수료를 반영합니다.
   ------------------------------------------------------------------------- */
function actLongTermBodyHtml(v) {
  let info = '<p class="ask-info">지난 개통 기록이 없어 직접 확인해 주세요.</p>';
  if (v && v.prevDays != null) {
    info = '<p class="ask-info">이 고객의 직전 개통은 <b>' + Number(v.prevDays).toLocaleString('ko-KR') + '일 전</b>입니다. ' +
      (v.prevDays > 730 ? '730일이 지나 <b>장기기변</b>에 해당합니다.' : '아직 730일이 지나지 않았습니다.') + '</p>';
  }
  return '<p>지원금유형을 <b>선택약정(요금할인)</b>으로 골랐습니다. 직전 개통일 포함 <b>730일(24개월)을 넘긴 장기기변</b> 고객이면 ' +
    '<b>MRA-05</b> 수수료(90K 이상 · 고가 기종 100,000원, 그 외 50,000원)를 함께 받습니다.</p>' + info;
}
/* 정책 칸에 그 정책이 아직 없으면 빈 칸에 넣습니다. (정책·리베를 직접 고친 상태에서도) */
function actEnsurePolicy(form, code) {
  if (!form) return;
  const selects = Array.prototype.slice.call(form.querySelectorAll('select[name^="policy"]'));
  if (selects.some(function (x) { return x.value === code; })) return;
  const hit = actPolicyCandidates(actFormValues(form)).items.filter(function (r) {
    return r.policy.code === code;
  })[0];
  if (hit) fillSlot(form, code, hit.amount);
}
function actSetLongTerm(form, on) {
  if (!form) return;
  const cb = form.querySelector('input[name="longTermChange"]');
  if (!cb) return;
  cb.checked = !!on;
  const chip = cb.closest ? cb.closest('.check-chip') : null;
  if (chip) chip.classList.toggle('on', !!on);
  if (form.dataset.policyAuto !== 'manual') actAutoPolicies(form, false);
  if (on) actEnsurePolicy(form, 'MRA-05');
  actRefresh(form, true);
}
function actAskLongTerm(form, force) {
  if (!form) return;
  const sup = form.querySelector('select[name="supportType"]');
  const jt = form.querySelector('select[name="joinType"]');
  const isSel = !sup || sup.value === '선택약정';
  const isChg = !jt || jt.value === '기변';
  if (!force && (!isSel || !isChg)) return;
  if (!force && form.dataset.ltAsked === '1') return;
  form.dataset.ltAsked = '1';
  const v = actFormValues(form);
  askPop({
    title: '장기기변(730일 초과) 고객인가요?',
    body: actLongTermBodyHtml(v),
    yesLabel: '예 · 730일 초과',
    noLabel: '아니오 · 해당 없음',
    onYes: function () { actSetLongTerm(form, true); toast('장기기변으로 표시했습니다. MRA-05 수수료를 반영합니다.', 'ok'); },
    onNo: function () { actSetLongTerm(form, false); }
  });
}
ACTIONS['act-ask-longterm'] = function (el) {
  actAskLongTerm(el.closest('form[data-form="ops-save"]'), true);
};

/* ------------------- 모델 출고가 자동 입력 ------------------- */
function actFillListPrice(form, force) {
  if (!form) return;
  const devEl = form.querySelector('input[name="device"]');
  const priceEl = form.querySelector('input[name="listPrice"]');
  if (!devEl || !priceEl) return;
  const label = String(devEl.value || '').trim();
  const master = modelMasterEntry(label);
  const price = master ? amountNum(master.listPrice) : 0;
  const current = amountNum(priceEl.value);
  const autoValue = amountNum(priceEl.dataset.autoValue || '');
  // 사용자가 직접 고쳐 쓴 값은 건드리지 않고, 비었거나 자동으로 넣은 값일 때만 채웁니다.
  if (!force && current && current !== autoValue) return;
  if (price) {
    priceEl.value = String(price);
    priceEl.dataset.autoValue = String(price);
  } else if (!current || current === autoValue) {
    priceEl.value = '';
    delete priceEl.dataset.autoValue;
  }
  const note = document.getElementById('act-list-price-note');
  if (note) {
    if (!label) note.textContent = '단말기를 고르면 모델 출고가가 자동으로 들어갑니다. 직접 고쳐도 됩니다.';
    else if (price) note.textContent = '모델 출고가 ' + won(price) + ' 자동 입력 · ' + (master.priceSource || '') + ' (직접 고칠 수 있습니다)';
    else note.textContent = '출고가 미확인 — 이 모델의 공식 출고가를 찾지 못했습니다. 직접 입력해 주세요.';
  }
}

/* ------------------- 기본 정책 자동 적용 (MRA-03 → MRA-01 → MRA-00-01) ------------------- */
/* 조건(단말기 · 구간 · 가입유형 · 지원금 유형 · 결합 · 장기기변)에 맞는 정책과 단가
   2026-12 부터는 12월 정책표(dec-policy.js)가 조건을 판단하고 금액은 정책·단가표(DB)에서 읽습니다.
   2026-11 이전 달은 지난 규칙(기본 3정책) 그대로 둡니다. */
function actPolicyCandidates(v, month) {
  v = v || {};
  const m = month || App.polMonth || polMonth({});
  const query = policyDeviceQuery(v);
  if (typeof decIsDecMonth === 'function' && decIsDecMonth(m) && typeof decPolicyItems === 'function') {
    const res = decPolicyItems({
      month: m, segment: v.segment, join: v.joinType, model: query, device: v.device,
      capacity: v.capacity, support: v.supportType, bundle: v.bundle, usedSim: v.usedSim,
      longTerm: v.longTerm, within180: v.within180, outOfTarget: v.outOfTarget,
      contract: v.contract, deviceKind: v.deviceKind, date: v.date
    });
    return {
      items: res.items.map(function (it) {
        return { policy: policyByCode(it.code) || { code: it.code, name: it.name }, amount: it.amount, note: it.note };
      }),
      blocked: res.blocked,
      month: m
    };
  }
  const list = recommendPolicies(m, v.segment, v.joinType, query, v.capacity)
    .filter(function (r) {
      if (AUTO_POLICY_CODES.indexOf(r.policy.code) === -1) return false;
      if (!amountNum(r.amount)) return false;
      return policySupports(r.policy, v.supportType);
    })
    .sort(function (a, b) {
      return AUTO_POLICY_CODES.indexOf(a.policy.code) - AUTO_POLICY_CODES.indexOf(b.policy.code);
    });
  return { items: list, blocked: [], month: m };
}

function autoPolicyCandidates(segment, joinType, model, supportType, opts) {
  opts = opts || {};
  const res = actPolicyCandidates({
    segment: segment, joinType: joinType, model: model, device: model, supportType: supportType,
    capacity: opts.capacity, bundle: opts.bundle, usedSim: opts.usedSim, longTerm: opts.longTerm,
    within180: opts.within180, outOfTarget: opts.outOfTarget, contract: opts.contract,
    deviceKind: opts.deviceKind, date: opts.date
  }, opts.month);
  return res.items;
}

function actAutoPolicies(form, force) {
  if (!form) return null;
  const note = document.getElementById('act-auto-note');
  const v = actFormValues(form);
  const setNote = function (html) { if (note) note.innerHTML = html; };
  if (!conditionsReady(v)) {
    setNote('단말기 · 요금제 구간 · 가입유형 · 지원금 유형을 모두 고르면 조건에 맞는 정책 단가가 기본으로 들어갑니다.');
    return null;
  }
  if (!force && form.dataset.policyAuto === 'manual') {
    setNote('<span class="badge info no-dot">직접 수정</span> 정책·리베를 직접 고친 상태입니다. [정책 자동 적용]을 누르면 기본값으로 다시 채웁니다.');
    return null;
  }
  const cand = actPolicyCandidates(v);
  const list = cand.items;
  const autoCodes = typeof autoPolicyCodesFor === 'function' ? autoPolicyCodesFor(cand.month) : AUTO_POLICY_CODES;
  const selects = Array.prototype.slice.call(form.querySelectorAll('select[name^="policy"]'));
  // 앞서 자동으로 넣었던 슬롯만 비우고(사용자가 넣은 다른 정책은 유지) 다시 채웁니다.
  selects.forEach(function (sel) {
    if (autoCodes.indexOf(sel.value) === -1) return;
    const reb = form.querySelector('input[name="rebate' + sel.name.replace('policy', '') + '"]');
    sel.value = '';
    if (reb) { reb.value = ''; delete reb.dataset.auto; }
  });
  if (!list.length) {
    form.dataset.policyAuto = 'filled';
    const hint = otherMonthHint(v);
    const why = (cand.blocked || []).slice(0, 3).map(function (b) {
      return esc(b.code + ' ' + b.why);
    }).join(' · ');
    setNote(monthLabel(cand.month) + ' 정책표에 ' + esc(policyDeviceQuery(v) || '') +
      ' · ' + segmentLabel(v.segment) + ' · ' + esc(v.joinType) + ' 조건으로 받을 정책이 없습니다. ' +
      (why ? '미적용 사유: ' + why + '. ' : '') +
      (hint || ''));
    return [];
  }
  list.slice(0, POLICY_SLOTS).forEach(function (r) {
    const empty = selects.filter(function (s) { return !s.value; })[0];
    if (!empty) return;
    empty.value = r.policy.code;
    const reb = form.querySelector('input[name="rebate' + empty.name.replace('policy', '') + '"]');
    if (reb) { reb.value = String(amountNum(r.amount)); reb.dataset.auto = '1'; }
  });
  form.dataset.policyAuto = 'filled';
  const extra = [];
  if (v.within180 && v.prevDays != null) extra.push('직전 개통 ' + v.prevDays + '일 경과(180일 이내 기변)');
  if (v.longTerm) extra.push('장기기변(730일 초과)');
  if (v.bundle) extra.push('결합');
  if (v.usedSim) extra.push('중고/SIM 단독');
  setNote('자동 적용 · ' + monthLabel(cand.month) + ' · ' + list.map(function (r) {
    return esc(r.policy.code) + ' ' + Number(r.amount).toLocaleString('ko-KR') + '원';
  }).join(' + ') + ' <span class="muted">(' + segmentLabel(v.segment) + ' · ' + esc(v.joinType) + ' · ' + esc(v.supportType) +
    (extra.length ? ' · ' + esc(extra.join(' · ')) : '') + ')</span> — 필요 없는 정책은 빼거나 금액을 고치세요.');
  return list;
}

/* 이 달 단가표에 조건에 맞는 단가가 없을 때, 다른 달(지난달)에 있으면 알려 줍니다.
   매달 정책표가 새로 나오므로 12월에 11월 단가만 있는 경우가 흔합니다. */
function otherMonthHint(v) {
  const month = App.polMonth || polMonth({});
  const query = policyDeviceQuery(v);
  if (!query || !v.segment) return '';
  const months = (DB.unitPrices || []).map(function (r) { return r.month; })
    .filter(function (m, i, arr) { return m && m !== month && arr.indexOf(m) === i; })
    .sort().reverse();
  for (let i = 0; i < months.length; i += 1) {
    const hit = recommendPolicies(months[i], v.segment, v.joinType, query)
      .filter(function (r) { return AUTO_POLICY_CODES.indexOf(r.policy.code) !== -1 && amountNum(r.amount) > 0; });
    if (hit.length) {
      return monthLabel(months[i]) + ' 단가표에는 ' + hit.map(function (r) {
        return r.policy.code + ' ' + Number(r.amount).toLocaleString('ko-KR') + '원';
      }).join(' · ') + ' 이 있습니다. [정책·단가]에서 [이전 달 복사]로 옮길 수 있어요. ';
    }
  }
  return '';
}

/* 지원금 유형이 바뀌면 사용자가 직접 고르지 않은 기준일을 자동으로 맞춥니다. */
function actBasisAuto(form, force) {
  if (!form) return;
  const sel = form.querySelector('select[name="planBasis"]');
  const keepEl = form.querySelector('select[name="planKeep"]');
  const stEl = form.querySelector('select[name="supportType"]');
  if (!sel || !keepEl) return;
  const want = planBasisForSupport(stEl ? stEl.value : '');
  if (!want) return;
  if (!force && sel.dataset.manual === '1') return;
  sel.value = String(want);
}

/* ---- 모달 실시간 계산 ---- */
function actScoreNum(v) {
  const n = Number(String(v == null ? '' : v).replace(/[^\d.\-]/g, ''));
  return isFinite(n) ? Math.round(n * 10) / 10 : 0;
}

/* 단가표를 찾을 때 쓰는 기기 이름.
   모델명(SM-S931N)이 비어 있어도 단말기 칸에 적은 이름(갤럭시 S26)으로 찾습니다.
   모델명 없이 이름만 적으면 예전에는 단가표를 아예 뒤지지 않아 리베가 비었습니다. */
function policyDeviceQuery(v) {
  const model = String((v && v.model) || '').trim();
  if (model) return model;
  return String((v && v.device) || '').trim();
}

function actFormValues(form) {
  const fd = new FormData(form);
  const device = String(fd.get('device') || '').trim();
  const parsed = parseDeviceLabel(device);
  const model = String(fd.get('model') || '').trim() || parsed.model;
  const petname = String(fd.get('petname') || '').trim() || parsed.petname;
  const current = DB.activations.find(function (x) { return x.id === form.dataset.id; }) || {};
  const rec = {
    listPrice: fd.get('listPrice'), commonSupport: fd.get('commonSupport'),
    extraSupport: fd.get('extraSupport'), customerPay: fd.get('customerPay'),
    storeExtraInstallment: fd.get('storeExtraInstallment'), usimFee: fd.get('usimFee'),
    payKind: String(fd.get('payKind') || '없음'),
    payAmount: fd.get('payAmount'),
    extraDaenap: 0,
    rebates: []
  };
  for (let i = 0; i < POLICY_SLOTS; i += 1) rec.rebates.push(fd.get('rebate' + i));
  rec.device = device;
  rec.model = model;
  rec.petname = petname;
  rec.plan = String(fd.get('plan') || '');
  rec.joinType = String(fd.get('joinType') || '010');
  const stRaw = String(fd.get('supportType') || '');
  rec.supportType = SUPPORT_TYPES.indexOf(stRaw) !== -1 ? stRaw : SUPPORT_TYPES[0];
  rec.deviceKind = String(fd.get('deviceKind') || '단말') === '2nd' ? '2nd' : '단말';
  rec.school = !!fd.get('school');
  rec.planKeep = String(fd.get('planKeep') || '유지') === '변경' ? '변경' : '유지';
  rec.planBasis = String(fd.get('planBasis') || '');
  rec.planChangePlan = String(fd.get('planChangePlan') || '').trim();
  rec.date = String(fd.get('date') || '') || current.date || todayISO();
  rec.segment = String(fd.get('segment') || '') || planSegment(rec.plan);
  rec.capacity = String(fd.get('capacity') || '').toUpperCase();
  rec.bundle = !!fd.get('bundle');
  rec.usedSim = !!fd.get('usedSim');
  rec.longTerm = !!fd.get('longTermChange');
  rec.contract = 24;
  rec.outOfTarget = typeof planOutOfTarget === 'function' ? planOutOfTarget(rec.plan) : false;
  /* 직전 개통일로부터 지난 날수 — 180일 이내 기변·730일 초과 장기기변 판정에 씁니다. */
  rec.prevDays = typeof prevActivationDays === 'function'
    ? prevActivationDays(String(fd.get('customerId') || ''), form.dataset.id || '', rec.date)
    : null;
  rec.within180 = rec.joinType === '기변' && rec.prevDays != null && rec.prevDays <= 180;
  rec.usedPhoneModel = String(fd.get('usedPhoneModel') || '').trim();
  rec.usedPhoneBuy = fd.get('usedPhoneBuy');
  rec.usedPhoneSell = fd.get('usedPhoneSell');
  rec.baseScore = fd.get('baseScore');
  rec.bonusScore = fd.get('bonusScore');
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

/* 자동 점수 계산 값 (수기 입력이 있으면 수기 우선) */
function actScoreInfo(form, v) {
  const baseEl = form.querySelector('input[name="baseScore"]');
  const bonusEl = form.querySelector('input[name="bonusScore"]');
  const manual = (baseEl && baseEl.dataset.manual === '1') || (bonusEl && bonusEl.dataset.manual === '1');
  if (manual) {
    const base = actScoreNum(baseEl ? baseEl.value : '');
    const bonus = actScoreNum(bonusEl ? bonusEl.value : '');
    return {
      manual: true, base: base, bonus: bonus, total: Math.round((base + bonus) * 10) / 10,
      segment: v.segment, detail: [], summary: '수기 입력 · 기본 ' + base + ' + 가점 ' + bonus + ' = ' + Math.round((base + bonus) * 10) / 10 + '점'
    };
  }
  const p = mraPoints(v);
  p.manual = false;
  return p;
}

function actApplyPoints(form, force) {
  if (!form) return null;
  const v = actFormValues(form);
  const p = mraPoints(v);
  const baseEl = form.querySelector('input[name="baseScore"]');
  const bonusEl = form.querySelector('input[name="bonusScore"]');
  const manualEl = form.querySelector('input[name="scoreManual"]');
  if (force) {
    if (baseEl) delete baseEl.dataset.manual;
    if (bonusEl) delete bonusEl.dataset.manual;
    if (manualEl) manualEl.value = '';
  }
  const manual = (baseEl && baseEl.dataset.manual === '1') || (bonusEl && bonusEl.dataset.manual === '1');
  if (manual) return p;
  if (baseEl) baseEl.value = p.segment ? String(p.base) : '';
  if (bonusEl) bonusEl.value = p.segment ? String(p.bonus) : '';
  return p;
}

function actTogglePlanBasis(form, show) {
  const box = form.querySelector('[data-plan-basis]');
  if (box) box.hidden = !show;
  const planBox = form.querySelector('[data-plan-change-box]');
  if (planBox) planBox.hidden = !show;
  if (!show) {
    const changePlan = form.querySelector('input[name="planChangePlan"]');
    if (changePlan) changePlan.value = '';
    const suggest = form.querySelector('[data-plan-suggest="next"]');
    if (suggest) suggest.hidden = true;
  }
  const sel = form.querySelector('select[name="planBasis"]');
  if (!sel) return;
  if (!show) sel.value = '';
  else if (!sel.value) sel.value = '124';
}

function actRefresh(form, refreshReco) {
  const v = actFormValues(form);
  const s = calcSettlement(v);
  const u = activationUsedPhone(v);
  const q = function (id) { return document.getElementById(id); };
  const pEl = q('act-principal');
  if (pEl) pEl.textContent = (s.principal < 0 ? '-' : '') + Math.abs(s.principal).toLocaleString('ko-KR') + '원';
  moneySpan(q('act-tax'), s.tax);
  moneySpan(q('act-tax2'), s.tax);
  moneySpan(q('act-before'), s.marginBeforeTax);
  moneySpan(q('act-margin'), s.margin);
  moneySpan(q('act-rebate'), s.rebateSum);
  moneySpan(q('act-used-diff'), u.diff);
  moneySpan(q('act-used-diff2'), u.diff);
  moneySpan(q('act-total'), s.margin + u.diff);

  const dateEl = q('act-change-date');
  if (dateEl) {
    const d = v.planKeep === '변경' ? planChangeDate(v.date, v.planBasis) : '';
    dateEl.textContent = d ? fmtDate(d) + ' (' + fmtDow(d) + ')' : '—';
    dateEl.className = 'calc-value' + (d ? ' pos' : '');
  }

  const ltHint = q('act-longterm-hint');
  if (ltHint) {
    ltHint.textContent = v.prevDays != null
      ? '직전 개통 ' + Number(v.prevDays).toLocaleString('ko-KR') + '일 전' + (v.prevDays > 730 ? ' · 730일 초과(장기기변)' : ' · 730일 이내') +
        ' — 선택약정 기변이면 MRA-05를 함께 확인하세요.'
      : '선택약정으로 기변할 때 MRA-05(10만·5만 원) 대상인지 함께 확인합니다.';
  }

  const info = actScoreInfo(form, v);
  const prev = q('act-point-preview');
  if (prev) prev.textContent = info.manual ? (info.total + '점 (수기)') : (info.segment ? info.total + '점' : '–');
  const detail = q('act-point-detail');
  if (detail) {
    detail.textContent = info.manual
      ? '수기 입력 값이 우선입니다. [자동점수 다시 계산]을 누르면 자동 값으로 바꿉니다.'
      : (info.detail && info.detail.length
        ? info.detail.join(' · ')
        : '요금제·단말기·가입유형을 고르면 자동으로 계산됩니다.');
  }

  const list = q('act-calc-list');
  if (list) {
    list.innerHTML =
      '<li><span>+ 최초단가 (리베 합계)</span><b>' + s.rebateSum.toLocaleString('ko-KR') + '</b></li>' +
      '<li><span>− 유심비</span><b>' + s.usimFee.toLocaleString('ko-KR') + '</b></li>' +
      '<li><span>− 추가지원금</span><b>' + s.extraSupport.toLocaleString('ko-KR') + '</b></li>' +
      '<li><span>− 할부금매장추가지원</span><b>' + s.storeExtra.toLocaleString('ko-KR') + '</b></li>' +
      (s.payAmount ? '<li><span>− ' + (s.payKind === '대납' ? '대납' : '송금') + ' 금액</span><b>' + s.payAmount.toLocaleString('ko-KR') + '</b></li>' : '') +
      '<li><span>− 세금</span><b>' + s.tax.toLocaleString('ko-KR') + '</b></li>' +
      '<li class="total"><span>= 개통 마진 (세후)</span><b>' + s.margin.toLocaleString('ko-KR') + '</b></li>' +
      (u.has ? '<li><span>+ 중고폰 차액 (비과세)</span><b>' + u.diff.toLocaleString('ko-KR') + '</b></li>' : '') +
      '<li class="total"><span>= 합산 총 마진</span><b>' + (s.margin + u.diff).toLocaleString('ko-KR') + '</b></li>';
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
  const cand = actPolicyCandidates(v);
  const list = cand.items;
  if (!v.segment) {
    return '<p class="section-label">조건에 맞는 정책 수수료</p><p class="reco-hint">요금제(예: 베이직 30GB)나 요금제 구간을 먼저 골라 주세요.</p>';
  }
  const query = policyDeviceQuery(v);
  if (!query) {
    return '<p class="section-label">조건에 맞는 정책 수수료</p><p class="reco-hint">단말기를 고르거나 이름(갤럭시 S26 · SM-S931N 등)을 입력하면 ' +
      segmentLabel(v.segment) + ' · ' + esc(v.joinType) + ' 조건의 정책 수수료가 나옵니다.</p>';
  }
  const total = list.reduce(function (sum, r) { return sum + amountNum(r.amount); }, 0);
  const blocked = (cand.blocked || []);
  const blockedHtml = blocked.length
    ? '<details class="reco-blocked"><summary>적용되지 않은 정책 ' + blocked.length + '개 · 사유 보기</summary><ul>' +
      blocked.map(function (b) {
        return '<li><strong>' + esc(b.code) + '</strong> <span>' + esc(b.name || '') + '</span><em>' + esc(b.why) + '</em></li>';
      }).join('') + '</ul></details>'
    : '';
  if (!list.length) {
    return '<p class="section-label">조건에 맞는 정책 수수료</p><p class="reco-hint">' + monthLabel(cand.month) + ' 정책표에 ' + esc(query) + ' · ' +
      segmentLabel(v.segment) + ' · ' + esc(v.joinType) + ' 조건으로 받을 정책이 없습니다.</p>' + blockedHtml;
  }
  return '<p class="section-label">조건에 맞는 정책 수수료 <span class="badge info">' + list.length + '</span>' +
      ' <span class="reco-total">합계 ' + Number(total).toLocaleString('ko-KR') + '원</span></p>' +
    list.map(function (r) {
      const code = r.policy.code;
      const segments = SEGMENT_KEYS.map(function (k) {
        const row = unitRowFor(cand.month, code, k, query, v.capacity);
        const val = row ? unitValue(row, v.joinType) : null;
        const fallback = typeof decPolicyDataAmount === 'function' ? decPolicyDataAmount(code, decPolicyCtx({
          month: cand.month, segment: k, join: v.joinType, model: query, capacity: v.capacity, support: v.supportType
        })) : null;
        const shown = val != null ? val : fallback;
        return '<tr' + (k === v.segment ? ' class="on"' : '') + '><td>' + segmentLabel(k) + '</td><td class="num">' +
          (shown == null ? '—' : Number(shown).toLocaleString('ko-KR')) + '</td></tr>';
      }).join('');
      return '<div class="reco-card' + (r.amount > 0 ? '' : ' zero') + '">' +
        '<div class="reco-head"><div><strong>' + esc(code) + '</strong><span>' + esc(r.policy.name) + '</span></div>' +
          '<b>' + Number(r.amount).toLocaleString('ko-KR') + '원</b></div>' +
        (r.note ? '<p class="reco-guide">' + esc(r.note) + '</p>' : (r.policy.guide ? '<p class="reco-guide">' + esc(policyGuideShort(r.policy.guide)) + '</p>' : '')) +
        '<div class="reco-actions">' +
          '<button type="button" class="btn primary small" data-action="act-fill" data-code="' + esc(code) + '" data-amount="' + r.amount + '">정책 넣기</button>' +
          '<details class="reco-more"><summary>요금제별 단가표</summary>' +
            '<table class="mini-price"><tbody>' + segments + '</tbody></table>' +
          '</details>' +
        '</div>' +
      '</div>';
    }).join('') + blockedHtml;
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
  form.dataset.policyAuto = 'manual';
  actRefresh(form, false);
  actRefresh(form, true);
};
ACTIONS['act-fill-all'] = function (el) {
  const form = el.closest('form[data-form="ops-save"]');
  if (!form) return;
  const v = actFormValues(form);
  if (!v.segment || !policyDeviceQuery(v)) { toast('단말기와 요금제 구간을 먼저 입력해 주세요.', 'error'); return; }
  const list = actPolicyCandidates(v).items;
  form.querySelectorAll('input[name^="rebate"]').forEach(function (inp) { inp.value = ''; });
  form.querySelectorAll('select[name^="policy"]').forEach(function (sel) { sel.value = ''; });
  form.dataset.policyAuto = '';
  const applied = actAutoPolicies(form, true);
  actRefresh(form, false);
  actRefresh(form, true);
  if (list.length) toast(applied.length + '개 기본 정책을 넣었습니다. 필요 없는 정책은 빼 주세요.', 'ok');
  else toast('이 모델·구간에 맞는 기본 정책 단가가 없습니다. 단가표를 확인해 주세요.', 'error');
};
ACTIONS['act-clear-slots'] = function (el) {
  if (!adminOnly('정책·리베 비우기')) return;
  const form = el.closest('form[data-form="ops-save"]');
  if (!form) return;
  form.querySelectorAll('input[name^="rebate"]').forEach(function (inp) { inp.value = ''; delete inp.dataset.auto; });
  form.querySelectorAll('select[name^="policy"]').forEach(function (sel) { sel.value = ''; });
  form.dataset.policyAuto = 'manual';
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
  if (tab === 'money') {
    const v = actFormValues(form);
    if (v.segment && policyDeviceQuery(v) && form.dataset.policyAuto !== 'manual') actAutoPolicies(form, false);
    actRefresh(form, true);
  } else if (tab === 'plan') {
    actBasisAuto(form, false);
  }
};

/* -------- 개통 창 안에서 바로 신규 고객 등록 (창을 닫지 않음) -------- */
ACTIONS['act-new-customer'] = function (el) {
  const form = el.closest('form[data-form="ops-save"]');
  const box = form ? form.querySelector('#act-new-customer') : document.getElementById('act-new-customer');
  if (!box) return;
  box.hidden = false;
  const input = box.querySelector('input[name="newCustomerName"]');
  if (input) setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (e) { try { input.focus(); } catch (e2) {} } }, 20);
};
ACTIONS['act-cancel-customer'] = function (el) {
  const form = el.closest('form[data-form="ops-save"]');
  const box = form ? form.querySelector('#act-new-customer') : null;
  if (box) box.hidden = true;
};
ACTIONS['act-save-customer'] = function (el) {
  const form = el.closest('form[data-form="ops-save"]');
  if (!form) return;
  const box = form.querySelector('#act-new-customer');
  if (!box) return;
  const valOf = function (n) {
    const input = box.querySelector('input[name="' + n + '"], select[name="' + n + '"], textarea[name="' + n + '"]');
    return input ? String(input.value || '').trim() : '';
  };
  const name = valOf('newCustomerName');
  const phone = valOf('newCustomerPhone');
  if (!name || !phone) { toast('이름과 연락처는 꼭 필요합니다.', 'error'); return; }
  const rec = createCustomerRecord({
    name: name,
    phone: phone,
    birth: valOf('newCustomerBirth'),
    prevCarrier: valOf('newCustomerPrevCarrier'),
    currentCarrier: valOf('newCustomerCurrentCarrier'),
    joinType: valOf('newCustomerJoinType'),
    familyName: valOf('newCustomerFamilyName'),
    familyRelation: valOf('newCustomerFamilyRelation'),
    familyCustomerId: valOf('newCustomerFamilyId')
  });
  if (!rec) return;
  const sel = form.querySelector('select[name="customerId"]');
  if (sel) sel.innerHTML = customerOptions(rec.id);
  const jtSel = form.querySelector('select[name="joinType"]');
  if (jtSel && rec.joinType) {
    jtSel.value = rec.joinType;
    actApplyPoints(form, false);
    actRefresh(form, false);
  }
  box.hidden = true;
  ['newCustomerName', 'newCustomerPhone', 'newCustomerBirth', 'newCustomerPrevCarrier', 'newCustomerCurrentCarrier', 'newCustomerJoinType'].forEach(function (n) {
    const input = box.querySelector('input[name="' + n + '"]');
    if (input) input.value = '';
  });
  familyPickerReset(box);
  persist(true);
  toast(rec.name + ' 고객을 등록하고 이 개통 건의 고객으로 선택했습니다.', 'ok');
};

function planPickOption(el, form) {
  if (!form) return;
  const field = el.dataset.field === 'next' ? 'next' : 'main';
  const name = el.dataset.plan || '';
  const plan = ktPlanByName(name);
  const box = form.querySelector('[data-plan-suggest="' + field + '"]');
  if (box) box.hidden = true;
  if (field === 'next') {
    const inp = form.querySelector('input[name="planChangePlan"]');
    if (inp) inp.value = plan ? plan.name : name;
    actRefresh(form, false);
    return;
  }
  const inp = form.querySelector('input[name="plan"]');
  if (inp) inp.value = plan ? plan.name : name;
  const segSel = form.querySelector('select[name="segment"]');
  if (segSel && plan) {
    segSel.value = plan.segment;
    segSel.dataset.touched = '1';
  }
  actApplyPoints(form, false);
  if (form.dataset.policyAuto !== 'manual') actAutoPolicies(form, false);
  actRefresh(form, true);
}
ACTIONS['act-plan-pick'] = function (el) {
  const form = el.closest('form[data-form="ops-save"]');
  if (!form) return;
  planPickOption(el, form);
};

ACTIONS['act-recalc-points'] = function (el) {
  const form = el.closest('form[data-form="ops-save"]');
  if (!form) return;
  actApplyPoints(form, true);
  actRefresh(form, true);
  toast('MRA 점수를 자동으로 다시 계산했습니다.', 'ok');
};

CHANGES['act-device-pick'] = function (el) {
  const form = el.closest('form[data-form="ops-save"]');
  if (!form || !el.value) return;
  const parsed = parseDeviceLabel(el.value);
  const devEl = form.querySelector('input[name="device"]');
  const modelEl = form.querySelector('input[name="model"]');
  const petEl = form.querySelector('input[name="petname"]');
  if (devEl) devEl.value = el.value;
  if (modelEl) modelEl.value = parsed.model;
  if (petEl) petEl.value = parsed.petname;
  const priceEl = form.querySelector('input[name="listPrice"]');
  if (priceEl) { priceEl.value = ''; delete priceEl.dataset.autoValue; }
  actFillListPrice(form, true);
  actApplyPoints(form, false);
  if (form.dataset.policyAuto !== 'manual') actAutoPolicies(form, false);
  actRefresh(form, true);
};

LIVES['act'] = function (el) {
  const form = el.closest('form[data-form="ops-save"]');
  if (!form) return;
  const name = el.name || '';
  if (name === 'baseScore' || name === 'bonusScore') {
    el.dataset.manual = '1';
    const manualEl = form.querySelector('input[name="scoreManual"]');
    if (manualEl) manualEl.value = '1';
    actRefresh(form, false);
    return;
  }
  if (name === 'device') {
    const rawText = String(el.value || '').trim();
    const parsed = parseDeviceLabel(rawText);
    const modelEl = form.querySelector('input[name="model"]');
    const petEl = form.querySelector('input[name="petname"]');
    if (modelEl && parsed.model) modelEl.value = parsed.model;
    // 코드만 치는 중간에는 펫네임이 'SM' 처럼 잔여값으로 남지 않게 지우고, 마스터에 있는 기기는 한글 이름을 채웁니다.
    if (petEl) {
      if (parsed.petname) petEl.value = parsed.petname;
      else if (looksLikeModelCode(rawText) || looksLikeTypedModelCode(rawText)) {
        const master = modelMasterEntry(parsed.model || rawText);
        petEl.value = master && master.petname ? String(master.petname) : '';
      } else if (!rawText) petEl.value = '';
    }
    actFillListPrice(form, false);
  }
  if (name === 'plan') {
    planSuggestRender(form, 'main');
    const seg = planSegment(el.value);
    const segSel = form.querySelector('select[name="segment"]');
    if (seg && segSel && !segSel.dataset.touched) segSel.value = seg;
  }
  if (name === 'planChangePlan') planSuggestRender(form, 'next');
  if (name === 'segment') el.dataset.touched = '1';
  if (name === 'planKeep') {
    actTogglePlanBasis(form, el.value === '변경');
    if (el.value === '변경') actBasisAuto(form, true);
  }
  if (name === 'bizType') {
    const cb = form.querySelector('input[name="usedSim"]');
    const want = String(el.value || '').indexOf('중고') !== -1;
    if (cb && !!cb.checked !== want) {
      cb.checked = want;
      const usedChip = cb.closest ? cb.closest('.check-chip') : null;
      if (usedChip) usedChip.classList.toggle('on', want);
    }
  }
  if (name === 'planBasis') el.dataset.manual = '1';
  if (name === 'supportType') {
    actBasisAuto(form, false);
    actAskLongTerm(form, false);
  }
  if (name === 'joinType' && el.value === '기변') actAskLongTerm(form, false);
  const chip = el.closest ? el.closest('.check-chip') : null;
  if (chip && /^(checkbox)$/i.test(el.type || '')) chip.classList.toggle('on', !!el.checked);
  if (/^rebate\d+$/.test(name)) form.dataset.policyAuto = 'manual';
  if (/^policy\d+$/.test(name)) {
    if (el.value) {
      form.dataset.policyAuto = 'manual';
      // 정책을 고르면 그 정책의 단가를 리베 칸에 자동으로 넣습니다. (이미 값이 있으면 그대로)
      const idx = name.replace('policy', '');
      const reb = form.querySelector('input[name="rebate' + idx + '"]');
      const v = actFormValues(form);
      if (reb && !amountNum(reb.value) && policyDeviceQuery(v) && v.segment) {
        const row = unitRowFor(App.polMonth || polMonth({}), el.value, v.segment, policyDeviceQuery(v));
        if (row) reb.value = String(unitValue(row, v.joinType));
      }
    }
  }
  const scoreFields = ['plan', 'segment', 'device', 'model', 'petname', 'joinType', 'deviceKind', 'school', 'supportType'];
  if (scoreFields.indexOf(name) !== -1) actApplyPoints(form, false);
  const autoFields = ['plan', 'segment', 'device', 'model', 'petname', 'joinType', 'supportType', 'deviceKind',
    'capacity', 'bundle', 'usedSim', 'longTermChange'];
  if (autoFields.indexOf(name) !== -1 && form.dataset.policyAuto !== 'manual') actAutoPolicies(form, false);
  const needsReco = ['plan', 'model', 'joinType', 'segment', 'device', 'petname', 'supportType'].indexOf(name) !== -1;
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
  if (!adminOnly('업무 항목 삭제')) return;
  const kind = el.dataset.kind;
  const id = el.dataset.id;
  const store = kind === 'activation' ? DB.activations : kind === 'change' ? DB.changes : kind === 'accessory' ? DB.accessories : DB.cards;
  const rec = store.find(function (x) { return x.id === id; });
  if (!rec) return;
  const label = rec.title || (rec.type === '유선' ? (wiredCustomerNameOf(rec) || '유선 개통') : rec.device) || rec.item || '항목';
  if (!confirmDo('[' + label + '] 항목을 삭제할까요?\n삭제하면 되돌릴 수 없습니다.')) return;
  if (kind === 'activation') deleteActivationRecord(id);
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

/* 개통 폼 값 → 저장할 레코드 (테스트에서도 그대로 씁니다) */
function activationPayloadOf(fd, type) {
  const device = String(fd.get('device') || '').trim();
  const parsed = parseDeviceLabel(device);
  const model = String(fd.get('model') || '').trim() || parsed.model;
  const petname = String(fd.get('petname') || '').trim() || parsed.petname;
  // 모델 코드만 입력해도 목록에서 읽기 쉽게 '펫네임 (모델명)'으로 남깁니다. (SM-S947NK → 갤럭시 S26 플러스 (SM-S947NK))
  const deviceText = (device && !parsed.petname && (looksLikeModelCode(device) || looksLikeTypedModelCode(device)))
    ? (deviceLabel(petname, model) || device)
    : device;
  const plan = String(fd.get('plan') || '').trim();
  const segment = String(fd.get('segment') || '') || planSegment(plan);
  const jt = String(fd.get('joinType') || '');
  const joinType = JOIN_TYPES.indexOf(jt) !== -1 ? jt : '010';
  const stRaw = String(fd.get('supportType') || '');
  const supportType = SUPPORT_TYPES.indexOf(stRaw) !== -1 ? stRaw : SUPPORT_TYPES[0];
  const deviceKind = String(fd.get('deviceKind') || '단말') === '2nd' ? '2nd' : '단말';
  /* v23 — 12월 정책표 조건: 용량 · 결합 · 중고/SIM 단독 · 장기기변(730일 초과) */
  const capacity = String(fd.get('capacity') || '').trim().toUpperCase();
  const bundle = !!fd.get('bundle');
  const usedSim = !!fd.get('usedSim');
  const longTermChange = !!fd.get('longTermChange');
  const school = !!fd.get('school');
  const planKeep = String(fd.get('planKeep') || '유지') === '변경' ? '변경' : '유지';
  const basisRaw = Number(String(fd.get('planBasis') || ''));
  let planBasis = planKeep === '변경' && PLAN_BASE_DAYS.indexOf(basisRaw) !== -1 ? basisRaw : 0;
  // 기준일을 고르지 않았으면 지원금 유형으로 잡습니다. (공시 184 · 선택약정 124)
  if (!planBasis && planKeep === '변경') planBasis = planBasisForSupport(supportType);
  const date = String(fd.get('date') || todayISO());
  const rebates = [];
  const codes = [];
  for (let i = 0; i < POLICY_SLOTS; i += 1) {
    rebates.push(amountNum(fd.get('rebate' + i)));
    codes.push(String(fd.get('policy' + i) || ''));
  }
  const pk = String(fd.get('payKind') || '없음');
  const payKind = PAY_KINDS.indexOf(pk) !== -1 ? pk : '없음';
  const rawBase = fd.get('baseScore');
  const rawBonus = fd.get('bonusScore');
  const hasBase = rawBase !== null && rawBase !== undefined && String(rawBase).trim() !== '';
  const hasBonus = rawBonus !== null && rawBonus !== undefined && String(rawBonus).trim() !== '';
  const auto = mraPoints({ segment: segment, plan: plan, device: device, model: model, petname: petname, joinType: joinType, deviceKind: deviceKind, school: school });
  const baseScore = hasBase ? actScoreNum(rawBase) : auto.base;
  const bonusScore = hasBonus ? actScoreNum(rawBonus) : auto.bonus;
  const payload = {
    customerId: String(fd.get('customerId') || ''),
    type: type,
    bizType: SKILL_BIZ_TYPES.indexOf(String(fd.get('bizType') || '')) !== -1 ? String(fd.get('bizType')) : '휴대폰',
    addons: addonsOfFD(fd),
    insurance: String(fd.get('insurance') || ''),
    cardDone: !!fd.get('cardDone'),
    cardDoneDate: fd.get('cardDone') ? (String(fd.get('cardDoneDate') || '').slice(0, 10) || date) : '',
    device: deviceText, model: model, petname: petname,
    plan: plan, segment: segment, joinType: joinType, supportType: supportType, deviceKind: deviceKind, school: school,
    capacity: capacity, bundle: bundle, usedSim: usedSim, longTermChange: longTermChange,
    planKeep: planKeep,
    planBasis: planBasis ? String(planBasis) : '',
    planChangeDate: planBasis ? planChangeDate(date, planBasis) : '',
    planChangePlan: planKeep === '변경' ? String(fd.get('planChangePlan') || '').trim() : '',
    number: formatPhone(String(fd.get('number') || '')),
    date: date,
    status: String(fd.get('status') || '개통완료'),
    seller: String(fd.get('seller') || '').trim(),
    memo: String(fd.get('memo') || '').trim(),
    listPrice: amountNum(fd.get('listPrice')) || deviceListPrice(device || deviceLabel(petname, model)),
    commonSupport: amountNum(fd.get('commonSupport')),
    extraSupport: amountNum(fd.get('extraSupport')),
    customerPay: amountNum(fd.get('customerPay')),
    storeExtraInstallment: amountNum(fd.get('storeExtraInstallment')),
    usimFee: amountNum(fd.get('usimFee')),
    payKind: payKind,
    payAmount: amountNum(fd.get('payAmount')),
    extraDaenap: 0,
    usedPhoneModel: String(fd.get('usedPhoneModel') || '').trim(),
    usedPhoneBuy: amountNum(fd.get('usedPhoneBuy')),
    usedPhoneSell: amountNum(fd.get('usedPhoneSell')),
    baseScore: baseScore,
    bonusScore: bonusScore,
    score: Math.round((baseScore + bonusScore) * 10) / 10,
    scoreAuto: String(fd.get('scoreManual') || '') !== '1',
    policyCodes: codes,
    rebates: rebates,
    policySnapshot: policySnapshotOf(codes, rebates)
  };
  payload.prevDays = typeof prevActivationDays === 'function'
    ? prevActivationDays(payload.customerId, '', date) : null;
  payload.within180 = payload.joinType === '기변' && payload.prevDays != null && payload.prevDays <= 180;
  const calc = calcSettlement(payload);
  payload.principal = calc.principal;
  payload.rebateSum = calc.rebateSum;
  payload.tax = calc.tax;
  payload.marginBeforeTax = calc.marginBeforeTax;
  payload.margin = calc.margin;
  payload.taxRate = calc.taxRate;
  payload.settledAt = new Date().toISOString();
  return payload;
}

function saveActivationRecord(payload, id) {
  if (!payload || !payload.customerId) return null;
  let rec = null;
  if (id) {
    rec = DB.activations.find(function (x) { return x.id === id; });
    if (!rec) return null;
    Object.assign(rec, payload);
    rec.updatedAt = new Date().toISOString();
  } else {
    payload.id = uid('a');
    payload.createdAt = new Date().toISOString();
    DB.activations.push(payload);
    rec = payload;
  }
  syncCustomerDevice(rec);
  syncActivationUsedPhone(rec);
  return rec;
}

function deleteActivationRecord(id) {
  DB.activations = DB.activations.filter(function (a) { return a.id !== id; });
  removeActivationUsedPhone(id);
}

FORMS['ops-save'] = function (form) {
  const fd = new FormData(form);
  const kind = form.dataset.kind;
  const id = form.dataset.id || '';
  const customerId = String(fd.get('customerId') || '');
  if (!customerId) { toast('고객을 선택해 주세요.', 'error'); return; }

  if (kind === 'activation') {
    const type = form.dataset.type || '무선';
    const payload = activationPayloadOf(fd, type);
    if (!payload.device) { toast('단말기(상품)를 입력해 주세요.', 'error'); return; }
    if (!saveActivationRecord(payload, id)) return;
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
    const modelName = String(fd.get('model') || '').trim();
    const rawTitle = String(fd.get('title') || '').trim();
    const payload = {
      customerId: customerId,
      kind: cardKind,
      title: rawTitle || (used && modelName ? modelName + ' 매입' : ''),
      model: used ? modelName : '',
      date: String(fd.get('date') || todayISO()),
      status: String(fd.get('status') || '미완료'),
      memo: String(fd.get('memo') || '').trim(),
      buyPrice: used ? amountNum(fd.get('buyPrice')) : 0,
      settleMethod: used ? (USED_SETTLE_METHODS.indexOf(method) !== -1 ? method : '송금') : '',
      settleAmount: used ? amountNum(fd.get('settleAmount')) : 0
    };
    if (!payload.title) { toast('내용을 입력해 주세요.', 'error'); return; }
    if (!used) {
      const linked = String(fd.get('linkedActivationId') || '');
      payload.linkedActivationId = DB.activations.some(function (x) { return x.id === linked; }) ? linked : '';
    }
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
    '개통일', '구분', '점수', '기본점수', '가점', '판매자', '고객명', '연락처', '통신사', '단말기', '모델명', '펫네임', '가입유형', '지원금유형', '개통유형',
    '요금제', '요금제구간', '요금제유지여부', '요금제기준일', '요금제변경가능일',
    '출고가', '공통지원금', '추가지원금', '고객결제', '할부금매장추가지원', '할부원금',
    '유심비', '대납송금구분', '대납송금금액',
    '중고폰모델', '중고폰매입', '중고폰매출', '중고폰차액', '개통마진(세후)', '합산총마진'
  ];
  for (let i = 1; i <= POLICY_SLOTS; i += 1) head.push('정책' + i);
  for (let i = 1; i <= POLICY_SLOTS; i += 1) head.push('리베' + i);
  head.push('리베합계', '세금', '세전마진', '상태', '메모');

  const rows = list.map(function (a) {
    const s = settleOf(a);
    const u = activationUsedPhone(a);
    const c = customerById(a.customerId) || {};
    const codes = Array.isArray(a.policyCodes) ? a.policyCodes : [];
    const rebates = Array.isArray(a.rebates) ? a.rebates : [];
    const keep = planChangeInfo(a);
    const row = [
      a.date || '', a.type || '', actTotalScore(a), actBaseScore(a), actBonusScore(a), a.seller || '', customerName(a.customerId),
      formatPhone(c.phone || a.number || ''), c.carrier || '', a.device || '', a.model || '', a.petname || '', a.joinType || '',
      a.supportType || '',
      a.deviceKind === '2nd' ? '2nd Device' : '단말',
      a.plan || '', a.segment ? segmentLabel(a.segment) : '', keep.keep, keep.keep === '변경' ? keep.basis + '일' : '', keep.date || '',
      amountNum(a.listPrice), amountNum(a.commonSupport), amountNum(a.extraSupport), amountNum(a.customerPay),
      amountNum(a.storeExtraInstallment), s.principal, amountNum(a.usimFee), s.payKind, s.payAmount,
      u.model || '', u.buy, u.sell, u.diff, s.margin, s.margin + u.diff
    ];
    for (let i = 0; i < POLICY_SLOTS; i += 1) row.push(codes[i] || '');
    for (let i = 0; i < POLICY_SLOTS; i += 1) row.push(amountNum(rebates[i]));
    row.push(s.rebateSum, s.tax, s.marginBeforeTax, a.status || '개통완료', a.memo || '');
    return row;
  });

  const lines = [head].concat(rows).map(function (row) { return row.map(csvCell).join(','); });
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  downloadBlob(blob, type + '개통관리_' + todayISO() + '.csv');
}

/* ============================================================================
   유선 개통 (인터넷 · TV · WIFI · STB) — 무선과 완전히 분리된 전용 화면
   ----------------------------------------------------------------------------
   · 목록(#/ops?tab=유선 개통) · 유선 전용 등록/수정 폼 · 유선 약갱관리
   · 계산·귀속 규칙은 core.js 의 calcWiredSettlement · wiredMonthOf 를 그대로 씁니다.
   · 유선은 정책·단가표·무선Point·단말기·가입유형(010/MNP/기변)을 쓰지 않습니다.
   ========================================================================== */

const WIRED_SORTS = [
  { value: 'open', label: '개통일 최신순' },
  { value: 'install', label: '가설일정 최신순' },
  { value: 'received', label: '접수일 최신순' },
  { value: 'expiry', label: '약정만료 임박순' }
];

function wiredAll() {
  return (DB.activations || []).filter(function (a) { return a && a.type === '유선'; });
}
function wiredCustomerNameOf(a) {
  a = a || {};
  const manual = String(a.wiredCustomerName || '').trim();
  if (manual) return manual;
  if (a.customerId && customerById(a.customerId)) return customerName(a.customerId);
  return '';
}
function wiredPhoneOf(a) {
  a = a || {};
  const phone = String(a.number || '').trim() || String((customerById(a.customerId) || {}).phone || '');
  return formatPhone(phone);
}
function wiredBirthOf(a) {
  a = a || {};
  return String(a.birth || (customerById(a.customerId) || {}).birth || '').slice(0, 10);
}
function ageOf(birth) {
  if (!birth) return '';
  const b = parseISO(birth);
  const t = parseISO(todayISO());
  let age = t.getFullYear() - b.getFullYear();
  const m = t.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && t.getDate() < b.getDate())) age -= 1;
  return age >= 0 && age < 130 ? '만 ' + age + '세' : '';
}
/* 동판(동시판매)으로 이어진 무선 고객 + 그 고객의 가족 */
function wiredLinkedNames(a) {
  a = a || {};
  const names = [];
  const simul = String(a.simulCustomerName || '').trim();
  if (simul) names.push(simul);
  const c = customerById(a.customerId);
  if (c) {
    if (c.name && names.indexOf(c.name) === -1) names.push(c.name);
    String(c.family || '').split(/[,，、·\/]/).forEach(function (v) {
      const t = v.trim();
      if (t && names.indexOf(t) === -1) names.push(t);
    });
  }
  return names;
}
function wiredLinkedText(a) {
  const names = wiredLinkedNames(a).slice(1);
  if (!names.length) return '';
  return '가족 ' + names.length + '명 · ' + names.join(', ');
}
function wiredMatch(a, q) {
  const s = String(q || '').trim();
  if (!s) return true;
  const hay = [
    wiredCustomerNameOf(a), a.number, a.accessNo, a.internet, a.wifi, a.tv, a.stb,
    a.tvAdd1, a.tvAdd2, a.tvAdd3, a.stbAdd1, a.stbAdd2, a.stbAdd3,
    a.giftName, a.seller, a.memo, a.simulCustomerName,
    a.receivedDate, a.date, a.installDate, a.changeProduct,
    wiredLinkedNames(a).join(' ')
  ].join(' ');
  if (hay.indexOf(s) !== -1) return true;
  const d = digits(s);
  if (d && d.length >= 3 && digits(a.number).indexOf(d) !== -1) return true;
  return false;
}
function wiredSortList(list) {
  const sort = App.wiredSort || 'open';
  const arr = list.slice();
  const keyOf = function (a, field) { return String(a[field] || ''); };
  return arr.sort(function (a, b) {
    if (sort === 'expiry') {
      const ae = wiredContractEnd(a) || '9999-12-31';
      const be = wiredContractEnd(b) || '9999-12-31';
      if (ae !== be) return ae.localeCompare(be);
    } else if (sort === 'install') {
      const av = keyOf(a, 'installDate') || keyOf(a, 'date');
      const bv = keyOf(b, 'installDate') || keyOf(b, 'date');
      if (av !== bv) return bv.localeCompare(av);
    } else if (sort === 'received') {
      const av = keyOf(a, 'receivedDate') || keyOf(a, 'date');
      const bv = keyOf(b, 'receivedDate') || keyOf(b, 'date');
      if (av !== bv) return bv.localeCompare(av);
    } else {
      const av = keyOf(a, 'date');
      const bv = keyOf(b, 'date');
      if (av !== bv) return bv.localeCompare(av);
    }
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });
}
function wiredList(month) {
  const key = String(month || App.opsMonth || monthKey(todayISO()));
  let list = wiredAll();
  if (App.wiredPeriod !== 'all') list = list.filter(function (a) { return wiredMonthOf(a) === key; });
  const q = String(App.opsQuery || '').trim();
  if (q) list = list.filter(function (a) { return wiredMatch(a, q); });
  return wiredSortList(list);
}
function wiredRenewalList(todayIso) {
  const day = String(todayIso || todayISO()).slice(0, 10);
  return wiredAll()
    .filter(function (a) { return wiredInRenewalWindow(a, day); })
    .sort(function (a, b) {
      const ad = wiredRenewalInfo(a, day).dday;
      const bd = wiredRenewalInfo(b, day).dday;
      return (ad == null ? 999999 : ad) - (bd == null ? 999999 : bd);
    });
}

/* ------------------------------- 요약 카드 ------------------------------- */
function wiredSummaryHtml(month) {
  const all = wiredAll();
  const done = all.filter(wiredIsDone);
  const pending = all.length - done.length;
  const monthList = done.filter(function (a) { return wiredMonthOf(a) === month; });
  const t = actTotals(monthList);
  const avg = monthList.length ? Math.round(t.score / monthList.length * 10) / 10 : 0;
  return '<div class="stat-grid">' +
    '<div class="stat-card"><div><span class="stat-label">총 유선 건수</span><strong class="stat-value">' + done.length + '<span>건</span></strong>' +
      '<span class="stat-delta">' + (pending ? '미개통 ' + pending + '건 제외 · 전체 ' + all.length + '건' : '미개통 없음 · 전체 ' + all.length + '건') + '</span></div></div>' +
    '<div class="stat-card"><div><span class="stat-label">' + esc(monthLabel(month)) + ' 유선 건수</span><strong class="stat-value">' + monthList.length + '<span>건</span></strong>' +
      '<span class="stat-delta">접수월 기준 · 개통일 있는 건</span></div></div>' +
    '<div class="stat-card"><div><span class="stat-label">유선 점수 합계</span><strong class="stat-value">' + t.score + '<span>점</span></strong>' +
      '<span class="stat-delta">' + esc(monthLabel(month)) + ' · 건당 평균 ' + avg + '점</span></div></div>' +
    '<div class="stat-card"><div><span class="stat-label">최종 마진 합계</span><strong class="stat-value ' + (t.margin < 0 ? 'neg' : '') + '">' + Number(t.margin).toLocaleString('ko-KR') + '<span>원</span></strong>' +
      '<span class="stat-delta">리베 ' + Number(t.rebate).toLocaleString('ko-KR') + '원 · 세금 ' + Number(t.tax).toLocaleString('ko-KR') + '원</span></div></div>' +
    '</div>';
}

/* ------------------------------ 유선 개통 화면 ------------------------------ */
function renderWiredOps(tabsHtml, params) {
  App.opsTab = WIRED_TAB;
  const month = /^\d{4}-\d{2}$/.test(String(params.month || '')) ? params.month : (App.opsMonth || monthKey(todayISO()));
  App.opsMonth = month;
  if (params.sort) App.wiredSort = params.sort;
  if (!App.wiredSort) App.wiredSort = 'open';
  if (params.period) App.wiredPeriod = params.period === 'all' ? 'all' : 'month';
  if (!App.wiredPeriod) App.wiredPeriod = 'month';

  const periodChip = function (key, label) {
    return '<button class="chip' + (App.wiredPeriod === key ? ' active' : '') + '" data-action="wired-period" data-period="' + key + '">' + label + '</button>';
  };

  return '' +
    '<section class="page-head">' +
      '<div><h2>개통고객</h2><p class="page-sub">인터넷·TV 유선 개통을 등록하고 접수일 · 가설일정 · 개통일과 월별 점수·마진을 확인합니다. 실적·점수는 개통일이 있는 건만 반영하고, 접수월과 개통월이 다르면 접수월로 잡힙니다.</p></div>' +
      '<div class="head-actions">' +
        '<button class="btn small ghost" data-action="wired-refresh">↻ 새로고침</button>' +
        '<button class="btn primary" data-action="ops-add" data-kind="activation" data-type="유선">+ 유선 개통</button>' +
      '</div>' +
    '</section>' +
    '<div class="tabs">' + tabsHtml + '</div>' +
    '<section class="view-bar wired-toolbar">' +
      '<div class="month-nav">' +
        '<button data-action="wired-month" data-delta="-1" aria-label="이전 달">‹</button>' +
        '<strong>' + monthLabel(month) + '</strong>' +
        '<button data-action="wired-month" data-delta="1" aria-label="다음 달">›</button>' +
        '<input class="month-input" type="month" data-change="wired-month-pick" value="' + esc(month) + '" aria-label="조회 월">' +
        '<button class="today-btn" data-action="wired-this-month">이번 달</button>' +
      '</div>' +
      '<div class="view-switch">' + periodChip('month', '선택 월') + periodChip('all', '전체') + '</div>' +
      '<label class="wired-sort"><span>정렬</span><select data-change="wired-sort">' +
        WIRED_SORTS.map(function (s) {
          return '<option value="' + s.value + '"' + ((App.wiredSort || 'open') === s.value ? ' selected' : '') + '>' + esc(s.label) + '</option>';
        }).join('') +
      '</select></label>' +
    '</section>' +
    wiredSummaryHtml(month) +
    '<section class="card">' +
      '<div class="filter-bar">' +
        '<div class="filter-chips"><span class="muted-text" style="font-size:12px">유선은 정책·단가표 대신 유선리베 1~5를 직접 적습니다.</span></div>' +
        '<div class="right"><input class="search-input" id="ops-search" type="search" placeholder="고객명 · 전화번호 · 인터넷 · TV · 판매자 · 비고" value="' + esc(App.opsQuery || '') + '" aria-label="유선 개통 검색"></div>' +
      '</div>' +
      '<div class="table-wrap">' + wiredTableHtml() + '</div>' +
    '</section>';
}

function wiredTableHtml() {
  const head = ['', '접수일', '개통일', '고객명', '전화번호', '인터넷', 'TV', '점수', '최종 마진'];
  return '<table class="table wired-table"><thead><tr>' + head.map(function (h, i) {
    return '<th' + (i === 0 ? ' style="width:34px"' : '') + (i === head.length - 1 ? ' style="text-align:right"' : '') + '>' + h + '</th>';
  }).join('') + '</tr></thead><tbody id="ops-rows">' + wiredRowsHtml() + '</tbody></table>';
}

function wiredDetailItem(label, value) {
  return '<div class="wd-item"><span>' + esc(label) + '</span><strong>' + (value === '' || value == null ? '<span class="muted-text">—</span>' : value) + '</strong></div>';
}

function wiredRowsHtml() {
  const month = App.opsMonth || monthKey(todayISO());
  const list = wiredList(month);
  if (!list.length) {
    return '<tr><td colspan="9" style="padding:0">' + emptyState('🌐', '등록된 유선 개통이 없습니다',
      '인터넷·TV 유선 개통을 등록하면 접수월 실적·점수와 3년 약정만료(약갱)까지 한 번에 관리됩니다.',
      '<button class="btn primary small" data-action="ops-add" data-kind="activation" data-type="유선">+ 유선 개통 등록</button>') + '</td></tr>';
  }
  return list.map(function (a) {
    const s = calcWiredSettlement(a);
    const done = wiredIsDone(a);
    const name = wiredCustomerNameOf(a);
    const phone = wiredPhoneOf(a);
    const birth = wiredBirthOf(a);
    const score = wiredScoreOf(a);
    const renew = wiredRenewalInfo(a);
    const rebateText = s.rebates.filter(function (v) { return v; }).map(function (v) { return Math.abs(v).toLocaleString('ko-KR'); }).join(' + ');
    const addText = function (keys) {
      return keys.map(function (k) { return String(a[k] || '').trim(); }).filter(Boolean).join(' · ');
    };
    const giftText = [String(a.giftName || '').trim(), amountNum(a.giftAmount) ? Number(amountNum(a.giftAmount)).toLocaleString('ko-KR') + '원' : '']
      .filter(Boolean).join(' · ');

    return '<tr class="wired-row' + (done ? '' : ' row-pending') + '">' +
        '<td class="wired-toggle-cell"><button type="button" class="icon-mini wired-toggle" data-action="wired-expand" aria-label="상세 펼침">›</button></td>' +
        '<td data-label="접수일" class="nowrap">' + fmtDate(a.receivedDate) + '</td>' +
        '<td data-label="개통일" class="nowrap">' + (done ? fmtDate(a.date) : '<span class="badge warn no-dot" title="개통일자가 없어 실적·점수에 반영되지 않습니다">- 미개통 · 실적 제외</span>') + '</td>' +
        '<td data-label="고객명" class="cell-main"><div class="cc-name">' + esc(name || '—') + '</div>' +
          (String(a.simulCustomerName || '').trim() ? '<div class="muted-text" style="font-size:11px">동판 · ' + esc(a.simulCustomerName) + '</div>' : '') + '</td>' +
        '<td data-label="전화번호" class="nowrap">' + (phone ? esc(phone) : '<span class="muted-text">—</span>') +
          (birth ? '<div class="muted-text" style="font-size:11px">' + esc(fmtDate(birth)) + (ageOf(birth) ? ' (' + ageOf(birth).replace('만 ', '') + ')' : '') + '</div>' : '') + '</td>' +
        '<td data-label="인터넷">' + (String(a.internet || '').trim() ? esc(a.internet) : '<span class="muted-text">—</span>') +
          (String(a.wifi || '').trim() ? '<div class="muted-text" style="font-size:11px">WIFI ' + esc(a.wifi) + '</div>' : '') + '</td>' +
        '<td data-label="TV">' + (String(a.tv || '').trim() ? esc(a.tv) : '<span class="muted-text">—</span>') +
          (String(a.stb || '').trim() ? '<div class="muted-text" style="font-size:11px">' + esc(a.stb) + '</div>' : '') + '</td>' +
        '<td data-label="점수" class="num nowrap">' + (done ? score + '점' : '<span class="muted-text">—</span>') + '</td>' +
        '<td data-label="최종 마진" class="num nowrap">' + (done ? moneyCell(s.margin, true) : '<span class="muted-text">—</span>') + '</td>' +
      '</tr>' +
      '<tr class="wired-detail-row" hidden><td colspan="9"><div class="wired-detail-box">' +
        wiredDetailItem('가설일정', a.installDate ? esc(fmtDate(a.installDate)) : '') +
        wiredDetailItem('STB', esc(a.stb || '')) +
        wiredDetailItem('약정', '36개월 (3년)') +
        wiredDetailItem('약정만료', wiredContractEnd(a) ? esc(fmtDate(wiredContractEnd(a))) + (renew.state && renew.state !== '여유' ? ' <span class="badge ' + renew.tone + ' no-dot">' + esc(renew.state) + '</span>' : '') : '') +
        wiredDetailItem('사은품', esc(giftText)) +
        wiredDetailItem('판매자', esc(a.seller || '')) +
        wiredDetailItem('연결가족', esc(wiredLinkedText(a) || a.simulCustomerName || '')) +
        wiredDetailItem('비고', esc(a.memo || '')) +
        wiredDetailItem('접속번호', esc(a.accessNo || '')) +
        wiredDetailItem('WIFI', esc(a.wifi || '')) +
        wiredDetailItem('패밀리여부', esc(a.family || '')) +
        wiredDetailItem('TV 추가단말', esc(addText(['tvAdd1', 'tvAdd2', 'tvAdd3']))) +
        wiredDetailItem('STB 추가단말', esc(addText(['stbAdd1', 'stbAdd2', 'stbAdd3']))) +
        wiredDetailItem('유선리베', rebateText ? esc(rebateText) + ' = ' + Number(s.rebateSum).toLocaleString('ko-KR') + '원' : '') +
        wiredDetailItem('세금 (13.3%)', Number(s.tax).toLocaleString('ko-KR') + '원') +
        wiredDetailItem('사은품돌려받기', s.giftBack ? Number(s.giftBack).toLocaleString('ko-KR') + '원' : '') +
        wiredDetailItem('현금입금', s.cashIn ? Number(s.cashIn).toLocaleString('ko-KR') + '원' : '') +
        wiredDetailItem('위약금지원', s.penaltySupport ? Number(s.penaltySupport).toLocaleString('ko-KR') + '원' : '') +
        wiredDetailItem('변경', [a.changeDate ? fmtDate(a.changeDate) : '', a.changeProduct || ''].filter(Boolean).join(' · ')) +
        '<div class="wd-actions">' +
          (a.customerId ? '<button type="button" class="btn ghost small" data-action="wired-view" data-id="' + a.id + '">고객 보기</button>' : '') +
          '<button type="button" class="btn small" data-action="ops-edit" data-kind="activation" data-id="' + a.id + '">수정</button>' +
          (isAdmin() ? '<button type="button" class="btn ghost small" data-action="ops-delete" data-kind="activation" data-id="' + a.id + '">삭제</button>' : '') +
        '</div>' +
      '</div></td></tr>';
  }).join('');
}

/* ------------------------------ 유선 약갱관리 ------------------------------ */
function renderWiredRenewal(tabsHtml) {
  App.opsTab = WIRED_RENEWAL_TAB;
  const today = todayISO();
  const list = wiredRenewalList(today);
  const expired = list.filter(function (a) { return wiredRenewalInfo(a, today).state === '만료'; });
  const openable = list.filter(function (a) { return wiredRenewalInfo(a, today).state === '갱신가능'; });
  const linked = list.filter(function (a) { return !!(a.simulActivationId || wiredLinkedNames(a).length > 1); });

  const cards = list.length ? list.map(function (a) { return wiredRenewalCardHtml(a, today); }).join('')
    : emptyState('🔄', '약정만료 180일 안에 들어온 유선 고객이 없습니다',
      '개통일 + 3년(약정만료일)을 기준으로 만료 180일 전부터 만료 이후 고객이 이곳에 모입니다.',
      '<button class="btn primary small" data-action="ops-add" data-kind="activation" data-type="유선">+ 유선 개통 등록</button>');

  return '' +
    '<section class="page-head">' +
      '<div><h2>개통고객</h2><p class="page-sub">3년 약정 기준 만료 180일(6개월) 전부터 만료 이후까지 약정갱신이 가능한 유선 고객을 모아 봅니다. 카드에서 컨택 이력을 남기고 갱신 영업을 이어가세요.</p></div>' +
      '<div class="head-actions"><button class="btn primary" data-action="ops-add" data-kind="activation" data-type="유선">+ 유선 개통</button></div>' +
    '</section>' +
    '<div class="tabs">' + tabsHtml + '</div>' +
    '<div class="stat-grid">' +
      '<div class="stat-card"><div><span class="stat-label">약갱 가능 전체</span><strong class="stat-value">' + list.length + '<span>건</span></strong><span class="stat-delta">만료 180일 이내 · 만료 이후</span></div></div>' +
      '<div class="stat-card"><div><span class="stat-label">약정만료 고객</span><strong class="stat-value" style="color:var(--danger)">' + expired.length + '<span>건</span></strong><span class="stat-delta">약정 기간이 지난 고객</span></div></div>' +
      '<div class="stat-card"><div><span class="stat-label">갱신가능 (D-180)</span><strong class="stat-value">' + openable.length + '<span>건</span></strong><span class="stat-delta">만료 전 180일 이내</span></div></div>' +
      '<div class="stat-card"><div><span class="stat-label">가족 연결 보유</span><strong class="stat-value">' + linked.length + '<span>건</span></strong><span class="stat-delta">동판·가족이 함께 묶인 고객</span></div></div>' +
    '</div>' +
    '<div class="wired-renew-grid">' + cards + '</div>';
}

function wiredRenewalCardHtml(a, today) {
  const info = wiredRenewalInfo(a, today);
  const name = wiredCustomerNameOf(a);
  const phone = wiredPhoneOf(a);
  const birth = wiredBirthOf(a);
  const s = calcWiredSettlement(a);
  const contacts = Array.isArray(a.contacts) ? a.contacts : [];
  const products = [a.internet, a.wifi, a.tv, a.stb].map(function (v) { return String(v || '').trim(); }).filter(Boolean);
  const history = contacts.slice(0, 2).map(function (c) {
    return '<li><span class="dl-date">' + esc(fmtDate(c.date)) + '</span><span class="dl-main"><span>' + esc(c.text) + '</span></span></li>';
  }).join('');
  return '<article class="wired-renew-card">' +
    '<div class="wrc-head"><strong>' + esc(name || '고객 미지정') + '</strong>' +
      '<span class="badge ' + (info.state === '만료' ? 'danger' : 'info') + ' no-dot">' + (info.state === '만료' ? '만료 · 갱신가능' : '갱신가능') + '</span></div>' +
    '<div class="wrc-meta">' +
      (phone ? '<a href="tel:' + esc(digits(phone)) + '">' + esc(phone) + '</a>' : '<span class="muted-text">전화번호 없음</span>') +
      (birth ? ' · ' + esc(ageOf(birth)) : '') +
    '</div>' +
    '<div class="wrc-products">' + (products.length ? esc(products.join(' · ')) : '<span class="muted-text">상품 미입력</span>') + '</div>' +
    '<div class="wrc-dates">접수 ' + esc(fmtDate(a.receivedDate)) + ' · 개통 ' + esc(fmtDate(a.date)) + ' · 만료 ' + esc(fmtDate(info.end)) +
      '<strong class="' + (info.tone === 'danger' ? 'neg' : '') + '">' + esc(info.label) + '</strong></div>' +
    '<div class="wrc-money"><span>점수 ' + wiredScoreOf(a) + '점</span><span>최종 마진 ' + Number(s.margin).toLocaleString('ko-KR') + '원</span>' +
      (String(a.seller || '').trim() ? '<span>판매자 ' + esc(a.seller) + '</span>' : '') + '</div>' +
    (history ? '<ul class="wrc-history">' + history + '</ul>' : '') +
    '<div class="wrc-foot">' +
      '<button type="button" class="btn small" data-action="wired-contact" data-id="' + a.id + '">이력 쓰기</button>' +
      '<span class="muted-text">이력 ' + contacts.length + '건</span>' +
      (a.customerId ? '<button type="button" class="btn ghost small" data-action="wired-view" data-id="' + a.id + '">고객 보기</button>' : '') +
      '<button type="button" class="btn ghost small" data-action="ops-edit" data-kind="activation" data-id="' + a.id + '">수정 ›</button>' +
    '</div>' +
  '</article>';
}

/* --------------------------- 유선 등록/수정 폼 --------------------------- */
function wiredSuggestField(label, name, value, listId, opts) {
  opts = opts || {};
  return '<label class="field' + (opts.full ? ' full' : '') + '"><span>' + esc(label) + (opts.required ? ' <em>*</em>' : '') + '</span>' +
    '<input type="text" name="' + esc(name) + '" value="' + esc(value == null ? '' : value) + '"' + (listId ? ' list="' + listId + '"' : '') + ' autocomplete="off"' +
    (opts.required ? ' required' : '') +
    (opts.placeholder ? ' placeholder="' + esc(opts.placeholder) + '"' : '') + ' data-live="wired">' +
    (opts.hint ? '<span class="hint">' + esc(opts.hint) + '</span>' : '') + '</label>';
}
function wiredMoneyField(label, name, value, opts) {
  opts = opts || {};
  return '<label class="field"><span>' + esc(label) + '</span>' +
    '<input type="text" name="' + esc(name) + '" value="' + esc(value == null ? '' : value) + '" inputmode="numeric" data-live="wired"' +
    (opts.placeholder ? ' placeholder="' + esc(opts.placeholder) + '"' : '') + '>' +
    (opts.hint ? '<span class="hint">' + esc(opts.hint) + '</span>' : '') + '</label>';
}
function wiredDatalistsHtml() {
  const dl = function (id, list) {
    return '<datalist id="' + id + '">' + list.map(function (v) { return '<option value="' + esc(v) + '"></option>'; }).join('') + '</datalist>';
  };
  return dl('wired-internet-list', WIRED_INTERNET_SUGGEST) +
    dl('wired-wifi-list', WIRED_WIFI_SUGGEST) +
    dl('wired-tv-list', WIRED_TV_SUGGEST) +
    dl('wired-stb-list', WIRED_STB_SUGGEST) +
    dl('wired-tv-add-list', WIRED_TV_ADD_SUGGEST) +
    dl('wired-stb-add-list', WIRED_STB_ADD_SUGGEST);
}
/* 동시판매고객(동판) 후보 — 최근 무선 개통 고객 */
function wiredSimulOptionsHtml(selectedId) {
  const seen = {};
  const rows = [];
  (DB.activations || [])
    .filter(function (a) { return a && a.type !== '유선' && a.customerId && customerById(a.customerId); })
    .sort(byDateDesc('date'))
    .forEach(function (a) {
      if (seen[a.customerId]) return;
      seen[a.customerId] = true;
      rows.push({ id: a.id, customerId: a.customerId, label: customerName(a.customerId) + ' · ' + formatPhone((customerById(a.customerId) || {}).phone || '') + ' · ' + (a.device || '') });
    });
  return '<option value="">선택 안 함 (단독 유선)</option>' + rows.map(function (r) {
    return '<option value="' + esc(r.id) + '"' + (r.id === selectedId ? ' selected' : '') + '>' + esc(r.label) + '</option>';
  }).join('');
}

function openWiredForm(rec) {
  const a = rec || {};
  const rebates = wiredRebatesOf(a);
  const isNew = !rec;
  const month = App.opsMonth || monthKey(todayISO());
  const receivedDate = a.receivedDate || (isNew ? todayISO() : '');
  const openDate = a.date || (isNew ? todayISO() : '');
  const installDate = a.installDate || '';
  const endAuto = openDate ? addYearsISO(openDate, 3) : '';
  const contractEnd = wiredContractEnd(a);
  const legacy = !!rec && !String(a.wiredCustomerName || '').trim() && !String(a.internet || '').trim();
  const score = rec ? wiredScoreOf(rec) : '';

  const body = '' +
    '<div class="modal-head"><div style="flex:1"><h3>유선 개통 ' + (rec ? '수정' : '등록') + '</h3>' +
      '<p>인터넷·TV 유선 전용 폼입니다. 개통일자를 비워 두면 미개통으로 저장되어 실적·점수에 반영되지 않습니다.</p></div>' +
      '<button type="button" class="modal-close" data-close aria-label="닫기">✕</button></div>' +
    '<form data-form="wired-save" data-id="' + (rec ? rec.id : '') + '">' +
      '<div class="modal-body">' +
        (legacy ? '<p class="wired-note">예전에 무선 폼으로 저장한 유선 건입니다. 지금 보이는 칸을 채워 저장하면 유선 전용 자료로 바뀝니다.</p>' : '') +
        '<p class="section-label">고객</p>' +
        '<div class="form-grid three">' +
          '<label class="field full"><span>동시판매고객 (동판)</span><select name="simulActivationId" data-change="wired-simul">' + wiredSimulOptionsHtml(a.simulActivationId) + '</select>' +
            '<span class="hint">휴대폰 개통 고객을 고르면 고객·가족까지 함께 연결되고, 이름·전화·생년월일이 채워집니다.</span></label>' +
          '<label class="field"><span>유선고객명 <em>*</em></span>' +
            '<input type="text" name="wiredCustomerName" value="' + esc(wiredCustomerNameOf(a)) + '" required autocomplete="off" data-live="wired" placeholder="예) 윤서연">' +
            '<span class="hint">고객관리에 없는 이름·전화면 저장할 때 새 고객으로 함께 등록됩니다.</span></label>' +
          '<label class="field"><span>전화번호</span><input type="tel" name="number" value="' + esc(a.number || (a.customerId ? (customerById(a.customerId) || {}).phone || '' : '')) + '" autocomplete="off" data-live="wired" placeholder="010-0000-0000"></label>' +
          '<label class="field"><span>생년월일</span><input type="date" name="birth" value="' + esc(wiredBirthOf(a)) + '" data-live="wired"></label>' +
        '</div>' +
        '<input type="hidden" name="customerId" value="' + esc(a.customerId || '') + '">' +

        '<p class="section-label">일정 · 점수</p>' +
        '<div class="form-grid three">' +
          '<label class="field"><span>점수 (유선점수)</span><input type="text" name="score" value="' + esc(score) + '" inputmode="decimal" data-live="wired" autocomplete="off" placeholder="예) 5">' +
            '<span class="hint">유선은 자동 계산 없이 직접 적습니다.</span></label>' +
          '<label class="field"><span>접수일자</span><input type="date" name="receivedDate" value="' + esc(receivedDate) + '" data-live="wired">' +
            '<span class="hint">실적·점수가 잡히는 월(접수월)입니다.</span></label>' +
          '<label class="field"><span>가설일자</span><input type="date" name="installDate" value="' + esc(installDate) + '" data-live="wired"></label>' +
          '<label class="field"><span>개통일자</span><input type="date" name="date" value="' + esc(openDate) + '" data-live="wired">' +
            '<span class="hint">비우면 미개통 · 실적 제외. 넣으면 접수월 실적·점수로 잡힙니다.</span></label>' +
        '</div>' +

        '<p class="section-label">상품</p>' +
        '<div class="form-grid three">' +
          wiredSuggestField('접속번호', 'accessNo', a.accessNo, '', { placeholder: 'KT 인터넷 접속번호' }) +
          wiredSuggestField('인터넷', 'internet', a.internet, 'wired-internet-list', { placeholder: '베이직 신규' }) +
          wiredSuggestField('WIFI', 'wifi', a.wifi, 'wired-wifi-list', { placeholder: 'GWH · 7D · BUDDY' }) +
          selectField('패밀리여부', 'family', a.family || '', WIRED_FAMILY_OPTIONS) +
          wiredSuggestField('TV', 'tv', a.tv, 'wired-tv-list', { placeholder: 'OTV 베이직' }) +
          wiredSuggestField('STB', 'stb', a.stb, 'wired-stb-list', { placeholder: '기가지니3' }) +
          wiredSuggestField('TV추가단말1', 'tvAdd1', a.tvAdd1, 'wired-tv-add-list') +
          wiredSuggestField('STB추가단말1', 'stbAdd1', a.stbAdd1, 'wired-stb-add-list') +
          wiredSuggestField('TV추가단말2', 'tvAdd2', a.tvAdd2, '') +
          wiredSuggestField('STB추가단말2', 'stbAdd2', a.stbAdd2, '') +
          wiredSuggestField('TV추가단말3', 'tvAdd3', a.tvAdd3, '') +
          wiredSuggestField('STB추가단말3', 'stbAdd3', a.stbAdd3, '') +
        '</div>' +
        wiredDatalistsHtml() +

        '<p class="section-label">약정 (3년 고정)</p>' +
        '<div class="form-grid three">' +
          '<label class="field"><span>약정기간</span><span class="calc-value">36개월 (3년)</span><span class="hint">유선은 3년 약정으로 고정입니다.</span></label>' +
          '<label class="field"><span>약정만료일</span><input type="date" name="contractEnd" value="' + esc(contractEnd) + '" data-auto-value="' + esc(endAuto) + '" data-live="wired">' +
            '<span class="hint">개통일 + 3년으로 자동 계산 · 직접 고칠 수 있습니다.</span></label>' +
          '<label class="field"><span>변경날짜</span><input type="date" name="changeDate" value="' + esc(String(a.changeDate || '').slice(0, 10)) + '" data-live="wired"></label>' +
          '<label class="field"><span>변경상품</span><input type="text" name="changeProduct" value="' + esc(a.changeProduct || '') + '" autocomplete="off" data-live="wired" placeholder="약정갱신 시 바꾼 상품"></label>' +
        '</div>' +
        textareaField('비고', 'memo', a.memo, { rows: 2, placeholder: '예) TV 결합 동판 / 설치 요청 사항' }) +

        '<p class="section-label">정산 <span class="muted" style="font-weight:500">(유선리베 1~5 · 세금 13.3%)</span></p>' +
        '<div class="settle-grid">' +
          '<div class="settle-form">' +
            '<div class="form-grid three">' +
              wiredMoneyField('유선리베1', 'wiredRebate1', rebates[0] || '', { placeholder: '200,000' }) +
              wiredMoneyField('유선리베2', 'wiredRebate2', rebates[1] || '', { placeholder: '50,000' }) +
              wiredMoneyField('유선리베3', 'wiredRebate3', rebates[2] || '', { placeholder: '0' }) +
              wiredMoneyField('유선리베4', 'wiredRebate4', rebates[3] || '', { placeholder: '0' }) +
              wiredMoneyField('유선리베5', 'wiredRebate5', rebates[4] || '', { placeholder: '0' }) +
              '<label class="field"><span>판매자</span><input type="text" name="seller" value="' + esc(a.seller || '') + '" autocomplete="off" data-live="wired" placeholder="예) 김유진"></label>' +
              '<label class="field"><span>사은품</span><input type="text" name="giftName" value="' + esc(a.giftName || '') + '" autocomplete="off" data-live="wired" placeholder="예) 상품권 5만원"></label>' +
              wiredMoneyField('사은품금액', 'giftAmount', a.giftAmount, { placeholder: '50,000', hint: '마진에 바로 들어가지 않습니다(돌려받기 금액만 +).' }) +
              '<label class="field"><span>사은품돌려받기</span>' +
                '<input type="text" name="giftBack" value="' + esc(a.giftBack || '') + '" inputmode="numeric" data-live="wired" placeholder="돌려받은 사은품 금액 (원)">' +
                '<span class="wired-inline-btns"><button type="button" class="btn ghost small" data-action="wired-gift-copy">사은품금액 그대로</button><button type="button" class="btn ghost small" data-action="wired-gift-clear">비우기</button></span></label>' +
              wiredMoneyField('현금입금', 'cashIn', a.cashIn, { placeholder: '0', hint: '고객에게 현금으로 준 금액(지출)' }) +
              wiredMoneyField('위약금지원', 'penaltySupport', a.penaltySupport, { placeholder: '0', hint: '타사 위약금 지원액' }) +
            '</div>' +
          '</div>' +
          '<aside class="settle-aside">' +
            '<div class="calc-box">' +
              '<p class="section-label">유선 총마진 · 자동계산</p>' +
              '<div class="calc-row"><span>리베 합계</span><b id="wired-rebate">0원</b></div>' +
              '<div class="calc-row"><span>세금 (13.3%)</span><b id="wired-tax">0원</b></div>' +
              '<div class="calc-row"><span>사은품돌려받기</span><b id="wired-giftback">0원</b></div>' +
              '<div class="calc-row"><span>현금입금</span><b id="wired-cashin">0원</b></div>' +
              '<div class="calc-row"><span>위약금지원</span><b id="wired-penalty">0원</b></div>' +
              '<hr>' +
              '<div class="calc-row big"><span>총마진</span><b id="wired-margin">0원</b></div>' +
              '<p class="hint" id="wired-calc-text">리베합계 − 세금 + 사은품돌려받기 − 현금입금 − 위약금지원</p>' +
              '<button type="button" class="btn ghost small" data-action="wired-recalc">자동 계산</button>' +
            '</div>' +
          '</aside>' +
        '</div>' +
      '</div>' +
      '<div class="modal-foot">' +
        '<span class="muted-text left">금액은 숫자만 입력해도 됩니다. 세금은 리베 합계 전체에 13.3%로 계산합니다.</span>' +
        '<button type="button" class="btn ghost" data-close>취소</button>' +
        '<button type="submit" class="btn primary">저장</button>' +
      '</div>' +
    '</form>';

  openModal(body, { wide: true, focus: false });
  const form = document.querySelector('#modal form[data-form="wired-save"]');
  if (form) wiredRefresh(form);
}

/* 폼의 금액·날짜가 바뀔 때 총마진 미리보기를 다시 계산합니다. */
function wiredRefresh(form) {
  if (!form) return;
  wiredSyncContractEnd(form);
  const val = function (name) {
    const el = form.querySelector('[name="' + name + '"]');
    return el ? amountNum(el.value) : 0;
  };
  const rebates = [];
  for (let i = 1; i <= WIRED_REBATE_SLOTS; i += 1) rebates.push(val('wiredRebate' + i));
  const calc = calcWiredSettlement({
    wiredRebates: rebates,
    giftAmount: val('giftAmount'),
    giftBack: val('giftBack'),
    cashIn: val('cashIn'),
    penaltySupport: val('penaltySupport')
  });
  const set = function (id, text, neg) {
    const el = form.querySelector('#' + id);
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('neg', !!neg);
  };
  const money = function (v) { return Number(v).toLocaleString('ko-KR') + '원'; };
  set('wired-rebate', money(calc.rebateSum));
  set('wired-tax', money(calc.tax));
  set('wired-giftback', money(calc.giftBack));
  set('wired-cashin', money(calc.cashIn));
  set('wired-penalty', money(calc.penaltySupport));
  set('wired-margin', money(calc.margin), calc.margin < 0);
  const text = form.querySelector('#wired-calc-text');
  if (text) {
    text.textContent = '리베합계 ' + money(calc.rebateSum) + ' − 세금 ' + money(calc.tax) +
      ' + 사은품돌려받기 ' + money(calc.giftBack) + ' − 현금입금 ' + money(calc.cashIn) +
      ' − 위약금지원 ' + money(calc.penaltySupport) + ' = ' + money(calc.margin);
  }
}

function wiredSyncContractEnd(form) {
  const openEl = form.querySelector('input[name="date"]');
  const endEl = form.querySelector('input[name="contractEnd"]');
  if (!openEl || !endEl) return;
  const auto = addYearsISO(String(openEl.value || '').slice(0, 10), 3);
  if (!auto) return;
  const cur = String(endEl.value || '').slice(0, 10);
  const prevAuto = String(endEl.dataset.autoValue || '');
  if (cur && cur !== prevAuto) return; // 직접 고친 값은 그대로 둡니다.
  endEl.value = auto;
  endEl.dataset.autoValue = auto;
}

LIVES['wired'] = function (el) {
  const form = el.closest('form[data-form="wired-save"]');
  if (form) wiredRefresh(form);
};

/* 동시판매고객을 고르면 이름·전화·생년월일을 채웁니다. */
CHANGES['wired-simul'] = function (el) {
  const form = el.closest('form');
  if (!form) return;
  const act = DB.activations.find(function (x) { return x.id === el.value; });
  const c = act ? customerById(act.customerId) : null;
  if (!c) return;
  const nameEl = form.querySelector('[name="wiredCustomerName"]');
  const phoneEl = form.querySelector('[name="number"]');
  const birthEl = form.querySelector('[name="birth"]');
  const custEl = form.querySelector('[name="customerId"]');
  if (nameEl && !String(nameEl.value || '').trim()) nameEl.value = c.name || '';
  if (phoneEl) phoneEl.value = c.phone || '';
  if (birthEl) birthEl.value = String(c.birth || '').slice(0, 10);
  if (custEl) custEl.value = c.id || '';
};

/* ----------------------------- 저장 · 고객 연결 ----------------------------- */
function wiredPayloadOf(fd, customerId) {
  const g = function (k) { return String(fd.get(k) == null ? '' : fd.get(k)).trim(); };
  const n = function (k) { return amountNum(fd.get(k)); };
  const day = function (k) { return String(fd.get(k) || '').slice(0, 10); };
  const openDate = day('date');
  const receivedDate = day('receivedDate');
  const installDate = day('installDate');
  const rebates = [];
  for (let i = 1; i <= WIRED_REBATE_SLOTS; i += 1) rebates.push(n('wiredRebate' + i));
  const simulId = g('simulActivationId');
  const simulAct = simulId ? DB.activations.find(function (x) { return x.id === simulId; }) : null;
  const payload = {
    type: '유선',
    customerId: String(customerId || g('customerId') || ''),
    wiredCustomerName: g('wiredCustomerName'),
    number: formatPhone(g('number')),
    birth: day('birth'),
    simulActivationId: simulAct ? simulAct.id : '',
    simulCustomerName: simulAct && simulAct.customerId ? customerName(simulAct.customerId) : '',
    score: scoreAmount(g('score')),
    baseScore: scoreAmount(g('score')),
    bonusScore: 0,
    receivedDate: receivedDate,
    installDate: installDate,
    date: openDate,
    accessNo: g('accessNo'),
    internet: g('internet'),
    wifi: g('wifi'),
    family: g('family'),
    tv: g('tv'),
    stb: g('stb'),
    tvAdd1: g('tvAdd1'), tvAdd2: g('tvAdd2'), tvAdd3: g('tvAdd3'),
    stbAdd1: g('stbAdd1'), stbAdd2: g('stbAdd2'), stbAdd3: g('stbAdd3'),
    contractMonths: WIRED_CONTRACT_MONTHS,
    contractEnd: day('contractEnd') || (openDate ? addYearsISO(openDate, 3) : ''),
    changeDate: day('changeDate'),
    changeProduct: g('changeProduct'),
    memo: g('memo'),
    wiredRebates: rebates,
    rebates: rebates,
    giftName: g('giftName'),
    giftAmount: n('giftAmount'),
    giftBack: n('giftBack'),
    cashIn: n('cashIn'),
    penaltySupport: n('penaltySupport'),
    seller: g('seller'),
    status: openDate ? '개통완료' : '미개통',
    /* 무선 전용 칸은 비워 둡니다 — 유선에는 단말기·요금제·정책·무선Point가 없습니다. */
    device: '',
    plan: '', segment: '', joinType: '', supportType: '', model: '', petname: '',
    deviceKind: '단말', school: false, planKeep: '유지', planBasis: '', planChangeDate: '', planChangePlan: '',
    listPrice: 0, commonSupport: 0, extraSupport: 0, customerPay: 0, storeExtraInstallment: 0,
    usimFee: 0, payKind: '없음', payAmount: 0, extraDaenap: 0,
    usedPhoneModel: '', usedPhoneBuy: 0, usedPhoneSell: 0,
    policyCodes: [], policySnapshot: [],
    addons: [], insurance: '', cardDone: false, cardDoneDate: '', bizType: '휴대폰'
  };
  payload.device = wiredProductSummary(payload);
  const calc = calcWiredSettlement(payload);
  payload.rebateSum = calc.rebateSum;
  payload.tax = calc.tax;
  payload.marginBeforeTax = calc.marginBeforeTax;
  payload.margin = calc.margin;
  payload.taxRate = calc.taxRate;
  payload.settledAt = new Date().toISOString();
  return payload;
}

/* 이름·전화로 기존 고객을 찾고, 없으면 새 고객을 만듭니다. */
function ensureWiredCustomer(fd, editId) {
  const name = String(fd.get('wiredCustomerName') || '').trim();
  const phone = String(fd.get('number') || '').trim();
  const birth = String(fd.get('birth') || '').slice(0, 10);
  const simulId = String(fd.get('simulActivationId') || '');
  if (simulId) {
    const act = DB.activations.find(function (x) { return x.id === simulId; });
    if (act && act.customerId && customerById(act.customerId)) return act.customerId;
  }
  let hit = null;
  if (digits(phone).length >= 9) {
    hit = DB.customers.find(function (c) { return c && digits(c.phone) === digits(phone); }) || null;
  }
  if (!hit && name) {
    hit = DB.customers.find(function (c) {
      return c && String(c.name || '').trim() === name && (!digits(phone) || digits(c.phone) === digits(phone));
    }) || null;
  }
  if (hit) return hit.id;
  if (editId) {
    const rec = DB.activations.find(function (x) { return x.id === editId; });
    if (rec && rec.customerId && customerById(rec.customerId)) return rec.customerId;
  }
  if (!name) return '';
  const now = new Date().toISOString();
  const created = {
    id: uid('c'), name: name, phone: formatPhone(phone), birth: birth,
    joinDate: todayISO(), status: '정상', tags: ['유선'],
    memo: '유선 개통에서 함께 등록', createdAt: now, updatedAt: now
  };
  DB.customers.push(created);
  return created.id;
}

function saveWiredRecord(payload, id) {
  if (!payload) return null;
  if (id) {
    const rec = DB.activations.find(function (x) { return x.id === id; });
    if (!rec) return null;
    Object.assign(rec, payload);
    rec.updatedAt = new Date().toISOString();
    return rec;
  }
  payload.id = uid('a');
  payload.createdAt = new Date().toISOString();
  payload.contacts = [];
  DB.activations.push(payload);
  return payload;
}

FORMS['wired-save'] = function (form) {
  const fd = new FormData(form);
  const id = form.dataset.id || '';
  const name = String(fd.get('wiredCustomerName') || '').trim();
  if (!name) { toast('유선고객명을 입력해 주세요.', 'error'); return; }
  const customerId = ensureWiredCustomer(fd, id);
  const payload = wiredPayloadOf(fd, customerId);
  if (!saveWiredRecord(payload, id)) { toast('유선 개통을 찾지 못했습니다.', 'error'); return; }
  persist(true); closeModal(); renderRoute();
  toast(id ? '유선 개통을 수정했습니다.' : '유선 개통을 등록했습니다.', 'ok');
};

/* ------------------------------ 화면 동작 ------------------------------ */
ACTIONS['wired-refresh'] = function () {
  renderRoute();
  toast('새로 불러왔습니다.', 'ok');
};
function wiredGo(params) {
  const p = { tab: WIRED_TAB, month: App.opsMonth || monthKey(todayISO()), period: App.wiredPeriod || 'month', sort: App.wiredSort || 'open' };
  Object.keys(params || {}).forEach(function (k) { p[k] = params[k]; });
  navigate('ops', p);
}
ACTIONS['wired-month'] = function (el) {
  App.opsMonth = shiftMonth(App.opsMonth || monthKey(todayISO()), Number(el.dataset.delta) || 0);
  wiredGo({ month: App.opsMonth });
};
ACTIONS['wired-this-month'] = function () {
  App.opsMonth = monthKey(todayISO());
  wiredGo({ month: App.opsMonth });
};
CHANGES['wired-month-pick'] = function (el) {
  if (!el.value) return;
  App.opsMonth = el.value;
  wiredGo({ month: el.value });
};
ACTIONS['wired-period'] = function (el) {
  App.wiredPeriod = el.dataset.period === 'all' ? 'all' : 'month';
  wiredGo({ period: App.wiredPeriod });
};
CHANGES['wired-sort'] = function (el) {
  App.wiredSort = el.value;
  wiredGo({ sort: el.value });
};
ACTIONS['wired-view'] = function (el) {
  openWiredViewModal(el.dataset.id);
};
ACTIONS['wired-contact'] = function (el) {
  openWiredContactModal(el.dataset.id);
};
ACTIONS['wired-expand'] = function (el) {
  const tr = el.closest('tr');
  const next = tr ? tr.nextElementSibling : null;
  if (!next || !next.classList.contains('wired-detail-row')) return;
  next.hidden = !next.hidden;
  el.classList.toggle('open', !next.hidden);
  el.setAttribute('aria-label', next.hidden ? '상세 펼침' : '상세 접기');
};
ACTIONS['wired-gift-copy'] = function (el) {
  const form = el.closest('form');
  if (!form) return;
  const src = form.querySelector('[name="giftAmount"]');
  const dst = form.querySelector('[name="giftBack"]');
  if (!dst) return;
  dst.value = src ? String(amountNum(src.value) || '') : '';
  wiredRefresh(form);
};
ACTIONS['wired-gift-clear'] = function (el) {
  const form = el.closest('form');
  if (!form) return;
  const dst = form.querySelector('[name="giftBack"]');
  if (dst) dst.value = '';
  wiredRefresh(form);
};
ACTIONS['wired-recalc'] = function (el) {
  const form = el.closest('form');
  if (form) wiredRefresh(form);
};

/* 고객 보기 — 고객 정보 + 유선 개통 요약 */
function openWiredViewModal(id) {
  const a = DB.activations.find(function (x) { return x.id === id; });
  if (!a) return;
  const c = customerById(a.customerId);
  const s = calcWiredSettlement(a);
  const renew = wiredRenewalInfo(a);
  const contacts = Array.isArray(a.contacts) ? a.contacts : [];
  const item = function (label, value) {
    return '<div class="wd-item"><span>' + esc(label) + '</span><strong>' + (value || '<span class="muted-text">—</span>') + '</strong></div>';
  };
  const body = '' +
    '<div class="modal-head"><div style="flex:1"><h3>' + esc(wiredCustomerNameOf(a) || '고객') + ' · 유선 개통</h3>' +
      '<p>' + esc([a.internet, a.tv, a.stb].filter(Boolean).join(' · ') || '상품 미입력') + '</p></div>' +
      '<button type="button" class="modal-close" data-close aria-label="닫기">✕</button></div>' +
    '<div class="modal-body">' +
      (c ? '<p class="section-label">고객 정보</p><div class="wired-detail-box">' +
        item('이름', esc(c.name)) + item('전화번호', esc(formatPhone(c.phone))) +
        item('생년월일', esc(fmtDate(c.birth)) + (ageOf(c.birth) ? ' (' + esc(ageOf(c.birth)) + ')' : '')) +
        item('현 통신사', esc(c.currentCarrier || c.carrier || '')) + item('가족·관계', esc(c.family || '')) +
        item('최근 상담', esc((c.memo || '').slice(0, 60))) + '</div>' : '<p class="muted-text">연결된 고객이 없습니다. (이름·번호만 있는 유선 건)</p>') +
      '<p class="section-label">유선 개통</p>' +
      '<div class="wired-detail-box">' +
        item('접수일', esc(fmtDate(a.receivedDate))) + item('가설일', esc(fmtDate(a.installDate))) + item('개통일', esc(fmtDate(a.date))) +
        item('접속번호', esc(a.accessNo || '')) + item('인터넷', esc(a.internet || '')) + item('WIFI', esc(a.wifi || '')) +
        item('TV', esc(a.tv || '')) + item('STB', esc(a.stb || '')) + item('패밀리여부', esc(a.family || '')) +
        item('약정만료', esc(fmtDate(renew.end)) + (renew.label ? ' · ' + esc(renew.label) : '')) +
        item('점수', wiredScoreOf(a) + '점') + item('최종 마진', Number(s.margin).toLocaleString('ko-KR') + '원') +
        item('판매자', esc(a.seller || '')) + item('비고', esc(a.memo || '')) +
      '</div>' +
      '<p class="section-label">컨택 이력 (' + contacts.length + '건)</p>' +
      (contacts.length
        ? '<ul class="detail-list">' + contacts.map(function (x) {
            return '<li><span class="dl-date">' + esc(fmtDate(x.date)) + '</span><span class="dl-main"><span>' + esc(x.text) + '</span></span></li>';
          }).join('') + '</ul>'
        : '<p class="muted-text">아직 남긴 이력이 없습니다.</p>') +
    '</div>' +
    '<div class="modal-foot">' +
      '<button type="button" class="btn ghost" data-close>닫기</button>' +
      '<button type="button" class="btn" data-action="wired-contact" data-id="' + a.id + '">이력 쓰기</button>' +
      (c ? '<button type="button" class="btn ghost" data-action="go" data-route="customers" data-params=\'' + JSON.stringify({ q: c.name }) + '\'>고객관리에서 보기</button>' : '') +
      '<button type="button" class="btn primary" data-action="ops-edit" data-kind="activation" data-id="' + a.id + '">수정</button>' +
    '</div>';
  openModal(body, { wide: true });
}

/* 컨택 이력 쓰기 */
function openWiredContactModal(id) {
  const a = DB.activations.find(function (x) { return x.id === id; });
  if (!a) return;
  const contacts = Array.isArray(a.contacts) ? a.contacts : [];
  const body = '' +
    '<div class="modal-head"><div style="flex:1"><h3>컨택 이력 · ' + esc(wiredCustomerNameOf(a) || '유선 고객') + '</h3>' +
      '<p>약정만료 ' + esc(fmtDate(wiredContractEnd(a))) + ' · ' + esc(wiredRenewalInfo(a).label || '') + '</p></div>' +
      '<button type="button" class="modal-close" data-close aria-label="닫기">✕</button></div>' +
    '<form data-form="wired-contact-save" data-id="' + a.id + '">' +
      '<div class="modal-body">' +
        (contacts.length
          ? '<ul class="detail-list">' + contacts.map(function (x) {
              return '<li><span class="dl-date">' + esc(fmtDate(x.date)) + '</span><span class="dl-main"><span>' + esc(x.text) + '</span></span></li>';
            }).join('') + '</ul>'
          : '<p class="muted-text">아직 남긴 이력이 없습니다.</p>') +
        '<label class="field" style="margin-top:14px"><span>오늘 남길 이력 <em>*</em></span>' +
          '<textarea name="text" rows="3" required placeholder="예) 갱신 안내 문자 발송 · 12/20 재통화 약속"></textarea></label>' +
      '</div>' +
      '<div class="modal-foot">' +
        '<button type="button" class="btn ghost" data-close>취소</button>' +
        '<button type="submit" class="btn primary">이력 저장</button>' +
      '</div>' +
    '</form>';
  openModal(body);
}

FORMS['wired-contact-save'] = function (form) {
  const fd = new FormData(form);
  const id = form.dataset.id || '';
  const rec = DB.activations.find(function (x) { return x.id === id; });
  if (!rec) return;
  const text = String(fd.get('text') || '').trim();
  if (!text) { toast('이력 내용을 적어 주세요.', 'error'); return; }
  if (!Array.isArray(rec.contacts)) rec.contacts = [];
  rec.contacts.unshift({ id: uid('wc'), date: todayISO(), text: text });
  rec.updatedAt = new Date().toISOString();
  persist(true); closeModal(); renderRoute();
  toast('컨택 이력을 남겼습니다.', 'ok');
};
