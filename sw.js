/* ============================================================================
   Customer-crm 서비스 워커 (앱처럼 설치 · 오프라인에서도 화면이 열림)

   · 앱 화면 파일(HTML/CSS/JS/아이콘)만 캐시합니다.
   · Firebase SDK(www.gstatic.com)·구글 로그인(accounts.google.com 등) 은 절대 가로채지 않습니다.
   · 구글 시트(Apps Script) 통신도 절대 캐시하지 않습니다. (항상 최신 자료)
   · 새 버전이 배포되면 CACHE_VERSION 을 올리세요. install 에서 skipWaiting,
     activate 에서 옛 캐시 삭제 + clients.claim 으로 옛 화면이 계속 뜨는 일을 막습니다.
   ============================================================================ */
/* v23 — 12월 전체 정책·수수료 · 장기기변 확인 팝업 · 단가표 메뉴 */
const CACHE_VERSION = 'customer-crm-v23';
const CACHE_NAME = CACHE_VERSION;

const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './js/auth.js',
  './js/core.js',
  './js/points.js',
  './js/dec-policy.js',
  './js/dashboard.js',
  './js/skill.js',
  './js/customers.js',
  './js/calendar.js',
  './js/ops.js',
  './js/policies.js',
  './js/pricebook.js',
  './js/consult.js',
  './js/data.js',
  './js/app.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon-180.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) { return cache.addAll(APP_SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (k) { return k !== CACHE_NAME; })
          .map(function (k) { return caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('message', function (event) {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

function isAsset(url) {
  return /\.(png|jpe?g|gif|svg|ico|webp|woff2?)$/i.test(url.pathname);
}

/* Firebase SDK·구글 로그인처럼 앱 밖에서 오는 파일은 손대지 않습니다. */
function isExternalService(url) {
  return /(^|\.)gstatic\.com$|(^|\.)googleapis\.com$|(^|\.)google\.com$|(^|\.)firebaseapp\.com$|(^|\.)firebase\.com$/i
    .test(url.hostname);
}

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }

  // Firebase SDK·구글 로그인·다른 곳(구글 시트 등)으로 가는 요청은 손대지 않습니다.
  if (isExternalService(url)) return;
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/macros/') !== -1) return;
  if (/\/(sw\.js)$/.test(url.pathname)) return;

  // 화면(HTML)·스크립트·스타일은 네트워크 우선 → 새 버전이 바로 보입니다. 실패하면 캐시.
  if (req.mode === 'navigate' || !isAsset(url)) {
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .then(function (res) {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
          }
          return res;
        })
        .catch(function () {
          return caches.match(req).then(function (hit) {
            return hit || caches.match(new URL('./index.html', self.registration.scope).href) ||
              new Response('오프라인 상태입니다. 인터넷에 연결한 뒤 다시 열어 주세요.', {
                status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
              });
          });
        })
    );
    return;
  }

  // 아이콘 같은 정적 파일은 캐시 우선.
  event.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      });
    })
  );
});
