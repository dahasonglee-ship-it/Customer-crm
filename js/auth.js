'use strict';
/* ==========================================================================
   auth.js · 관리자 / 비관리자 로그인 게이트와 권한 확인

   · 앱을 열면 비밀번호를 확인하기 전까지 화면 내용을 그리지 않습니다.
   · 비밀번호는 SHA-256 해시로만 비교합니다. (평문은 코드에 남기지 않습니다)
     - https(GitHub Pages)에서는 crypto.subtle 로 계산하고,
     - 파일로 열었거나 crypto 가 없는 환경에서는 순수 JS SHA-256 으로 계산합니다.
   · 로그인 상태는 localStorage 에 { 역할, 세션 토큰 } 으로 저장해,
     브라우저를 닫았다 열거나 홈 화면(PWA)으로 열어도 다시 묻지 않습니다.
   · 비관리자는 삭제·초기화·덮어쓰기 버튼을 화면에 아예 그리지 않고,
     남아 있는 경로로 호출돼도 adminOnly() 가드에서 실행을 막습니다.
   ========================================================================== */

const AUTH_SESSION_KEY = 'gwanbo-crm-auth-v1';
const AUTH_ADMIN = 'admin';
const AUTH_STAFF = 'staff';
const AUTH_ROLE_LABEL = { admin: '관리자', staff: '비관리자' };

/* 비밀번호 → SHA-256 (16진수). 평문은 저장소·코드 어디에도 두지 않습니다. */
const AUTH_ROLE_HASH = {
  /* 관리자 비밀번호 */
  admin: '30c89467836af71a1c3a3fcbacee25d33974ee2c0b538ce10db885dde9877dbb',
  /* 비관리자(직원) 비밀번호 */
  staff: 'b827725a98f8f6ed949f86e18fda8712e412f0b7c9681ca0ea498bbabe772be4'
};

/* ------------------------- 순수 JS SHA-256 (폴백) ------------------------- */
const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
];

function authRotr(x, n) { return ((x >>> n) | (x << (32 - n))) >>> 0; }

function authUtf8Bytes(text) {
  const s = String(text == null ? '' : text);
  const out = [];
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    if (c < 0x80) {
      out.push(c);
    } else if (c < 0x800) {
      out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      const c2 = s.charCodeAt(i + 1);
      if (c2 >= 0xdc00 && c2 <= 0xdfff) {
        i += 1;
        const cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
        continue;
      }
      out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    } else {
      out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
  }
  return out;
}

