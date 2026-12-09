'use strict';
/* ==========================================================================
   달력 · 월간 일정, 예약·대납 표시, 일정 등록/수정/삭제
   ========================================================================== */

VIEWS.calendar = { render: renderCalendar };

function calItemLabel(it) {
  if (it.kind === 'res') return customerName(it.customerId) + ' · ' + it.title;
  if (it.kind === 'debt') return '대납 · ' + customerName(it.customerId);
  if (it.kind === 'plan') return customerName(it.customerId) + ' · 요금제 변경';
  return it.title;
}

function renderCalendar(params) {
  const today = todayISO();
  let key = params.month || App.calMonth || monthKey(today);
  App.calMonth = key;

  let selected = params.date || App.calDate || today;
  if (monthKey(selected) !== key) selected = (monthKey(today) === key ? today : key + '-01');
  App.calDate = selected;

  const y = Number(key.slice(0, 4));
  const m = Number(key.slice(5, 7));
  const first = new Date(y, m - 1, 1);
  const daysInMonth = new Date(y, m, 0).getDate();
  const weeks = Math.ceil((first.getDay() + daysInMonth) / 7);
  const start = new Date(y, m - 1, 1 - first.getDay());

  const cells = [];
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const iso = isoOf(d);
    const inMonth = d.getMonth() === m - 1;
    const items = dayItems(iso);
    const eventCount = items.filter(function (x) { return x.kind === 'event'; }).length;
    const resCount = items.filter(function (x) { return x.kind === 'res'; }).length;
    const debtCount = items.filter(function (x) { return x.kind === 'debt'; }).length;
    const planCount = items.filter(function (x) { return x.kind === 'plan'; }).length;

    const chips = items.slice(0, 2).map(function (it) {
      return '<span class="cal-chip ' + it.kind + '">' + esc(calItemLabel(it)) + '</span>';
    }).join('') + (items.length > 2 ? '<span class="cal-chip more">+' + (items.length - 2) + '건</span>' : '');

    const dots = (eventCount ? '<i class="event"></i>' : '') + (resCount ? '<i class="res"></i>' : '') +
      (debtCount ? '<i class="debt"></i>' : '') + (planCount ? '<i class="plan"></i>' : '');

    const cls = ['cal-cell'];
    if (!inMonth) cls.push('outside');
    if (d.getDay() === 0 || d.getDay() === 6) cls.push('weekend');
    if (iso === today) cls.push('today');
    if (iso === selected) cls.push('selected');

    cells.push('<button type="button" class="' + cls.join(' ') + '" data-action="cal-select" data-date="' + iso + '" aria-label="' + fmtDate(iso) + ' 일정 보기">' +
      '<span class="cal-day">' + d.getDate() + '</span>' +
      '<span class="cal-chips">' + chips + '</span>' +
      '<span class="cal-dots">' + dots + '</span>' +
      '</button>');
  }

  const dayList = dayItems(selected);
  const dayRows = dayList.map(function (it) {
    const time = it.time ? '<span>' + esc(it.time) + '</span> ' : '';
    if (it.kind === 'event') {
      return '<div class="day-item event"><span class="di-bar"></span><div class="di-body"><strong>' + esc(it.title) + '</strong>' +
        '<span>' + time + (it.customerId ? esc(customerName(it.customerId)) + ' · ' : '') + esc(it.type || '일정') + (it.memo ? ' · ' + esc(it.memo) : '') + '</span></div>' +
        '<div class="di-actions"><button class="icon-mini" data-action="event-edit" data-id="' + it.id + '" title="수정">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg></button>' +
        (isAdmin() ? '<button class="icon-mini" data-action="event-delete" data-id="' + it.id + '" title="삭제">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg></button>' : '') + '</div></div>';
    }
    if (it.kind === 'res') {
      return '<div class="day-item res"><span class="di-bar"></span><div class="di-body"><strong>' + esc(customerName(it.customerId)) + ' · ' + esc(it.title) + '</strong>' +
        '<span>' + time + '방문 예약 · ' + esc(it.status) + (it.memo ? ' · ' + esc(it.memo) : '') + '</span></div>' +
        '<div class="di-actions"><button class="icon-mini" data-action="reservation-edit" data-id="' + it.id + '" title="예약 수정">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg></button></div></div>';
    }
    if (it.kind === 'plan') {
      return '<div class="day-item plan"><span class="di-bar"></span><div class="di-body"><strong>' + esc(customerName(it.customerId)) + ' · 요금제 변경 가능</strong>' +
        '<span>' + (it.memo ? esc(it.memo) + ' · ' : '') + '개통일 + 기준일 자동 계산</span></div>' +
        '<div class="di-actions"><button class="icon-mini" data-action="ops-edit" data-kind="activation" data-id="' + it.id + '" title="개통 건 수정">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg></button></div></div>';
    }
    return '<div class="day-item debt"><span class="di-bar"></span><div class="di-body"><strong>대납 · ' + esc(customerName(it.customerId)) + '</strong>' +
      '<span>' + won(it.amount) + (it.memo ? ' · ' + esc(it.memo) : '') + '</span></div>' +
      '<div class="di-actions"><button class="icon-mini" data-action="go" data-route="ops" data-params=\'{"tab":"변경·해지·대납","status":"대기"}\' title="업무 보기">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg></button></div></div>';
  }).join('');

  const monthEvents = DB.events.filter(function (e) { return monthKey(e.date) === key; }).length;
  const monthRes = DB.reservations.filter(function (r) { return monthKey(r.date) === key && r.status !== '취소'; }).length;
  const monthDebt = DB.changes.filter(function (c) { return c.kind === '대납' && c.status === '대기' && monthKey(c.dueDate) === key; }).length;
  const monthPlan = DB.activations.filter(function (a) { return monthKey(planChangeInfo(a).date) === key; }).length;

  return '' +
    '<section class="page-head">' +
      '<div><h2>달력</h2><p class="page-sub">이번 달 일정 <b>' + monthEvents + '</b>건 · 예약 <b>' + monthRes + '</b>건 · 대납 예정 <b>' + monthDebt + '</b>건 · 요금제 변경 가능 <b>' + monthPlan + '</b>건</p></div>' +
      '<div class="head-actions">' +
        '<div class="month-nav">' +
          '<button data-action="cal-month" data-delta="-1" aria-label="이전 달">‹</button>' +
          '<strong>' + monthLabel(key) + '</strong>' +
          '<button data-action="cal-month" data-delta="1" aria-label="다음 달">›</button>' +
          '<button class="today-btn" data-action="cal-today">오늘</button>' +
        '</div>' +
        '<button class="btn primary" data-action="event-add" data-date="' + selected + '">+ 일정 추가</button>' +
      '</div>' +
    '</section>' +

    '<div class="cal-layout">' +
      '<section class="card cal-card">' +
        '<div class="cal-weekdays"><span class="sun">일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span class="sat">토</span></div>' +
        '<div class="cal-grid">' + cells.join('') + '</div>' +
        '<div class="filter-bar" style="border-bottom:none;border-top:1px solid var(--line-2)">' +
          '<span class="badge info no-dot">일정</span><span class="badge violet no-dot">예약</span><span class="badge warn no-dot">대납 예정</span><span class="badge ok no-dot">요금제 변경 가능</span>' +
          '<span class="right muted-text" style="font-size:11.5px">날짜를 누르면 아래에 하루 일정이 표시됩니다.</span>' +
        '</div>' +
      '</section>' +

      '<aside class="card day-panel">' +
        '<div class="card-head"><h3>' + fmtDate(selected) + ' (' + fmtDow(selected) + ')</h3>' +
          '<div class="right"><button class="btn soft small" data-action="event-add" data-date="' + selected + '">+ 일정</button>' +
          '<button class="btn ghost small" data-action="reservation-add" data-date="' + selected + '">+ 예약</button></div></div>' +
        '<div class="day-items">' + (dayRows || '<div class="empty-mini">이 날은 등록된 일정이 없습니다.<br>일정이나 방문 예약을 추가해 보세요.</div>') + '</div>' +
      '</aside>' +
    '</div>';
}

