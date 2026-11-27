'use strict';
/* ==========================================================================
   백업·설정 · JSON 백업/복원, CSV, 매장 이름, 알림 설정, 초기화
   ========================================================================== */

VIEWS.data = { render: renderData };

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

  return '' +
    '<section class="page-head"><div><h2>백업·설정</h2><p class="page-sub">자료는 이 브라우저에만 저장됩니다. 주기적으로 JSON 백업을 받아 두세요.</p></div></section>' +

    '<div class="data-grid">' +

      '<section class="card data-card">' +
        '<div class="card-head"><h3>📦 저장 현황</h3><div class="right"><span class="badge ok">자동 저장</span></div></div>' +
        '<div class="data-body">' +
          '<div class="count-grid">' + counts.map(function (c) {
            return '<div class="count-box"><span>' + c.label + '</span><strong>' + c.n + '</strong></div>';
          }).join('') + '</div>' +
          '<div class="divider"></div>' +
          '<p class="muted-text">마지막 저장: <b>' + lastSaved + '</b> · 저장 용량 약 ' + dataSizeText() + '</p>' +
          '<p class="muted-text" style="margin-top:4px">브라우저 기록이나 앱 데이터를 지우면 저장된 자료도 함께 사라집니다. 중요한 자료는 JSON으로 백업해 두세요.</p>' +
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
          '<p class="muted-text">• 같은 주소라도 <b>기기·브라우저마다 자료가 따로</b> 저장됩니다. 폰과 PC를 함께 쓰려면 JSON 백업으로 옮겨 주세요.</p>' +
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
