"""Phase 01.2 responsive motion regression — PHP-served."""
from __future__ import annotations

import json
import os
import re
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = os.environ.get("BASE_URL", "http://127.0.0.1:8000/")
OUT = ROOT / "tests" / "artifacts"
OUT.mkdir(parents=True, exist_ok=True)
RESULTS = ROOT / "tests" / "responsive-motion-results.json"

VIEWPORTS = [
    (1920, 1080),
    (1440, 900),
    (1366, 768),
    (1366, 650),
    (1366, 600),
    (1280, 550),
    (1280, 480),
    (1024, 600),
    (768, 1024),
    (390, 844),
    (360, 640),
    (320, 640),
]
PROGRESS = [0.0, 0.12, 0.35, 0.50, 0.70, 0.85, 1.0]


def expected_mode(w: int, h: int, reduced: bool = False) -> str:
    if reduced or w < 320 or h < 480:
        return "static"
    if h >= 720:
        return "full"
    return "compact"


def collect(page):
    return page.evaluate(
        """() => {
      const d = window.__PP_HERO__?.getDiagnostics?.() || {};
      const track = document.querySelector('#hero-experience');
      return {
        bodyJs: document.body.classList.contains('js'),
        mode: track?.dataset.motionMode || document.documentElement.dataset.motionMode,
        className: track?.className || '',
        progress: track?.dataset.progress || null,
        driver: track?.dataset.driver || null,
        fallback: track?.dataset.fallback || null,
        layout: d.layoutViewport || {w: document.documentElement.clientWidth, h: document.documentElement.clientHeight},
        stage: d.stage,
        headline: d.headlineFontSize,
        warnings: d.warnings || [],
        gsap: typeof window.gsap,
        cardsReady: document.querySelectorAll('.project-card.is-ready').length,
        overflowX: document.documentElement.scrollWidth - innerWidth
      };
    }"""
    )


def scroll_trace(page, prefix=None):
    distance = page.evaluate(
        """() => parseFloat(document.querySelector('#hero-experience').style.getPropertyValue('--scroll-distance')) || 0"""
    )
    rows = []
    for t in PROGRESS:
        page.evaluate("(y) => scrollTo(0, y)", round(distance * t))
        page.wait_for_timeout(130)
        row = {
            "target": t,
            "progress": page.evaluate(
                "() => document.querySelector('#hero-experience')?.dataset.progress || null"
            ),
            "ready": page.evaluate("() => document.querySelectorAll('.project-card.is-ready').length"),
            "firstBottom": page.evaluate(
                "() => document.querySelector('.project-card')?.getBoundingClientRect().bottom || 0"
            ),
            "stageH": page.evaluate("() => document.querySelector('#hero-stage')?.clientHeight || 0"),
        }
        if prefix and t in (0.0, 0.35, 1.0):
            page.screenshot(path=str(OUT / f"{prefix}-{int(t*100):03d}.png"))
        rows.append(row)
    page.evaluate("scrollTo(0,0)")
    page.wait_for_timeout(80)
    return rows


