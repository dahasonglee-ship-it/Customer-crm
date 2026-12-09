'use strict';
/* ==========================================================================
   상담 · 예약 · 고객별 상담 이력과 방문 예약 관리
   ========================================================================== */

VIEWS.consult = { render: renderConsult, after: afterConsult };

function renderConsult(params) {
  const tab = params.tab === '방문 예약' ? '방문 예약' : (params.tab === '상담 이력' ? '상담 이력' : (App.consultTab || '상담 이력'));
  App.consultTab = tab;
  App.consultStatus = params.status || '전체';
  if (typeof params.q === 'string') App.consultQuery = params.q;

  const consultCount = DB.consultations.length;
  const resCount = DB.reservations.filter(function (r) { return r.status === '예약'; }).length;

  const tabs = '<div class="tabs">' +
    '<button class="tab' + (tab === '상담 이력' ? ' active' : '') + '" data-action="consult-tab" data-tab="상담 이력">상담 이력<span class="cnt">' + consultCount + '</span></button>' +
    '<button class="tab' + (tab === '방문 예약' ? ' active' : '') + '" data-action="consult-tab" data-tab="방문 예약">방문 예약<span class="cnt' + (resCount ? ' hot' : '') + '">' + resCount + '</span></button>' +
    '</div>';

  const head = '<section class="page-head">' +
    '<div><h2>상담·예약</h2><p class="page-sub">고객과의 상담 내용을 남기고, 방문 예약을 놓치지 않게 관리하세요.</p></div>' +
    '<div class="head-actions">' +
      '<button class="btn" data-action="consult-add">+ 상담 기록</button>' +
      '<button class="btn primary" data-action="reservation-add">+ 방문 예약</button>' +
    '</div></section>';

  if (tab === '상담 이력') {
    const status = '전체';
    return head + tabs +
      '<section class="card">' +
        '<div class="list-toolbar">' +
          '<div class="filter-chips"><span class="chip active" style="cursor:default">전체 상담 ' + consultCount + '건</span></div>' +
          '<div class="toolbar-right"><input class="search-input" id="consult-search" type="search" placeholder="고객·상담 내용 검색" value="' + esc(App.consultQuery || '') + '" aria-label="상담 검색">' +
          '<span class="muted-text nowrap" id="consult-count">' + filteredConsultations().length + '건</span></div>' +
        '</div>' +
        '<div class="table-wrap"><table class="table table-stack">' +
          '<thead><tr><th>날짜</th><th>고객</th><th>채널</th><th>상담 내용</th><th>다음 할 일</th><th style="text-align:right">관리</th></tr></thead>' +
          '<tbody id="consult-rows">' + consultRows() + '</tbody>' +
        '</table></div>' +
      '</section>';
  }

  const statuses = ['전체', '예약', '완료', '취소'];
  const chips = statuses.map(function (s) {
    const n = s === '전체' ? DB.reservations.length : DB.reservations.filter(function (r) { return r.status === s; }).length;
    return '<button class="chip' + (App.consultStatus === s ? ' active' : '') + '" data-action="consult-filter" data-status="' + s + '">' + s + ' <span class="cnt">' + n + '</span></button>';
  }).join('');

  return head + tabs +
    '<section class="card">' +
      '<div class="filter-bar">' +
        '<div class="filter-chips">' + chips + '</div>' +
        '<div class="right"><input class="search-input" id="consult-search" type="search" placeholder="고객·목적 검색" value="' + esc(App.consultQuery || '') + '" aria-label="예약 검색"></div>' +
      '</div>' +
      '<div id="res-wrap">' + reservationCards() + '</div>' +
    '</section>';
}

function filteredConsultations() {
  const q = String(App.consultQuery || '').trim();
  let list = DB.consultations.slice().sort(byDateDesc('date'));
  if (q) {
    list = list.filter(function (s) {
      return customerName(s.customerId).indexOf(q) !== -1 || String(s.content || '').indexOf(q) !== -1 || String(s.nextAction || '').indexOf(q) !== -1;
    });
  }
  return list;
}

