#!/usr/bin/env python3
"""Customer-crm 테스트 실행기 (QuickJS)

앱 코드(core.js · points.js · ops.js)를 그대로 불러 tests/test_crm.js 의
검사를 실행합니다. 실패가 하나라도 있으면 종료 코드 1.
"""
import json
import pathlib
import re
import sys

try:
    import quickjs
except ImportError:
    print("quickjs 모듈이 필요합니다:  pip install quickjs", file=sys.stderr)
    sys.exit(2)

ROOT = pathlib.Path(__file__).resolve().parent.parent
FILES = ["js/auth.js", "js/core.js", "js/points.js", "js/ops.js", "js/policies.js", "js/customers.js", "js/calendar.js", "js/consult.js", "js/dashboard.js", "js/skill.js", "js/data.js"]

PRELUDE = r"""
var window = { confirm: function () { return true; } };
var document = {
  getElementById: function () { return null; },
  querySelector: function () { return null; },
  querySelectorAll: function () { return []; },
  addEventListener: function () {},
  createElement: function () { return { style: {}, appendChild: function () {}, click: function () {}, remove: function () {} }; },
  body: { appendChild: function () {} }
};
var localStorage = {
  _d: {},
  getItem: function (k) { return Object.prototype.hasOwnProperty.call(this._d, k) ? this._d[k] : null; },
  setItem: function (k, v) { this._d[k] = String(v); },
  removeItem: function (k) { delete this._d[k]; }
};
var sessionStorage = localStorage;
var navigator = {};
var location = { hash: '', protocol: 'https:' };
var console = { log: function () {}, warn: function () {}, error: function () {} };
var alert = function () {};
var confirm = function () { return true; };
var setTimeout = function (fn) { if (typeof fn === 'function') fn(); return 0; };
var clearTimeout = function () {};
var Blob = function () {};
var URL = { createObjectURL: function () { return ''; }, revokeObjectURL: function () {} };
"""


