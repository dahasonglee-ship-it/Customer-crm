'use strict';
/* ==========================================================================
   auth.js · 허용된 구글 계정 로그인( Firebase Auth )과 권한 확인

   · 앱을 열면 구글 로그인을 마치기 전까지 화면 내용을 그리지 않습니다.
   · 로그인은 Firebase Authentication 의 Google 로그인만 씁니다.
     비밀번호는 앱이 직접 확인하지 않고, 구글 계정으로만 들어옵니다.
   · ALLOWED_USERS 에 적힌 구글 계정만 들어올 수 있습니다.
     - 값이 'admin'  → 관리자 (등록·수정·삭제 모두)
     - 값이 'staff'  → 비관리자 (등록·수정만, 삭제는 막힘)
     - 목록에 없으면 즉시 signOut() 하고 안내만 띄웁니다.
   · 로그인 상태는 localStorage 에 { 이메일, 역할 } 로 저장해,
     브라우저를 닫았다 열거나 홈 화면(PWA)으로 열어도 다시 묻지 않습니다.
   · 비관리자는 삭제·초기화·덮어쓰기 버튼을 화면에 아예 그리지 않고,
     남아 있는 경로로 호출돼도 adminOnly() 가드에서 실행을 막습니다.
   ========================================================================== */

const AUTH_SESSION_KEY = 'gwanbo-crm-auth-v2';
const AUTH_ADMIN = 'admin';
const AUTH_STAFF = 'staff';
const AUTH_ROLE_LABEL = { admin: '관리자', staff: '비관리자' };

/* 허용된 구글 계정 목록.
   직원을 추가할 때는 '직원구글주소@gmail.com': 'staff' 한 줄만 넣으면 됩니다. */
const ALLOWED_USERS = {
  'dahasonglee@gmail.com': 'admin'
};

/* Firebase 프로젝트(다하통신 CRM)의 웹 앱 설정. */
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAq4d2qEaAPFAB5gst5doLohjx19xwkmI0',
  authDomain: 'daha-telnara-crm.firebaseapp.com',
  projectId: 'daha-telnara-crm',
  storageBucket: 'daha-telnara-crm.firebasestorage.app',
  messagingSenderId: '731359032643',
  appId: '1:731359032643:web:bc149cd9ca3d1bea22abf6'
};

/* 관리자만 할 수 있는 동작 목록.
   화면에서 버튼을 숨기더라도 남은 경로(단축키·옛 링크·자동 호출)로 들어오면 app.js 가 여기서 막습니다. */
const ADMIN_ONLY_ACTIONS = {
  'customer-delete': '고객 삭제',
  'event-delete': '일정 삭제',
  'consult-delete': '상담 기록 삭제',
  'reservation-delete': '예약 삭제',
  'ops-delete': '업무 항목 삭제',
  'pol-del': '정책 삭제',
  'pol-row-del': '단가 행 삭제',
  'pol-clear-demo': '기본 정책·단가 비우기',
  'act-clear-slots': '정책·리베 비우기',
  'reset-all': '전체 데이터 초기화',
  'start-my-store': '예시 데이터 비우기',
  'restore-json': 'JSON 불러오기(덮어쓰기)',
  'sheet-restore': '시트에서 불러오기(덮어쓰기)',
  'shared-push-first': '이 기기 자료로 시트 덮어쓰기'
};

/* ------------------------------ 계정 → 역할 ------------------------------ */
function authNormalizeEmail(email) {
  return String(email == null ? '' : email).trim().toLowerCase();
}

/* 구글 계정 이메일만 보고 역할을 돌려줍니다. ('' = 허용되지 않은 계정) */
function roleForEmail(email) {
  const key = authNormalizeEmail(email);
  if (!key) return '';
  const role = ALLOWED_USERS[key];
  return AUTH_ROLE_LABEL[role] ? role : '';
}

/* ------------------------------ 세션 저장소 ------------------------------ */
function authNewToken() {
  const bytes = [];
  try {
    if (typeof crypto !== 'undefined' && crypto && typeof crypto.getRandomValues === 'function') {
      const buf = new Uint8Array(16);
      crypto.getRandomValues(buf);
      for (let i = 0; i < buf.length; i += 1) bytes.push(buf[i]);
    }
  } catch (e) { /* 아래 Math.random 으로 대신합니다. */ }
  while (bytes.length < 16) bytes.push(Math.floor(Math.random() * 256));
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) out += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
  return out;
}

