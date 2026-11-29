"""Phase 01.6 — URL hash cleanup & initial scroll reset regression."""
from __future__ import annotations

import json
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "tests" / "artifacts" / "scroll-reset"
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


def state(page):
    return page.evaluate(
        """() => ({
          href: location.href,
          hash: location.hash,
          search: location.search,
          pathname: location.pathname,
          scrollY: window.scrollY,
          progress: window.__PP_HERO__?.progress ?? null,
          theme: document.querySelector('#site-header')?.getAttribute('data-header-theme'),
          boot: window.__PP_BOOT_SCROLL__ || null,
          scrollRestoration: history.scrollRestoration || null,
          motion: window.__PP_HERO__?.motion ?? null
        })"""
    )


def assert_fresh_hero(snap, label, *, expect_search=None):
    assert snap["hash"] in ("", None), f"{label}: hash={snap['hash']}"
    assert snap["scrollY"] == 0, f"{label}: scrollY={snap['scrollY']}"
    if snap["progress"] is not None:
        assert abs(float(snap["progress"])) < 0.001, f"{label}: progress={snap['progress']}"
    assert snap["theme"] == "hero", f"{label}: theme={snap['theme']}"
    if expect_search is not None:
        assert snap["search"] == expect_search, f"{label}: search={snap['search']}"
    assert snap["scrollRestoration"] == "manual", f"{label}: restoration={snap['scrollRestoration']}"


def fresh_goto(page, url):
    """Force a full document load so boot-scroll.js runs (hash-only changes do not)."""
    page.goto("about:blank")
    # Video hero keeps a long-lived media request open; networkidle never settles.
    page.goto(url, wait_until="domcontentloaded")
    page.wait_for_function("() => Boolean(window.__PP_HERO__)", timeout=15000)
    page.wait_for_timeout(450)


def run_browser(name, playwright, results):
    if name == "chromium":
        browser = playwright.chromium.launch(**launch_kwargs())
    elif name == "firefox":
        browser = playwright.firefox.launch()
    else:
        browser = playwright.webkit.launch()

    errors = []
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.on("pageerror", lambda e: errors.append(str(e)))
    cases = {}

    # 1) Open without hash
    fresh_goto(page, BASE)
    s = state(page)
    assert_fresh_hero(s, f"{name} no-hash")
    page.screenshot(path=str(OUT / f"{name}-01-no-hash.png"))
    cases["no_hash"] = s

    # 2) Open with #selected-work (full load, not same-document hash mutation)
    fresh_goto(page, BASE + "#selected-work")
    s = state(page)
    assert_fresh_hero(s, f"{name} hash-selected-work")
    assert "selected-work" not in s["href"]
    assert s["boot"] and s["boot"].get("clearedHash") is True
    page.screenshot(path=str(OUT / f"{name}-02-hash-cleared.png"))
    cases["hash_selected_work"] = s

    # 3) Navigate to work then reload
    page.evaluate("() => window.__PP_HERO__.goToWork(true)")
    page.wait_for_timeout(200)
    mid = state(page)
    assert mid["hash"] == "#selected-work"
    assert mid["scrollY"] > 100
    page.reload(wait_until="domcontentloaded")
    page.wait_for_function("() => Boolean(window.__PP_HERO__)", timeout=15000)
    page.wait_for_timeout(450)
    s = state(page)
    assert_fresh_hero(s, f"{name} reload-after-work")
    page.screenshot(path=str(OUT / f"{name}-03-reload-after-work.png"))
    cases["reload_after_work"] = s

    # 4) Scroll halfway then reload
    page.evaluate(
        """() => {
          const h = window.__PP_HERO__;
          const y = h.track.getBoundingClientRect().top + window.scrollY + h.distance * 0.5;
          window.scrollTo(0, y); h.render();
        }"""
    )
    page.wait_for_timeout(150)
    assert state(page)["scrollY"] > 50
    page.reload(wait_until="domcontentloaded")
    page.wait_for_function("() => Boolean(window.__PP_HERO__)", timeout=15000)
    page.wait_for_timeout(450)
    s = state(page)
    assert_fresh_hero(s, f"{name} reload-mid-scroll")
    cases["reload_mid"] = s

    # 5) Scroll to bottom then reload
    page.evaluate("() => window.scrollTo(0, document.body.scrollHeight)")
    page.wait_for_timeout(150)
    page.reload(wait_until="domcontentloaded")
    page.wait_for_function("() => Boolean(window.__PP_HERO__)", timeout=15000)
    page.wait_for_timeout(450)
    assert_fresh_hero(state(page), f"{name} reload-bottom")

    # 6–7) Flip tiles partial reveal then reload (coverage resets with fresh JS)
    page.mouse.move(200, 400)
    page.mouse.move(600, 420)
    page.wait_for_timeout(400)
    before_cov = page.evaluate("() => window.__PP_HERO__?.tiles?.getState?.()?.coverage || 0")
    page.reload(wait_until="domcontentloaded")
    page.wait_for_function("() => Boolean(window.__PP_HERO__)", timeout=15000)
    page.wait_for_timeout(500)
    s = state(page)
    assert_fresh_hero(s, f"{name} reload-after-tiles")
    after_cov = page.evaluate("() => window.__PP_HERO__?.tiles?.getState?.()?.coverage || 0")
    assert after_cov <= 0.001, after_cov
    cases["tiles_reload"] = {"before": before_cov, "after": after_cov}

    # 8) ?debug=1#selected-work — preserve query, drop hash
    fresh_goto(page, BASE + "?debug=1#selected-work")
    s = state(page)
    assert_fresh_hero(s, f"{name} debug-hash", expect_search="?debug=1")
    cases["debug_hash"] = s

    # 9) UTM + hash
    fresh_goto(page, BASE + "?utm_source=test&utm_campaign=phase16#home")
    s = state(page)
    assert_fresh_hero(s, f"{name} utm-hash", expect_search="?utm_source=test&utm_campaign=phase16")
    cases["utm_hash"] = s

    # 10) Normal internal nav after init still works
    fresh_goto(page, BASE)
    page.locator('a[href="#selected-work"]').first.click()
    page.wait_for_timeout(250)
    nav = state(page)
    assert nav["hash"] == "#selected-work"
    assert nav["scrollY"] > 100
    cases["internal_nav"] = nav

    # Reduced motion fresh load
    reduced = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
    fresh_goto(reduced, BASE + "#selected-work")
    rs = state(reduced)
    assert rs["hash"] == ""
    assert rs["scrollY"] == 0
    assert rs["theme"] == "hero"
    reduced.close()

    # Mobile
    mobile_kwargs = {"viewport": {"width": 390, "height": 844}}
    if name == "chromium":
        mobile_kwargs["is_mobile"] = True
        mobile_kwargs["has_touch"] = True
    mobile = browser.new_page(**mobile_kwargs)
    fresh_goto(mobile, BASE + "#selected-work")
    ms = state(mobile)
    assert ms["hash"] == ""
    assert ms["scrollY"] == 0
    mobile.close()

    results[name] = {"ok": not errors, "errors": errors, "cases": cases}
    page.close()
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
    print("scroll-reset regression OK")


if __name__ == "__main__":
    main()
