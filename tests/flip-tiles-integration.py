"""Phase 01.3 Flip Tiles WebGL integration checks against PHP server."""
from __future__ import annotations

import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = os.environ.get("BASE_URL", "http://127.0.0.1:8000/")
OUT = ROOT / "tests" / "artifacts"
OUT.mkdir(parents=True, exist_ok=True)
RESULTS = ROOT / "tests" / "flip-tiles-integration-results.json"


def ft_state(page):
    return page.evaluate("() => window.__PP_HERO__?.tiles?.getState?.() || null")


def wait_ready(page, timeout=8000):
    page.wait_for_function(
        """() => {
          const s = window.__PP_HERO__?.tiles?.getState?.();
          return s && s.status && s.status !== 'idle';
        }""",
        timeout=timeout,
    )


def sweep(page):
    points = [
        (120, 200),
        (400, 280),
        (700, 360),
        (1000, 420),
        (1200, 500),
        (300, 600),
        (800, 700),
        (1100, 250),
        (200, 450),
        (950, 550),
    ]
    for x, y in points:
        page.mouse.move(x, y)
        page.wait_for_timeout(120)


def run_browser(p, name, kwargs=None):
    kwargs = kwargs or {}
    if name == "firefox":
        browser = p.firefox.launch(headless=True)
    elif name == "webkit":
        browser = p.webkit.launch(headless=True)
    else:
        browser = p.chromium.launch(headless=True, **kwargs)
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL, wait_until="networkidle")
    wait_ready(page)
    page.wait_for_timeout(400)
    state0 = ft_state(page)
    page.screenshot(path=str(OUT / f"ft-{name}-00-initial.png"))

    report = {
        "browser": name,
        "initial": state0,
        "errors": errors,
        "pass": True,
        "notes": [],
    }

    if not state0 or state0.get("status") != "running":
        report["pass"] = False
        report["notes"].append(f"Flip Tiles not running: {state0}")
        browser.close()
        return report

    assert state0.get("engine") == "webgl2"
    start_cov = float(state0.get("coverage") or 0)

    # Progressive sweeps + leave checks
    coverage_marks = []
    for label, moves in [
        ("25", [(200, 300), (400, 350), (600, 400)]),
        ("50", [(800, 450), (1000, 500), (500, 550)]),
        ("75", [(300, 200), (700, 250), (1100, 300), (900, 600)]),
    ]:
        for x, y in moves:
            page.mouse.move(x, y)
            page.wait_for_timeout(150)
        page.wait_for_timeout(500)
        cov = float(page.evaluate("() => window.__PP_HERO__?.tiles?.getState?.()?.coverage || 0"))
        coverage_marks.append({"label": label, "coverage": cov})
        page.screenshot(path=str(OUT / f"ft-{name}-{label}.png"))
        # mouseleave must not reduce coverage
        page.mouse.move(5, 5)
        page.wait_for_timeout(250)
        after_leave = float(page.evaluate("() => window.__PP_HERO__?.tiles?.getState?.()?.coverage || 0"))
        if after_leave + 0.001 < cov:
            report["pass"] = False
            report["notes"].append(f"coverage dropped on leave at {label}: {cov} -> {after_leave}")

    sweep(page)
    page.wait_for_timeout(900)
    full = float(page.evaluate("() => window.__PP_HERO__?.tiles?.getState?.()?.coverage || 0"))
    coverage_marks.append({"label": "sweep", "coverage": full})
    page.screenshot(path=str(OUT / f"ft-{name}-100.png"))
    report["coverage_marks"] = coverage_marks
    if full <= start_cov:
        report["pass"] = False
        report["notes"].append("coverage did not increase")

    # Scroll handoff + panels
    distance = page.evaluate(
        "() => parseFloat(document.querySelector('#hero-experience').style.getPropertyValue('--scroll-distance')) || 0"
    )
    for t, tag in [(0.12, "12"), (0.35, "35"), (0.5, "50"), (1.0, "end")]:
        page.evaluate("(y) => scrollTo(0, y)", round(distance * t))
        page.wait_for_timeout(160)
        page.screenshot(path=str(OUT / f"ft-{name}-scroll-{tag}.png"))
    ready = page.evaluate("() => document.querySelectorAll('.project-card.is-ready').length")
    if ready != 5:
        report["pass"] = False
        report["notes"].append(f"final ready cards {ready}")

    # Reverse: coverage should still be available / host restored near top
    page.evaluate("scrollTo(0,0)")
    page.wait_for_timeout(300)
    restored = ft_state(page)
    report["restored"] = restored
    if restored and restored.get("status") == "running":
        # Prefer preserving coverage (not forced reset)
        if float(restored.get("coverage") or 0) + 0.001 < full * 0.5 and full > 0.2:
            # Soft note — vendor may rebuild on some resizes; flag but check handoff interactive
            report["notes"].append(
                f"coverage after reverse {restored.get('coverage')} vs pre-scroll {full} (handoff={restored.get('handoff')})"
            )
        if restored.get("handoff") != "interactive":
            report["pass"] = False
            report["notes"].append(f"expected interactive handoff, got {restored.get('handoff')}")

    # Reduced motion page
    page2 = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
    page2.goto(URL, wait_until="networkidle")
    page2.wait_for_timeout(600)
    rm = page2.evaluate("() => window.__PP_HERO__?.tiles?.getState?.() || null")
    report["reduced"] = rm
    if not rm or rm.get("status") not in ("skipped", "error", "running"):
        report["pass"] = False
        report["notes"].append("reduced-motion state missing")
    page2.close()

    # Compact viewport still initializes
    page3 = browser.new_page(viewport={"width": 1366, "height": 600})
    page3.goto(URL, wait_until="networkidle")
    wait_ready(page3)
    compact = ft_state(page3)
    report["compact"] = {
        "mode": page3.evaluate("() => document.documentElement.dataset.motionMode"),
        "flip": compact,
    }
    if report["compact"]["mode"] != "compact" or not compact or compact.get("status") != "running":
        report["pass"] = False
        report["notes"].append(f"compact flip failed: {report['compact']}")
    page3.close()

    if errors:
        report["pass"] = False
        report["notes"].append("page errors")

    browser.close()
    return report


def main():
    results = []
    with sync_playwright() as p:
        for name, kwargs in [("chrome", {"channel": "chrome"}), ("chromium", {})]:
            try:
                results.append(run_browser(p, name, kwargs))
            except Exception as exc:
                results.append({"browser": name, "error": str(exc)[:500], "pass": False})
        try:
            results.append(run_browser(p, "firefox"))
        except Exception as exc:
            results.append({"browser": "firefox", "error": str(exc)[:500], "pass": False})
        try:
            results.append(run_browser(p, "webkit"))
        except Exception as exc:
            results.append({"browser": "webkit", "error": str(exc)[:500], "pass": False})

    RESULTS.write_text(json.dumps(results, indent=2), encoding="utf-8")
    for block in results:
        print("==", block.get("browser"), "pass=" + str(block.get("pass")), "==")
        if block.get("error"):
            print(" ERROR", block["error"])
        print(" notes", block.get("notes"))
        if block.get("coverage_marks"):
            print(" coverage", [(m["label"], round(m["coverage"], 3)) for m in block["coverage_marks"]])


if __name__ == "__main__":
    main()
    print("Wrote", RESULTS)