/* ------------------------------- 액션/폼 ------------------------------- */
ACTIONS['cal-month'] = function (el) {
  const key = shiftMonth(App.calMonth || monthKey(todayISO()), Number(el.dataset.delta) || 0);
  App.calMonth = key;
  App.calDate = key + '-01';
  navigate('calendar', { month: key, date: key + '-01' });
};
ACTIONS['cal-today'] = function () {
  App.calMonth = monthKey(todayISO());
  App.calDate = todayISO();
  navigate('calendar', { month: App.calMonth, date: App.calDate });
};
ACTIONS['cal-select'] = function (el) {
  const date = el.dataset.date;
  App.calDate = date;
  App.calMonth = monthKey(date);
  navigate('calendar', { month: App.calMonth, date: date });
};

function openEventForm(id, date) {
  const e = id ? DB.events.find(function (x) { return x.id === id; }) : null;
  const targetDate = e ? e.date : (date || App.calDate || todayISO());
  const title = e ? '일정 수정' : '일정 추가';

  const body = '' +
    '<div class="modal-head"><div style="flex:1"><h3>' + title + '</h3><p>방문·개통·대납 등 매장 일정을 기록해 두세요.</p></div>' +
      '<button type="button" class="modal-close" data-close aria-label="닫기">✕</button></div>' +
    '<form data-form="event-save"' + (e ? ' data-id="' + e.id + '"' : '') + '>' +
      '<div class="modal-body">' +
        '<div class="form-grid">' +
          field('날짜', 'date', targetDate, { type: 'date', required: true }) +
          field('시간 (선택)', 'time', e ? e.time : '', { type: 'time' }) +
          selectField('종류', 'type', e ? (e.type || '기타') : '기타', ['방문', '개통', '대납', '기타']) +
          '<label class="field"><span>고객 연결 (선택)</span><select name="customerId">' + customerOptions(e ? e.customerId : '', { placeholder: '고객과 연결하지 않음' }) + '</select></label>' +
        '</div>' +
        field('일정 제목', 'title', e ? e.title : '', { required: true, placeholder: '예) S25 사전예약 오픈, 본사 방문' }) +
        textareaField('메모', 'memo', e ? e.memo : '', { rows: 3, placeholder: '준비물이나 확인할 내용을 적어두세요.' }) +
      '</div>' +
      '<div class="modal-foot">' +
        (e && isAdmin() ? '<button type="button" class="btn danger left" data-action="event-delete" data-id="' + e.id + '">삭제</button>' : '') +
        '<button type="button" class="btn ghost" data-close>취소</button>' +
        '<button type="submit" class="btn primary">저장</button>' +
      '</div>' +
    '</form>';

  openModal(body);
}

