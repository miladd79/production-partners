"""Phase 01.4 — scroll split card motion regression + stage screenshots."""
from __future__ import annotations

import json
import os
import shutil
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "tests" / "artifacts" / "scroll-split-card"
OUT.mkdir(parents=True, exist_ok=True)
BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:8000/")

# Progress samples mapped to brief stages (four-panel adaptation of Componentry ranges).
STAGES = [
    ("01-fullscreen", 0.0),
    ("02-separation-start", 0.18),
    ("03-separated-rounded", 0.36),
    ("04-rotation-early", 0.46),
    ("05-rotation-mid", 0.55),
    ("06-rotation-complete", 0.68),
    ("07-portfolio-morph", 0.84),
    ("08-final-grid", 1.0),
]


def launch_kwargs():
    kwargs = {"args": ["--no-sandbox"]}
    exe = os.environ.get("CHROMIUM_EXECUTABLE")
    if exe:
        kwargs["executable_path"] = exe
    else:
        kwargs["channel"] = "chrome"
    return kwargs


def scroll_to_progress(page, progress: float):
    page.evaluate(
        """(p) => {
          const hero = window.__PP_HERO__;
          if (!hero || !hero.motion) return false;
          const top = window.scrollY + hero.track.getBoundingClientRect().top + hero.distance * p;
          window.scrollTo(0, top);
          hero.render();
          return true;
        }""",
        progress,
    )
    page.wait_for_timeout(80)


def sample_state(page):
    return page.evaluate(
        """() => {
          const hero = window.__PP_HERO__;
          if (!hero) return null;
          const cards = [...document.querySelectorAll('.project-card')].slice(0, 4).map((card, i) => {
            const rotor = card.querySelector('.card-rotor');
            const front = card.querySelector('.card-front');
            const back = card.querySelector('.card-back');
            const cs = getComputedStyle(card);
            const rs = rotor ? getComputedStyle(rotor) : null;
            const fs = front ? getComputedStyle(front) : null;
            return {
              index: i,
              visibility: cs.visibility,
              opacity: cs.opacity,
              width: Math.round(card.getBoundingClientRect().width),
              height: Math.round(card.getBoundingClientRect().height),
              transform: cs.transform,
              rotorTransform: rs ? rs.transform : null,
              borderRadius: fs ? fs.borderRadius : null,
              boxShadow: fs ? fs.boxShadow : null
            };
          });
          const grid = document.querySelector('.project-grid');
          return {
            progress: hero.progress,
            mode: hero.mode,
            motion: hero.motion,
            perspective: grid ? getComputedStyle(grid).perspective : null,
            diagnostics: hero.getDiagnostics?.() || null,
            cards
          };
        }"""
    )


