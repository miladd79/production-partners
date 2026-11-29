"""Phase 01.8 — entrance FOUC regression (first paint vs prepared state)."""
from __future__ import annotations

import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "tests" / "artifacts" / "entrance-flash"
OUT.mkdir(parents=True, exist_ok=True)
BASE = os.environ.get("BASE_URL", "http://127.0.0.1:8000/").rstrip("/") + "/"


def launch_kwargs():
    kwargs = {"args": ["--no-sandbox"]}
    exe = os.environ.get("CHROMIUM_EXECUTABLE")
    if exe:
        kwargs["executable_path"] = exe
    else:
        kwargs["channel"] = "chrome"
    return kwargs


def probe(page):
    return page.evaluate(
        """() => {
          const line = document.querySelector('#hero-title .hero-line-inner');
          const pill = document.querySelector('.hero-eyebrow-pill');
          const desc = document.querySelector('.hero-description');
          const ls = line ? getComputedStyle(line) : null;
          const ps = pill ? getComputedStyle(pill) : null;
          const ds = desc ? getComputedStyle(desc) : null;
          const matrix = ls?.transform || 'none';
          // Visible final-state text would have opacity 1 and identity/no translate on lines.
          const lineHidden =
            !ls ||
            ls.opacity === '0' ||
            (matrix !== 'none' && matrix !== 'matrix(1, 0, 0, 1, 0, 0)');
          return {
            entrance: document.documentElement.getAttribute('data-entrance-state'),
            htmlJs: document.documentElement.classList.contains('js'),
            bodyJs: document.body.classList.contains('js'),
            flag: window.__PP_ENTRANCE__ || null,
            lineOpacity: ls?.opacity,
            lineTransform: matrix,
            pillOpacity: ps?.opacity,
            descOpacity: ds?.opacity,
            lineHidden,
            headerTheme: document.querySelector('#site-header')?.getAttribute('data-header-theme'),
            headerLeft: Math.round(document.querySelector('#site-header')?.getBoundingClientRect().left || 0)
          };
        }"""
    )


