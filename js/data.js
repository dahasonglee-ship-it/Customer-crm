'use strict';
/* ==========================================================================
   백업·설정 · JSON 백업/복원, CSV, 매장 이름, 알림 설정, 초기화
   ========================================================================== */

VIEWS.data = { render: renderData };

/* ==========================================================================
   구글 시트 자동 백업 (Apps Script 웹앱 연동)
   · 설정은 DB와 분리해 localStorage에만 보관합니다(보안 키가 시트로 넘어가지 않도록).
   ========================================================================== */
const SHEET_CFG_KEY = 'gwanbo-crm-sheet-backup-v1';
const SHEET_CFG_DEFAULT = {
  url: '', secret: '', auto: true,
  shared: false, savedBy: '',
  lastAt: '', lastStatus: '', lastError: '',
  lastSyncAt: '', lastSyncVersion: 0, lastSyncBy: '',
  pendingLocal: false, conflictAt: '', conflictBy: ''
};

let sheetCfgCache = null;
let sheetTimer = null;
let sheetPending = false;
let sheetSkipAuto = false;
const sharedSync = { busy: false, error: '' };

function sheetSettings() {
  if (sheetCfgCache) return sheetCfgCache;
  let raw = null;
  try { raw = localStorage.getItem(SHEET_CFG_KEY); } catch (e) { raw = null; }
  let parsed = null;
  try { parsed = raw ? JSON.parse(raw) : null; } catch (e) { parsed = null; }
  const cfg = Object.assign({}, SHEET_CFG_DEFAULT, parsed && typeof parsed === 'object' ? parsed : {});
  cfg.url = String(cfg.url || '');
  cfg.secret = String(cfg.secret || '');
  cfg.auto = cfg.auto !== false;
  cfg.shared = cfg.shared === true;
  cfg.savedBy = String(cfg.savedBy || '');
  cfg.lastSyncVersion = Number(cfg.lastSyncVersion || 0) || 0;
  cfg.pendingLocal = cfg.pendingLocal === true;
  sheetCfgCache = cfg;
  return cfg;
}

function saveSheetSettings(patch) {
  const cfg = Object.assign(sheetSettings(), patch || {});
  sheetCfgCache = cfg;
  try { localStorage.setItem(SHEET_CFG_KEY, JSON.stringify(cfg)); } catch (e) { console.warn('시트 백업 설정을 저장하지 못했습니다.', e); }
  return cfg;
}

function normalizeSheetUrl(v) {
  let s = String(v == null ? '' : v).trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  return s;
}

function sharedActive() {
  const cfg = sheetSettings();
  return cfg.shared === true && !!normalizeSheetUrl(cfg.url);
}

function sheetWhen(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso);
  const t = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  if (isoOf(d) === todayISO()) return '오늘 ' + t;
  if (d.getFullYear() === new Date().getFullYear()) return (d.getMonth() + 1) + '.' + d.getDate() + '. ' + t;
  return d.getFullYear() + '.' + (d.getMonth() + 1) + '.' + d.getDate() + '. ' + t;
}

function sheetBadgeHtml() {
  const cfg = sheetSettings();
  if (sheetPending) return '<span class="badge info">전송 중</span>';
  if (!cfg.url) return '<span class="badge muted">미연결</span>';
  if (cfg.lastStatus === 'error') return '<span class="badge danger">오류</span>';
  if (cfg.lastAt) return '<span class="badge ok">연결됨</span>';
  return '<span class="badge info">연결됨</span>';
}

function sheetStatusHtml() {
  const cfg = sheetSettings();
  if (sheetPending) return '<span class="badge info">전송 중</span> 시트로 백업을 보내고 있습니다.';
  if (!cfg.url) return '<span class="badge muted">미연결</span> Apps Script 웹앱 URL을 넣고 저장하면 자동 백업이 시작됩니다.';
  if (cfg.lastStatus === 'error') {
    return '<span class="badge danger">오류</span> 마지막 백업에 실패했습니다. ' + esc(cfg.lastError || '') +
      '<br>URL·보안 키·웹 앱 액세스 권한(모든 사용자)을 확인한 뒤 [연결 테스트]를 눌러 보세요.';
  }
  if (cfg.lastAt) {
    return '<span class="badge ok">연결됨</span> 마지막 시트 백업 <b>' + esc(sheetWhen(cfg.lastAt)) + '</b> · ' + (cfg.auto ? '자동 백업 켜짐' : '자동 백업 꺼짐');
  }
  return '<span class="badge info">연결됨</span> 아직 시트에 백업한 기록이 없습니다. [지금 시트로 백업]을 눌러 보세요.';
}

/* 상단바·설정 화면의 상태 표시를 갱신합니다(화면 전체를 다시 그리지 않음). */
function updateSheetIndicator() {
  if (typeof document === 'undefined') return;
  const cfg = sheetSettings();
  const el = document.getElementById('sheet-indicator');
  if (el) {
    if (!cfg.url) {
      el.hidden = true;
    } else if (cfg.shared) {
      el.hidden = false;
      if (sheetPending || sharedSync.busy) {
        el.textContent = '공용 동기화 중…';
        el.className = 'sheet-indicator shared';
        el.title = '시트의 공용 자료와 맞추는 중입니다.';
      } else if (cfg.lastStatus === 'error') {
        el.textContent = '공용 연결 오류';
        el.className = 'sheet-indicator danger';
        el.title = cfg.lastError || '시트 연결을 확인해 주세요.';
      } else if (cfg.lastSyncAt) {
        const d = new Date(cfg.lastSyncAt);
        const t = isNaN(d.getTime()) ? '' : ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
        el.textContent = '공용' + t;
        el.className = 'sheet-indicator shared ok';
        el.title = '공용 자료 · 마지막 동기화 ' + sheetWhen(cfg.lastSyncAt) + (cfg.lastSyncBy ? ' · 마지막 저장 ' + cfg.lastSyncBy : '');
      } else {
        el.textContent = '공용 모드';
        el.className = 'sheet-indicator shared';
        el.title = '공용 자료 모드가 켜져 있습니다. 아직 시트에서 불러오지 않았습니다.';
      }
    } else {
      el.hidden = false;
      if (sheetPending) {
        el.textContent = '시트 백업 중…';
        el.className = 'sheet-indicator';
        el.title = '구글 시트로 백업을 보내는 중입니다.';
      } else if (cfg.lastStatus === 'error') {
        el.textContent = '시트 백업 오류';
        el.className = 'sheet-indicator danger';
        el.title = cfg.lastError || '마지막 시트 백업에 실패했습니다.';
      } else if (cfg.lastAt) {
        const d = new Date(cfg.lastAt);
        el.textContent = isNaN(d.getTime())
          ? '구글 시트 백업됨'
          : '구글 시트 백업됨 ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
        el.className = 'sheet-indicator ok';
        el.title = '마지막 시트 백업 ' + sheetWhen(cfg.lastAt);
      } else {
        el.textContent = '구글 시트 연결됨';
        el.className = 'sheet-indicator';
        el.title = '아직 시트에 백업한 기록이 없습니다.';
      }
    }
  }
  const badge = document.getElementById('sheet-card-badge');
  if (badge) badge.innerHTML = sheetBadgeHtml();
  const status = document.getElementById('sheet-status');
  if (status) status.innerHTML = sheetStatusHtml();
  updateSharedUi();
}

