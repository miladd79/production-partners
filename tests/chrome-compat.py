"""Chrome compatibility regression suite for Phase 01.1."""
from __future__ import annotations

import json
import os
import re
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = os.environ.get("BASE_URL", "http://127.0.0.1:8000/")
OUT_DIR = ROOT / "tests" / "artifacts"
OUT_DIR.mkdir(parents=True, exist_ok=True)
RESULTS = ROOT / "tests" / "chrome-compat-results.json"

VIEWPORTS = [
    (1920, 1080),
    (1440, 900),
    (1366, 768),
    (1280, 600),
    (1024, 768),
    (768, 1024),
    (390, 844),
    (360, 640),
]
PROGRESS = [0.0, 0.12, 0.35, 0.50, 0.70, 0.85, 1.0]


def expect_motion(w: int, h: int, reduced: bool = False) -> bool:
    # Phase 01.2: compact motion from 480px height; static below that.
    return (not reduced) and h >= 480 and w >= 320


def collect(page):
    return page.evaluate(
        """() => ({
      bodyJs: document.body.classList.contains('js'),
      heroClass: document.querySelector('#hero-experience')?.className || '',
      progress: document.querySelector('#hero-experience')?.dataset.progress || null,
      driver: document.querySelector('#hero-experience')?.dataset.driver || null,
      fallback: document.querySelector('#hero-experience')?.dataset.fallback || null,
      gsap: typeof window.gsap,
      ST: typeof window.ScrollTrigger,
      w: innerWidth,
      h: innerHeight,
      diagnostics: window.__PP_HERO__?.getDiagnostics?.() || null
    })"""
    )


def scroll_trace(page, screenshot_prefix=None):
    distance = page.evaluate(
        """() => {
      const track = document.querySelector('#hero-experience');
      return parseFloat(track.style.getPropertyValue('--scroll-distance')) || 0;
        }"""
    )
    rows = []
    for t in PROGRESS:
        page.evaluate("(y) => scrollTo(0, y)", round(distance * t))
        page.wait_for_timeout(140)
        row = {
            "target": t,
            "progress": page.evaluate(
                "() => document.querySelector('#hero-experience')?.dataset.progress || null"
            ),
            "ready": page.evaluate("() => document.querySelectorAll('.project-card.is-ready').length"),
            "firstTransform": page.evaluate(
                "() => getComputedStyle(document.querySelector('.project-card')).transform"
            ),
        }
        if screenshot_prefix is not None:
            page.screenshot(path=str(OUT_DIR / f"{screenshot_prefix}-{int(t*100):03d}.png"))
        rows.append(row)
    page.evaluate("scrollTo(0, 0)")
    page.wait_for_timeout(100)
    return rows


