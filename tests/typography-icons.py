"""Phase 01.7 — typography, glass eyebrow, SVG icons regression."""
from __future__ import annotations

import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "tests" / "artifacts" / "typography-icons"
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


def typography_state(page):
    return page.evaluate(
        """() => {
          const title = document.querySelector('#hero-title');
          const lines = [...document.querySelectorAll('#hero-title .hero-line-inner')];
          const pill = document.querySelector('.hero-eyebrow-pill');
          const desc = document.querySelector('.hero-description');
          const primary = document.querySelector('.button-cta-primary');
          const secondary = document.querySelector('.text-link');
          const cs = (el) => el ? getComputedStyle(el) : null;
          const t = cs(title);
          const p = cs(pill);
          const d = cs(desc);
          const b = cs(primary);
          return {
            displayFont: t?.fontFamily || '',
            bodyFont: d?.fontFamily || '',
            navFont: cs(document.querySelector('.site-nav a'))?.fontFamily || '',
            titleSize: t?.fontSize,
            lineWeights: lines.map((el) => cs(el)?.fontWeight),
            lineColors: lines.map((el) => cs(el)?.color),
            emphasisScale: lines[2] ? (lines[2].getBoundingClientRect().height / Math.max(1, lines[0].getBoundingClientRect().height)) : null,
            pillRadius: p?.borderRadius,
            pillBlur: p?.backdropFilter || p?.webkitBackdropFilter || '',
            pillHasTiles: !!document.querySelector('.hero-eyebrow-motif .pp-icon--tiles'),
            descMaxWidth: d?.maxWidth,
            primaryHasIcon: !!primary?.querySelector('.pp-icon'),
            secondaryHasIcon: !!secondary?.querySelector('.pp-icon'),
            headerHasExternal: !!document.querySelector('.nav-external .pp-icon'),
            menuHasSvg: !!document.querySelector('.menu-toggle .pp-icon'),
            overflow: document.documentElement.scrollWidth - innerWidth,
            fonts: document.fonts ? [...document.fonts].filter(f => /Space Grotesk|Manrope/i.test(f.family)).map(f => f.family + ':' + f.status) : []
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
    samples = {}
    viewports = [
        ("desktop-1440", 1440, 900),
        ("laptop-1366", 1366, 768),
        ("compact-height", 1280, 550),
        ("tablet", 768, 1024),
        ("mobile", 390, 844),
        ("narrow", 360, 640),
    ]

    for label, w, h in viewports:
        page = browser.new_page(viewport={"width": w, "height": h})
        page.on("pageerror", lambda e: errors.append(f"{label}:{e}"))
        page.goto(BASE, wait_until="networkidle")
        page.wait_for_timeout(700)
        # Wait for fonts when available
        page.evaluate("() => document.fonts ? document.fonts.ready : Promise.resolve()")
        page.wait_for_timeout(200)
        snap = typography_state(page)
        assert "Space Grotesk" in snap["displayFont"], (label, snap["displayFont"])
        assert "Manrope" in snap["bodyFont"], (label, snap["bodyFont"])
        assert "Manrope" in snap["navFont"], (label, snap["navFont"])
        assert snap["lineWeights"][0] in ("400", "normal"), snap["lineWeights"]
        assert snap["lineWeights"][2] in ("700", "bold"), snap["lineWeights"]
        assert snap["pillHasTiles"]
        assert "999px" in (snap["pillRadius"] or "") or "500px" in (snap["pillRadius"] or "")
        assert snap["primaryHasIcon"] and snap["secondaryHasIcon"] and snap["headerHasExternal"]
        assert snap["overflow"] <= 1, (label, snap["overflow"])
        if label.startswith("desktop") and snap["emphasisScale"]:
            assert snap["emphasisScale"] >= 1.03, snap["emphasisScale"]
        page.screenshot(path=str(OUT / f"{name}-{label}-hero.png"))
        samples[label] = snap
        page.close()

    # Hover CTA + light theme + reduced motion + portfolio
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.goto(BASE, wait_until="networkidle")
    page.wait_for_timeout(500)
    page.locator(".button-cta-primary").hover()
    page.screenshot(path=str(OUT / f"{name}-cta-hover.png"))
    page.evaluate(
        """() => {
          const h = window.__PP_HERO__;
          if (!h?.motion) return;
          window.scrollTo(0, h.track.getBoundingClientRect().top + window.scrollY + h.distance);
          h.render();
        }"""
    )
    page.wait_for_timeout(200)
    page.screenshot(path=str(OUT / f"{name}-portfolio-light-header.png"))
    theme = page.locator("#site-header").get_attribute("data-header-theme")
    assert theme == "light", theme
    page.close()

    reduced = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
    reduced.goto(BASE, wait_until="networkidle")
    reduced.wait_for_timeout(400)
    assert "Space Grotesk" in typography_state(reduced)["displayFont"]
    reduced.screenshot(path=str(OUT / f"{name}-reduced.png"))
    reduced.close()

    # Mobile menu icons
    mobile_kwargs = {"viewport": {"width": 390, "height": 844}}
    if name == "chromium":
        mobile_kwargs["is_mobile"] = True
        mobile_kwargs["has_touch"] = True
    mobile = browser.new_page(**mobile_kwargs)
    mobile.goto(BASE, wait_until="networkidle")
    mobile.wait_for_timeout(300)
    assert mobile.locator(".menu-toggle .pp-icon--menu").count() >= 1
    mobile.locator(".menu-toggle").click()
    assert mobile.locator("#site-nav").evaluate("e => e.classList.contains('is-open')")
    mobile.screenshot(path=str(OUT / f"{name}-mobile-menu.png"))
    mobile.close()

    results[name] = {"ok": not errors, "errors": errors, "samples": samples}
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
    print("typography-icons regression OK")


if __name__ == "__main__":
    main()