def run_engine(p, label, launcher, kwargs=None, reduced="no-preference"):
    kwargs = kwargs or {}
    browser = launcher.launch(headless=True, **kwargs)
    report = {"browser": label, "reduced": reduced, "viewports": [], "zoom_note": "Playwright viewport CSS pixels only — not real browser page zoom"}
    for w, h in VIEWPORTS:
        page = browser.new_page(viewport={"width": w, "height": h}, reduced_motion=reduced)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(URL, wait_until="networkidle")
        page.wait_for_timeout(350)
        state = collect(page)
        want = expected_mode(w, h, reduced == "reduce")
        got = state["mode"]
        entry = {
            "viewport": [w, h],
            "want": want,
            "got": got,
            "state": state,
            "errors": errors,
            "trace": [],
            "pass": want == got and not errors and state["overflowX"] <= 1,
            "notes": [],
        }
        if want != got:
            entry["notes"].append(f"mode mismatch want={want} got={got}")
        if want != "static":
            prefix = f"{label}-{w}x{h}" if (w, h) in ((1440, 900), (1366, 600), (1280, 480)) else None
            entry["trace"] = scroll_trace(page, prefix)
            if entry["trace"][-1]["ready"] != 5:
                entry["pass"] = False
                entry["notes"].append("final ready != 5")
            # cards should stay within stage near end
            last = entry["trace"][-1]
            if last["firstBottom"] > last["stageH"] + 2:
                entry["pass"] = False
                entry["notes"].append("card extends past stage")
            # reverse
            page.evaluate(
                "(y)=>scrollTo(0,y)",
                round(
                    float(
                        page.evaluate(
                            "() => parseFloat(document.querySelector('#hero-experience').style.getPropertyValue('--scroll-distance'))||0"
                        )
                    )
                    * 0.6
                ),
            )
            page.wait_for_timeout(80)
            page.evaluate("scrollTo(0,0)")
            page.wait_for_timeout(120)
            back = float(
                page.evaluate("() => document.querySelector('#hero-experience')?.dataset.progress || '1'")
            )
            if back > 0.02:
                entry["pass"] = False
                entry["notes"].append(f"reverse failed {back}")
            if w >= 1024 and h >= 560 and reduced != "reduce":
                page.mouse.move(160, 360)
                page.wait_for_timeout(450)
                entry["tile_alpha"] = page.evaluate(
                    """() => {
                      const c=document.querySelector('#tile-canvas');
                      const ctx=c.getContext('2d');
                      return ctx.getImageData(Math.min(160,c.width-1), Math.min(360,c.height-1),1,1).data[3];
                    }"""
                )
        report["viewports"].append(entry)
        page.close()

    # no gsap
    page = browser.new_page(viewport={"width": 1366, "height": 600})
    page.route(re.compile(r"assets/vendor/"), lambda route: route.abort())
    page.goto(URL, wait_until="networkidle")
    page.wait_for_timeout(300)
    state = collect(page)
    report["no_gsap"] = {
        "mode": state["mode"],
        "pass": state["mode"] == "compact" and "is-motion" in state["className"],
    }
    if report["no_gsap"]["pass"]:
        tr = scroll_trace(page)
        report["no_gsap"]["ready"] = tr[-1]["ready"]
        if tr[-1]["ready"] != 5:
            report["no_gsap"]["pass"] = False
    page.close()

    # debug overlay
    page = browser.new_page(viewport={"width": 1280, "height": 550})
    page.goto(URL + "?debug=1", wait_until="networkidle")
    page.wait_for_timeout(400)
    report["debug"] = page.evaluate(
        """() => ({
      overlay: !!document.querySelector('#pp-debug-overlay'),
      text: document.querySelector('#pp-debug-overlay .pp-debug-body')?.textContent || '',
      mode: document.documentElement.dataset.motionMode
    })"""
    )
    report["debug"]["pass"] = (
        report["debug"]["overlay"]
        and "Motion mode: compact" in report["debug"]["text"]
        and report["debug"]["mode"] == "compact"
    )
    page.close()
    browser.close()
    return report


def main():
    results = []
    with sync_playwright() as p:
        for name, launcher, kwargs in [
            ("chromium", p.chromium, {}),
            ("chrome", p.chromium, {"channel": "chrome"}),
            ("firefox", p.firefox, {}),
            ("webkit", p.webkit, {}),
        ]:
            try:
                results.append(run_engine(p, name, launcher, kwargs))
            except Exception as exc:
                results.append({"browser": name, "error": str(exc)[:400]})
        try:
            results.append(run_engine(p, "chromium-reduced", p.chromium, {}, reduced="reduce"))
        except Exception as exc:
            results.append({"browser": "chromium-reduced", "error": str(exc)[:400]})

    RESULTS.write_text(json.dumps(results, indent=2), encoding="utf-8")
    for block in results:
        print("==", block.get("browser"), "==")
        if "error" in block:
            print(" ERROR", block["error"])
            continue
        fails = [v for v in block.get("viewports", []) if not v.get("pass")]
        print(
            " fail",
            len(fails),
            "/",
            len(block.get("viewports", [])),
            "no_gsap",
            block.get("no_gsap", {}).get("pass"),
            "debug",
            block.get("debug", {}).get("pass"),
        )
        for v in fails[:6]:
            print(" ", v["viewport"], v["notes"], "got", v.get("got"))


if __name__ == "__main__":
    main()
    print("Wrote", RESULTS)