def run_engine(p, label, launcher, launch_kwargs=None, reduced="no-preference"):
    launch_kwargs = launch_kwargs or {}
    browser = launcher.launch(headless=True, **launch_kwargs)
    report = {"browser": label, "reduced_motion": reduced, "viewports": [], "errors": []}
    for w, h in VIEWPORTS:
        page = browser.new_page(viewport={"width": w, "height": h}, reduced_motion=reduced)
        page_errors, console, failed, csp_headers = [], [], [], []
        page.on("pageerror", lambda e: page_errors.append(str(e)))
        page.on("console", lambda m: console.append({"type": m.type, "text": m.text}))
        page.on(
            "requestfailed",
            lambda r: failed.append(
                {"url": r.url, "error": r.failure.error_text if r.failure else None}
            ),
        )

        def on_response(resp):
            headers = {k.lower(): v for k, v in resp.headers.items()}
            if "content-security-policy" in headers:
                csp_headers.append({"url": resp.url, "csp": headers["content-security-policy"]})

        page.on("response", on_response)
        page.goto(URL, wait_until="networkidle")
        page.wait_for_timeout(350)
        state = collect(page)
        want = expect_motion(w, h, reduced == "reduce")
        has_motion = "is-motion" in state["heroClass"]
        entry = {
            "viewport": [w, h],
            "want_motion": want,
            "has_motion": has_motion,
            "state": state,
            "page_errors": page_errors,
            "console": [c for c in console if c["type"] in ("error", "warning")],
            "failed": failed,
            "csp_headers": csp_headers,
            "trace": [],
            "pass": True,
            "notes": [],
        }
        if want != has_motion:
            entry["pass"] = False
            entry["notes"].append(f"motion mismatch want={want} got={has_motion}")
        if page_errors:
            entry["pass"] = False
            entry["notes"].append("page errors present")
        if failed:
            entry["notes"].append("request failures present")
        if csp_headers:
            entry["notes"].append("CSP response headers present")
        if has_motion:
            shoot = label.replace(" ", "_") + f"-{w}x{h}" if (w, h) == (1440, 900) else None
            entry["trace"] = scroll_trace(page, shoot)
            progresses = [float(t["progress"]) for t in entry["trace"] if t["progress"] is not None]
            if len(progresses) >= 2 and not (progresses[-1] >= 0.95 and progresses[0] <= 0.05):
                entry["pass"] = False
                entry["notes"].append("progress did not span start→end")
            if entry["trace"] and entry["trace"][-1]["ready"] != 5:
                entry["pass"] = False
                entry["notes"].append("final ready cards != 5")
            # reverse
            page.evaluate(
                "(y) => scrollTo(0, y)",
                round(
                    float(
                        page.evaluate(
                            "() => parseFloat(document.querySelector('#hero-experience').style.getPropertyValue('--scroll-distance'))||0"
                        )
                    )
                    * 0.5
                ),
            )
            page.wait_for_timeout(100)
            page.evaluate("scrollTo(0, 0)")
            page.wait_for_timeout(120)
            back = page.evaluate(
                "() => document.querySelector('#hero-experience')?.dataset.progress || null"
            )
            if back not in ("0.000", "0.00", "0"):
                # allow tiny float residue
                if back is None or float(back) > 0.02:
                    entry["pass"] = False
                    entry["notes"].append(f"reverse scroll failed ({back})")
            # tiles on desktop hover
            if w >= 1024 and h >= 700 and reduced != "reduce":
                page.mouse.move(180, 420)
                page.wait_for_timeout(500)
                alpha = page.evaluate(
                    """() => {
                      const c = document.querySelector('#tile-canvas');
                      const ctx = c.getContext('2d');
                      return ctx.getImageData(Math.min(180, c.width-1), Math.min(420, c.height-1), 1, 1).data[3];
                    }"""
                )
                entry["tile_alpha"] = alpha
            # nav / modal
            page.locator(".hero-actions .text-link").click()
            page.wait_for_timeout(150)
            page.locator(".project-card").first.click()
            entry["dialog"] = page.locator("#project-dialog").is_visible()
            page.keyboard.press("Escape")
        report["viewports"].append(entry)
        page.close()

    # debug overlay localhost check
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.goto(URL + "?debug=1", wait_until="networkidle")
    page.wait_for_timeout(400)
    overlay = page.locator("#pp-debug-overlay")
    report["debug_overlay"] = overlay.count() == 1
    if overlay.count():
        page.locator(".pp-debug-copy").click()
        page.wait_for_timeout(200)
    page.close()

    # no GSAP branch: block vendor scripts
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.route(
        re.compile(r"assets/vendor/.*"),
        lambda route: route.abort(),
    )
    page.goto(URL, wait_until="networkidle")
    page.wait_for_timeout(350)
    state = collect(page)
    report["no_gsap"] = {
        "has_motion": "is-motion" in state["heroClass"],
        "driver": state["driver"],
        "gsap": state["gsap"],
        "pass": "is-motion" in state["heroClass"] and state["driver"] in (None, "native"),
    }
    if report["no_gsap"]["has_motion"]:
        report["no_gsap"]["trace"] = scroll_trace(page)
        if report["no_gsap"]["trace"][-1]["ready"] != 5:
            report["no_gsap"]["pass"] = False
    page.close()
    browser.close()
    return report


def main():
    results = []
    with sync_playwright() as p:
        engines = [
            ("chromium", p.chromium, {}),
            ("chrome", p.chromium, {"channel": "chrome"}),
        ]
        try:
            engines.append(("firefox", p.firefox, {}))
        except Exception:
            pass
        try:
            engines.append(("webkit", p.webkit, {}))
        except Exception:
            pass

        for name, launcher, kwargs in engines:
            try:
                results.append(run_engine(p, name, launcher, kwargs))
            except Exception as exc:
                results.append({"browser": name, "error": str(exc)[:400]})
            if name == "chromium":
                try:
                    results.append(
                        run_engine(p, "chromium-reduced", launcher, kwargs, reduced="reduce")
                    )
                except Exception as exc:
                    results.append({"browser": "chromium-reduced", "error": str(exc)[:400]})

    RESULTS.write_text(json.dumps(results, indent=2), encoding="utf-8")
    for block in results:
        print("==", block.get("browser"), "==")
        if "error" in block:
            print(" ERROR", block["error"])
            continue
        fails = [v for v in block.get("viewports", []) if not v.get("pass", True)]
        print(
            " viewports_fail",
            len(fails),
            "/",
            len(block.get("viewports", [])),
            "debug",
            block.get("debug_overlay"),
            "no_gsap",
            block.get("no_gsap", {}).get("pass"),
        )
        for v in fails[:5]:
            print("  FAIL", v["viewport"], v["notes"], v.get("page_errors"))
    print("Wrote", RESULTS)


if __name__ == "__main__":
    main()