function authSha256Words(bytes) {
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const msg = bytes.slice();
  const len = msg.length;
  msg.push(0x80);
  while (msg.length % 64 !== 56) msg.push(0);
  const bitHigh = Math.floor(len / 0x20000000);
  const bitLow = (len * 8) % 0x100000000;
  msg.push((bitHigh >>> 24) & 255, (bitHigh >>> 16) & 255, (bitHigh >>> 8) & 255, bitHigh & 255);
  msg.push((bitLow >>> 24) & 255, (bitLow >>> 16) & 255, (bitLow >>> 8) & 255, bitLow & 255);

  const w = new Array(64);
  for (let off = 0; off < msg.length; off += 64) {
    for (let t = 0; t < 16; t += 1) {
      const b = off + t * 4;
      w[t] = ((msg[b] << 24) | (msg[b + 1] << 16) | (msg[b + 2] << 8) | msg[b + 3]) >>> 0;
    }
    for (let t = 16; t < 64; t += 1) {
      const s0 = (authRotr(w[t - 15], 7) ^ authRotr(w[t - 15], 18) ^ (w[t - 15] >>> 3)) >>> 0;
      const s1 = (authRotr(w[t - 2], 17) ^ authRotr(w[t - 2], 19) ^ (w[t - 2] >>> 10)) >>> 0;
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }
    let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (let t = 0; t < 64; t += 1) {
      const S1 = (authRotr(e, 6) ^ authRotr(e, 11) ^ authRotr(e, 25)) >>> 0;
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const t1 = (h + S1 + ch + SHA256_K[t] + w[t]) >>> 0;
      const S0 = (authRotr(a, 2) ^ authRotr(a, 13) ^ authRotr(a, 22)) >>> 0;
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e;
      e = (d + t1) >>> 0;
      d = c; c = b; b = a;
      a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  return H;
}

function authHexOfBytes(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) out += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
  return out;
}
function authHexOfWords(words) {
  let out = '';
  for (let i = 0; i < words.length; i += 1) {
    const v = words[i] >>> 0;
    out += ('00000000' + v.toString(16)).slice(-8);
  }
  return out;
}

/* 순수 JS SHA-256 — 테스트·비HTTPS 환경에서도 같은 값을 냅니다. */
function sha256Hex(text) {
  return authHexOfWords(authSha256Words(authUtf8Bytes(text)));
}

function authHasSubtle() {
  try {
    return typeof crypto !== 'undefined' && crypto && crypto.subtle &&
      typeof crypto.subtle.digest === 'function' && typeof TextEncoder !== 'undefined';
  } catch (e) { return false; }
}

/* 브라우저에서는 crypto.subtle, 없으면 순수 JS. 둘 다 SHA-256 16진수를 돌려줍니다. */
function sha256HexAsync(text) {
  const raw = String(text == null ? '' : text);
  if (authHasSubtle()) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))
      .then(function (buf) { return authHexOfBytes(new Uint8Array(buf)); })
      .catch(function () { return sha256Hex(raw); });
  }
  return Promise.resolve(sha256Hex(raw));
}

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

/* ------------------------------ 역할 · 세션 ------------------------------ */
function authRoleForHash(hex) {
  const h = String(hex || '').toLowerCase();
  if (!h) return '';
  if (h === AUTH_ROLE_HASH.admin) return AUTH_ADMIN;
  if (h === AUTH_ROLE_HASH.staff) return AUTH_STAFF;
  return '';
}

/* 비밀번호만 보고 역할을 돌려줍니다. ('' = 비밀번호 불일치) */
function authRoleForPassword(password) {
  if (password == null || String(password) === '') return '';
  return authRoleForHash(sha256Hex(password));
}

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
  return authHexOfBytes(bytes);
}

const Auth = {
  session: null,
  loaded: false,

  /* 저장된 로그인 상태를 읽습니다. 형식이 깨졌으면 로그아웃 상태로 봅니다. */
  load: function () {
    this.loaded = true;
    this.session = null;
    let raw = null;
    try { raw = localStorage.getItem(AUTH_SESSION_KEY); } catch (e) { raw = null; }
    if (!raw) return null;
    let parsed = null;
    try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
    if (!parsed || typeof parsed !== 'object') return null;
    const role = String(parsed.role || '');
    const token = String(parsed.token || '');
    if (!AUTH_ROLE_LABEL[role]) return null;
    if (!/^[0-9a-z]{16,64}$/.test(token)) return null;
    this.session = { role: role, token: token, at: Number(parsed.at) || 0 };
    return this.session;
  },

  isLoggedIn: function () {
    if (!this.loaded) this.load();
    return !!(this.session && AUTH_ROLE_LABEL[this.session.role]);
  },
  role: function () { return this.isLoggedIn() ? this.session.role : ''; },
  isAdmin: function () { return this.role() === AUTH_ADMIN; },
  label: function () { return AUTH_ROLE_LABEL[this.role()] || ''; },
  token: function () { return this.isLoggedIn() ? this.session.token : ''; },

  /* 역할로 세션을 시작합니다. (비밀번호 확인을 마친 뒤에만 부릅니다) */
  start: function (role) {
    if (!AUTH_ROLE_LABEL[role]) return '';
    this.session = { role: role, token: authNewToken(), at: Date.now() };
    this.loaded = true;
    try { localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(this.session)); } catch (e) { /* 저장 못 해도 이번 화면은 씁니다. */ }
    return role;
  },

  /* 비밀번호 → 역할. 성공하면 세션을 저장하고 역할을, 실패하면 '' 를 돌려줍니다. */
  login: function (password) {
    const role = authRoleForPassword(password);
    if (!role) return '';
    return this.start(role);
  },

  /* 화면에서 쓰는 경로 — crypto.subtle 로 계산해 보고, 안 되면 순수 JS 로 비교합니다. */
  loginAsync: function (password) {
    const self = this;
    if (password == null || String(password) === '') return Promise.resolve('');
    return sha256HexAsync(password).then(function (hex) {
      const role = authRoleForHash(hex);
      if (!role) return '';
      return self.start(role);
    }).catch(function () {
      return self.login(password);
    });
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
/* 관리자만 할 수 있는 일 — 비관리자면 안내만 하고 false 를 돌려줍니다. */
function adminOnly(what) {
  if (isAdmin()) return true;
  const label = what ? what + '은(는) ' : '이 작업은 ';
  if (typeof toast === 'function') toast(label + '관리자만 할 수 있습니다.', 'error');
  return false;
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

function showAuthGate() {
  if (typeof document === 'undefined' || !document.body) return;
  const gate = authGateEl();
  document.body.classList.add('auth-locked');
  document.body.classList.remove('role-admin', 'role-staff');
  if (!gate) return;
  gate.hidden = false;
  authSetError('');
  const input = document.getElementById('auth-password');
  if (input) {
    input.value = '';
    setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (e) { try { input.focus(); } catch (e2) {} } }, 60);
  }
}