/* 공용 모드 전용 표시(상단 새로고침 버튼, 카드 안 상태줄) */
function updateSharedUi() {
  if (typeof document === 'undefined') return;
  const active = sharedActive();
  const btn = document.getElementById('shared-refresh');
  if (btn) {
    btn.hidden = !active;
    btn.disabled = sharedSync.busy;
  }
  const box = document.getElementById('shared-status');
  if (box) box.innerHTML = sharedStatusHtml();
  document.body.classList.toggle('shared-mode', active);
}

function refreshSheetUi() {
  try { updateSheetIndicator(); } catch (e) { console.warn(e); }
  try { updateSharedUi(); } catch (e) { console.warn(e); }
}

/* 예시 데이터만 들어 있는 초기 상태인지 (이때는 자동 백업을 보내지 않음) */
function demoOnlyData() {
  if (!DB || !DB.demoMode) return false;
  const keys = ['customers', 'activations', 'changes', 'accessories', 'cards', 'reservations', 'consultations', 'events'];
  for (let i = 0; i < keys.length; i += 1) {
    const list = DB[keys[i]] || [];
    for (let j = 0; j < list.length; j += 1) {
      if (list[j] && list[j].demo !== true) return false;
    }
  }
  return true;
}

/* 저장(persist) 후 1.5초 디바운스로 시트에 백업 */
function scheduleSheetBackup() {
  if (sheetSkipAuto) { sheetSkipAuto = false; return; }
  const cfg = sheetSettings();
  if (cfg.shared && cfg.url && !cfg.pendingLocal) saveSheetSettings({ pendingLocal: true });
  if (sheetTimer) clearTimeout(sheetTimer);
  sheetTimer = setTimeout(function () {
    sheetTimer = null;
    autoSheetBackup();
  }, 1500);
}

function autoSheetBackup() {
  const cfg = sheetSettings();
  if (!cfg.url) return;
  if (!cfg.auto && !cfg.shared) return;
  if (demoOnlyData()) return;
  sendSheetBackup({ toast: false });
}

/* JSONP: Apps Script 응답을 script 태그로 받아 CORS 없이 읽습니다. */
function sheetJsonp(url, params, timeoutMs) {
  return new Promise(function (resolve, reject) {
    if (!url) { reject(new Error('웹앱 URL이 없습니다.')); return; }
    const name = '__sheetCb' + Date.now() + '_' + Math.floor(Math.random() * 100000);
    const script = document.createElement('script');
    let done = false;
    const timer = setTimeout(function () {
      finish(new Error('응답 시간이 초과되었습니다. 배포 상태와 액세스 권한을 확인해 주세요.'));
    }, timeoutMs || 20000);

    function finish(err, data) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { delete window[name]; } catch (e) { window[name] = undefined; }
      if (script.parentNode) script.parentNode.removeChild(script);
      if (err) reject(err); else resolve(data);
    }

    window[name] = function (data) { finish(null, data); };
    script.onerror = function () {
      finish(new Error('웹앱에 연결하지 못했습니다. URL과 배포 액세스 권한(모든 사용자)을 확인해 주세요.'));
    };

    const qs = [];
    Object.keys(params || {}).forEach(function (k) {
      const v = params[k];
      if (v === undefined || v === null) return;
      qs.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(v)));
    });
    qs.push('callback=' + encodeURIComponent(name));
    script.src = url + (url.indexOf('?') === -1 ? '?' : '&') + qs.join('&');
    document.body.appendChild(script);
  });
}

/* POST는 text/plain 으로 보내 CORS preflight 를 피합니다. */
function sheetFetch(url, opts, timeoutMs) {
  opts = opts || {};
  if (typeof AbortController === 'undefined') return fetch(url, opts);
  const ctrl = new AbortController();
  const timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, timeoutMs || 60000);
  opts.signal = ctrl.signal;
  return fetch(url, opts).then(function (res) {
    clearTimeout(timer);
    return res;
  }, function (err) {
    clearTimeout(timer);
    throw err;
  });
}

function sheetPost(url, payload) {
  return sheetFetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    redirect: 'follow',
    cache: 'no-store'
  }, 60000).then(function (res) {
    return res.text().then(function (text) {
      let data = null;
      try { data = JSON.parse(text); } catch (e) { data = null; }
      if (!data || typeof data !== 'object') {
        throw new Error('시트 응답을 읽지 못했습니다. 웹 앱 액세스 권한을 ‘모든 사용자’로 다시 배포해 주세요.');
      }
      return data;
    });
  });
}

function sendSheetBackup(opts) {
  opts = opts || {};
  const cfg = sheetSettings();
  const url = normalizeSheetUrl(cfg.url);
  if (!url) {
    if (opts.manual) toast('먼저 Apps Script 웹앱 URL을 저장해 주세요.', 'error');
    return Promise.resolve(null);
  }
  if (sheetPending) {
    if (opts.manual) toast('이미 시트로 백업을 보내는 중입니다.', 'error');
    return Promise.resolve(null);
  }

  const savedAt = new Date().toISOString();
  const payload = {
    action: 'backup', secret: cfg.secret || '', savedAt: savedAt,
    storeName: DB.storeName, data: DB, savedBy: cfg.savedBy || ''
  };
  // 이전에 마지막으로 받아 둔 시트 버전을 함께 보내면, 그 사이 다른 직원이 저장했는지 알 수 있습니다.
  if (cfg.lastSyncVersion) payload.baseVersion = cfg.lastSyncVersion;
  sheetPending = true;
  refreshSheetUi();

  function succeed(res) {
    const stamp = (res && res.savedAt) ? String(res.savedAt) : savedAt;
    const patch = {
      lastAt: stamp, lastStatus: 'ok', lastError: '',
      lastSyncAt: new Date().toISOString(), pendingLocal: false
    };
    if (res && res.version != null && !isNaN(Number(res.version))) patch.lastSyncVersion = Number(res.version);
    if (cfg.savedBy) patch.lastSyncBy = cfg.savedBy;
    if (res && res.conflict) {
      patch.conflictAt = stamp;
      patch.conflictBy = res.previousSavedBy || '';
    } else {
      patch.conflictAt = '';
      patch.conflictBy = '';
    }
    saveSheetSettings(patch);
    if (res && res.conflict) {
      toast('저장했습니다. 그 사이 ' + (res.previousSavedBy || '다른 직원') + '님이 먼저 저장해서, 최신 내용은 [새로고침]으로 확인해 주세요.', 'error');
    } else if (opts.toast !== false) {
      toast('구글 시트에 백업했습니다.', 'ok');
    }
  }

  return sheetPost(url, payload).then(function (res) {
    if (!res || res.ok !== true) {
      // 서버가 분명하게 거절한 경우(보안 키 오류 등)는 다시 보내지 않고 바로 알립니다.
      const err = new Error((res && res.error) ? String(res.error) : '시트가 백업을 거절했습니다.');
      err.definitive = true;
      throw err;
    }
    succeed(res);
  }).catch(function (firstErr) {
    if (firstErr && firstErr.definitive) throw firstErr;
    // 응답을 읽지 못했을 때(CORS 등)에도 시트에는 저장됐을 수 있습니다.
    // no-cors 로 한 번 더 보낸 뒤 ping 으로 실제 저장 여부를 확인합니다.
    return sheetFetch(url, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    }, 20000).then(function () {
      return sheetJsonp(url, { action: 'ping', secret: cfg.secret || '' }, 15000);
    }).then(function (info) {
      if (info && info.ok === true && String(info.lastBackupAt || '') === savedAt) {
        succeed({ savedAt: savedAt });
        return;
      }
      throw firstErr;
    }).catch(function () {
      throw firstErr;
    });
  }).then(function () {
    sheetPending = false;
    refreshSheetUi();
    return true;
  }, function (err) {
    sheetPending = false;
    const msg = err && err.message ? err.message : String(err || '알 수 없는 오류');
    saveSheetSettings({ lastStatus: 'error', lastError: msg });
    refreshSheetUi();
    if (opts.toast !== false) toast('시트 백업 실패: ' + msg, 'error');
    return false;
  });
}

