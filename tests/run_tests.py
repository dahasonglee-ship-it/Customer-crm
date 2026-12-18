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
FILES = ["js/auth.js", "js/core.js", "js/points.js", "js/dec-policy.js", "js/ops.js", "js/policies.js", "js/pricebook.js", "js/customers.js", "js/calendar.js", "js/consult.js", "js/dashboard.js", "js/skill.js", "js/data.js"]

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
    check("sw.js 캐시 버전이 customer-crm-v23 이다",
          "customer-crm-v23" in sw, "CACHE_VERSION 확인")
    check("sw.js 가 Firebase SDK·구글 로그인 요청을 가로채지 않는다",
          "isExternalService" in sw and "gstatic" in sw, "외부 SDK 예외 확인")
    check("sw.js 가 js/skill.js 를 캐시 목록에 넣었다",
          "./js/skill.js" in sw, "APP_SHELL 확인")
    check("sw.js 가 js/auth.js 를 캐시 목록에 넣었다",
          "./js/auth.js" in sw, "APP_SHELL 확인")
    styles = (root / "styles.css").read_text(encoding="utf-8")
    # v23 — 단가표 메뉴 · 12월 정책 모듈 · 확인 팝업
    check("사이드바·하단 메뉴에 단가표(#/pricebook)가 있다",
          ("pricebook", "단가표") in side and ("pricebook", "단가표") in bot,
          "사이드바: " + str(side_labels) + " / 하단: " + str(bot_labels))
    check("index.html 이 js/dec-policy.js · js/pricebook.js 를 불러온다",
          'src="js/dec-policy.js"' in html and 'src="js/pricebook.js"' in html,
          "script 태그 확인")
    check("sw.js 가 단가표 화면 파일을 캐시 목록에 넣었다",
          "./js/dec-policy.js" in sw and "./js/pricebook.js" in sw, "APP_SHELL 확인")
    check("styles.css 에 확인 팝업(.ask-pop)과 단가표(.pb-) 스타일이 있다",
          ".ask-pop" in styles and ".pb-total" in styles, "styles.css 확인")
    appjs = (root / "js" / "app.js").read_text(encoding="utf-8")
    check("app.js 화면 제목표에 단가표가 있다", "pricebook: ['단가표'" in appjs, "PAGE_META 확인")
    pricebookjs = (root / "js" / "pricebook.js").read_text(encoding="utf-8")
    check("pricebook.js 가 2026-12 정책 계산(decPolicyItems·decWirelessPoints)을 쓴다",
          "decPolicyItems(" in pricebookjs and "decWirelessPoints(" in pricebookjs, "단가표 계산 확인")
    decjs = (root / "js" / "dec-policy.js").read_text(encoding="utf-8")
    check("dec-policy.js 가 검증된 12월 정책표를 담고 있다",
          "DEC_POLICY_DATA" in decjs and "store_cut" in decjs and "amount_100_models" in decjs,
          "정책 자료 확인")
    opsjs = (root / "js" / "ops.js").read_text(encoding="utf-8")
    check("ops.js 에 요금할인(선택약정) 장기기변 확인 팝업이 있다",
          "function actAskLongTerm" in opsjs and "act-ask-longterm" in opsjs, "팝업 확인")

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

    # v21 — 백업·설정의 엑셀 내보내기 버튼
    datajs = (root / "js" / "data.js").read_text(encoding="utf-8")
    corejs = (root / "js" / "core.js").read_text(encoding="utf-8")
    check("data.js 에 엑셀 내보내기 버튼(backup-excel)이 있다",
          'data-action="backup-excel"' in datajs and "ACTIONS['backup-excel']" in datajs, "엑셀 버튼·처리 함수 확인")
    check("엑셀 버튼 문구에 형식(.xlsx)이 드러난다",
          "엑셀 내보내기(.xlsx)" in datajs, "버튼 문구 확인")
    order = [datajs.find('data-action="backup-json"'), datajs.find('data-action="backup-csv"'),
             datajs.find('data-action="backup-excel"')]
    check("JSON · CSV · 엑셀 버튼이 같은 줄(data-actions)에 나란히 있다",
          all(o != -1 for o in order) and order[0] < order[1] < order[2] and
          datajs.count('data-action="backup-json"') == 1 and
          datajs.count('data-action="backup-csv"') == 1 and
          datajs.count('data-action="backup-excel"') == 1,
          "버튼 위치·중복 확인: " + str(order))
    check("엑셀 내보내기가 외부 라이브러리(CDN)를 쓰지 않는다",
          "xlsx.full.min" not in all_code and "SheetJS" not in all_code and
          "cdn" not in corejs.lower() and
          all(re.match(r"https://www\.gstatic\.com/firebasejs/[\d.]+/firebase-(app|auth)-compat\.js$", s)
              for s in re.findall(r'<script src="(https?://[^"]+)"', html)),
          "외부 스크립트 의존 확인")
    check("core.js 에 xlsx 생성 함수(xlsxBytes·zipStore)가 있고 앱 버전이 23이다",
          "function xlsxBytes" in corejs and "function zipStore" in corejs and
          "const APP_VERSION = 23;" in corejs, "core.js 확인")

    # v22 — 다회 개통 고객 강조 · 가족 고객 선택 + 관계 설정
    customersjs = (root / "js" / "customers.js").read_text(encoding="utf-8")
    styles = (root / "styles.css").read_text(encoding="utf-8")
    check("v22 — 고객 검색이 생년월일(YYYY-MM-DD·YYMMDD·MMDD)로도 찾는다",
          "function birthQueryMatches" in corejs and "function customerMatchRank" in customersjs and
          "birthQueryMatches(c.birth, s)" in customersjs, "생년월일 검색 확인")
    check("v22 — 2회 이상 개통 고객을 ★ 재개통 배지·강조 클래스로 표시한다",
          "function isRepeatCustomer" in customersjs and
          "★ 재개통 · " in customersjs and "is-repeat-customer" in customersjs and
          ".profile-card.is-repeat-customer" in styles and ".badge.repeat" in styles,
          "재개통 강조 확인")
    check("v22 — 고객 폼이 가족 고객 자동완성(plan-suggest)과 관계 선택칸을 쓴다",
          "function familyPickerHtml" in corejs and "function familySuggestOptionsHtml" in corejs and
          "familyPickerHtml({" in customersjs and "familyRelationOptionsHtml" in corejs and
          "CUSTOMER_RELATIONS" in corejs, "가족 선택 칸 확인")
    check("v22 — 가족 관계 선택지에 부모·자녀·배우자·형제·친인척이 있다",
          all(("'" + v + "'") in corejs for v in ["부모", "자녀", "배우자", "형제·자매", "친인척", "기타"]),
          "관계 선택지 확인")
    check("v22 — 저장할 때 familyCustomerId·familyRelation·familyName 과 기존 c.family 글자를 함께 남긴다",
          "function familySaveValues" in customersjs and "familyCustomerId: fam.familyCustomerId" in customersjs and
          "family: fam.family" in customersjs, "저장 값 확인")
    check("v22 — 상세 화면에서 연결된 가족 고객으로 이동하는 버튼이 있다",
          "familyCustomerOf" in corejs and "고객 상세 보기" in customersjs, "가족 상세 이동 확인")

    rc = json.loads((root / ".firebaserc").read_text(encoding="utf-8"))
    check(".firebaserc 기본 프로젝트가 daha-telnara-crm 이다",
          rc.get("projects", {}).get("default") == "daha-telnara-crm", ".firebaserc 확인")
    return results