function hideAuthGate() {
  const gate = authGateEl();
  if (gate) gate.hidden = true;
  if (typeof document !== 'undefined' && document.body) document.body.classList.remove('auth-locked');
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
  const footerNote = document.getElementById('session-note');
  if (footerNote) {
    footerNote.textContent = admin
      ? '관리자로 로그인했습니다. 등록·수정·삭제를 모두 할 수 있습니다.'
      : '비관리자로 로그인했습니다. 등록·수정은 할 수 있고, 삭제는 관리자만 합니다.';
  }
}

/* 로그인 폼 연결 (한 번만) */
let authGateBound = false;
function bindAuthGate() {
  if (authGateBound || typeof document === 'undefined' || !document.getElementById) return;
  const form = document.getElementById('auth-form');
  if (!form) return;
  authGateBound = true;
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    const input = document.getElementById('auth-password');
    const button = document.getElementById('auth-submit');
    const password = input ? input.value : '';
    if (!password) {
      authSetError('비밀번호를 입력해 주세요.');
      if (input) input.focus();
      return;
    }
    if (button) { button.disabled = true; button.textContent = '확인 중…'; }
    Auth.loginAsync(password).then(function (role) {
      if (button) { button.disabled = false; button.textContent = '로그인'; }
      if (!role) {
        authSetError('비밀번호가 맞지 않습니다. 다시 확인해 주세요.');
        if (input) { input.value = ''; input.focus(); }
        return;
      }
      authSetError('');
      hideAuthGate();
      applyAuthChrome();
      if (typeof startApp === 'function') startApp();
    }).catch(function () {
      if (button) { button.disabled = false; button.textContent = '로그인'; }
      authSetError('로그인 중 문제가 생겼습니다. 잠시 뒤 다시 시도해 주세요.');
    });
  });
}

/* 로그아웃 — 저장한 세션을 지우고 로그인 화면으로 돌아갑니다.
   (상단·사이드바의 로그아웃 버튼은 app.js 의 ACTIONS['auth-logout'] 이 부릅니다) */
function authLogout(ask) {
  if (ask && typeof confirmDo === 'function' && !confirmDo('로그아웃할까요?\n다시 들어오려면 비밀번호가 필요합니다.')) return false;
  Auth.logout();
  try { if (typeof closeModal === 'function') closeModal(); } catch (e) { /* 무시 */ }
  const view = document.getElementById('view');
  if (view) view.innerHTML = '';
  showAuthGate();
  return true;
}