/* ==========================================================================
   공용 자료 모드 (여러 직원이 같은 구글 시트를 함께 봄)
   · 앱을 열면 시트의 최신 자료를 받아 옵니다.
   · 고친 내용은 기존 자동 백업 경로로 시트에 저장됩니다.
   · 동시에 고치면 마지막에 저장한 사람의 내용이 남습니다(마지막 저장이 이김).
   ========================================================================== */
function sharedCalloutHtml() {
  const cfg = sheetSettings();
  if (normalizeSheetUrl(cfg.url)) return '';
  return '' +
    '<div class="setup-callout" id="shared-setup-callout">' +
      '<strong>👋 직원분께 받은 주소를 넣어 주세요</strong>' +
      '<p>이 앱은 직원 모두가 <b>같은 구글 시트</b>를 함께 봅니다. 아래 두 칸만 채우면 됩니다.</p>' +
      '<ol>' +
        '<li><b>Apps Script 웹앱 URL</b> — 관보님(매장 관리자)이 보낸 <code>https://script.google.com/macros/s/…/exec</code> 주소</li>' +
        '<li><b>보안 키</b> — 관보님이 알려준 비밀번호 (고객 전화번호를 지키는 열쇠입니다)</li>' +
        '<li>두 칸을 넣고 <b>[설정 저장]</b> → <b>공용 자료</b> 스위치 켜기 → <b>[연결 테스트]</b></li>' +
      '</ol>' +
      '<span class="setup-hint">주소를 모르면 관보님께 “웹앱 URL하고 보안 키 다시 보내주세요”라고 말씀하세요.</span>' +
    '</div>';
}

function sharedStatusHtml() {
  const cfg = sheetSettings();
  if (!cfg.shared) {
    return '<span class="badge muted">공용 모드 꺼짐</span> 지금은 이 기기에만 저장됩니다. 직원과 같은 자료를 보려면 위의 <b>공용 자료</b> 스위치를 켜 주세요.';
  }
  if (!normalizeSheetUrl(cfg.url)) {
    return '<span class="badge warn">URL 없음</span> 공용 모드를 쓰려면 Apps Script 웹앱 URL을 넣고 [설정 저장]을 눌러 주세요.';
  }
  if (sheetPending || sharedSync.busy) {
    return '<span class="badge info">동기화 중</span> 시트의 공용 자료와 맞추는 중입니다…';
  }
  const bits = [];
  if (cfg.lastStatus === 'error') {
    bits.push('<span class="badge danger">오류</span> ' + esc(cfg.lastError || '시트에 연결하지 못했습니다.'));
  } else {
    bits.push('<span class="badge ok">공용 모드 켜짐</span>');
    bits.push(cfg.lastSyncAt ? '마지막 동기화 <b>' + esc(sheetWhen(cfg.lastSyncAt)) + '</b>' : '아직 시트에서 불러오지 않았습니다');
    if (cfg.lastSyncBy) bits.push('마지막 저장 <b>' + esc(cfg.lastSyncBy) + '</b>');
    else if (cfg.lastAt) bits.push('마지막 저장 ' + esc(sheetWhen(cfg.lastAt)));
    if (cfg.pendingLocal) bits.push('<span class="badge warn">이 기기 변경 전송 대기</span>');
  }
  let html = bits.join(' · ');
  if (!cfg.secret) {
    html += '<div class="inline-warning">⚠️ <b>보안 키가 비어 있습니다.</b> 고객 전화번호가 시트에 저장되므로, 보안 키를 넣고 Code.gs의 BACKUP_SECRET 과 같게 맞춰 주세요. 지금은 URL을 아는 사람은 누구나 시트를 열 수 있습니다.</div>';
  }
  if (cfg.conflictAt) {
    html += '<div class="inline-warning">🔔 그 사이 ' + esc(cfg.conflictBy || '다른 직원') + '님이 먼저 저장했습니다 (' + esc(sheetWhen(cfg.conflictAt)) + '). <b>[새로고침]</b>을 눌러 최신 내용을 확인해 주세요.</div>';
  }
  return html;
}

/* 시트에서 최신 자료를 받아옵니다. */
function pullShared(opts) {
  opts = opts || {};
  const cfg = sheetSettings();
  const url = normalizeSheetUrl(cfg.url);
  if (!url) {
    if (opts.manual) toast('먼저 Apps Script 웹앱 URL을 저장해 주세요.', 'error');
    return Promise.resolve(false);
  }
  if (sharedSync.busy) {
    if (opts.manual) toast('이미 시트에서 불러오는 중입니다.', 'error');
    return Promise.resolve(false);
  }
  if (opts.manual && cfg.pendingLocal && !opts.force &&
      !confirmDo('이 기기에서 아직 시트로 보내지 않은 변경이 있습니다.\n시트의 최신 자료를 불러오면 그 변경은 사라집니다.\n계속할까요?')) {
    return Promise.resolve(false);
  }

  sharedSync.busy = true;
  sharedSync.error = '';
  refreshSheetUi();

  return sheetJsonp(url, { action: 'restore', secret: cfg.secret || '' }, 25000).then(function (res) {
    sharedSync.busy = false;
    if (!res || res.ok !== true) {
      throw new Error((res && res.error) ? String(res.error) : '시트에서 자료를 불러오지 못했습니다.');
    }
    const data = res.data;
    if (!data || !Array.isArray(data.customers)) throw new Error('시트 자료 형식이 올바르지 않습니다. (고객 목록 없음)');

    const sheetVersion = Number(res.version || 0) || 0;
    const knownVersion = Number(cfg.lastSyncVersion || 0) || 0;
    const localUserCount = (DB && Array.isArray(DB.customers)) ? DB.customers.filter(function (c) { return c.demo !== true; }).length : 0;
    const localOnlyDemo = typeof demoOnlyData === 'function' ? demoOnlyData() : false;

    let apply = opts.force === true;
    if (!apply) {
      if (cfg.pendingLocal && localUserCount > 0) apply = false;      // 내 미전송 변경 우선
      else if (localOnlyDemo || localUserCount === 0) apply = true;   // 처음 쓰는 직원
      else if (!knownVersion) apply = true;                           // 이 기기에서 동기화한 적 없음 → 시트 기준
      else if (sheetVersion > knownVersion) apply = true;             // 다른 직원이 저장함
    }

    const patch = {
      lastSyncAt: new Date().toISOString(),
      lastSyncVersion: sheetVersion || knownVersion,
      lastSyncBy: String(res.savedBy || ''),
      lastStatus: 'ok',
      lastError: ''
    };
    if (res.savedAt) patch.lastAt = String(res.savedAt);

    if (apply) {
      patch.pendingLocal = false;
      patch.conflictAt = '';
      patch.conflictBy = '';
      saveSheetSettings(patch);
      applySharedData(res, opts);
    } else {
      saveSheetSettings(patch);
      refreshSheetUi();
      if (opts.manual) {
        toast('시트 자료가 이 기기보다 오래되어 이 기기 자료를 그대로 뒀습니다. [지금 시트로 백업]을 누르면 이 기기 자료가 시트로 올라갑니다.', 'ok');
      }
      if (cfg.pendingLocal && localUserCount > 0) scheduleSheetBackup();
    }
    return apply;
  }).catch(function (err) {
    sharedSync.busy = false;
    const msg = err && err.message ? err.message : String(err || '알 수 없는 오류');
    sharedSync.error = msg;
    if (/백업이 없습니다/.test(msg)) {
      // 아직 시트에 저장된 자료가 없는 첫 상태 — 오류가 아닙니다.
      saveSheetSettings({ lastStatus: 'ok', lastError: '' });
      refreshSheetUi();
      if (opts.manual) toast('시트에 아직 자료가 없습니다. 이 화면의 자료를 [지금 시트로 백업]으로 보내면 직원들이 함께 보게 됩니다.', 'ok');
      else if (typeof demoOnlyData === 'function' && !demoOnlyData()) scheduleSheetBackup();
      return false;
    }
    saveSheetSettings({ lastStatus: 'error', lastError: msg });
    refreshSheetUi();
    if (opts.manual) toast('시트에서 불러오기 실패: ' + msg, 'error');
    else toast('공용 자료를 불러오지 못했습니다. 이 기기 자료로 계속 씁니다.', 'error');
    return false;
  });
}

