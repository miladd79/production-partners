"""Phase 01.5 — floating glass header + initial-paint regression."""
from __future__ import annotations

import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "tests" / "artifacts" / "glass-header"
OUT.mkdir(parents=True, exist_ok=True)
BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:8000/")


def launch_kwargs():
    kwargs = {"args": ["--no-sandbox"]}
    exe = os.environ.get("CHROMIUM_EXECUTABLE")
    if exe:
        kwargs["executable_path"] = exe
    else:
        kwargs["channel"] = "chrome"
    return kwargs


def header_snapshot(page):
    return page.evaluate(
        """() => {
          const header = document.querySelector('#site-header');
          const shell = header?.querySelector('.header-shell');
          if (!header || !shell) return null;
          const hs = getComputedStyle(header);
          const ss = getComputedStyle(shell);
          const rect = header.getBoundingClientRect();
          return {
            theme: header.getAttribute('data-header-theme'),
            bodyJs: document.body.classList.contains('js'),
            position: hs.position,
            top: hs.top,
            headerBg: hs.backgroundColor,
            shellBg: ss.backgroundColor,
            shellRadius: ss.borderRadius,
            shellBlur: ss.backdropFilter || ss.webkitBackdropFilter || '',
            width: Math.round(rect.width),
            height: Math.round(shell.getBoundingClientRect().height),
            left: Math.round(rect.left),
            fullBleed: rect.left <= 1
          };
        }"""
    )


def assert_glass(snap, label):
    assert snap, f"{label}: missing header"
    assert snap["position"] == "fixed", (label, snap["position"])
    assert snap["theme"] in ("hero", "split", "light"), (label, snap["theme"])
    assert not snap["fullBleed"], f"{label}: header should float inset, left={snap['left']}"
    assert "px" in (snap["shellRadius"] or ""), (label, snap["shellRadius"])
    assert snap["headerBg"] in ("rgba(0, 0, 0, 0)", "transparent", "rgba(0,0,0,0)"), (
        label,
        snap["headerBg"],
    )
    # Old FOUC solid fill was #171a17.
    assert "23, 26, 23" not in (snap["shellBg"] or ""), (label, snap["shellBg"])


def run_browser(name, playwright, results):
    if name == "chromium":
        browser = playwright.chromium.launch(**launch_kwargs())
    elif name == "firefox":
        browser = playwright.firefox.launch()
    else:
        browser = playwright.webkit.launch()

    errors = []

    # CSS-only first paint (JS disabled) — must already be floating glass, not black bar.
    before_page = browser.new_page(viewport={"width": 1440, "height": 900}, java_script_enabled=False)
    before_page.goto(BASE_URL, wait_until="load")
    before_page.wait_for_timeout(200)
    before = header_snapshot(before_page)
    before_page.screenshot(path=str(OUT / f"{name}-01-before-js.png"))
    assert_glass(before, f"{name} before-js")
    assert before["theme"] == "hero"
    assert before["bodyJs"] is False
    before_page.close()

    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE_URL, wait_until="networkidle")
    page.wait_for_timeout(500)
    after = header_snapshot(page)
    page.screenshot(path=str(OUT / f"{name}-02-after-js.png"))
    assert_glass(after, f"{name} after-js")
    assert after["bodyJs"] is True
    assert abs(before["height"] - after["height"]) <= 6, (before["height"], after["height"])
    assert abs(before["width"] - after["width"]) <= 12, (before["width"], after["width"])

    page.evaluate(
        """() => {
          const h = window.__PP_HERO__;
          if (!h?.motion) return false;
          const y = window.scrollY + h.track.getBoundingClientRect().top + h.distance * 0.45;
          window.scrollTo(0, y); h.render();
          return true;
        }"""
    )
    page.wait_for_timeout(140)
    split = header_snapshot(page)
    page.screenshot(path=str(OUT / f"{name}-03-theme-split.png"))
    assert split["theme"] == "split", split

    page.evaluate(
        """() => {
          const h = window.__PP_HERO__;
          if (!h?.motion) return false;
          const y = window.scrollY + h.track.getBoundingClientRect().top + h.distance;
          window.scrollTo(0, y); h.render();
          return true;
        }"""
    )
    page.wait_for_timeout(160)
    light = header_snapshot(page)
    page.screenshot(path=str(OUT / f"{name}-04-theme-light.png"))
    assert light["theme"] == "light", light

    page.evaluate("() => { scrollTo(0,0); window.__PP_HERO__?.render(); }")
    page.wait_for_timeout(140)
    assert header_snapshot(page)["theme"] == "hero"

    mobile_kwargs = {"viewport": {"width": 390, "height": 844}}
    if name == "chromium":
        mobile_kwargs["is_mobile"] = True
        mobile_kwargs["has_touch"] = True
    mobile = browser.new_page(**mobile_kwargs)
    mobile.goto(BASE_URL, wait_until="networkidle")
    mobile.wait_for_timeout(300)
    assert_glass(header_snapshot(mobile), f"{name} mobile")
    mobile.locator(".menu-toggle").click()
    assert mobile.locator("#site-nav").evaluate("e => e.classList.contains('is-open')")
    mobile.screenshot(path=str(OUT / f"{name}-05-mobile-menu.png"))
    mobile.keyboard.press("Escape")
    assert not mobile.locator("#site-nav").evaluate("e => e.classList.contains('is-open')")
    assert mobile.evaluate("() => document.documentElement.scrollWidth - innerWidth") <= 1
    mobile.close()

    noscript = browser.new_page(viewport={"width": 1440, "height": 900}, java_script_enabled=False)
    noscript.goto(BASE_URL, wait_until="load")
    noscript.wait_for_timeout(200)
    assert_glass(header_snapshot(noscript), f"{name} no-js")
    noscript.screenshot(path=str(OUT / f"{name}-06-no-js.png"))
    assert noscript.locator("#site-nav a").count() >= 3
    noscript.close()

    reduced = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
    reduced.goto(BASE_URL, wait_until="networkidle")
    reduced.wait_for_timeout(250)
    assert_glass(header_snapshot(reduced), f"{name} reduced")
    reduced.close()

    results[name] = {
        "ok": not errors,
        "errors": errors,
        "before_js": before,
        "after_js": after,
        "split": split,
        "light": light,
        "screenshots": sorted(p.name for p in OUT.glob(f"{name}-*.png")),
    }
    page.close()
    browser.close()


def main():
    results = {"base_url": BASE_URL, "browsers": {}}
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
    print("glass-header regression OK")


if __name__ == "__main__":
    main()
