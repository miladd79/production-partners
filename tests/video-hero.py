"""Phase 01.9 interactive video hero regression (requires PHP-served BASE_URL).
Run: set BASE_URL=http://127.0.0.1:8765 && python tests/video-hero.py
"""
from __future__ import annotations

import json
import io
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops, ImageStat

ROOT = Path(__file__).resolve().parents[1]
BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:8765")
OUT = ROOT / "tests" / "video-hero-results.json"


def probe(page):
    return page.evaluate(
        """() => {
      const hero = window.__PP_HERO__;
      const photo = document.querySelector('#hero-photo');
      const video = document.querySelector('#hero-video');
      const host = document.querySelector('#flip-tiles-host');
      const d = hero?.getDiagnostics?.() || {};
      return {
        mode: document.querySelector('#hero-experience')?.dataset.heroMode || null,
        entrance: document.documentElement.dataset.entranceState || null,
        render: document.querySelector('#hero-experience')?.dataset.heroRender || null,
        photoOpacity: photo ? getComputedStyle(photo).opacity : null,
        photoFilter: photo ? getComputedStyle(photo).filter : null,
        hostOpacity: host ? getComputedStyle(host).opacity : null,
        hostStatus: host?.dataset.status || null,
        videoSrc: video?.currentSrc || video?.src || '',
        videoReadyState: video?.readyState ?? null,
        videoPaused: video?.paused ?? null,
        videoTime: video ? Number(video.currentTime.toFixed(3)) : null,
        media: d.heroMedia || null,
        flip: d.flipTiles || null,
        progress: d.progress,
        blackFlash: (() => {
          const stage = document.querySelector('#hero-stage');
          if (!stage) return true;
          const s = getComputedStyle(stage);
          return s.backgroundColor === 'rgb(0, 0, 0)' && Number(getComputedStyle(photo).opacity) < 0.05;
        })()
      };
    }"""
    )


