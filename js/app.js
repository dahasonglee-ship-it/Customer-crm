'use strict';
/* ==========================================================================
   app.js · 라우터, 상단/사이드바 크롬, 오늘 알림 팝업, 전역 이벤트, 시작
   ========================================================================== */

/* 관리자만 할 수 있는 동작 목록은 auth.js 의 ADMIN_ONLY_ACTIONS 를 씁니다.
   (화면에서 버튼을 숨기더라도 남은 경로로 들어오면 app.js 의 클릭 처리에서 막습니다) */

ACTIONS['auth-logout'] = function () {
  if (!authLogout(true)) return;
  /* 화면에 남은 자료를 지우고 처음 상태로 돌리기 위해 새로 고칩니다. */
  try {
    if (typeof location !== 'undefined' && typeof location.reload === 'function') location.reload();
  } catch (e) { /* 새로 고칠 수 없으면 위에서 이미 로그인 화면을 띄웠습니다. */ }
};

const PAGE_META = {
  dashboard: ['대시보드', '오늘 매장 현황을 확인하세요'],
  customers: ['고객관리', '이름만 입력하면 성향과 진행 업무가 바로 보입니다'],
  calendar: ['달력', '월간 일정과 방문 예약을 확인하세요'],
  ops: ['개통고객', '무선·유선 개통 정산과 변경·대납·제휴·중고폰 업무를 한 곳에서'],
  accessories: ['악세사리', '악세사리 주문과 전달 상태를 관리하세요'],
  consult: ['상담·예약', '상담 이력과 방문 예약을 관리하세요'],
  policies: ['정책·단가', '요금제 구간별 단가표와 정책 조건을 관리하세요'],
  data: ['백업·설정', '자료 백업과 매장 설정']
};

function navigate(route, params) {
  const p = {};
  Object.keys(params || {}).forEach(function (k) { p[k] = params[k]; });
  // 악세사리는 개통고객과 별도 메뉴(화면)입니다. 예전처럼 tab=악세사리로 오면 악세사리 화면으로 보냅니다.
  if (route === 'ops' && p.tab === '악세사리') {
    route = 'accessories';
    delete p.tab;
  }
  const qs = new URLSearchParams(p).toString();
  const hash = '#/' + route + (qs ? '?' + qs : '');
  if (location.hash === hash) {
    renderRoute();
  } else {
    location.hash = hash;
  }
}