def html_checks(root: pathlib.Path) -> list:
    """index.html 의 메뉴바 구조 — 개통고객 / 악세사리 분리 확인."""
    results = []
    html = (root / "index.html").read_text(encoding="utf-8")

    def check(label, cond, detail=""):
        results.append({"label": label, "ok": bool(cond), "error": "" if cond else detail})

    def nav_items(block):
        items = []
        for m in re.finditer(r"<a\b[^>]*data-nav=\"([^\"]+)\"[^>]*>(.*?)</a>", block, re.S):
            body = re.sub(r"<span class=\"nav-badge\"[^>]*>.*?</span>", " ", m.group(2), flags=re.S)
            text = re.sub(r"<[^>]+>", " ", body)
            text = re.sub(r"\s+", " ", text).strip()
            items.append((m.group(1), text))
        return items

    aside = re.search(r"<aside\b.*?</aside>", html, re.S)
    aside_block = aside.group(0) if aside else ""
    side = nav_items(aside_block)
    side_labels = [t for _, t in side]
    check("사이드바 메뉴에 개통고객·악세사리가 각각 있다",
          "개통고객" in side_labels and "악세사리" in side_labels,
          "사이드바 메뉴: " + str(side_labels))
    check("사이드바에서 개통고객은 #/ops, 악세사리는 #/accessories 로 간다",
          ("ops", "개통고객") in side and ("accessories", "악세사리") in side,
          "사이드바 메뉴: " + str(side))
    check("사이드바에 옛 메뉴 이름(개통·변경·악세사리)이 남아 있지 않다",
          "개통·변경·악세사리" not in aside_block and "개통변경" not in aside_block,
          "옛 메뉴 이름이 남아 있습니다")

    bottom = re.search(r"<nav class=\"bottom-nav\".*?</nav>", html, re.S)
    bottom_block = bottom.group(0) if bottom else ""
    bot = nav_items(bottom_block)
    bot_labels = [t for _, t in bot]
    check("모바일 하단 메뉴에도 개통고객·악세사리가 각각 있다",
          "개통고객" in bot_labels and "악세사리" in bot_labels,
          "하단 메뉴: " + str(bot_labels))
    check("모바일 하단 메뉴에서 개통고객은 #/ops, 악세사리는 #/accessories 로 간다",
          ("ops", "개통고객") in bot and ("accessories", "악세사리") in bot,
          "하단 메뉴: " + str(bot))

    # 실력지표 화면 파일 · PWA 캐시 · 시트 열
    check("index.html 이 js/skill.js 를 불러온다",
          'src="js/skill.js"' in html, "script 태그가 없습니다")
    check("index.html 이 js/auth.js 를 core.js 보다 먼저 불러온다",
          'src="js/auth.js"' in html and
          html.index('src="js/auth.js"') < html.index('src="js/core.js"'), "script 순서 확인")
    check("index.html 에 로그인 화면(구글 로그인 버튼)이 있다",
          'id="auth-gate"' in html and 'id="auth-google"' in html and
          'Google 계정으로 로그인' in html,
          "구글 로그인 게이트 마크업 확인")
    check("index.html 에서 비밀번호 입력란을 없앴다",
          'id="auth-password"' not in html and 'type="password"' not in html,
          "비밀번호 입력란이 남아 있습니다")
    check("index.html 이 Firebase SDK(compat) 를 auth.js 보다 먼저 불러온다",
          "gstatic.com/firebasejs/" in html and "firebase-auth-compat.js" in html and
          html.index("firebase-auth-compat.js") < html.index('src="js/auth.js"'),
          "Firebase SDK script 순서 확인")
    authjs = (root / "js" / "auth.js").read_text(encoding="utf-8")
    im = re.search(r"const ALLOWED_USERS = \{(.*?)\};", authjs, re.S)
    allowed = im.group(1) if im else ""
    check("auth.js 허용 목록이 dahasonglee@gmail.com 관리자 한 명이다",
          "'dahasonglee@gmail.com': 'admin'" in allowed and allowed.count(":") == 1,
          "ALLOWED_USERS 확인: " + allowed.strip()[:120])
    check("auth.js 가 Firebase 프로젝트 설정(daha-telnara-crm)을 쓴다",
          "projectId: 'daha-telnara-crm'" in authjs and
          "daha-telnara-crm.firebaseapp.com" in authjs, "FIREBASE_CONFIG 확인")
    check("auth.js 가 구글 팝업 로그인과 리디렉션 대체 경로를 쓴다",
          "signInWithPopup" in authjs and "signInWithRedirect" in authjs,
          "signInWithPopup / signInWithRedirect 확인")
    check("auth.js 가 허용되지 않은 계정을 즉시 signOut 한다",
          "접근 권한이 없는 구글 계정입니다. 관리자에게 문의하세요." in authjs and
          "signOut()" in authjs, "미허용 계정 차단 확인")
    check("상단·사이드바에 권한 배지와 로그아웃 버튼이 있다",
          'data-role-badge' in html and html.count('data-action="auth-logout"') >= 2,
          "배지·로그아웃 버튼 확인")
    sw = (root / "sw.js").read_text(encoding="utf-8")
    check("sw.js 캐시 버전이 customer-crm-v20 이다",
          "customer-crm-v20" in sw, "CACHE_VERSION 확인")
    check("sw.js 가 Firebase SDK·구글 로그인 요청을 가로채지 않는다",
          "isExternalService" in sw and "gstatic" in sw, "외부 SDK 예외 확인")
    check("sw.js 가 js/skill.js 를 캐시 목록에 넣었다",
          "./js/skill.js" in sw, "APP_SHELL 확인")
    check("sw.js 가 js/auth.js 를 캐시 목록에 넣었다",
          "./js/auth.js" in sw, "APP_SHELL 확인")

    # 비밀번호 평문 노출 확인 — 코드·화면 어디에도 남기지 않습니다.
    all_code = ""
    for rel in ["index.html", "sw.js"] + ["js/" + p.name for p in (root / "js").glob("*.js")]:
        all_code += (root / rel).read_text(encoding="utf-8")
    for pw in ["jc00053!!!", "91292001"]:
        check("비밀번호 평문(%s)이 코드에 없다" % ("관리자" if pw == "jc00053!!!" else "비관리자"),
              pw not in all_code, "평문 비밀번호가 남아 있습니다")
    gs = (root / "apps-script" / "Code.gs").read_text(encoding="utf-8")
    for col in ["실적구분", "부가서비스", "보험"]:
        check("Code.gs '개통' 탭에 '%s' 열이 있다" % col,
              ("'%s'" % col) in gs, "열 이름이 없습니다")
    # v16 — 유선 개통 전용 열
    for col in ["접수일", "가설일", "접속번호", "인터넷", "WIFI", "패밀리여부", "TV", "STB",
                "약정만료일", "유선리베1", "유선리베5", "유선점수", "사은품", "사은품금액",
                "사은품돌려받기", "현금입금", "위약금지원", "동시판매고객", "연결가족"]:
        check("Code.gs '개통' 탭에 유선 전용 '%s' 열이 있다" % col,
              ("'%s'" % col) in gs, "열 이름이 없습니다")

    ops = (root / "js" / "ops.js").read_text(encoding="utf-8")
    check("ops.js 에 유선 약갱관리 탭이 있다",
          "WIRED_RENEWAL_TAB = '유선 약갱관리'" in ops and "'유선 약갱관리'" in ops, "탭 이름 확인")
    check("ops.js 에 유선 전용 등록 폼(wired-save)이 있다",
          'data-form="wired-save"' in ops and "function openWiredForm" in ops, "유선 폼 확인")
    check("유선 폼에 무선 전용 칸(가입유형·출고가·MRA-00-01 무선Point)이 없다",
          "MRA-00-01 무선Point" not in ops.split("function openWiredForm")[1].split("function wiredRefresh")[0] and
          "selectField('가입유형'" not in ops.split("function openWiredForm")[1].split("function wiredRefresh")[0],
          "무선 전용 칸이 유선 폼에 남아 있습니다")
    check("app.js 가 유선 전용 화면을 따로 그린다",
          "renderWiredOps" in ops and "renderWiredRenewal" in ops, "유선 화면 확인")
    check("core.js 에 유선 정산(calcWiredSettlement)과 미개통 제외(actCounted)가 있다",
          "function calcWiredSettlement" in (root / "js" / "core.js").read_text(encoding="utf-8") and
          "function actCounted" in (root / "js" / "core.js").read_text(encoding="utf-8"), "core 함수 확인")

    # Firebase Hosting 배포 설정
    fb = json.loads((root / "firebase.json").read_text(encoding="utf-8"))
    ignore = fb.get("hosting", {}).get("ignore", [])
    check("firebase.json 이 현재 폴더를 public 으로 올린다",
          fb.get("hosting", {}).get("public") == ".", "public 설정 확인")
    check("firebase.json 이 tests·.git 등을 올리지 않는다",
          any(i.startswith("tests") for i in ignore) and
          any(i.startswith("**/.") for i in ignore), "ignore 설정 확인")
    # 화면에서 쓰는 data-action 이 모두 처리 함수를 갖는지 (유선 화면 포함)
    all_js = "".join((root / "js" / f.name).read_text(encoding="utf-8") for f in (root / "js").glob("*.js"))
    used = set(re.findall(r'data-action="([A-Za-z0-9_-]+)"', all_js + html))
    defined = set(re.findall(r"ACTIONS\['([A-Za-z0-9_-]+)'\]\s*=", all_js))
    missing = sorted(a for a in used if a not in defined)
    check("화면에서 쓰는 모든 data-action 에 처리 함수가 있다", not missing,
          "처리 함수 없음: " + ", ".join(missing))

    rc = json.loads((root / ".firebaserc").read_text(encoding="utf-8"))
    check(".firebaserc 기본 프로젝트가 daha-telnara-crm 이다",
          rc.get("projects", {}).get("default") == "daha-telnara-crm", ".firebaserc 확인")
    return results


def main() -> int:
    parts = [PRELUDE]
    for rel in FILES:
        path = ROOT / rel
        parts.append("\n/* ==== %s ==== */\n" % rel)
        parts.append(path.read_text(encoding="utf-8"))
    parts.append("\n/* ==== tests ==== */\n")
    parts.append((ROOT / "tests" / "test_crm.js").read_text(encoding="utf-8"))
    parts.append("\nJSON.stringify(__results);\n")

    ctx = quickjs.Context()
    try:
        raw = ctx.eval("".join(parts))
    except Exception as exc:  # noqa: BLE001 - JS 구문/실행 오류를 그대로 보여 줍니다
        print("[FATAL] 앱 코드를 실행하지 못했습니다:", exc, file=sys.stderr)
        return 2

    results = json.loads(raw)
    results.extend(html_checks(ROOT))
    failed = [r for r in results if not r.get("ok")]
    for r in results:
        if r.get("ok"):
            print("  ✓", r["label"])
        else:
            print("  ✗", r["label"], "→", r.get("error"))
    print()
    print("총 %d개 검사 · 성공 %d · 실패 %d" % (len(results), len(results) - len(failed), len(failed)))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