/* 받아온 시트 자료를 이 기기에 반영합니다. (되돌려 저장하지 않도록 skipAuto 사용) */
function applySharedData(res, opts) {
  const next = migrate(res.data);
  next.customers.forEach(function (c) { if (!c.id) c.id = uid('c'); });
  ['activations', 'changes', 'accessories', 'cards', 'reservations', 'consultations', 'events'].forEach(function (k) {
    next[k].forEach(function (x) { if (!x.id) x.id = uid(k.slice(0, 1)); });
  });
  sheetSkipAuto = true;
  DB = next;
  persist(true);
  saveSheetSettings({ lastSyncAt: new Date().toISOString(), pendingLocal: false });
  renderRoute();
  updateBrand();
  refreshSheetUi();
  if (!opts || opts.silent !== true) {
    toast('공용 자료를 불러왔습니다 · 고객 ' + DB.customers.length + '명' + (res.savedBy ? ' (마지막 저장 ' + res.savedBy + ')' : ''), 'ok');
  }
}

/* 공용 모드를 켜는 첫 순간: 이 기기와 시트에 자료가 둘 다 있으면 어느 쪽을 기준으로 할지 물어봅니다. */
function startSharedMode() {
  const cfg = sheetSettings();
  const url = normalizeSheetUrl(cfg.url);
  if (!url) return Promise.resolve(false);
  const localCount = (DB && Array.isArray(DB.customers))
    ? DB.customers.filter(function (c) { return c.demo !== true; }).length : 0;

  // 직원이 처음 설정할 때(예시 데이터만 있음) → 시트 자료를 그대로 받습니다.
  if (localCount === 0) {
    saveSheetSettings({ shared: true, auto: true });
    refreshSheetUi();
    return pullShared({});
  }

  toast('시트 상태를 확인하는 중…');
  return sheetJsonp(url, { action: 'meta', secret: cfg.secret || '' }, 20000).then(function (info) {
    if (!info || info.ok !== true) {
      throw new Error((info && info.error) ? String(info.error) : '시트 상태를 확인하지 못했습니다.');
    }
    const sheetCount = Number(info.customerCount || 0);
    if (!sheetCount) {
      // 시트에 아직 자료가 없으면 이 기기 자료를 올립니다.
      saveSheetSettings({ shared: true, auto: true });
      refreshSheetUi();
      sendSheetBackup({ manual: true });
      return true;
    }
    // 둘 다 자료가 있음 → 사용자가 고르게 합니다. (공용 모드는 선택 전까지 꾸둡니다)
    saveSheetSettings({ shared: false });
    refreshSheetUi();
    if (typeof renderRoute === 'function') renderRoute();
    openSharedMergeModal(info, localCount, sheetCount);
    return false;
  }).catch(function (err) {
    // 시트 상태를 알 수 없을 때: 이 기기 자료를 잃지 않도록 로컬 자료를 올립니다.
    const msg = err && err.message ? err.message : String(err || '');
    if (/보안 키/.test(msg)) {
      saveSheetSettings({ shared: false });
      refreshSheetUi();
      toast('공유 자료를 켜지 못했습니다: ' + msg, 'error');
      return false;
    }
    saveSheetSettings({ shared: true, auto: true });
    refreshSheetUi();
    toast('시트 상태를 확인하지 못해 이 기기 자료를 먼저 시트로 보냅니다.', 'ok');
    sendSheetBackup({ manual: true });
    return true;
  });
}

function openSharedMergeModal(info, localCount, sheetCount) {
  const sheetAt = info.savedAt || info.lastBackupAt;
  const html = '' +
    '<div class="modal-head"><div style="flex:1"><h3>공용 자료를 시작합니다</h3>' +
      '<p>이 기기와 구글 시트에 모두 자료가 있습니다. 어느 자료를 기준으로 할까요?</p></div>' +
      '<button type="button" class="modal-close" data-close aria-label="닫기">✕</button></div>' +
    '<div class="modal-body"><div class="stack" style="gap:10px">' +
      (isAdmin() ? '<div class="merge-option"><strong>이 기기 화면의 자료</strong>' +
        '<span>고객 ' + localCount + '명 · 지금 이 앱에 입력된 자료</span>' +
        '<button class="btn primary small" data-action="shared-push-first">이 기기 자료를 시트로 올리기</button>' +
        '<span class="muted-text">관보님이 처음 준비할 때 · 직원들은 이 자료를 보게 되며, 시트에 있던 기존 내용은 이 자료로 바뀝니다.</span></div>' : '') +
      '<div class="merge-option"><strong>구글 시트의 자료</strong>' +
        '<span>고객 ' + sheetCount + '명' + (info.savedBy ? ' · 마지막 저장 ' + esc(info.savedBy) : '') + (sheetAt ? ' (' + esc(sheetWhen(String(sheetAt))) + ')' : '') + '</span>' +
        '<button class="btn small" data-action="shared-pull-first">시트 자료 불러오기</button>' +
        '<span class="muted-text">직원·새 기기에서 설정할 때 · 이 기기 화면의 자료는 시트 자료로 바뀍니다.</span></div>' +
    '</div>' +
    '<p class="muted-text" style="margin-top:12px">잘 모르겠으면 <b>시트 자료 불러오기</b>를 누르세요. 직원들이 함께 보는 자료가 그대로 열립니다.</p></div>' +
    '<div class="modal-foot"><span class="muted-text left">공용 모드는 아직 꺼져 있습니다.</span>' +
      '<button type="button" class="btn ghost" data-close>나중에</button></div>';
  openModal(html, { focus: false });
}

ACTIONS['shared-pull-first'] = function () {
  closeModal();
  saveSheetSettings({ shared: true, auto: true });
  refreshSheetUi();
  toast('시트의 공용 자료를 이 기기로 불러옵니다.', 'ok');
  pullShared({ manual: true, force: true });
};

ACTIONS['shared-push-first'] = function () {
  if (!adminOnly('이 기기 자료로 시트 덮어쓰기')) return;
  closeModal();
  saveSheetSettings({ shared: true, auto: true });
  refreshSheetUi();
  if (typeof renderRoute === 'function') renderRoute();
  sendSheetBackup({ manual: true });
};