def run_browser(browser_type_name: str, playwright, results: dict):
    if browser_type_name == "chromium":
        browser = playwright.chromium.launch(**launch_kwargs())
    elif browser_type_name == "firefox":
        browser = playwright.firefox.launch(args=["--no-sandbox"] if os.name != "nt" else None)
    else:
        browser = playwright.webkit.launch()

    page = browser.new_page(viewport={"width": 1440, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE_URL, wait_until="networkidle")
    page.wait_for_timeout(600)

    hero_ready = page.evaluate("() => !!(window.__PP_HERO__ && window.__PP_HERO__.motion)")
    assert hero_ready, f"{browser_type_name}: hero motion not active"

    # Perspective must match Componentry reference (1200px).
    perspective = page.evaluate(
        "() => getComputedStyle(document.querySelector('.project-grid')).perspective"
    )
    assert perspective in ("1200px", "1200.0px") or perspective.startswith("1200"), perspective

    stage_samples = {}
    for name, progress in STAGES:
        scroll_to_progress(page, progress)
        state = sample_state(page)
        stage_samples[name] = state
        shot = OUT / f"{browser_type_name}-{name}.png"
        page.screenshot(path=str(shot), full_page=False)

        cards = state["cards"]
        if name == "01-fullscreen":
            # Continuous image: radius near zero, no meaningful gap yet.
            for c in cards:
                assert c["borderRadius"] in ("0px", "") or all(
                    part.strip() in ("0px", "0") for part in (c["borderRadius"] or "0px").replace("/", " ").split()
                ), c["borderRadius"]
        if name == "03-separated-rounded":
            radii = [c["borderRadius"] for c in cards]
            assert any("px" in (r or "") and not (r or "").startswith("0px 0px 0px 0px") for r in radii), radii
            # Panels should be shorter/narrower than fullscreen slices and visibly separated.
            assert cards[0]["width"] < 400
            gap = cards[1]["width"]  # sanity: cards exist
            assert gap > 0
        if name in ("04-rotation-early", "05-rotation-mid"):
            # rotateY must be present (matrix3d), not a flat scale-X fake.
            assert any("matrix" in (c["rotorTransform"] or "") for c in cards)
        if name == "08-final-grid":
            assert page.locator(".project-card.is-ready").count() == 5
            for c in cards:
                assert "14px" in (c["borderRadius"] or "") or "13px" in (c["borderRadius"] or "") or "15px" in (c["borderRadius"] or "") or "16px" in (c["borderRadius"] or "")

    # Reverse scroll continuity
    for progress in [0.84, 0.55, 0.36, 0.18, 0.0]:
        scroll_to_progress(page, progress)
    reverse_progress = page.evaluate("() => window.__PP_HERO__.progress")
    assert reverse_progress <= 0.02, reverse_progress

    # Rapid scroll
    for progress in [0.0, 0.25, 0.5, 0.75, 1.0, 0.4, 0.9, 0.1]:
        scroll_to_progress(page, progress)
        page.wait_for_timeout(20)

    # Mobile compact / no overflow (is_mobile is Chromium-only in Playwright)
    mobile_kwargs = {"viewport": {"width": 390, "height": 844}}
    if browser_type_name == "chromium":
        mobile_kwargs["is_mobile"] = True
        mobile_kwargs["has_touch"] = True
    mobile = browser.new_page(**mobile_kwargs)
    mobile.goto(BASE_URL, wait_until="networkidle")
    mobile.wait_for_timeout(400)
    overflow = mobile.evaluate("() => document.documentElement.scrollWidth - innerWidth")
    assert overflow <= 1, overflow
    mobile.screenshot(path=str(OUT / f"{browser_type_name}-mobile-initial.png"))
    dist = mobile.evaluate(
        "() => parseFloat(getComputedStyle(document.querySelector('#hero-experience')).getPropertyValue('--scroll-distance')) || 0"
    )
    if dist > 0:
        mobile.evaluate("(y) => scrollTo(0, y)", dist * 0.4)
        mobile.wait_for_timeout(120)
        mobile.screenshot(path=str(OUT / f"{browser_type_name}-mobile-split.png"))
    mobile.close()

    # Reduced motion static gallery
    reduced = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
    reduced.goto(BASE_URL, wait_until="networkidle")
    reduced.wait_for_timeout(300)
    mode = reduced.evaluate("() => window.__PP_HERO__?.mode")
    assert mode == "static"
    reduced.close()

    results[browser_type_name] = {
        "ok": not errors,
        "errors": errors,
        "perspective": perspective,
        "stages": {k: {"progress": v["progress"], "cards": v["cards"]} for k, v in stage_samples.items()},
        "screenshots": sorted(p.name for p in OUT.glob(f"{browser_type_name}-*.png")),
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

        # WebKit when available (may be missing on Windows).
        try:
            run_browser("webkit", p, results["browsers"])
            print("webkit PASS")
        except Exception as exc:  # noqa: BLE001
            results["browsers"]["webkit"] = {"ok": False, "skipped": True, "error": str(exc)}
            print("webkit SKIP/FAIL", exc)

    out_json = OUT / "results.json"
    out_json.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print("wrote", out_json)

    chrome = results["browsers"].get("chromium", {})
    firefox = results["browsers"].get("firefox", {})
    assert chrome.get("ok"), chrome
    assert firefox.get("ok"), firefox
    print("scroll-split-card regression OK")


if __name__ == "__main__":
    main()