function parseHash() {
  let raw = String(location.hash || '').replace(/^#\/?/, '');
  if (!raw) raw = 'dashboard';
  const qIndex = raw.indexOf('?');
  const path = qIndex === -1 ? raw : raw.slice(0, qIndex);
  const qs = qIndex === -1 ? '' : raw.slice(qIndex + 1);
  const params = {};
  new URLSearchParams(qs).forEach(function (v, k) { params[k] = v; });
  // 예전 링크(#/ops?tab=악세사리)도 악세사리 화면으로 보냅니다.
  if (path === 'ops' && params.tab === '악세사리' && VIEWS.accessories) {
    delete params.tab;
    const rest = new URLSearchParams(params).toString();
    try { history.replaceState(null, '', '#/accessories' + (rest ? '?' + rest : '')); } catch (e) {}
    return { route: 'accessories', params: params };
  }
  return { route: VIEWS[path] ? path : 'dashboard', params: params };
}

function renderRoute() {
  const parsed = parseHash();
  const route = parsed.route;
  const routeChanged = App.lastRoute !== route;
  App.lastRoute = route;
  App.route = route;
  App.params = parsed.params;

  const view = VIEWS[route];
  const host = document.getElementById('view');
  if (host && view) host.innerHTML = view.render(App.params) || '';

  updateChrome(route);
  updateAlertBadge();

  if (view && view.after) {
    try { view.after(App.params); } catch (e) { console.error(e); }
  }
  document.body.classList.remove('sidebar-open');
  if (routeChanged) window.scrollTo(0, 0);
}

function updateChrome(route) {
  const meta = PAGE_META[route] || PAGE_META.dashboard;
  const pending = pendingWorkTotal();
  const titleEl = document.getElementById('topbar-title');
  const metaEl = document.getElementById('topbar-meta');
  if (titleEl) titleEl.textContent = '오늘의 매장';
  if (metaEl) metaEl.textContent = DB.storeName + ' · ' + fmtShort(todayISO()) + ' (' + fmtDow(todayISO()) + ') · 미처리 ' + pending + '건';

  document.querySelectorAll('[data-nav]').forEach(function (a) {
    a.classList.toggle('active', a.getAttribute('data-nav') === route);
  });

  const demo = document.getElementById('demo-banner');
  if (demo) demo.hidden = !DB.demoMode || !isAdmin();

  // 공용 자료를 아직 설정하지 않았을 때는 첫 화면에 준비 안내를 보여 줍니다. (설정 화면에서는 카드 안내로 대신)
  const setupBanner = document.getElementById('shared-setup-banner');
  if (setupBanner) {
    let needSetup = false;
    try {
      if (typeof sheetSettings === 'function') {
        const cfg = sheetSettings();
        needSetup = !cfg.url && !cfg.shared;
      }
    } catch (e) { needSetup = false; }
    setupBanner.hidden = !needSetup || route === 'data';
  }

  const opsBadge = document.getElementById('nav-ops-count');
  if (opsBadge) {
    const c = opsCounts();
    const accPending = c.accOrdered + c.accArrived;
    const opsPending = pending - accPending;
    opsBadge.hidden = opsPending <= 0;
    opsBadge.textContent = opsPending;
  }
  const accBadge = document.getElementById('nav-acc-count');
  if (accBadge) {
    const accWait = DB.accessories.filter(function (x) { return x.status !== '전달완료'; }).length;
    accBadge.hidden = accWait === 0;
    accBadge.textContent = accWait;
  }
  const custBadge = document.getElementById('nav-customer-count');
  if (custBadge) custBadge.hidden = true;

  updateBrand();
  if (typeof applyAuthChrome === 'function') applyAuthChrome();
  updateSaveIndicator();
  document.title = DB.storeName + ' CRM · ' + meta[0];
}

function updateBrand() {
  const brand = document.getElementById('brand-name');
  if (brand) brand.textContent = DB.storeName || '내 매장';
  const footer = document.getElementById('footer-store');
  if (footer) footer.textContent = DB.storeName || '내 매장';
}

function updateAlertBadge() {
  const el = document.getElementById('alert-badge');
  if (!el) return;
  const n = alertBadgeCount();
  el.hidden = n === 0;
  el.textContent = n;
}

/* ---------------------------------- 알림 팝업 ---------------------------------- */
function openAlertModal(focusTime) {
  const now = nowHHMM();
  const rec = todayAlertRecord();
  const slots = alertTimes();

  const blocks = slots.map(function (time) {
    const info = alertSlotInfo(time);
    const dismissed = rec.dismissed.indexOf(time) !== -1;
    const future = time > now;
    const state = dismissed
      ? '<span class="badge ok">확인 완료</span>'
      : future
        ? '<span class="badge muted">예정</span>'
        : info.count
          ? '<span class="badge warn">' + info.count + '건</span>'
          : '<span class="badge muted">없음</span>';

    const rows = info.items.length
      ? info.items.map(function (it) {
          return '<li><div class="dl-main"><strong>' + esc(it.label) + ' <span class="muted" style="font-weight:600">' + it.count + '건</span></strong>' +
            (it.detail ? '<span>' + esc(it.detail) + '</span>' : '') + '</div>' +
            '<button class="btn small" data-action="go" data-route="' + it.route + '" data-params=\'' + JSON.stringify(it.params || {}) + '\'>보기</button></li>';
        }).join('')
      : '<li><div class="dl-main"><span class="muted-text">지금 확인할 업무가 없습니다.</span></div></li>';

    return '<div class="alert-block' + (dismissed ? ' done' : '') + (focusTime === time ? ' focus' : '') + '">' +
      '<div class="alert-block-head"><strong>' + time + '</strong><span>' + esc(info.label) + '</span>' + state + '</div>' +
      '<ul class="detail-list">' + rows + '</ul>' +
      '</div>';
  }).join('');

  const total = slots.reduce(function (sum, t) { return sum + alertSlotInfo(t).count; }, 0);
  const html = '' +
    '<div class="modal-head"><div style="flex:1"><h3>🔔 오늘 알림</h3>' +
      '<p>' + fmtDate(todayISO()) + ' (' + fmtDow(todayISO()) + ') · 시간대별로 놓치기 쉬운 업무를 확인하세요.</p></div>' +
      '<button type="button" class="modal-close" data-close aria-label="닫기">✕</button></div>' +
    '<div class="modal-body">' +
      '<div class="stack" style="gap:10px">' + blocks + '</div>' +
      '<p class="muted-text" style="margin-top:14px">💡 알림은 앱을 열어 둔 동안에만 팝업으로 표시됩니다. 앱을 닫아 두어도 다시 열면 놓친 알림을 확인할 수 있습니다.</p>' +
    '</div>' +
    '<div class="modal-foot">' +
      '<span class="muted-text left">알림 항목 ' + total + '건</span>' +
      '<button type="button" class="btn ghost" data-close>나중에</button>' +
      '<button type="button" class="btn primary" data-action="alert-dismiss" autofocus>오늘 알림 확인</button>' +
    '</div>';

  openModal(html);
}

ACTIONS['open-alerts'] = function (el) {
  openAlertModal(el.dataset.time || '');
};

ACTIONS['alert-dismiss'] = function () {
  const rec = todayAlertRecord();
  activeAlertSlots().forEach(function (t) {
    if (rec.dismissed.indexOf(t) === -1) rec.dismissed.push(t);
  });
  persist(true);
  closeModal();
  updateAlertBadge();
  renderRoute();
  toast('오늘 알림을 확인했습니다.', 'ok');
};

ACTIONS['go'] = function (el) {
  let params = {};
  try { params = JSON.parse(el.dataset.params || '{}'); } catch (e) { params = {}; }
  closeModal();
  navigate(el.dataset.route || 'dashboard', params);
};

ACTIONS['toggle-sidebar'] = function () {
  document.body.classList.toggle('sidebar-open');
};

/* ---------------------------------- 팝업 루프 ---------------------------------- */
const ALERT_SHOWN_KEY = 'gwanbo-crm-alert-shown';
const alertShown = {
  read: function () {
    try { return JSON.parse(sessionStorage.getItem(ALERT_SHOWN_KEY) || '{}'); } catch (e) { return {}; }
  },
  add: function (id) {
    const data = this.read();
    data[id] = 1;
    try { sessionStorage.setItem(ALERT_SHOWN_KEY, JSON.stringify(data)); } catch (e) {}
  }
};

function checkAlertPopup() {
  if (!DB.alertSettings || DB.alertSettings.enabled === false) return;
  const dlg = document.getElementById('modal');
  if (dlg && dlg.open) return;
  const rec = todayAlertRecord();
  const shown = alertShown.read();
  const key = todayISO();
  const fresh = activeAlertSlots().filter(function (t) {
    return rec.dismissed.indexOf(t) === -1 && !shown[key + ' ' + t];
  });
  if (!fresh.length) return;
  const time = fresh[fresh.length - 1];
  alertShown.add(key + ' ' + time);
  openAlertModal(time);
}

/* ------------------------------- 앱 설치(PWA) ------------------------------- */
let swRefreshing = false;
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
  window.addEventListener('load', function () {
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      // 새 버전이 적용될 때만 한 번 새로 고칩니다. (첫 설치에는 해당 없음)
      if (swRefreshing || !navigator.serviceWorker.controller) return;
      swRefreshing = true;
      location.reload();
    });
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      // 대기 중인 새 버전은 바로 적용되게 합니다. (옛 화면이 계속 뜨는 일 방지)
      if (reg.waiting && navigator.serviceWorker.controller) reg.waiting.postMessage('SKIP_WAITING');
      reg.addEventListener('updatefound', function () {
        const next = reg.installing;
        if (!next) return;
        next.addEventListener('statechange', function () {
          if (next.state === 'installed' && navigator.serviceWorker.controller) next.postMessage('SKIP_WAITING');
        });
      });
      setInterval(function () { try { reg.update(); } catch (e) {} }, 60 * 60 * 1000);
    }).catch(function (err) {
      console.warn('서비스 워커 등록 실패', err);
    });
  });
}