/* 앱을 열 때 공용 모드이면 최신 자료를 먼저 맞춥니다. */
function sharedBootSync() {
  const cfg = sheetSettings();
  if (!cfg.shared) return Promise.resolve(false);
  if (!normalizeSheetUrl(cfg.url)) { refreshSheetUi(); return Promise.resolve(false); }
  return pullShared({ boot: true });
}

function dataSizeText() {
  try {
    const bytes = new Blob([JSON.stringify(DB)]).size;
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1024 / 1024).toFixed(2) + ' MB';
  } catch (e) { return '—'; }
}

function renderData() {
  const counts = [
    { label: '고객', n: DB.customers.length },
    { label: '개통', n: DB.activations.length },
    { label: '변경·대납', n: DB.changes.length },
    { label: '악세사리', n: DB.accessories.length },
    { label: '제휴·중고폰', n: DB.cards.length },
    { label: '상담', n: DB.consultations.length },
    { label: '예약', n: DB.reservations.length },
    { label: '일정', n: DB.events.length }
  ];

  const lastSaved = App.lastSaved
    ? fmtDate(isoOf(App.lastSaved)) + ' ' + pad2(App.lastSaved.getHours()) + ':' + pad2(App.lastSaved.getMinutes())
    : (DB.updatedAt ? fmtDate(DB.updatedAt.slice(0, 10)) : '—');

  const times = alertTimes();
  const cfgSheet = sheetSettings();
  const installed = (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    (typeof navigator !== 'undefined' && navigator.standalone === true);

  return '' +
    '<section class="page-head"><div><h2>백업·설정</h2><p class="page-sub">자료는 이 브라우저에 저장되고, 공용 모드를 켜면 직원 모두가 같은 구글 시트를 함께 봅니다.</p></div></section>' +

    sharedCalloutHtml() +

    '<div class="data-grid">' +

      '<section class="card data-card">' +
        '<div class="card-head"><h3>📦 저장 현황</h3><div class="right"><span class="badge ok">자동 저장</span></div></div>' +
        '<div class="data-body">' +
          '<div class="count-grid">' + counts.map(function (c) {
            return '<div class="count-box"><span>' + c.label + '</span><strong>' + c.n + '</strong></div>';
          }).join('') + '</div>' +
          '<div class="divider"></div>' +
          '<p class="muted-text">마지막 저장: <b>' + lastSaved + '</b> · 저장 용량 약 ' + dataSizeText() + '</p>' +
          '<p class="muted-text" style="margin-top:4px">브라우저 기록이나 앱 데이터를 지우면 이 기기의 자료는 사라집니다. 공용 모드에서는 시트에서 다시 받아 오고, JSON 백업도 함께 써 두세요.</p>' +
        '</div>' +
      '</section>' +

      '<section class="card data-card">' +
        '<div class="card-head"><h3>🏪 매장 설정</h3></div>' +
        '<div class="data-body">' +
          '<form data-form="store-save">' +
            '<label class="field"><span>매장 이름</span><input name="storeName" value="' + esc(DB.storeName) + '" maxlength="30" placeholder="예) 관보 통신 마포점"></label>' +
            '<label class="field"><span>정산 세율 (%)</span><input name="taxRate" value="' + esc(taxRatePct()) + '" inputmode="decimal" placeholder="13.3">' +
              '<span class="hint">개통 마진의 세금을 계산할 때 쓰는 비율입니다. 기본 13.3% (부가세 10% + 소득세 3.3%). 바꾸면 새로 계산하는 개통 건부터 적용되고, 이미 저장된 개통 건의 금액은 그대로 둡니다.</span></label>' +
            '<div class="row"><button type="submit" class="btn primary small">저장</button><span class="muted-text">앱 상단과 사이드바에 표시됩니다.</span></div>' +
          '</form>' +
          '<div class="divider"></div>' +
          '<div class="settings-row"><div class="sr-body"><strong>예시 데이터</strong><span>' + (DB.demoMode ? '지금은 예시 데이터로 둘러보는 중입니다.' : '내 매장 데이터로 사용 중입니다.') + '</span></div>' +
            (DB.demoMode
              ? (isAdmin()
                ? '<button class="btn danger small" data-action="start-my-store">예시 데이터 비우기</button>'
                : '<span class="badge muted">관리자만 비울 수 있습니다</span>')
              : (DB.customers.length === 0 ? '<button class="btn small" data-action="seed-demo">예시 데이터 넣기</button>' : '<span class="badge ok">사용 중</span>')) +
          '</div>' +
        '</div>' +
      '</section>' +

      '<section class="card data-card sheet-card" id="sheet-card">' +
        '<div class="card-head"><h3>☁️ 공용 자료 · 구글 시트</h3><div class="right" id="sheet-card-badge">' + sheetBadgeHtml() + '</div></div>' +
        '<div class="data-body">' +
          '<p class="muted-text">직원 모두가 <b>같은 자료</b>를 보려면 <b>공용 자료</b>를 켜세요. 자료는 관보님의 구글 시트에 저장되고, 직원은 같은 URL·보안 키로 접속합니다.</p>' +
          '<form data-form="sheet-save">' +
            '<label class="field"><span>Apps Script 웹앱 URL</span>' +
              '<input name="sheetUrl" value="' + esc(cfgSheet.url) + '" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off" spellcheck="false">' +
              '<span class="hint">배포 후 나오는 ‘웹 앱’ 주소(…/exec)를 넣어 주세요. 테스트용 …/dev 주소는 외부에서 열리지 않습니다.</span></label>' +
            '<label class="field"><span>보안 키 (꼭 넣어 주세요)</span>' +
              '<input name="sheetSecret" value="' + esc(cfgSheet.secret) + '" placeholder="Code.gs의 BACKUP_SECRET 과 같은 값" autocomplete="off" spellcheck="false">' +
              '<span class="hint">비워 두면 URL을 아는 사람은 누구나 시트를 열 수 있습니다. 고객 전화번호가 있으니 꼭 넣어 주세요.</span></label>' +
            '<label class="field"><span>내 이름 (저장자 표시)</span>' +
              '<input name="sheetSavedBy" value="' + esc(cfgSheet.savedBy) + '" maxlength="20" placeholder="예) 관보, 김대리" autocomplete="off">' +
              '<span class="hint">직원끼리 누가 마지막에 저장했는지 알 수 있게 이름을 넣어 두세요.</span></label>' +
            '<div class="settings-row">' +
              '<div class="sr-body"><strong>공용 자료 (여러 직원이 같은 자료)</strong><span>켜면 앱을 열 때 시트의 최신 자료를 불러오고, 고친 내용은 1.5초 뒤 시트에 저장합니다.</span></div>' +
              '<label class="switch"><input type="checkbox" name="sheetShared" data-change="sheet-shared"' + (cfgSheet.shared ? ' checked' : '') + '><i></i></label>' +
            '</div>' +
            '<div class="settings-row">' +
              '<div class="sr-body"><strong>데이터 변경 시 자동 백업</strong><span>저장할 때마다 1.5초 뒤 시트로 보냅니다. (예시 데이터만 있을 때는 보내지 않습니다)</span></div>' +
              '<label class="switch"><input type="checkbox" name="sheetAuto" data-change="sheet-auto"' + (cfgSheet.auto ? ' checked' : '') + '><i></i></label>' +
            '</div>' +
            '<div class="data-actions" style="margin-top:14px">' +
              '<button type="submit" class="btn primary small">설정 저장</button>' +
              '<button type="button" class="btn small shared-only" data-action="sheet-refresh">새로고침 · 시트에서 최신 불러오기</button>' +
              '<button type="button" class="btn small" data-action="sheet-test">연결 테스트</button>' +
              '<button type="button" class="btn small" data-action="sheet-backup-now">지금 시트로 백업</button>' +
              (isAdmin() ? '<button type="button" class="btn small" data-action="sheet-restore">시트에서 불러오기(복원)</button>' : '') +
            '</div>' +
          '</form>' +
          '<div class="divider"></div>' +
          '<p class="muted-text shared-status" id="shared-status">' + sharedStatusHtml() + '</p>' +
          (cfgSheet.shared ? '' : '<p class="muted-text" id="sheet-status">' + sheetStatusHtml() + '</p>') +
          '<p class="muted-text sheet-note">• 고객·개통·변경대납·악세사리·제휴중고폰·상담이력·방문예약·달력일정·정책·정책단가·모델마스터 11개 탭이 최신 내용으로 다시 쓰이고, 원본JSON·공용정보 탭에 전체 자료와 저장 기록이 남습니다.</p>' +
          '<p class="muted-text sheet-note">• <b>동시에 고치면 마지막에 저장한 사람의 내용이 남습니다.</b> 다른 직원이 고친 내용은 [새로고침]으로 확인하세요.</p>' +
          '<details class="sheet-help"><summary>시트 준비 방법 보기 (관보님·관리자용)</summary>' +
            '<ol>' +
              '<li>구글 스프레드시트에서 <b>확장 프로그램 → Apps Script</b>를 엽니다.</li>' +
              '<li>기본 코드를 지우고 <b>Code.gs</b> 내용을 붙여넣고 저장합니다. (보안 키를 쓰려면 BACKUP_SECRET 에 같은 값 입력)</li>' +
              '<li><b>배포 → 새 배포 → 웹 앱</b> · 실행: 나 · 액세스 권한: <b>모든 사용자</b>로 배포합니다.</li>' +
              '<li>나오는 <b>웹 앱 URL</b>과 보안 키를 직원분들께 문자로 보냅니다.</li>' +
            '</ol>' +
          '</details>' +
        '</div>' +
      '</section>' +

      '<section class="card data-card install-card">' +
        '<div class="card-head"><h3>📲 홈 화면에 추가 (앱처럼 사용)</h3><div class="right"><span class="badge ' + (installed ? 'ok' : 'info') + '">' + (installed ? '설치됨' : 'PWA') + '</span></div></div>' +
        '<div class="data-body">' +
          '<p class="muted-text">브라우저 주소창 없이 앱처럼 열립니다. 아이콘만 눌러 바로 매장 화면이 뜨고, 인터넷이 잠깐 끊겨도 화면은 열립니다.</p>' +
          '<div class="install-steps">' +
            '<div><strong>📱 안드로이드 (Chrome)</strong><ol>' +
              '<li>Chrome에서 이 사이트 주소를 엽니다.</li>' +
              '<li>오른쪽 위 <b>⋮ (더보기)</b> → <b>홈 화면에 추가</b> (또는 <b>앱 설치</b>)를 누릅니다.</li>' +
              '<li>확인 창에서 <b>설치</b>를 누릅니다.</li>' +
              '<li>홈 화면의 <b>매장관리</b> 아이콘을 눌러 엽니다.</li>' +
            '</ol></div>' +
            '<div><strong>🍎 아이폰 (Safari)</strong><ol>' +
              '<li>Safari에서 이 사이트 주소를 엽니다.</li>' +
              '<li>아래쪽 <b>공유</b> 버튼(⬆) → <b>홈 화면에 추가</b> → <b>추가</b>.</li>' +
            '</ol></div>' +
          '</div>' +
          '<p class="muted-text">' + (installed
            ? '✅ 지금은 앱처럼 설치된 화면으로 열고 있습니다.'
            : '지금은 브라우저 탭으로 열려 있습니다. 위 순서로 홈 화면에 추가해 보세요.') + '</p>' +
        '</div>' +
      '</section>' +

      '<section class="card data-card">' +
        '<div class="card-head"><h3>💾 백업 · 복원</h3></div>' +
        '<div class="data-body">' +
          '<div class="data-actions">' +
            '<button class="btn primary" data-action="backup-json">JSON 백업 내보내기</button>' +
            (isAdmin() ? '<button class="btn" data-action="restore-json">JSON 불러오기</button>' : '') +
            '<button class="btn" data-action="backup-csv">고객 목록 CSV</button>' +
          '</div>' +
          '<div class="divider"></div>' +
          '<p class="muted-text">• JSON은 모든 자료(고객·개통·대납·악세사리·상담·예약·일정)를 담습니다. 기기를 바꾸거나 다른 브라우저로 옮길 때 사용하세요.</p>' +
          '<p class="muted-text">• CSV는 엑셀에서 열 수 있도록 UTF-8 BOM으로 저장됩니다. 고객 목록만 포함됩니다.</p>' +
        '</div>' +
      '</section>' +

      '<section class="card data-card">' +
        '<div class="card-head"><h3>🔔 오늘 알림</h3><div class="right"><span class="badge ' + (DB.alertSettings.enabled ? 'ok' : 'muted') + '">' + (DB.alertSettings.enabled ? '켜짐' : '꺼짐') + '</span></div></div>' +
        '<div class="data-body">' +
          '<form data-form="alert-save">' +
            '<div class="settings-row">' +
              '<div class="sr-body"><strong>시간대별 알림 사용</strong><span>앱을 열어 두면 정해진 시간에 오늘의 업무를 팝업으로 알려드립니다.</span></div>' +
              '<label class="switch"><input type="checkbox" name="enabled"' + (DB.alertSettings.enabled ? ' checked' : '') + '><i></i></label>' +
            '</div>' +
            '<div class="time-chips">' + ALERT_TIMES.map(function (t) {
              const on = times.indexOf(t) !== -1;
              return '<label class="time-chip' + (on ? ' on' : '') + '"><input type="checkbox" name="time" value="' + t + '"' + (on ? ' checked' : '') + '>' + t + '</label>';
            }).join('') + '</div>' +
            '<div class="row" style="margin-top:12px"><button type="submit" class="btn primary small">알림 설정 저장</button>' +
              '<span class="muted-text">알림 내용: 10시 일정·예약 / 14시 대납·변경 / 17시 악세사리 / 19시 50분 마감 점검</span></div>' +
          '</form>' +
        '</div>' +
      '</section>' +

      '<section class="card data-card">' +
        '<div class="card-head"><h3>💡 사용 팁</h3></div>' +
        '<div class="data-body">' +
          '<p class="muted-text">• <b>고객관리 → 빠른 고객 조회</b>에 이름이나 번호 뒷자리를 입력하면 성향·최근 단말기·진행 중 업무가 한 번에 보입니다.</p>' +
          '<p class="muted-text">• <b>공용 자료</b>를 켜면 직원 모두 같은 자료를 보고, 폰·PC·매장 태블릿에서도 같은 내용이 뜹니다.</p>' +
          '<p class="muted-text">• 직원이 고친 내용은 1.5초 뒤 시트로 자동 저장됩니다. 다른 직원이 먼저 저장했으면 마지막에 저장한 사람의 내용이 남습니다.</p>' +
          '<p class="muted-text">• 다른 직원이 방금 고친 내용을 받으려면 상단의 <b>🔄 공용 새로고침</b> 또는 [새로고침 · 시트에서 최신 불러오기]를 누르세요.</p>' +
          '<p class="muted-text">• 공용 모드를 꺼 두면 예전처럼 <b>이 기기 브라우저에만</b> 저장됩니다.</p>' +
        '</div>' +
      '</section>' +

      (isAdmin() ? '<section class="card data-card danger-zone">' +
        '<div class="card-head"><h3>⚠️ 위험 구역</h3></div>' +
        '<div class="data-body">' +
          '<div class="settings-row">' +
            '<div class="sr-body"><strong>전체 데이터 초기화</strong><span>고객·업무·상담 등 모든 자료를 삭제하고 빈 매장으로 시작합니다. (정책·단가표와 세율은 유지)</span></div>' +
            '<button class="btn danger small" data-action="reset-all">초기화</button>' +
          '</div>' +
          '<p class="muted-text" style="margin-top:8px">삭제 전에 꼭 JSON 백업을 받아 두세요. 초기화한 자료는 되돌릴 수 없습니다.</p>' +
        '</div>' +
      '</section>' : '') +
    '</div>';
}

/* ------------------------------- 액션/폼 ------------------------------- */
ACTIONS['backup-json'] = function () {
  exportJSON();
  toast('JSON 백업 파일을 내려받았습니다.', 'ok');
};
ACTIONS['backup-csv'] = function () {
  if (!DB.customers.length) { toast('내보낼 고객이 없습니다.', 'error'); return; }
  exportCustomersCSV();
  toast('고객 목록 CSV를 내려받았습니다.', 'ok');
};
ACTIONS['restore-json'] = function () {
  if (!adminOnly('JSON 불러오기(덮어쓰기)')) return;
  const input = document.getElementById('json-import');
  if (!input) return;
  input.value = '';
  input.click();
};
ACTIONS['seed-demo'] = function () {
  if (DB.customers.length) { toast('이미 고객 자료가 있어 예시 데이터를 넣지 않습니다.', 'error'); return; }
  if (!confirmDo('예시 데이터를 다시 넣을까요?\n지금 화면을 둘러보는 용도로만 사용하세요.')) return;
  const demo = seedData();
  demo.storeName = DB.storeName || demo.storeName;
  DB = demo;
  persist(true);
  renderRoute(); updateBrand();
  toast('예시 데이터를 넣었습니다.', 'ok');
};
ACTIONS['start-my-store'] = function () {
  if (!adminOnly('예시 데이터 비우기')) return;
  if (!confirmDo('예시 데이터를 모두 지우고 내 매장을 시작할까요?\n직접 등록한 고객과 업무는 그대로 남습니다.')) return;
  ['customers', 'activations', 'changes', 'accessories', 'cards', 'reservations', 'consultations', 'events'].forEach(function (k) {
    DB[k] = DB[k].filter(function (x) { return x.demo !== true; });
  });
  const ids = {};
  DB.customers.forEach(function (c) { ids[c.id] = true; });
  ['activations', 'changes', 'accessories', 'cards', 'reservations', 'consultations', 'events'].forEach(function (k) {
    DB[k] = DB[k].filter(function (x) { return !x.customerId || ids[x.customerId]; });
  });
  DB.demoMode = false;
  if (DB.storeName === '예시 매장') DB.storeName = '내 매장';
  persist(true);
  renderRoute(); updateBrand();
  toast('예시 데이터를 비웠습니다. 내 매장을 시작해 보세요!', 'ok');
};
ACTIONS['reset-all'] = function () {
  if (!adminOnly('전체 데이터 초기화')) return;
  if (!confirmDo('모든 자료를 삭제하고 빈 매장으로 시작할까요?\n고객·개통·상담 자료가 지워지고, 정책·단가표와 세율 설정은 유지됩니다.\n삭제한 자료는 되돌릴 수 없습니다.')) return;
  if (!confirmDo('마지막 확인입니다. 정말 전체 데이터를 초기화할까요?\n(권장: 먼저 JSON 백업을 받아 두세요)')) return;
  const keep = {
    policies: DB.policies, unitPrices: DB.unitPrices, settings: DB.settings, policySeeded: DB.policySeeded,
    modelMaster: DB.modelMaster, unitSeedVersion: DB.unitSeedVersion
  };
  DB = blankDB();
  DB.policies = keep.policies || [];
  DB.unitPrices = keep.unitPrices || [];
  DB.modelMaster = keep.modelMaster || [];
  DB.unitSeedVersion = keep.unitSeedVersion || 0;
  DB.settings = keep.settings || { taxRate: TAX_RATE_DEFAULT };
  DB.policySeeded = keep.policySeeded === true;
  persist(true);
  renderRoute(); updateBrand();
  toast('모든 데이터를 초기화했습니다. (정책·단가표는 유지)', 'ok');
};

FORMS['store-save'] = function (form) {
  const fd = new FormData(form);
  const name = String(fd.get('storeName') || '').trim();
  if (!name) { toast('매장 이름을 입력해 주세요.', 'error'); return; }
  DB.storeName = name;
  const rawRate = String(fd.get('taxRate') == null ? '' : fd.get('taxRate')).replace('%', '').trim();
  if (rawRate) {
    const pct = Number(rawRate);
    if (!isFinite(pct) || pct <= 0 || pct >= 100) { toast('세율은 0보다 크고 100보다 작은 숫자로 넣어 주세요.', 'error'); return; }
    DB.settings = Object.assign({}, DB.settings, { taxRate: Math.round(pct * 10) / 1000 });
  }
  persist(true);
  updateBrand();
  if (typeof updateChrome === 'function') updateChrome(App.route);
  toast('매장 설정을 저장했습니다.', 'ok');
};

FORMS['alert-save'] = function (form) {
  const fd = new FormData(form);
  const times = fd.getAll('time').map(String);
  DB.alertSettings.enabled = fd.get('enabled') === 'on';
  DB.alertSettings.times = times.length ? times : ALERT_TIMES.slice();
  persist(true);
  renderRoute();
  toast('알림 설정을 저장했습니다.', 'ok');
};

/* --------------------------- 구글 시트 백업 액션 --------------------------- */
ACTIONS['sheet-backup-now'] = function () {
  sendSheetBackup({ manual: true });
};

ACTIONS['sheet-test'] = function () {
  const cfg = sheetSettings();
  const url = normalizeSheetUrl(cfg.url);
  if (!url) { toast('먼저 Apps Script 웹앱 URL을 저장해 주세요.', 'error'); return; }
  toast('시트 연결을 확인하는 중…');
  sheetJsonp(url, { action: 'meta', secret: cfg.secret || '' }, 20000).then(function (info) {
    if (!info || info.ok !== true) throw new Error((info && info.error) ? String(info.error) : '연결하지 못했습니다.');
    const patch = { lastStatus: 'ok', lastError: '' };
    const at = info.savedAt || info.lastBackupAt;
    if (at) patch.lastAt = String(at);
    if (info.version != null) patch.lastSyncVersion = Number(info.version) || 0;
    if (info.savedBy) patch.lastSyncBy = String(info.savedBy);
    saveSheetSettings(patch);
    refreshSheetUi();
    toast('연결 성공 · ' + (info.sheetTitle || '시트') +
      (at ? ' · 마지막 저장 ' + (info.savedBy ? info.savedBy + ' ' : '') + sheetWhen(String(at)) : ' · 아직 저장 전') +
      (info.customerCount != null ? ' · 고객 ' + info.customerCount + '명' : ''), 'ok');
  }).catch(function (err) {
    const msg = err && err.message ? err.message : String(err || '');
    saveSheetSettings({ lastStatus: 'error', lastError: msg });
    refreshSheetUi();
    toast('연결 실패: ' + msg, 'error');
  });
};

/* 공용 새로고침: 다른 직원이 저장한 최신 내용을 받아옵니다. */
ACTIONS['sheet-refresh'] = function () {
  if (!sheetSettings().url) { toast('먼저 Apps Script 웹앱 URL을 저장해 주세요.', 'error'); return; }
  if (!sharedActive()) {
    toast('공용 자료를 켜면 새로고침을 쓸 수 있습니다. [백업·설정]에서 공용 자료 스위치를 켜 주세요.', 'error');
    return;
  }
  toast('시트에서 최신 자료를 불러오는 중…');
  pullShared({ manual: true });
};

ACTIONS['sheet-restore'] = function () {
  if (!adminOnly('시트에서 불러오기(덮어쓰기)')) return;
  const cfg = sheetSettings();
  const url = normalizeSheetUrl(cfg.url);
  if (!url) { toast('먼저 Apps Script 웹앱 URL을 저장해 주세요.', 'error'); return; }
  if (!confirmDo('시트의 최신 자료를 이 기기로 불러올까요?\n\n지금 이 기기에 저장된 자료는 모두 시트 자료로 바뀝니다.\n(권장: 먼저 JSON으로 백업해 두세요)')) return;
  pullShared({ manual: true, force: true });
};

FORMS['sheet-save'] = function (form) {
  const fd = new FormData(form);
  const url = normalizeSheetUrl(fd.get('sheetUrl'));
  const secret = String(fd.get('sheetSecret') || '').trim();
  const savedBy = String(fd.get('sheetSavedBy') || '').trim().slice(0, 20);
  const auto = fd.get('sheetAuto') === 'on';
  const shared = fd.get('sheetShared') === 'on';

  if (url && /\/dev(\/|\?|$)/.test(url)) {
    toast('배포용 URL(…/exec)을 넣어 주세요. 테스트 URL(…/dev)은 외부에서 열리지 않습니다.', 'error');
    return;
  }
  if (url && !/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_\-]+\/exec$/.test(url)) {
    if (!confirmDo('Apps Script 웹앱 주소 형식이 아닌 것 같습니다.\n(https://script.google.com/macros/s/…/exec)\n이대로 저장할까요?')) return;
  }

  saveSheetSettings({ url: url, secret: secret, savedBy: savedBy, auto: shared ? true : auto, shared: shared });
  refreshSheetUi();
  if (typeof renderRoute === 'function') renderRoute();
  if (url && !secret) {
    toast('저장했습니다. 보안 키가 비어 있어 URL을 아는 사람은 누구나 시트를 열 수 있습니다.', 'error');
  } else {
    toast('구글 시트 설정을 저장했습니다.', 'ok');
  }
  if (url && shared) pullShared({});
  else if (url && auto && !demoOnlyData()) scheduleSheetBackup();
};