function consultRows() {
  const list = filteredConsultations();
  const countEl = document.getElementById('consult-count');
  if (countEl) countEl.textContent = list.length + '건';

  if (!list.length) {
    return '<tr><td colspan="6" style="padding:0">' + emptyState('💬', '상담 기록이 없습니다', '고객과의 상담 내용을 남기면 다음에 방문했을 때 바로 이어서 응대할 수 있습니다.', '<button class="btn primary small" data-action="consult-add">+ 상담 기록</button>') + '</td></tr>';
  }

  const channelTone = { '방문': 'info', '전화': 'ok', '문자': 'muted', '카카오톡': 'violet' };

  return list.map(function (s) {
    return '<tr>' +
      '<td data-label="날짜"><span class="nowrap">' + fmtDate(s.date) + '</span></td>' +
      '<td data-label="고객"><strong>' + esc(customerName(s.customerId)) + '</strong></td>' +
      '<td data-label="채널"><span class="badge ' + (channelTone[s.channel] || 'muted') + ' no-dot">' + esc(s.channel) + '</span></td>' +
      '<td class="cell-main consult-text" data-label="상담 내용"><p>' + esc(s.content) + '</p></td>' +
      '<td data-label="다음 할 일">' + (s.nextAction ? '<span class="muted-text">' + esc(s.nextAction) + '</span>' : '<span class="muted-text">—</span>') + '</td>' +
      '<td class="row-actions-cell" data-label=""><div class="row-actions">' +
        '<button class="icon-mini" data-action="consult-edit" data-id="' + s.id + '" title="수정">' + iconEdit() + '</button>' +
        (isAdmin() ? '<button class="icon-mini" data-action="consult-delete" data-id="' + s.id + '" title="삭제">' + iconTrash() + '</button>' : '') +
      '</div></td>' +
    '</tr>';
  }).join('');
}

function reservationCards() {
  const q = String(App.consultQuery || '').trim();
  let list = DB.reservations.slice();
  if (App.consultStatus && App.consultStatus !== '전체') {
    list = list.filter(function (r) { return r.status === App.consultStatus; });
  }
  if (q) {
    list = list.filter(function (r) {
      return customerName(r.customerId).indexOf(q) !== -1 || String(r.purpose || '').indexOf(q) !== -1 || String(r.memo || '').indexOf(q) !== -1;
    });
  }
  list.sort(function (a, b) {
    if (a.status === '예약' && b.status !== '예약') return -1;
    if (b.status === '예약' && a.status !== '예약') return 1;
    if (a.status === '예약') return (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''));
    return (b.date + (b.time || '')).localeCompare(a.date + (a.time || ''));
  });

  if (!list.length) {
    return emptyState('📅', '해당하는 예약이 없습니다', '방문 예약을 등록하면 달력과 대시보드에도 표시됩니다.', '<button class="btn primary small" data-action="reservation-add">+ 방문 예약</button>');
  }

  return '<div class="res-grid">' + list.map(function (r) {
    const isDone = r.status !== '예약';
    return '<article class="res-card' + (isDone ? ' done' : '') + '">' +
      '<div class="res-date"><strong>' + fmtShort(r.date) + '</strong><span>' + fmtDow(r.date) + (r.time ? '<br>' + esc(r.time) : '') + '</span></div>' +
      '<div class="res-body">' +
        '<h4>' + esc(customerName(r.customerId)) + ' <span class="muted">·</span> ' + esc(r.purpose) + ' ' + statusBadge(r.status) + '</h4>' +
        '<p>' + (r.memo ? esc(r.memo) : '메모 없음') + ' · ' + fmtDate(r.date) + ' (' + fmtDow(r.date) + ')</p>' +
        '<div class="res-actions">' +
          (r.status === '예약'
            ? '<button class="btn small soft" data-action="reservation-status" data-id="' + r.id + '" data-status="완료">완료 처리</button>' +
              '<button class="btn small ghost" data-action="reservation-status" data-id="' + r.id + '" data-status="취소">취소</button>'
            : '<button class="btn small ghost" data-action="reservation-status" data-id="' + r.id + '" data-status="예약">예약으로 되돌리기</button>') +
          '<button class="btn small" data-action="reservation-edit" data-id="' + r.id + '">수정</button>' +
          '<button class="btn small ghost" data-action="consult-add" data-customer="' + r.customerId + '">상담 기록</button>' +
        '</div>' +
      '</div>' +
    '</article>';
  }).join('') + '</div>';
}

function afterConsult() {
  const search = document.getElementById('consult-search');
  if (search) {
    search.oninput = function () {
      App.consultQuery = search.value;
      if (App.consultTab === '상담 이력') {
        const rows = document.getElementById('consult-rows');
        if (rows) rows.innerHTML = consultRows();
      } else {
        const wrap = document.getElementById('res-wrap');
        if (wrap) wrap.innerHTML = reservationCards();
      }
    };
  }
}