ACTIONS['event-add'] = function (el) {
  openEventForm(null, el.dataset.date || '');
};
ACTIONS['event-edit'] = function (el) {
  openEventForm(el.dataset.id);
};
ACTIONS['event-delete'] = function (el) {
  if (!adminOnly('일정 삭제')) return;
  const e = DB.events.find(function (x) { return x.id === el.dataset.id; });
  if (!e) return;
  if (!confirmDo('[' + e.title + '] 일정을 삭제할까요?')) return;
  DB.events = DB.events.filter(function (x) { return x.id !== e.id; });
  persist(true); closeModal(); renderRoute();
  toast('일정을 삭제했습니다.', 'ok');
};

FORMS['event-save'] = function (form) {
  const fd = new FormData(form);
  const id = form.dataset.id || '';
  const title = String(fd.get('title') || '').trim();
  const date = String(fd.get('date') || '');
  if (!title || !date) { toast('날짜와 일정 제목을 입력해 주세요.', 'error'); return; }

  const payload = {
    date: date,
    time: String(fd.get('time') || ''),
    title: title,
    type: String(fd.get('type') || '기타'),
    customerId: String(fd.get('customerId') || ''),
    memo: String(fd.get('memo') || '').trim()
  };

  if (id) {
    const e = DB.events.find(function (x) { return x.id === id; });
    if (!e) return;
    Object.assign(e, payload);
  } else {
    payload.id = uid('e');
    DB.events.push(payload);
  }
  App.calDate = date;
  App.calMonth = monthKey(date);
  persist(true); closeModal(); renderRoute();
  toast(id ? '일정을 수정했습니다.' : '일정을 추가했습니다.', 'ok');
};
