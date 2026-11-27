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
const SHEET_CFG_DEFAULT = { url: '', secret: '', auto: true, lastAt: '', lastStatus: '', lastError: '' };

let sheetCfgCache = null;
let sheetTimer = null;
let sheetPending = false;
let sheetSkipAuto = false;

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
}

function refreshSheetUi() {
  try { updateSheetIndicator(); } catch (e) { console.warn(e); }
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
  if (sheetTimer) clearTimeout(sheetTimer);
  sheetTimer = setTimeout(function () {
    sheetTimer = null;
    autoSheetBackup();
  }, 1500);
}

function autoSheetBackup() {
  const cfg = sheetSettings();
  if (!cfg.url || !cfg.auto) return;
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
  const payload = { action: 'backup', secret: cfg.secret || '', savedAt: savedAt, storeName: DB.storeName, data: DB };
  sheetPending = true;
  refreshSheetUi();

  function succeed(res) {
    const stamp = (res && res.savedAt) ? String(res.savedAt) : savedAt;
    saveSheetSettings({ lastAt: stamp, lastStatus: 'ok', lastError: '' });
    if (opts.toast !== false) toast('구글 시트에 백업했습니다.', 'ok');
  }

  return sheetPost(url, payload).then(function (res) {
    if (!res || res.ok !== true) {
      throw new Error((res && res.error) ? String(res.error) : '시트가 백업을 거절했습니다.');
    }
    succeed(res);
  }).catch(function (firstErr) {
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

  return '' +
    '<section class="page-head"><div><h2>백업·설정</h2><p class="page-sub">자료는 이 브라우저에 저장됩니다. 구글 시트 자동 백업을 켜면 시트에도 함께 보관됩니다.</p></div></section>' +

    '<div class="data-grid">' +

      '<section class="card data-card">' +
        '<div class="card-head"><h3>📦 저장 현황</h3><div class="right"><span class="badge ok">자동 저장</span></div></div>' +
        '<div class="data-body">' +
          '<div class="count-grid">' + counts.map(function (c) {
            return '<div class="count-box"><span>' + c.label + '</span><strong>' + c.n + '</strong></div>';
          }).join('') + '</div>' +
          '<div class="divider"></div>' +
          '<p class="muted-text">마지막 저장: <b>' + lastSaved + '</b> · 저장 용량 약 ' + dataSizeText() + '</p>' +
          '<p class="muted-text" style="margin-top:4px">브라우저 기록이나 앱 데이터를 지우면 저장된 자료도 함께 사라집니다. 중요한 자료는 JSON 또는 구글 시트로 백업해 두세요.</p>' +
        '</div>' +
      '</section>' +

      '<section class="card data-card">' +
        '<div class="card-head"><h3>🏪 매장 설정</h3></div>' +
        '<div class="data-body">' +
          '<form data-form="store-save">' +
            '<label class="field"><span>매장 이름</span><input name="storeName" value="' + esc(DB.storeName) + '" maxlength="30" placeholder="예) 관보 통신 마포점"></label>' +
            '<div class="row"><button type="submit" class="btn primary small">저장</button><span class="muted-text">앱 상단과 사이드바에 표시됩니다.</span></div>' +
          '</form>' +
          '<div class="divider"></div>' +
          '<div class="settings-row"><div class="sr-body"><strong>예시 데이터</strong><span>' + (DB.demoMode ? '지금은 예시 데이터로 둘러보는 중입니다.' : '내 매장 데이터로 사용 중입니다.') + '</span></div>' +
            (DB.demoMode
              ? '<button class="btn danger small" data-action="start-my-store">예시 데이터 비우기</button>'
              : (DB.customers.length === 0 ? '<button class="btn small" data-action="seed-demo">예시 데이터 넣기</button>' : '<span class="badge ok">사용 중</span>')) +
          '</div>' +
        '</div>' +
      '</section>' +

      '<section class="card data-card sheet-card">' +
        '<div class="card-head"><h3>☁️ 구글 시트 자동 백업</h3><div class="right" id="sheet-card-badge">' + sheetBadgeHtml() + '</div></div>' +
        '<div class="data-body">' +
          '<form data-form="sheet-save">' +
            '<label class="field"><span>Apps Script 웹앱 URL</span>' +
              '<input name="sheetUrl" value="' + esc(cfgSheet.url) + '" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off" spellcheck="false">' +
              '<span class="hint">배포 후 나오는 ‘웹 앱’ 주소(…/exec)를 넣어 주세요. 테스트용 …/dev 주소는 외부에서 열리지 않습니다.</span></label>' +
            '<label class="field"><span>보안 키 (선택)</span>' +
              '<input name="sheetSecret" value="' + esc(cfgSheet.secret) + '" placeholder="Code.gs의 BACKUP_SECRET 과 같은 값" autocomplete="off" spellcheck="false">' +
              '<span class="hint">비워 두면 URL을 아는 사람은 누구나 시트를 열 수 있습니다. 고객 개인정보가 있으니 꼭 넣어 주세요.</span></label>' +
            '<div class="settings-row">' +
              '<div class="sr-body"><strong>데이터 변경 시 자동 백업</strong><span>저장할 때마다 1.5초 뒤 시트로 보냅니다. (예시 데이터만 있을 때는 보내지 않습니다)</span></div>' +
              '<label class="switch"><input type="checkbox" name="sheetAuto" data-change="sheet-auto"' + (cfgSheet.auto ? ' checked' : '') + '><i></i></label>' +
            '</div>' +
            '<div class="data-actions" style="margin-top:14px">' +
              '<button type="submit" class="btn primary small">설정 저장</button>' +
              '<button type="button" class="btn small" data-action="sheet-test">연결 테스트</button>' +
              '<button type="button" class="btn small" data-action="sheet-backup-now">지금 시트로 백업</button>' +
              '<button type="button" class="btn small" data-action="sheet-restore">시트에서 불러오기(복원)</button>' +
            '</div>' +
          '</form>' +
          '<div class="divider"></div>' +
          '<p class="muted-text" id="sheet-status">' + sheetStatusHtml() + '</p>' +
          '<p class="muted-text sheet-note">• 고객·개통·변경대납·악세사리·제휴중고폰·상담이력·방문예약·달력일정 8개 탭이 최신 내용으로 다시 쓰이고, 원본JSON 탭에 전체 자료가 저장됩니다.</p>' +
          '<p class="muted-text sheet-note">• 폰과 PC에서 같은 시트를 쓰면 [시트에서 불러오기]로 자료를 맞출 수 있습니다.</p>' +
          '<details class="sheet-help"><summary>시트 준비 방법 보기</summary>' +
            '<ol>' +
              '<li>구글 스프레드시트에서 <b>확장 프로그램 → Apps Script</b>를 엽니다.</li>' +
              '<li>기본 코드를 지우고 <b>Code.gs</b> 내용을 붙여넣고 저장합니다. (보안 키를 쓰려면 BACKUP_SECRET 에 같은 값 입력)</li>' +
              '<li><b>배포 → 새 배포 → 웹 앱</b> · 실행: 나 · 액세스 권한: <b>모든 사용자</b>로 배포합니다.</li>' +
              '<li>나오는 <b>웹 앱 URL</b>을 위 칸에 붙여넣고 저장합니다.</li>' +
            '</ol>' +
          '</details>' +
        '</div>' +
      '</section>' +

      '<section class="card data-card">' +
        '<div class="card-head"><h3>💾 백업 · 복원</h3></div>' +
        '<div class="data-body">' +
          '<div class="data-actions">' +
            '<button class="btn primary" data-action="backup-json">JSON 백업 내보내기</button>' +
            '<button class="btn" data-action="restore-json">JSON 불러오기</button>' +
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
          '<p class="muted-text">• 홈 화면에 추가하면 앱처럼 열 수 있습니다. (브라우저 메뉴 → ‘홈 화면에 추가’)</p>' +
          '<p class="muted-text">• 같은 주소라도 <b>기기·브라우저마다 자료가 따로</b> 저장됩니다. 폰과 PC를 함께 쓰려면 JSON 백업이나 구글 시트 복원으로 옮겨 주세요.</p>' +
          '<p class="muted-text">• 여러 사람이 같은 자료를 함께 보려면 인터넷 저장소(Firebase 등) 연결이 필요합니다. 지금 버전은 내 기기 전용입니다.</p>' +
        '</div>' +
      '</section>' +

      '<section class="card data-card danger-zone">' +
        '<div class="card-head"><h3>⚠️ 위험 구역</h3></div>' +
        '<div class="data-body">' +
          '<div class="settings-row">' +
            '<div class="sr-body"><strong>전체 데이터 초기화</strong><span>고객·업무·상담 등 모든 자료를 삭제하고 빈 매장으로 시작합니다.</span></div>' +
            '<button class="btn danger small" data-action="reset-all">초기화</button>' +
          '</div>' +
          '<p class="muted-text" style="margin-top:8px">삭제 전에 꼭 JSON 백업을 받아 두세요. 초기화한 자료는 되돌릴 수 없습니다.</p>' +
        '</div>' +
      '</section>' +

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
  if (!confirmDo('모든 자료를 삭제하고 빈 매장으로 시작할까요?\n삭제한 자료는 되돌릴 수 없습니다.')) return;
  if (!confirmDo('마지막 확인입니다. 정말 전체 데이터를 초기화할까요?\n(권장: 먼저 JSON 백업을 받아 두세요)')) return;
  DB = blankDB();
  persist(true);
  renderRoute(); updateBrand();
  toast('모든 데이터를 초기화했습니다.', 'ok');
};

FORMS['store-save'] = function (form) {
  const fd = new FormData(form);
  const name = String(fd.get('storeName') || '').trim();
  if (!name) { toast('매장 이름을 입력해 주세요.', 'error'); return; }
  DB.storeName = name;
  persist(true);
  updateBrand();
  if (typeof updateChrome === 'function') updateChrome(App.route);
  toast('매장 이름을 저장했습니다.', 'ok');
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
  sheetJsonp(url, { action: 'ping', secret: cfg.secret || '' }, 20000).then(function (info) {
    if (!info || info.ok !== true) throw new Error((info && info.error) ? String(info.error) : '연결하지 못했습니다.');
    const patch = { lastStatus: 'ok', lastError: '' };
    if (info.lastBackupAt) patch.lastAt = String(info.lastBackupAt);
    saveSheetSettings(patch);
    refreshSheetUi();
    toast('연결 성공 · ' + (info.sheetTitle || '시트') +
      (info.lastBackupAt ? ' · 마지막 백업 ' + sheetWhen(info.lastBackupAt) : ' · 아직 백업 없음'), 'ok');
  }).catch(function (err) {
    const msg = err && err.message ? err.message : String(err || '');
    saveSheetSettings({ lastStatus: 'error', lastError: msg });
    refreshSheetUi();
    toast('연결 실패: ' + msg, 'error');
  });
};

ACTIONS['sheet-restore'] = function () {
  const cfg = sheetSettings();
  const url = normalizeSheetUrl(cfg.url);
  if (!url) { toast('먼저 Apps Script 웹앱 URL을 저장해 주세요.', 'error'); return; }
  toast('시트 백업을 확인하는 중…');
  sheetJsonp(url, { action: 'restore', secret: cfg.secret || '' }, 30000).then(function (res) {
    if (!res) throw new Error('응답이 비어 있습니다.');
    if (res.ok !== true) throw new Error(res.error ? String(res.error) : '복원할 백업을 찾지 못했습니다.');
    const data = res.data;
    if (!data || !Array.isArray(data.customers)) throw new Error('백업 데이터 형식이 올바르지 않습니다.');
    const when = res.savedAt ? sheetWhen(res.savedAt) : '알 수 없음';
    if (!confirmDo('시트 백업을 이 기기로 불러올까요?\n\n· 백업 시각: ' + when + '\n· 고객 ' + data.customers.length + '명\n\n지금 이 기기에 저장된 자료는 모두 교체됩니다.')) return;

    const next = migrate(data);
    next.customers.forEach(function (c) { if (!c.id) c.id = uid('c'); });
    ['activations', 'changes', 'accessories', 'cards', 'reservations', 'consultations', 'events'].forEach(function (k) {
      next[k].forEach(function (x) { if (!x.id) x.id = uid(k.slice(0, 1)); });
    });
    sheetSkipAuto = true;
    DB = next;
    persist(true);
    if (res.savedAt) saveSheetSettings({ lastAt: String(res.savedAt), lastStatus: 'ok', lastError: '' });
    renderRoute(); updateBrand(); refreshSheetUi();
    toast('시트 백업을 불러왔습니다. 고객 ' + DB.customers.length + '명', 'ok');
  }).catch(function (err) {
    toast('시트 복원 실패: ' + (err && err.message ? err.message : err), 'error');
  });
};

FORMS['sheet-save'] = function (form) {
  const fd = new FormData(form);
  const url = normalizeSheetUrl(fd.get('sheetUrl'));
  const secret = String(fd.get('sheetSecret') || '').trim();
  const auto = fd.get('sheetAuto') === 'on';

  if (url && /\/dev(\/|\?|$)/.test(url)) {
    toast('배포용 URL(…/exec)을 넣어 주세요. 테스트 URL(…/dev)은 외부에서 열리지 않습니다.', 'error');
    return;
  }
  if (url && !/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_\-]+\/exec$/.test(url)) {
    if (!confirmDo('Apps Script 웹앱 주소 형식이 아닌 것 같습니다.\n(https://script.google.com/macros/s/…/exec)\n이대로 저장할까요?')) return;
  }

  saveSheetSettings({ url: url, secret: secret, auto: auto });
  refreshSheetUi();
  if (url && !secret) {
    toast('저장했습니다. 보안 키가 비어 있어 URL을 아는 사람은 누구나 시트를 열 수 있습니다.', 'error');
  } else {
    toast('구글 시트 설정을 저장했습니다.', 'ok');
  }
  if (url && auto && !demoOnlyData()) scheduleSheetBackup();
};

CHANGES['sheet-auto'] = function (el) {
  saveSheetSettings({ auto: !!el.checked });
  refreshSheetUi();
  if (!el.checked) {
    toast('자동 백업을 껐습니다. [지금 시트로 백업]은 계속 쓸 수 있습니다.', 'ok');
  } else {
    toast('자동 백업을 켰습니다.', 'ok');
    if (sheetSettings().url) scheduleSheetBackup();
  }
};

/* JSON 파일 읽기 (app.js의 파일 입력 change 이벤트에서 호출) */
function handleImportFile(file) {
  if (!file) return;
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