ACTIONS['consult-tab'] = function (el) {
  App.consultTab = el.dataset.tab;
  App.consultStatus = '전체';
  App.consultQuery = '';
  navigate('consult', { tab: el.dataset.tab });
};
ACTIONS['consult-filter'] = function (el) {
  App.consultStatus = el.dataset.status || '전체';
  navigate('consult', { tab: '방문 예약', status: App.consultStatus });
};

function openConsultForm(id, customerId, opts) {
  opts = opts || {};
  if (!DB.customers.length) {
    toast('먼저 고객을 등록해 주세요.', 'error');
    navigate('customers', {});
    return;
  }
  const s = id ? DB.consultations.find(function (x) { return x.id === id; }) : null;
  const focusContent = opts.focusContent === true;
  const body = '' +
    '<div class="modal-head"><div style="flex:1"><h3>' + (s ? '상담 기록 수정' : '상담 기록') + '</h3><p>' +
      (focusContent ? '상담 메모를 적고 저장하면 오늘 날짜와 함께 상담 이력에 바로 기록됩니다.' : '상담 내용과 다음에 할 일을 남겨 두세요.') + '</p></div>' +
      '<button type="button" class="modal-close" data-close aria-label="닫기">✕</button></div>' +
    '<form data-form="consult-save"' + (s ? ' data-id="' + s.id + '"' : '') + (focusContent ? ' data-next="consult-history"' : '') + '>' +
      '<div class="modal-body">' +
        '<div class="form-grid">' +
          '<label class="field"><span>고객 <em>*</em></span><select name="customerId" required>' + customerOptions(s ? s.customerId : (customerId || '')) + '</select></label>' +
          field('상담일', 'date', s ? s.date : todayISO(), { type: 'date', required: true }) +
          selectField('채널', 'channel', s ? s.channel : '방문', CHANNELS) +
        '</div>' +
        textareaField('상담 내용', 'content', s ? s.content : '', { rows: 4, placeholder: '예) S24 기기변경 상담, 사은품 케이스 약속' }) +
        field('다음 할 일 (선택)', 'nextAction', s ? s.nextAction : '', { placeholder: '예) 케이스 도착하면 연락드리기' }) +
      '</div>' +
      '<div class="modal-foot">' +
        '<button type="button" class="btn ghost" data-close>취소</button>' +
        '<button type="submit" class="btn primary">저장</button>' +
      '</div>' +
    '</form>';
  openModal(body, { focus: focusContent ? false : true });
  if (focusContent) {
    setTimeout(function () {
      const ta = document.querySelector('#modal textarea[name="content"]');
      if (ta) { try { ta.focus({ preventScroll: true }); } catch (e) { try { ta.focus(); } catch (e2) {} } }
    }, 30);
  }
}

function openReservationForm(id, customerId, date) {
  if (!DB.customers.length) {
    toast('먼저 고객을 등록해 주세요.', 'error');
    navigate('customers', {});
    return;
  }
  const r = id ? DB.reservations.find(function (x) { return x.id === id; }) : null;
  const body = '' +
    '<div class="modal-head"><div style="flex:1"><h3>' + (r ? '방문 예약 수정' : '방문 예약 등록') + '</h3><p>예약은 달력과 대시보드에도 자동으로 표시됩니다.</p></div>' +
      '<button type="button" class="modal-close" data-close aria-label="닫기">✕</button></div>' +
    '<form data-form="reservation-save"' + (r ? ' data-id="' + r.id + '"' : '') + '>' +
      '<div class="modal-body">' +
        '<div class="form-grid">' +
          '<label class="field"><span>고객 <em>*</em></span><select name="customerId" required>' + customerOptions(r ? r.customerId : (customerId || '')) + '</select></label>' +
          field('방문 날짜', 'date', r ? r.date : (date || todayISO()), { type: 'date', required: true }) +
          field('시간', 'time', r ? r.time : '14:00', { type: 'time' }) +
          selectField('상태', 'status', r ? r.status : '예약', ['예약', '완료', '취소']) +
        '</div>' +
        field('방문 목적', 'purpose', r ? r.purpose : '', { required: true, placeholder: '예) 기기 변경 상담, 요금제 상담' }) +
        textareaField('메모', 'memo', r ? r.memo : '', { rows: 2, placeholder: '준비물·동반인 등' }) +
      '</div>' +
      '<div class="modal-foot">' +
        (r && isAdmin() ? '<button type="button" class="btn danger left" data-action="reservation-delete" data-id="' + r.id + '">삭제</button>' : '') +
        '<button type="button" class="btn ghost" data-close>취소</button>' +
        '<button type="submit" class="btn primary">저장</button>' +
      '</div>' +
    '</form>';
  openModal(body);
}