CHANGES['sheet-shared'] = function (el) {
  const form = el.closest ? el.closest('form[data-form="sheet-save"]') : null;
  const fd = form ? new FormData(form) : null;
  const cfg = sheetSettings();
  const url = fd ? normalizeSheetUrl(fd.get('sheetUrl')) : normalizeSheetUrl(cfg.url);
  const secret = fd ? String(fd.get('sheetSecret') || '').trim() : cfg.secret;
  const savedBy = fd ? String(fd.get('sheetSavedBy') || '').trim().slice(0, 20) : cfg.savedBy;

  if (el.checked) {
    if (!url) {
      el.checked = false;
      toast('먼저 Apps Script 웹앱 URL을 넣고 [설정 저장]을 눌러 주세요.', 'error');
      return;
    }
    if (/\/dev(\/|\?|$)/.test(url)) {
      el.checked = false;
      toast('배포용 URL(…/exec)을 넣어 주세요. 테스트 URL(…/dev)은 외부에서 열리지 않습니다.', 'error');
      return;
    }
    if (!confirmDo('공용 자료를 켤까요?\n\n· 앱을 열 때 시트의 최신 자료를 불러옵니다.\n· 고친 내용은 자동으로 시트에 저장됩니다.\n· 동시에 고치면 마지막에 저장한 사람의 내용이 남습니다.\n· 직원 모두 같은 URL과 보안 키를 넣어야 합니다.')) {
      el.checked = false;
      return;
    }
    saveSheetSettings({ url: url, secret: secret, savedBy: savedBy, auto: true });
    if (!secret) {
      toast('공용 자료를 준비합니다. 다만 보안 키가 비어 있습니다. 고객 전화번호를 보호하려면 보안 키를 꼭 넣어 주세요.', 'error');
    }
    startSharedMode();
  } else {
    saveSheetSettings({ url: url, secret: secret, savedBy: savedBy, shared: false });
    refreshSheetUi();
    if (typeof renderRoute === 'function') renderRoute();
    toast('공용 자료를 껐습니다. 이제 이 기기 브라우저에만 저장됩니다.', 'ok');
  }
};