/* ---------------------------------- 시작 ---------------------------------- */
function boot() {
  /* 구글 로그인을 마치기 전에는 자료를 읽지도, 화면을 그리지도 않습니다. */
  Auth.load();
  bindAuthGate();
  if (!Auth.isLoggedIn()) {
    showAuthGate();
    authWatchFirebase();
    return;
  }
  applyAuthChrome();
  startApp();
  authWatchFirebase();
}

let appStarted = false;
function startApp() {
  if (appStarted) return;
  appStarted = true;
  loadDB();
  updateBrand();

  const fileInput = document.getElementById('json-import');
  if (fileInput) {
    fileInput.addEventListener('change', function () {
      const file = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (file && typeof handleImportFile === 'function') handleImportFile(file);
    });
  }

  window.addEventListener('hashchange', renderRoute);

  document.addEventListener('click', function (e) {
    const closeBtn = e.target.closest('[data-close]');
    if (closeBtn) { closeModal(); return; }

    const actionEl = e.target.closest('[data-action]');
    if (actionEl && !actionEl.disabled) {
      const actionName = actionEl.dataset.action;
      if (ADMIN_ONLY_ACTIONS[actionName] && !isAdmin()) {
        e.preventDefault();
        adminOnly(ADMIN_ONLY_ACTIONS[actionName]);
        return;
      }
      const fn = ACTIONS[actionName];
      if (fn) {
        e.preventDefault();
        try { fn(actionEl, e); } catch (err) { console.error(err); toast('처리 중 문제가 생겼습니다.', 'error'); }
        return;
      }
    }

    const navEl = e.target.closest('[data-nav]');
    if (navEl) document.body.classList.remove('sidebar-open');
  });

  document.addEventListener('submit', function (e) {
    const form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    const fn = FORMS[form.dataset.form];
    if (fn) {
      try { fn(form); } catch (err) { console.error(err); toast('저장 중 문제가 생겼습니다.', 'error'); }
    }
  });

  document.addEventListener('change', function (e) {
    const liveEl = e.target.closest('[data-live]');
    if (liveEl) {
      const liveFn = LIVES[liveEl.dataset.live];
      if (liveFn) {
        try { liveFn(liveEl, e); } catch (err) { console.error(err); }
      }
    }
    const el = e.target.closest('[data-change]');
    if (!el) return;
    const fn = CHANGES[el.dataset.change];
    if (fn) {
      try { fn(el, e); } catch (err) { console.error(err); toast('변경 중 문제가 생겼습니다.', 'error'); }
    }
  });

  document.addEventListener('input', function (e) {
    const el = e.target.closest('[data-live]');
    if (!el) return;
    const fn = LIVES[el.dataset.live];
    if (fn) {
      try { fn(el, e); } catch (err) { console.error(err); }
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && App.route === 'customers' && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) {
      const input = document.getElementById('quick-search');
      if (input) { e.preventDefault(); input.focus(); }
    }
  });

  const modal = document.getElementById('modal');
  if (modal) {
    modal.addEventListener('click', function (e) {
      if (e.target === modal) closeModal();
    });
  }

  if (!location.hash) {
    try { history.replaceState(null, '', '#/dashboard'); } catch (e) {}
  }
  renderRoute();

  // 공용 자료 모드이면 시트의 최신 자료를 먼저 맞춤니다.
  if (typeof sharedBootSync === 'function') {
    setTimeout(function () {
      try { sharedBootSync(); } catch (e) { console.warn('공용 자료 동기화 실패', e); }
    }, 60);
  }
  registerServiceWorker();

  setTimeout(function () { updateAlertBadge(); checkAlertPopup(); }, 1200);
  setInterval(function () { updateAlertBadge(); checkAlertPopup(); }, 30000);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
