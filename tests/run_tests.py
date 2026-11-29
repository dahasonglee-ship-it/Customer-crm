#!/usr/bin/env python3
"""Customer-crm 테스트 실행기 (QuickJS)

앱 코드(core.js · points.js · ops.js)를 그대로 불러 tests/test_crm.js 의
검사를 실행합니다. 실패가 하나라도 있으면 종료 코드 1.
"""
import json
import pathlib
import sys

try:
    import quickjs
except ImportError:
    print("quickjs 모듈이 필요합니다:  pip install quickjs", file=sys.stderr)
    sys.exit(2)

ROOT = pathlib.Path(__file__).resolve().parent.parent
FILES = ["js/core.js", "js/points.js", "js/ops.js", "js/policies.js", "js/customers.js", "js/calendar.js", "js/consult.js", "js/dashboard.js", "js/data.js"]

PRELUDE = r"""
var window = {};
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