CHANGES['sheet-auto'] = function (el) {
  const shared = sheetSettings().shared;
  saveSheetSettings({ auto: !!el.checked });
  refreshSheetUi();
  if (!el.checked) {
    if (shared) {
      el.checked = true;
      saveSheetSettings({ auto: true });
      toast('공용 자료를 쓰는 동안에는 자동 저장이 항상 켜집니다.', 'ok');
      return;
    }
    toast('자동 백업을 껐습니다. [지금 시트로 백업]은 계속 쓸 수 있습니다.', 'ok');
  } else {
    toast('자동 백업을 켰습니다.', 'ok');
    if (sheetSettings().url) scheduleSheetBackup();
  }
};

/* JSON 파일 읽기 (app.js의 파일 입력 change 이벤트에서 호출) */
function handleImportFile(file) {
  if (!file) return;
  if (!adminOnly('JSON 불러오기(덮어쓰기)')) return;
  const reader = new FileReader();
  reader.onload = function () {
    let parsed;
    try {
      parsed = JSON.parse(String(reader.result || ''));
    } catch (e) {
      toast('JSON 파일을 읽지 못했습니다. 백업 파일인지 확인해 주세요.', 'error');
      return;
    }
    if (!parsed || !Array.isArray(parsed.customers)) {
      toast('고객 목록이 없는 파일입니다. 이 앱의 JSON 백업 파일을 선택해 주세요.', 'error');
      return;
    }
    const snapshot = { customers: parsed.customers.length };
    if (!confirmDo('백업 파일을 불러올까요?\n지금 저장된 자료는 모두 교체됩니다. (고객 ' + snapshot.customers + '명)\n\n불러오기 전에 현재 자료를 JSON으로 백업해 두는 것을 권장합니다.')) return;

    const next = migrate(parsed);
    next.customers.forEach(function (c) { if (!c.id) c.id = uid('c'); });
    ['activations', 'changes', 'accessories', 'cards', 'reservations', 'consultations', 'events'].forEach(function (k) {
      next[k].forEach(function (x) { if (!x.id) x.id = uid(k.slice(0, 1)); });
    });
    DB = next;
    persist(true);
    renderRoute(); updateBrand();
    toast('백업을 불러왔습니다. 고객 ' + DB.customers.length + '명', 'ok');
  };
  reader.onerror = function () { toast('파일을 읽는 중 문제가 생겼습니다.', 'error'); };
  reader.readAsText(file, 'utf-8');
}