const Auth = {
  session: null,
  loaded: false,

  /* 저장된 로그인 상태를 읽습니다.
     저장값의 역할을 그대로 믿지 않고, 지금 ALLOWED_USERS 기준으로 다시 계산합니다.
     (허용 목록에서 빠진 계정은 예전 저장값이 남아 있어도 들어올 수 없습니다) */
  load: function () {
    this.loaded = true;
    this.session = null;
    let raw = null;
    try { raw = localStorage.getItem(AUTH_SESSION_KEY); } catch (e) { raw = null; }
    if (!raw) return null;
    let parsed = null;
    try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
    if (!parsed || typeof parsed !== 'object') return null;
    const email = authNormalizeEmail(parsed.email);
    const role = roleForEmail(email);
    if (!role) return null;
    this.session = {
      email: email,
      role: role,
      uid: String(parsed.uid || ''),
      token: String(parsed.token || ''),
      at: Number(parsed.at) || 0
    };
    return this.session;
  },

  isLoggedIn: function () {
    if (!this.loaded) this.load();
    return !!(this.session && AUTH_ROLE_LABEL[this.session.role]);
  },
  role: function () { return this.isLoggedIn() ? this.session.role : ''; },
  isAdmin: function () { return this.role() === AUTH_ADMIN; },
  label: function () { return AUTH_ROLE_LABEL[this.role()] || ''; },
  email: function () { return this.isLoggedIn() ? this.session.email : ''; },
  uid: function () { return this.isLoggedIn() ? this.session.uid : ''; },
  token: function () { return this.isLoggedIn() ? this.session.token : ''; },

  /* 구글 계정으로 세션을 시작합니다. 허용 목록에 없으면 '' 를 돌려줍니다. */
  loginAs: function (email, uid) {
    const key = authNormalizeEmail(email);
    const role = roleForEmail(key);
    if (!role) return '';
    this.session = {
      email: key,
      role: role,
      uid: String(uid || ''),
      token: authNewToken(),
      at: Date.now()
    };
    this.loaded = true;
    try { localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(this.session)); } catch (e) { /* 저장 못 해도 이번 화면은 씁니다. */ }
    return role;
  },

  logout: function () {
    this.session = null;
    this.loaded = true;
    try { localStorage.removeItem(AUTH_SESSION_KEY); } catch (e) { /* 무시 */ }
  }
};

/* 다른 파일에서 쓰는 짧은 이름 */
function isAdmin() { return Auth.isAdmin(); }
function authRole() { return Auth.role(); }
function authEmail() { return Auth.email(); }
/* 관리자만 할 수 있는 일 — 비관리자면 안내만 하고 false 를 돌려줍니다. */
function adminOnly(what) {
  if (isAdmin()) return true;
  const label = what ? what + '은(는) ' : '이 작업은 ';
  if (typeof toast === 'function') toast(label + '관리자만 할 수 있습니다.', 'error');
  return false;
}

/* ------------------------------ Firebase 연결 ------------------------------ */
let authFbAuth = null;
let authFbTried = false;