def run():
    results = {"base": BASE_URL, "cases": []}
    with sync_playwright() as p:
        launch = {"args": ["--autoplay-policy=no-user-gesture-required", "--no-sandbox"]}
        exe = os.environ.get("CHROMIUM_EXECUTABLE")
        if exe:
            launch["executable_path"] = exe
        else:
            launch["channel"] = "chrome"
        browser = p.chromium.launch(**launch)

        # Desktop: poster first, then live video tiles, handoff capture, reverse.
        page = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="no-preference")
        page.goto(BASE_URL, wait_until="domcontentloaded")
        first = probe(page)
        assert first["mode"] == "video", first
        assert first["entrance"] in ("running", "complete"), first
        assert first["photoOpacity"] not in (None, "0"), first
        assert not first["blackFlash"], first
        page.wait_for_function("() => Boolean(window.__PP_HERO__)", timeout=10000)
        page.wait_for_function(
            """() => {
          const v = document.querySelector('#hero-video');
          return Boolean(v && v.currentSrc && v.readyState >= 2);
        }""",
            timeout=20000,
        )
        page.wait_for_timeout(800)
        ready = probe(page)
        assert ready["videoSrc"], ready
        assert "hero-desktop-v6.1-web.mp4" in ready["videoSrc"], ready
        assert ready["media"] and ready["media"]["video"]["frameReady"] is True, ready
        # Retired tile engine must not be present in the active application.
        assert ready["flip"] is None and ready["hostStatus"] is None, ready
        assert ready["photoFilter"] == "none" and ready["render"] == "css-video", ready
        assert page.evaluate("getComputedStyle(document.querySelector('#hero-video')).filter") == "none"

        distance = page.evaluate(
            "() => parseFloat(getComputedStyle(document.querySelector('#hero-experience')).getPropertyValue('--scroll-distance')) || 0"
        )
        assert distance > 0, distance
        # During panel separation the video must keep advancing (no freeze handoff).
        page.evaluate("(y) => scrollTo(0, y)", round(distance * 0.22))
        page.wait_for_timeout(200)
        t1 = page.evaluate("() => document.querySelector('#hero-video')?.currentTime || 0")
        page.wait_for_timeout(700)
        mid = probe(page)
        t2 = mid.get("videoTime") or 0
        assert mid["media"]["handoffState"] in ("live", "live-panels", "suspended", "fallback-poster"), mid
        assert t2 > t1 + 0.1, {"t1": t1, "t2": t2, "mid": mid}
        assert mid["media"].get("livePanels") is not None or mid["media"]["handoffState"] == "live", mid

        # Prove that the *visible pixels*, not merely the video clock, change.
        # V2 has reliably moving office footage around 10–13 seconds.
        page.evaluate("""async (y) => {
          scrollTo({top:y, behavior:'instant'});
          const v = document.querySelector('#hero-video');
          v.currentTime = 10;
          await new Promise(resolve => v.addEventListener('seeked', resolve, {once:true}));
        }""", round(distance * 0.35))
        page.wait_for_function("""() => {
          const panels = window.__PP_HERO__?.livePanels;
          return panels?.running && panels.canvases.length === 4 &&
            panels.canvases.every(c => !c.hidden && getComputedStyle(c).display !== 'none');
        }""", timeout=10000)
        page.wait_for_timeout(200)
        def card_regions():
            return page.evaluate("""() => Array.from(document.querySelectorAll('.card-front')).map(f => {
              const r = f.getBoundingClientRect();
              return {x:Math.ceil(r.x+r.width*.2), y:Math.ceil(r.y+r.height*.2),
                      width:Math.floor(r.width*.6), height:Math.floor(r.height*.6)};
            })""")
        hidden = page.evaluate("""() => Array.from(document.querySelectorAll('[data-hero-panel-src]')).map(i => ({hidden:i.hidden,display:getComputedStyle(i).display}))""")
        assert len(hidden) == 4 and all(i['hidden'] and i['display']=='none' for i in hidden), hidden
        regions = card_regions()
        sizes_before = page.evaluate("window.__PP_HERO__.livePanels.getDiagnostics().resizeCount")
        assert len(regions) == 4 and all(r['width'] > 10 and r['height'] > 10 for r in regions), regions
        before_time = page.evaluate("document.querySelector('#hero-video').currentTime")
        before = [page.screenshot(clip=r) for r in regions]
        page.wait_for_timeout(700)
        after = [page.screenshot(clip=r) for r in regions]
        after_time = page.evaluate("document.querySelector('#hero-video').currentTime")
        assert page.evaluate("window.__PP_HERO__.livePanels.getDiagnostics().resizeCount") == sizes_before
        assert card_regions() == regions, 'Card geometry moved during pixel comparison'
        assert after_time > before_time + 0.1, (before_time, after_time)
        differences = []
        for a, b in zip(before, after):
            diff = ImageChops.difference(Image.open(io.BytesIO(a)).convert('RGB'), Image.open(io.BytesIO(b)).convert('RGB'))
            differences.append(sum(ImageStat.Stat(diff).mean) / 3)
        assert all(d > 0.5 for d in differences), {'visible_card_pixel_differences': differences}
        results['live_card_pixel_differences'] = differences

        # Mid-rotation: visible front faces still show live video.
        page.evaluate("(y) => scrollTo(0, y)", round(distance * 0.5))
        page.wait_for_timeout(200)
        rot_t1 = page.evaluate("() => document.querySelector('#hero-video')?.currentTime || 0")
        page.wait_for_timeout(600)
        rot = probe(page)
        rot_t2 = rot.get("videoTime") or 0
        faces = rot["media"].get("visibleVideoFaces")
        if faces and faces > 0:
            assert rot_t2 > rot_t1 + 0.1, {"rot_t1": rot_t1, "rot_t2": rot_t2, "rot": rot}
            assert rot["videoPaused"] is False, rot

        # After all fronts rotate away, decoder may suspend while preserving timestamp.
        page.evaluate("(y) => scrollTo(0, y)", round(distance * 0.85))
        page.wait_for_timeout(400)
        late = probe(page)

        page.evaluate("() => scrollTo(0, 0)")
        page.wait_for_timeout(500)
        back = probe(page)
        assert back["progress"] in (0, 0.0, None) or float(back["progress"] or 0) < 0.02, back
        results["cases"].append(
            {"name": "desktop-live-panels-reverse", "ready": ready, "mid": mid, "rot": rot, "late": late, "back": back}
        )
        page.close()

        # Mobile lite source selection + no horizontal overflow.
        page = browser.new_page(
            viewport={"width": 390, "height": 844},
            is_mobile=True,
            has_touch=True,
            reduced_motion="no-preference",
        )
        page.goto(BASE_URL, wait_until="domcontentloaded")
        page.wait_for_timeout(2200)
        mobile = probe(page)
        assert mobile["mode"] == "video", mobile
        assert "hero-mobile-v6.1-lite.mp4" in (mobile["videoSrc"] or ""), mobile
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        results["cases"].append({"name": "mobile-lite", "probe": mobile})
        page.close()

        # Reduced motion: poster only, no forced video play requirement.
        page = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
        page.goto(BASE_URL, wait_until="domcontentloaded")
        page.wait_for_timeout(800)
        reduced = probe(page)
        assert reduced["entrance"] == "complete", reduced
        assert reduced["media"]["video"]["status"] == "skipped", reduced
        assert reduced["photoOpacity"] not in (None, "0"), reduced
        results["cases"].append({"name": "reduced-motion", "probe": reduced})
        page.close()

        # Immediate scroll before video readiness.
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.goto(BASE_URL, wait_until="domcontentloaded")
        page.mouse.wheel(0, 1200)
        page.wait_for_timeout(200)
        early = probe(page)
        assert not early["blackFlash"], early
        assert early["photoOpacity"] not in (None, "0"), early
        results["cases"].append({"name": "early-scroll", "probe": early})
        page.close()

        browser.close()

    OUT.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print("PASS video hero regressions")
    print(json.dumps({k: v.get("name") if isinstance(v, dict) else v for k, v in {"count": len(results["cases"])}.items()}))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(run())
    except Exception as exc:
        print("FAIL", exc)
        raise
