'use strict';
/* ==========================================================================
   대시보드 · 월별 현황, 오늘 미처리 업무, 시간대별 알림
   ========================================================================== */

VIEWS.dashboard = { render: renderDashboard };

function renderDashboard(params) {
  const today = todayISO();
  const key = params.month || App.dashMonth || monthKey(today);
  App.dashMonth = key;
  const prevKey = shiftMonth(key, -1);

  const st = monthlyStats(key);
  const prev = monthlyStats(prevKey);
  const counts = opsCounts();
  const slots = alertTimes();
  const rec = todayAlertRecord();
  const now = nowHHMM();
  const badge = alertBadgeCount();

  const delta = function (cur, prevVal, unit) {
    const diff = cur - prevVal;
    if (diff === 0) return '<span class="stat-delta">지난달과 같음</span>';
    return '<span class="stat-delta ' + (diff > 0 ? 'up' : 'down') + '">' +
      (diff > 0 ? '▲ ' : '▼ ') + Math.abs(diff) + unit + ' · 지난달 ' + prevVal + unit + '</span>';
  };

  const slotRows = slots.map(function (time) {
    const info = alertSlotInfo(time);
    let stateText = info.count ? info.count + '건' : '확인할 업무 없음';
    let tone = info.count ? 'warn' : 'muted';
    let stateLabel = '확인 필요';
    if (rec.dismissed.indexOf(time) !== -1) {
      tone = 'ok'; stateLabel = '확인 완료';
    } else if (time > now) {
      tone = 'muted'; stateLabel = '예정';
    }
    return '<button class="slot-row' + (rec.dismissed.indexOf(time) !== -1 ? ' done' : '') + '" data-action="open-alerts" data-time="' + time + '">' +
      '<span class="slot-time">' + time + '</span>' +
      '<span class="slot-state">' + esc(info.label) + '<br><span class="muted" style="font-size:11px">' + stateText + '</span></span>' +
      '<span class="badge ' + tone + '">' + stateLabel + '</span>' +
      '</button>';
  }).join('');

  const todayList = dayItems(today);
  const todayHtml = todayList.length
    ? todayList.map(function (it) {
        const kindBadge = it.kind === 'res'
          ? '<span class="badge violet no-dot">예약</span>'
          : it.kind === 'debt'
            ? '<span class="badge warn no-dot">대납</span>'
            : it.kind === 'plan'
              ? '<span class="badge ok no-dot">요금제 변경</span>'
              : '<span class="badge info no-dot">일정</span>';
        return '<div class="today-item"><span class="t-time">' + (it.time || '—') + '</span>' +
          '<span class="t-title">' + esc(it.title) + (it.customerId ? ' · ' + esc(customerName(it.customerId)) : '') + '</span>' +
          '<span class="t-kind">' + kindBadge + '</span></div>';
      }).join('')
    : '<div class="empty-mini">오늘 등록된 일정이나 예약이 없습니다.</div>';

  const upcoming = DB.reservations
    .filter(function (r) { return r.status === '예약' && r.date >= today; })
    .sort(function (a, b) { return (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')); })
    .slice(0, 4);

  const upcomingHtml = upcoming.length
    ? upcoming.map(function (r) {
        return '<div class="mini-item"><span class="mini-date">' + fmtShort(r.date) + '</span>' +
          '<span><strong>' + esc(customerName(r.customerId)) + '</strong> · ' + esc(r.purpose) + '</span>' +
          '<span class="right muted" style="font-size:11.5px">' + esc(r.time || '') + '</span></div>';
      }).join('')
    : '<div class="empty-mini">예정된 방문 예약이 없습니다.</div>';

  const task = function (icon, title, sub, count, route, params, tone) {
    return '<button class="task-row" data-action="go" data-route="' + route + '" data-params=\'' + JSON.stringify(params) + '\'>' +
      '<span class="task-ico">' + icon + '</span>' +
      '<span class="task-body"><strong>' + esc(title) + '</strong><em>' + esc(sub) + '</em></span>' +
      '<span class="task-count' + (count ? (tone === 'amber' ? ' amber' : '') : ' zero') + '">' + count + '</span>' +
      '</button>';
  };

  return '' +
    '<section class="page-head">' +
      '<div><h2>대시보드</h2><p class="page-sub">이번 달 현황과 오늘 할 일을 한눈에 확인하세요.</p></div>' +
      '<div class="head-actions">' +
        '<div class="month-nav">' +
          '<button data-action="dash-month" data-delta="-1" aria-label="이전 달">‹</button>' +
          '<strong>' + monthLabel(key) + '</strong>' +
          '<button data-action="dash-month" data-delta="1" aria-label="다음 달">›</button>' +
          '<button class="today-btn" data-action="dash-this-month">이번 달</button>' +
        '</div>' +
        '<button class="btn primary" data-action="customer-add"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>고객 등록</button>' +
      '</div>' +
    '</section>' +

    '<div class="stat-grid">' +
      '<div class="stat-card"><span class="stat-ico green">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></svg>' +
        '</span><div><span class="stat-label">' + monthLabel(key) + ' 신규 고객</span><strong class="stat-value">' + st.newCustomers + '<span>명</span></strong>' + delta(st.newCustomers, prev.newCustomers, '명') + '</div></div>' +
      '<div class="stat-card"><span class="stat-ico">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/></svg>' +
        '</span><div><span class="stat-label">무선 개통</span><strong class="stat-value">' + st.wireless + '<span>건</span></strong>' + delta(st.wireless, prev.wireless, '건') + '</div></div>' +
      '<div class="stat-card"><span class="stat-ico violet">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="13" rx="2"/><path d="M6 10h.01M10 10h.01"/><path d="M17 16h.01"/></svg>' +
        '</span><div><span class="stat-label">유선 개통 (접수월 기준)</span><strong class="stat-value">' + st.wired + '<span>건</span></strong>' + delta(st.wired, prev.wired, '건') +
        '<span class="stat-delta">유선 점수 ' + st.wiredScore + '점 · 마진 ' + Number(st.wiredMargin).toLocaleString('ko-KR') + '원</span>' +
        (st.wiredPending ? '<span class="stat-delta">미개통 ' + st.wiredPending + '건은 실적·점수 제외</span>' : '') + '</div></div>' +
      '<div class="stat-card"><span class="stat-ico amber">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z"/></svg>' +
        '</span><div><span class="stat-label">상담 기록</span><strong class="stat-value">' + st.consults + '<span>건</span></strong>' + delta(st.consults, prev.consults, '건') + '</div></div>' +
    '</div>' +

    (typeof skillCardHtml === 'function' ? skillCardHtml(key) : '') +

    '<div class="dash-grid">' +
      '<div class="card">' +
        '<div class="card-head"><h3>오늘 미처리 업무</h3><span class="sub">전체 ' + counts.total + '건</span>' +
          '<div class="right"><a class="btn ghost small" href="#/ops">전체 보기 →</a></div></div>' +
        '<div class="task-list">' +
          task('📦', '악세사리 주문접수', '입고 대기 중', counts.accOrdered, 'ops', { tab: '악세사리', status: '주문접수' }) +
          task('🚚', '악세사리 도착완료', '고객 전달 안내가 필요해요', counts.accArrived, 'ops', { tab: '악세사리', status: '도착완료' }, 'amber') +
          task('🔄', '요금제 변경 대기', '처리 예정일을 확인하세요', counts.changePlan, 'ops', { tab: '변경·해지·대납', status: '대기' }) +
          task('📵', '해지 대기', '해지 방어·위약금 확인', counts.changeCancel, 'ops', { tab: '변경·해지·대납', status: '대기' }) +
          task('💸', '대납 대기', counts.debtOverdue ? '기한 초과 ' + counts.debtOverdue + '건 포함' : '예정일 전 안내 필요', counts.debtWait, 'ops', { tab: '변경·해지·대납', status: '대기' }, 'amber') +
          task('💳', '제휴카드 미완료', '발급 서류·진행 확인', counts.cardPending, 'ops', { tab: '제휴카드·중고폰', status: '미완료' }) +
          task('📱', '중고폰 미완료', '매입·견적 마무리', counts.usedPending, 'ops', { tab: '제휴카드·중고폰', status: '미완료' }) +
        '</div>' +
      '</div>' +

      '<div class="dash-side">' +
        '<div class="card">' +
          '<div class="card-head"><h3>🔔 오늘 알림</h3><span class="sub">하루 네 번, 놓치기 쉬운 업무를 알려드려요</span>' +
            '<div class="right">' + (badge ? '<span class="badge danger">' + badge + '개 남음</span>' : '<span class="badge ok">모두 확인</span>') + '</div></div>' +
          '<div class="slot-list">' + slotRows + '</div>' +
        '</div>' +

        '<div class="card">' +
          '<div class="card-head"><h3>오늘 일정</h3><span class="sub">' + fmtShort(today) + ' (' + fmtDow(today) + ')</span>' +
            '<div class="right"><button class="btn ghost small" data-action="event-add" data-date="' + today + '">+ 일정</button></div></div>' +
          '<div class="today-items">' + todayHtml + '</div>' +
        '</div>' +

        '<div class="card">' +
          '<div class="card-head"><h3>다가오는 예약</h3><span class="sub">방문 예약 ' + upcoming.length + '건</span>' +
            '<div class="right"><a class="btn ghost small" href="#/consult?tab=' + encodeURIComponent('방문 예약') + '">전체 →</a></div></div>' +
          '<div class="mini-list">' + upcomingHtml + '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
}

ACTIONS['dash-month'] = function (el) {
  const key = shiftMonth(App.dashMonth || monthKey(todayISO()), Number(el.dataset.delta) || 0);
  App.skillNotice = null;
  navigate('dashboard', { month: key });
};
ACTIONS['dash-this-month'] = function () {
  App.skillNotice = null;
  navigate('dashboard', { month: monthKey(todayISO()) });
};