ACTIONS['consult-add'] = function (el) {
  openConsultForm(null, el.dataset.customer || '');
};
ACTIONS['consult-edit'] = function (el) {
  openConsultForm(el.dataset.id);
};
ACTIONS['consult-delete'] = function (el) {
  if (!adminOnly('상담 기록 삭제')) return;
  const s = DB.consultations.find(function (x) { return x.id === el.dataset.id; });
  if (!s) return;
  if (!confirmDo('상담 기록을 삭제할까요?')) return;
  DB.consultations = DB.consultations.filter(function (x) { return x.id !== s.id; });
  persist(true); closeModal(); renderRoute();
  toast('상담 기록을 삭제했습니다.', 'ok');
};
ACTIONS['reservation-add'] = function (el) {
  openReservationForm(null, el.dataset.customer || '', el.dataset.date || '');
};
ACTIONS['reservation-edit'] = function (el) {
  openReservationForm(el.dataset.id);
};
ACTIONS['reservation-status'] = function (el) {
  const r = DB.reservations.find(function (x) { return x.id === el.dataset.id; });
  if (!r) return;
  r.status = el.dataset.status || '예약';
  persist(true); renderRoute();
  toast('예약을 ' + r.status + ' 상태로 변경했습니다.', 'ok');
};
ACTIONS['reservation-delete'] = function (el) {
  if (!adminOnly('예약 삭제')) return;
  const r = DB.reservations.find(function (x) { return x.id === el.dataset.id; });
  if (!r) return;
  if (!confirmDo('이 방문 예약을 삭제할까요?')) return;
  DB.reservations = DB.reservations.filter(function (x) { return x.id !== r.id; });
  persist(true); closeModal(); renderRoute();
  toast('예약을 삭제했습니다.', 'ok');
};

FORMS['consult-save'] = function (form) {
  const fd = new FormData(form);
  const id = form.dataset.id || '';
  const customerId = String(fd.get('customerId') || '');
  const content = String(fd.get('content') || '').trim();
  if (!customerId) { toast('고객을 선택해 주세요.', 'error'); return; }
  if (!content) { toast('상담 내용을 입력해 주세요.', 'error'); return; }

  const payload = {
    customerId: customerId,
    date: String(fd.get('date') || todayISO()),
    channel: String(fd.get('channel') || '방문'),
    content: content,
    nextAction: String(fd.get('nextAction') || '').trim()
  };
  if (id) {
    const s = DB.consultations.find(function (x) { return x.id === id; });
    if (!s) return;
    Object.assign(s, payload);
  } else {
    payload.id = uid('s');
    payload.createdAt = new Date().toISOString();
    DB.consultations.push(payload);
  }
  persist(true); closeModal();
  if (!id && form.dataset.next === 'consult-history') {
    App.consultTab = '상담 이력';
    navigate('consult', { tab: '상담 이력' });
  } else {
    renderRoute();
  }
  toast(id ? '상담 기록을 수정했습니다.' : '상담 기록을 저장했습니다.', 'ok');
};

FORMS['reservation-save'] = function (form) {
  const fd = new FormData(form);
  const id = form.dataset.id || '';
  const customerId = String(fd.get('customerId') || '');
  const purpose = String(fd.get('purpose') || '').trim();
  if (!customerId) { toast('고객을 선택해 주세요.', 'error'); return; }
  if (!purpose) { toast('방문 목적을 입력해 주세요.', 'error'); return; }

  const payload = {
    customerId: customerId,
    date: String(fd.get('date') || todayISO()),
    time: String(fd.get('time') || ''),
    purpose: purpose,
    memo: String(fd.get('memo') || '').trim(),
    status: String(fd.get('status') || '예약')
  };
  if (id) {
    const r = DB.reservations.find(function (x) { return x.id === id; });
    if (!r) return;
    Object.assign(r, payload);
  } else {
    payload.id = uid('r');
    payload.createdAt = new Date().toISOString();
    DB.reservations.push(payload);
  }
  App.consultStatus = '전체';
  persist(true); closeModal(); renderRoute();
  toast(id ? '예약을 수정했습니다.' : '방문 예약을 등록했습니다.', 'ok');
};