function firebaseAuth() {
  if (authFbAuth || authFbTried) return authFbAuth;
  authFbTried = true;
  try {
    if (typeof firebase === 'undefined' || !firebase || typeof firebase.initializeApp !== 'function') return null;
    if (!firebase.apps || !firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
    authFbAuth = firebase.auth();
  } catch (e) {
    authFbAuth = null;
  }
  return authFbAuth;
}

/* ------------------------------ 로그인 화면 ------------------------------ */
function authGateEl() {
  if (typeof document === 'undefined' || !document.getElementById) return null;
  return document.getElementById('auth-gate');
}

function authSetError(msg) {
  const el = document.getElementById('auth-error');
  const gate = authGateEl();
  if (el) {
    el.textContent = msg || '';
    el.hidden = !msg;
  }
  if (gate) gate.classList.toggle('shake', !!msg);
}

function authSetBusy(busy, text) {
  const button = document.getElementById('auth-google');
  if (!button) return;
  if (busy) {
    button.dataset.label = button.dataset.label || button.innerHTML;
    button.disabled = true;
    button.textContent = text || '로그인 중…';
  } else {
    button.disabled = false;
    if (button.dataset.label) button.innerHTML = button.dataset.label;
  }
}

function showAuthGate() {
  if (typeof document === 'undefined' || !document.body) return;
  const gate = authGateEl();
  document.body.classList.add('auth-locked');
  document.body.classList.remove('role-admin', 'role-staff');
  if (!gate) return;
  gate.hidden = false;
  authSetBusy(false);
  authSetError('');
}

function hideAuthGate() {
  const gate = authGateEl();
  if (gate) gate.hidden = true;
  if (typeof document !== 'undefined' && document.body) document.body.classList.remove('auth-locked');
}

/* 구글 로그인 결과를 받아 앱에 들일지 정합니다.
   허용 목록에 없는 계정이면 즉시 signOut() 하고 로그인 화면에 안내만 남깁니다. */
function authAcceptUser(user) {
  const email = user && user.email ? user.email : '';
  const role = roleForEmail(email);
  if (!role) {
    const fa = firebaseAuth();
    if (fa && typeof fa.signOut === 'function') { try { fa.signOut(); } catch (e) { /* 무시 */ } }
    Auth.logout();
    showAuthGate();
    authSetError('접근 권한이 없는 구글 계정입니다. 관리자에게 문의하세요.');
    return '';
  }
  Auth.loginAs(email, user.uid || '');
  authSetError('');
  hideAuthGate();
  applyAuthChrome();
  if (typeof startApp === 'function') startApp();
  return role;
}

/* 팝업이 막히는 환경(모바일 PWA·인앱 브라우저 등)은 리디렉션으로 대신합니다. */
function authPopupBlocked(err) {
  const code = String((err && err.code) || '');
  return code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request' ||
    code === 'auth/web-storage-unsupported';
}

function authSignInWithGoogle() {
  const fa = firebaseAuth();
  if (!fa) {
    authSetError('로그인 모듈을 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 새로고침해 주세요.');
    return;
  }
  authSetError('');
  authSetBusy(true);
  const provider = new firebase.auth.GoogleAuthProvider();
  fa.signInWithPopup(provider).then(function (result) {
    authSetBusy(false);
    authAcceptUser(result && result.user);
  }).catch(function (err) {
    if (authPopupBlocked(err)) {
      authSetBusy(true, '구글 로그인으로 이동 중…');
      try { fa.signInWithRedirect(provider); return; } catch (e) { /* 아래 안내로 */ }
    }
    authSetBusy(false);
    if (err && err.code === 'auth/unauthorized-domain') {
      authSetError('이 주소에서는 로그인할 수 없습니다. 관리자에게 도메인 승인을 요청하세요.');
      return;
    }
    authSetError('구글 로그인에 실패했습니다. 잠시 뒤 다시 시도해 주세요.');
  });
}

/* 리디렉션으로 돌아왔을 때·이미 구글에 로그인되어 있을 때의 상태를 맞춥니다. */
function authWatchFirebase() {
  const fa = firebaseAuth();
  if (!fa) return;
  try {
    fa.getRedirectResult().then(function (result) {
      if (result && result.user) authAcceptUser(result.user);
    }).catch(function () { /* 리디렉션 결과가 없으면 무시 */ });
    fa.onAuthStateChanged(function (user) {
      if (user && user.email) {
        authAcceptUser(user);
      } else if (Auth.isLoggedIn()) {
        Auth.logout();
        if (typeof applyAuthChrome === 'function') applyAuthChrome();
        showAuthGate();
      }
    });
  } catch (e) { /* 무시 */ }
}

/* 상단·사이드바의 권한 배지와 로그아웃 버튼, 관리자 전용 요소를 권한에 맞춥니다. */
function applyAuthChrome() {
  if (typeof document === 'undefined' || !document.body) return;
  const admin = isAdmin();
  const label = Auth.label() || AUTH_ROLE_LABEL.staff;
  document.body.classList.toggle('role-admin', admin);
  document.body.classList.toggle('role-staff', !admin);

  document.querySelectorAll('[data-role-badge]').forEach(function (el) {
    el.textContent = label;
    el.classList.toggle('admin', admin);
    el.classList.toggle('staff', !admin);
  });
  document.querySelectorAll('[data-auth-only]').forEach(function (el) {
    el.hidden = !Auth.isLoggedIn();
  });
  /* 관리자 전용 표시(사이드바·상단 등 정적인 요소) */
  document.querySelectorAll('[data-admin-only]').forEach(function (el) {
    el.hidden = !admin;
  });
  const who = Auth.email();
  document.querySelectorAll('[data-auth-email]').forEach(function (el) {
    el.textContent = who || '';
  });
  const footerNote = document.getElementById('session-note');
  if (footerNote) {
    footerNote.textContent = admin
      ? '관리자로 로그인했습니다. 등록·수정·삭제를 모두 할 수 있습니다.'
      : '비관리자로 로그인했습니다. 등록·수정은 할 수 있고, 삭제는 관리자만 합니다.';
  }
}

/* 로그인 버튼 연결 (한 번만) */
let authGateBound = false;
function bindAuthGate() {
  if (authGateBound || typeof document === 'undefined' || !document.getElementById) return;
  const form = document.getElementById('auth-form');
  if (!form) return;
  authGateBound = true;
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    authSignInWithGoogle();
  });
  const button = document.getElementById('auth-google');
  if (button) {
    button.addEventListener('click', function (e) {
      e.preventDefault();
      authSignInWithGoogle();
    });
  }
}

/* 로그아웃 — 저장한 세션과 구글 로그인을 함께 지우고 로그인 화면으로 돌아갑니다.
   (상단·사이드바의 로그아웃 버튼은 app.js 의 ACTIONS['auth-logout'] 이 부릅니다) */
function authLogout(ask) {
  if (ask && typeof confirmDo === 'function' && !confirmDo('로그아웃할까요?\n다시 들어오려면 허용된 구글 계정으로 로그인해야 합니다.')) return false;
  Auth.logout();
  const fa = firebaseAuth();
  if (fa && typeof fa.signOut === 'function') { try { fa.signOut(); } catch (e) { /* 무시 */ } }
  try { if (typeof closeModal === 'function') closeModal(); } catch (e) { /* 무시 */ }
  const view = document.getElementById('view');
  if (view) view.innerHTML = '';
  showAuthGate();
  return true;
}