XLSX_SHEET_ORDER = ["고객", "개통", "변경대납", "악세사리", "제휴중고폰", "상담이력",
                   "방문예약", "달력일정", "정책", "정책단가", "모델마스터"]
NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}


def xlsx_checks(ctx) -> list:
    """앱이 만든 .xlsx 바이트를 표준 zip 리더(zipfile)와 XML 파서로 직접 열어 봅니다.

    브라우저가 내려주는 그 파일이 실제로 열리는지, 시트·머리글·값이 자료와 같은지 확인합니다.
    (자료 값은 tests/test_crm.js 의 v21Fixture 와 맞춰져 있습니다.)
    """
    import io
    import xml.etree.ElementTree as ET
    import zipfile

    results = []

    def check(label, cond, detail=""):
        results.append({"label": label, "ok": bool(cond), "error": "" if cond else detail})

    def cell_values(zf, index):
        root = ET.fromstring(zf.read("xl/worksheets/sheet%d.xml" % index))
        rows = []
        for row in root.findall("m:sheetData/m:row", NS):
            cells = {}
            for c in row.findall("m:c", NS):
                col = "".join(ch for ch in c.get("r") if ch.isalpha())
                if c.get("t") == "inlineStr":
                    t = c.find("m:is/m:t", NS)
                    cells[col] = t.text if t is not None and t.text is not None else ""
                else:
                    v = c.find("m:v", NS)
                    cells[col] = float(v.text) if v is not None else ""
            rows.append(cells)
        return rows

    try:
        probe = json.loads(ctx.eval("__xlsxProbe"))
    except Exception as exc:  # noqa: BLE001 - JS 실패를 그대로 보여 줍니다
        check("파이썬이 엑셀 파일을 열어 볼 수 있다", False, str(exc))
        return results

    raw = bytes.fromhex(probe["hex"])
    check("파이썬 3 이 엑셀 파일을 zip 으로 연다", raw[:2] == b"PK", "zip 서명 없음")
    try:
        zf = zipfile.ZipFile(io.BytesIO(raw))
        bad = zf.testzip()
        names = zf.namelist()
        ok_zip = bad is None
    except Exception as exc:  # noqa: BLE001
        check("zip 안의 파일 16개가 CRC 까지 맞는다", False, str(exc))
        return results
    check("zip 안의 파일 16개가 CRC 까지 맞는다", ok_zip and len(names) == 16,
          "CRC 오류 %s / 파일 %d개" % (bad, len(names)))
    check("엑셀 필수 파일([Content_Types].xml · xl/workbook.xml)이 들어 있다",
          "[Content_Types].xml" in names and "xl/workbook.xml" in names and
          "xl/styles.xml" in names, str(names))
    check("공유 문자열(sharedStrings) 없이 inlineStr 로 저장된다",
          not any(n.endswith("sharedStrings.xml") for n in names), "sharedStrings 있음")

    wb = ET.fromstring(zf.read("xl/workbook.xml"))
    sheet_names = [s.get("name") for s in wb.findall("m:sheets/m:sheet", NS)]
    check("워크시트 이름이 한글로 11개, 정해진 순서와 같다",
          sheet_names == XLSX_SHEET_ORDER, str(sheet_names))

    spec = {s["name"]: s for s in probe["sheets"]}
    shapes = []
    for i, name in enumerate(XLSX_SHEET_ORDER, start=1):
        rows = cell_values(zf, i)
        shapes.append((name, len(rows))) 
        check("시트 '%s' 의 머리글 %d칸 · 자료 %d행" % (name, spec[name]["cols"], spec[name]["rows"]),
              len(rows) == spec[name]["rows"] + 1 and
              len([k for k in rows[0] if k]) == spec[name]["cols"], str(shapes[-1]))

    def table(index):
        rows = cell_values(zf, index)
        header = {col: name for col, name in rows[0].items()}
        return [{header.get(col, col): val for col, val in row.items()} for row in rows[1:]]

    customers = table(1)
    by_name = {r.get("고객명"): r for r in customers}
    check("고객 시트에 박서준·윤서연이 값과 함께 들어 있다",
          set(by_name) == {"박서준", "윤서연"}, str(list(by_name)))
    check("전화번호가 0 으로 시작하는 글자 그대로 남는다(010-1234-5678)",
          by_name.get("박서준", {}).get("전화번호") == "010-1234-5678",
          str(by_name.get("박서준", {}).get("전화번호")))
    check("고객 시트 이전통신사·개통횟수가 자료와 같다",
          by_name.get("박서준", {}).get("이전통신사") == "KT" and
          by_name.get("박서준", {}).get("개통횟수") == 1.0, str(by_name.get("박서준")))

    acts = table(2)
    act = [r for r in acts if r.get("ID") == "a1"][0]
    check("개통 시트의 출고가·점수가 숫자로 들어 있다",
          act.get("출고가") == 1155000.0 and act.get("점수") == 2.5, str(act.get("출고가")) + " / " + str(act.get("점수")))
    check("개통 시트의 정책 칸에 정책코드+이름이 들어 있다",
          act.get("정책") == "MRA-03 공시 30", str(act.get("정책")))

    units = table(10)
    ultra = [r for r in units if r.get("모델명") == "SM-S948NK"][0]
    check("정책단가 시트의 010/MNP/기변 단가가 숫자로 들어 있다",
          ultra.get("010") == 60000.0 and ultra.get("MNP") == 70000.0 and ultra.get("기변") == 80000.0,
          str(ultra.get("010")))
    check("정책단가의 미운영 표시가 글자로 남는다", ultra.get("미운영") == "미운영", str(ultra.get("미운영")))

    models = table(11)
    ultra_model = [r for r in models if r.get("모델명") == "SM-S948NK"][0]
    check("모델마스터 시트의 출고가가 정확하다(1,797,400원)",
          ultra_model.get("출고가") == 1797400.0, str(ultra_model.get("출고가")))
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
    results.extend(xlsx_checks(ctx))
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