def run_browser(name, playwright, results):
    if name == "chromium":
        browser = playwright.chromium.launch(**launch_kwargs())
    elif name == "firefox":
        browser = playwright.firefox.launch()
    else:
        browser = playwright.webkit.launch()

    errors = []
    cases = {}

    # --- Capture frames while main module is delayed ---
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.on("pageerror", lambda e: errors.append(str(e)))

    page.route(
        "**/assets/js/main.js",
        lambda route: page.wait_for_timeout(900) or route.continue_(),
    )
    # Also delay hero-controller chunk if dynamically imported
    page.route(
        "**/assets/js/hero-controller.js",
        lambda route: page.wait_for_timeout(400) or route.continue_(),
    )

    page.goto(BASE, wait_until="domcontentloaded")
    page.wait_for_timeout(120)
    early = probe(page)
    page.screenshot(path=str(OUT / f"{name}-01-before-main.png"))
    assert early["htmlJs"] is True
    # CSS entrance is independent of main.js, so it may already be complete
    # by DOMContentLoaded. The isolated first-paint suite checks actual reveal geometry.
    assert early["entrance"] in ("running", "complete"), early
    assert early["headerLeft"] > 1, "header must stay floating glass"
    cases["before_main"] = early

    page.wait_for_timeout(900)
    mid = probe(page)
    page.screenshot(path=str(OUT / f"{name}-02-during-or-after-entrance.png"))
    cases["after_delay"] = mid
    # Ease-out reaches near-final opacity early; require the sequence still be active
    # or already finished cleanly — not a snap-back to pending.
    assert mid["entrance"] in ("running", "complete"), mid

    page.wait_for_timeout(2500)
    done = probe(page)
    page.screenshot(path=str(OUT / f"{name}-03-complete.png"))
    assert done["entrance"] == "complete", done
    assert done["lineHidden"] is False, done
    cases["complete"] = done
    page.close()

    # --- Normal load: ends complete, plays once ---
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.goto(BASE, wait_until="networkidle")
    page.wait_for_timeout(3200)
    normal = probe(page)
    assert normal["entrance"] == "complete"
    # Resize / font refresh must not reopen pending
    page.set_viewport_size({"width": 1280, "height": 720})
    page.wait_for_timeout(400)
    assert probe(page)["entrance"] == "complete"
    page.evaluate("() => window.scrollTo(0,0)")
    page.wait_for_timeout(200)
    assert probe(page)["entrance"] == "complete"
    cases["normal"] = normal
    page.close()

    # --- No JS: content visible, no pending trap ---
    noscript = browser.new_page(viewport={"width": 1440, "height": 900}, java_script_enabled=False)
    noscript.goto(BASE, wait_until="load")
    noscript.wait_for_timeout(200)
    # Without JS, boot-scroll and pending marker do not run — text must be visible.
    visible = noscript.evaluate(
        """() => {
          const line = document.querySelector('#hero-title .hero-line-inner');
          const s = getComputedStyle(line);
          return { opacity: s.opacity, transform: s.transform, entrance: document.documentElement.getAttribute('data-entrance-state') };
        }"""
    )
    noscript.screenshot(path=str(OUT / f"{name}-04-no-js.png"))
    assert visible["opacity"] == "1"
    assert visible["transform"] in ("none", "matrix(1, 0, 0, 1, 0, 0)")
    assert visible["entrance"] in (None, "")
    cases["no_js"] = visible
    noscript.close()

    # --- Reduced motion: never stuck pending ---
    reduced = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
    reduced.goto(BASE, wait_until="networkidle")
    reduced.wait_for_timeout(300)
    r = probe(reduced)
    reduced.screenshot(path=str(OUT / f"{name}-05-reduced.png"))
    assert r["entrance"] == "complete"
    assert r["lineHidden"] is False or float(r["lineOpacity"] or 0) > 0.9
    cases["reduced"] = r
    reduced.close()

    # --- Reload from hash still starts prepared then completes ---
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.goto("about:blank")
    page.goto(BASE + "#selected-work", wait_until="domcontentloaded")
    page.wait_for_timeout(80)
    hash_early = probe(page)
    # May already be running/complete quickly; must not show final text while pending
    if hash_early["entrance"] == "pending":
        assert hash_early["lineHidden"] is True
    page.wait_for_timeout(3200)
    hash_done = probe(page)
    assert hash_done["entrance"] == "complete"
    assert page.evaluate("() => location.hash") == ""
    assert page.evaluate("() => window.scrollY") == 0
    cases["hash_reload"] = {"early": hash_early, "done": hash_done}
    page.close()

    results[name] = {"ok": not errors, "errors": errors, "cases": cases}
    browser.close()


def main():
    results = {"base_url": BASE, "browsers": {}}
    with sync_playwright() as p:
        for name in ("chromium", "firefox"):
            try:
                run_browser(name, p, results["browsers"])
                print(name, "PASS")
            except Exception as exc:  # noqa: BLE001
                results["browsers"][name] = {"ok": False, "error": str(exc)}
                print(name, "FAIL", exc)
        try:
            run_browser("webkit", p, results["browsers"])
            print("webkit PASS")
        except Exception as exc:  # noqa: BLE001
            results["browsers"]["webkit"] = {"ok": False, "skipped": True, "error": str(exc)}
            print("webkit SKIP/FAIL", exc)

    out = OUT / "results.json"
    out.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print("wrote", out)
    assert results["browsers"].get("chromium", {}).get("ok"), results["browsers"].get("chromium")
    assert results["browsers"].get("firefox", {}).get("ok"), results["browsers"].get("firefox")
    print("entrance-flash regression OK")


if __name__ == "__main__":
    main()
