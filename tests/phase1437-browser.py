"""Playwright integration checks. Run only on an isolated local fixture database."""
import base64
import json
import os
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


assert os.getenv("PP_TELEGRAM_TEST_DB") == "1"
assert os.getenv("PP_DB_NAME") == "pp_webhook_test"
url = urlsplit(os.environ["PP_TEST_URL"])
assert url.scheme == "http" and url.hostname in ("127.0.0.1", "localhost")
origin = f"{url.scheme}://{url.netloc}"
console = origin + "/partner-console/"
visitor_api = origin + "/api/chat/index.php"
admin_api = console + "chat-api.php"
artifacts = Path(os.environ["PP_QA_ARTIFACTS"])
artifacts.mkdir(parents=True, exist_ok=True)


def login(page, username):
    page.goto(console)
    page.locator("input[name=username]").fill(username)
    page.locator("input[name=password]").fill(os.environ["PP_TEST_NEW_PASSWORD"])
    page.locator("form:has(input[name=password]) button[type=submit]").click()
    expect(page.locator("#pp-workspace")).to_have_attribute("data-page", "overview")


def track(page, errors):
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("response", lambda response: errors.append(f"{response.status} {urlsplit(response.url).path}")
            if response.url.startswith(origin) and response.status >= 400 else None)
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)


def assert_width(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")


def responsive(browser):
    metrics = []
    admin = browser.new_context(viewport={"width": 1366, "height": 900}, reduced_motion="reduce")
    panel = admin.new_page()
    login(panel, "reviewer")
    for theme in ("dark", "light"):
        panel.set_viewport_size({"width": 1366, "height": 900})
        panel.locator(f"[data-pp-theme] button[value={theme}]").click()
        expect(panel.locator("html")).to_have_attribute("data-theme", theme)
        for width in (320, 390, 768, 1024, 1366, 1920):
            errors = []
            admin_page = admin.new_page()
            admin_page.set_viewport_size({"width": width, "height": 900})
            track(admin_page, errors)
            admin_page.goto(console + "?page=settings&tab=notifications")
            expect(admin_page.locator("#pp-workspace")).to_have_attribute("data-page", "settings")
            expect(admin_page.locator("html")).to_have_attribute("data-theme", theme)
            assert_width(admin_page)
            admin_page.screenshot(path=artifacts / f"console-{theme}-{width}.png")
            admin_page.close()

            visitor = browser.new_context(viewport={"width": width, "height": 900},
                                          color_scheme=theme, reduced_motion="reduce")
            landing = visitor.new_page()
            landing.add_init_script("""
                window.qaShifts = [];
                new PerformanceObserver(list => {
                    for (const entry of list.getEntries()) if (!entry.hadRecentInput) qaShifts.push(entry.value);
                }).observe({type:'layout-shift', buffered:true});
            """)
            track(landing, errors)
            landing.goto(origin, wait_until="load")
            expect(landing.locator("h1")).to_be_visible()
            expect(landing.locator(".pp-chat-launch")).to_be_visible()
            assert_width(landing)
            assert landing.locator("title").text_content().strip()
            assert landing.locator("meta[name=description]").get_attribute("content")
            for link in landing.locator("#site-header a[href^='#']").evaluate_all("links => links.map(a => a.hash)"):
                assert landing.locator(link).count() == 1, link
            landing.screenshot(path=artifacts / f"landing-{theme}-{width}.png")
            metrics.append({"width": width, "theme": theme, **landing.evaluate("""() => {
                const nav = performance.getEntriesByType('navigation')[0];
                const resources = performance.getEntriesByType('resource').filter(r => r.name.startsWith(location.origin));
                return {loadMs: Math.round(nav.loadEventEnd), requests: resources.length,
                    transferBytes: resources.reduce((sum,r) => sum+r.transferSize,0),
                    observedShiftSum: qaShifts.reduce((sum,v)=>sum+v,0)};
            }""")})
            assert not errors, (width, theme, errors)
            visitor.close()
    admin.close()
    print("PASS 24 landing and console screenshots, six widths in two themes")
    print(json.dumps(metrics))


def workspace(browser):
    context = browser.new_context(viewport={"width": 1366, "height": 900}, reduced_motion="reduce")
    page = context.new_page()
    errors = []
    track(page, errors)
    login(page, "reviewer")
    page.evaluate("window.qaPersistentShell = document.querySelector('.live-shell')")
    for name in ("inquiries", "chat", "chat-contacts", "heatmaps", "sessions", "funnel", "settings"):
        page.locator(f'.live-nav[href="?page={name}"]').click()
        expect(page.locator("#pp-workspace")).to_have_attribute("data-page", name)
        assert page.evaluate("qaPersistentShell === document.querySelector('.live-shell')")
    for tab in ("telegram", "notifications"):
        page.locator(f'.pp-settings-tabs a[href$="tab={tab}"]').click()
        expect(page.locator(f'.pp-settings-tabs a[href$="tab={tab}"]')).to_have_attribute("aria-current", "page")
    page.go_back()
    expect(page).to_have_url(console + "?page=settings&tab=telegram")
    page.go_forward()
    expect(page).to_have_url(console + "?page=settings&tab=notifications")
    page.reload()
    expect(page.locator('.pp-settings-tabs a[href$="tab=notifications"]')).to_have_attribute("aria-current", "page")
    page.set_viewport_size({"width": 768, "height": 900})
    toggle = page.locator("[data-pp-menu-toggle]")
    toggle.click()
    expect(toggle).to_have_attribute("aria-expanded", "true")
    page.keyboard.press("Escape")
    expect(toggle).to_have_attribute("aria-expanded", "false")
    expect(toggle).to_be_focused()
    toggle.click()
    page.locator('.live-nav[href="?page=inquiries"]').click()
    expect(page.locator("#pp-workspace")).to_have_attribute("data-page", "inquiries")
    expect(toggle).to_have_attribute("aria-expanded", "false")
    assert_width(page)
    assert not errors, errors
    context.close()
    print("PASS console workspace navigation, history, refresh and mobile drawer")


def inquiry(browser):
    context = browser.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    page = context.new_page()
    errors = []
    track(page, errors)
    page.goto(origin)
    page.locator("#pp-ph-continue").click()
    preview = page.locator("#pp-ph-project-form button[type=submit]")
    page.locator("#pp-ph-brief").fill("QA inquiry submitted from the mobile landing.")
    page.locator("#pp-ph-name").fill("Browser QA inquiry")
    email = page.locator("#pp-ph-email")
    email.fill("invalid email")
    preview.click()
    expect(email).to_have_attribute("aria-invalid", "true")
    email.fill("inquiry@example.invalid")
    preview.click()
    with page.expect_response(lambda response: response.url == origin + "/api/inquiries/index.php") as post:
        page.locator("#pp-ph-send").click()
    assert post.value.status == 201
    result = post.value.json()
    assert re.fullmatch(r"PP-[0-9A-HJKMNP-TV-Z]{8}", result["reference"])
    expect(page.locator("#pp-ph-modal-reference")).to_have_text(result["reference"])
    page.keyboard.press("Escape")
    expect(page.locator("#pp-ph-reference")).to_have_text(result["reference"])

    scopes = page.evaluate("""async () => {
        const visitor = await navigator.serviceWorker.register('/chat-push-sw.js');
        const admin = await navigator.serviceWorker.register('/partner-console/chat-push-sw.js');
        await Promise.all([visitor.unregister(), admin.unregister()]);
        return [visitor.scope, admin.scope];
    }""")
    assert scopes == [origin + "/", console]
    assert not errors, errors
    context.close()
    print("PASS landing inquiry validation, confirmation and both service worker scopes")


def chat(browser):
    admin_ctx = browser.new_context(reduced_motion="reduce")
    second_ctx = browser.new_context(reduced_motion="reduce")
    visitor_ctx = browser.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce",
                                      permissions=["microphone"], is_mobile=True, has_touch=True)
    admin = admin_ctx.new_page()
    second = second_ctx.new_page()
    visitor = visitor_ctx.new_page()
    login(admin, "admin")
    login(second, "reviewer")
    visitor.goto(origin)
    visitor.locator(".pp-chat-launch").click()
    expect(visitor.locator(".pp-chat-panel")).to_have_js_property("open", True)
    assert visitor.locator(".pp-chat-panel").evaluate("panel => panel.matches(':modal')")
    registration = visitor.locator("[data-chat-start]")
    registration.locator("[name=name]").fill("Browser QA contact")
    registration.locator("[name=email]").fill("browser-qa@example.invalid")
    registration.locator("[name=phone]").fill("+1 416 555 0100")
    registration.locator("[type=checkbox]").check()
    registration.locator("[type=submit]").click()
    compose = visitor.locator("[data-chat-send]")
    expect(compose).to_be_visible()
    reference = visitor_ctx.request.get(visitor_api).json()["conversation"]["reference"]
    body = compose.locator("[name=body]")
    body.fill("QA visitor text")
    compose.locator("[type=submit]").click()
    expect(visitor.locator(".pp-chat-message").get_by_text("QA visitor text", exact=False)).to_be_visible()
    expect(admin.locator(".live-nav [data-chat-unread]")).not_to_have_text("0", timeout=15000)
    assert any(not item["read"] for item in visitor_ctx.request.get(visitor_api).json()["conversation"]["messages"]
               if item["body"] == "QA visitor text")
    visitor.locator("[data-chat-close]").click()
    expect(visitor.locator(".pp-chat-panel")).to_have_js_property("open", False)
    expect(visitor.locator(".pp-chat-launch")).to_be_focused()

    admin.goto(console + "?page=chat&reference=" + reference)
    expect(admin.locator(".lc-message").get_by_text("QA visitor text", exact=False)).to_be_visible()
    reply = admin.locator("[data-lc-compose]")
    reply.locator("[name=body]").fill("QA administrator text")
    reply.locator("[type=submit]").click()
    expect(admin.locator(".lc-message").get_by_text("QA administrator text", exact=False)).to_be_visible()
    details = second_ctx.request.get(admin_api, params={"reference": reference}).json()["conversation"]
    assert any(item["body"] == "QA administrator text" and not item["read"] for item in details["messages"])
    assert details["presence"]["online"]
    assert all(item["at"].endswith("Z") for item in details["messages"])

    visitor_tab = visitor_ctx.new_page()
    visitor_tab.goto(origin)
    expect(visitor_tab.locator(".pp-chat-unread")).to_have_text("1")
    visitor_tab.close()
    visitor.bring_to_front()
    offscreen = visitor.add_style_tag(content="""
        .pp-chat[data-open] .pp-chat-panel:modal { transform: translateY(100vh) !important; }
    """)
    visitor.locator(".pp-chat-launch").click()
    administrator_message = visitor.locator(".pp-chat-message").get_by_text("QA administrator text", exact=False)
    administrator_message.wait_for(state="attached")
    assert administrator_message.bounding_box()["y"] >= 844
    visitor.wait_for_timeout(500)
    status = visitor_ctx.request.get(visitor_api, params={"mode": "status"}).json()
    assert status["unread_visitor"] == 1, "Opening a fullscreen panel below the viewport must not mark messages read"
    offscreen.evaluate("style => style.remove()")
    expect(administrator_message).to_be_in_viewport()
    expect(visitor.locator(".pp-chat-unread")).to_have_text("0", timeout=12000)

    png = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==")
    compose.locator("[data-pcm-file]").set_input_files({"name": "pixel.png", "mimeType": "image/png", "buffer": png})
    expect(compose.locator("[data-pcm-preview]")).to_be_visible()
    compose.locator("[type=submit]").click()
    expect(admin.locator(".lc-message img")).to_be_visible(timeout=12000)

    compose.locator("[data-pcm-mic]").click()
    expect(compose.locator("[data-pcm-recording]")).to_be_visible()
    expect(compose.locator("[data-pcm-clock]")).not_to_have_text("0:00", timeout=6000)
    compose.locator("[data-pcm-stop]").click()
    expect(compose.locator("[data-pcm-preview]")).to_be_visible()
    compose.locator("[type=submit]").click()
    audio = admin.locator(".lc-message audio")
    expect(audio).to_have_count(1, timeout=12000)
    admin.get_by_role("button", name="Play voice message").click()
    admin.wait_for_function("() => document.querySelector('.lc-message audio').currentTime > 0")
    media = [item for item in visitor_ctx.request.get(visitor_api).json()["conversation"]["messages"] if item["media"]]
    assert {item["media"]["kind"] for item in media} == {"image", "voice"}
    anonymous = browser.new_context()
    for item in media:
        params = {"mode": "media", "id": item["id"]}
        assert admin_ctx.request.get(admin_api, params=params, headers={"Range": "bytes=0-7"}).status == 206
        assert second_ctx.request.get(admin_api, params=params).ok
        assert anonymous.request.get(admin_api, params=params).status == 401
        assert anonymous.request.get(visitor_api, params=params).status == 404
    anonymous.close()

    visitor_ctx.set_offline(True)
    body.fill("QA after network recovery")
    compose.locator("[type=submit]").click()
    expect(visitor.locator("[data-chat-error]")).to_be_visible()
    expect(body).to_have_value("QA after network recovery")
    visitor_ctx.set_offline(False)
    compose.locator("[type=submit]").click()
    expect(visitor.locator(".pp-chat-message").get_by_text("QA after network recovery", exact=False)).to_be_visible()
    admin.locator("[data-lc-open-profile]").click()
    admin.locator("[data-lc-revoke]").click()
    admin.locator("[data-lc-revoke-submit]").click()
    expect(registration).to_be_visible(timeout=12000)
    for item in media:
        assert visitor_ctx.request.get(visitor_api, params={"mode": "media", "id": item["id"]}).status == 404
    admin.goto(console + "?page=chat-contacts")
    expect(admin.get_by_text("Browser QA contact", exact=True).first).to_be_visible()
    for context in (admin_ctx, second_ctx, visitor_ctx):
        context.close()
    print("PASS mobile chat, two administrator sessions, two visitor tabs, receipts, media, offline retry and revocation")


def compatibility(browser):
    context = browser.new_context(viewport={"width": 1366, "height": 900}, reduced_motion="reduce")
    panel = context.new_page()
    errors = []
    track(panel, errors)
    def notification_poll(request):
        return request.url == admin_api + "?mode=notification"

    with panel.expect_request_finished(notification_poll) as loaded:
        login(panel, "reviewer")
    assert loaded.value.response().status == 200
    favicon = panel.locator("link[rel=icon]").get_attribute("href")
    assert favicon == "/partner-console/brand.svg"
    assert context.request.get(origin + favicon).ok
    for width in (390, 1366):
        panel.set_viewport_size({"width": width, "height": 900})
        with panel.expect_request_finished(notification_poll) as loaded:
            panel.goto(console + "?page=settings&tab=notifications")
        assert loaded.value.response().status == 200
        expect(panel.locator("#pp-workspace")).to_have_attribute("data-page", "settings")
        expect(panel.locator("[data-pn-settings]")).to_be_visible()
        assert_width(panel)
    assert not errors, errors
    context.close()

    for width in (390, 1366):
        context = browser.new_context(viewport={"width": width, "height": 900}, reduced_motion="reduce")
        landing = context.new_page()
        track(landing, errors)
        landing.goto(origin)
        expect(landing.locator("h1")).to_be_visible()
        assert_width(landing)
        landing.locator(".pp-chat-launch").click()
        expect(landing.locator("[data-chat-start]")).to_be_visible()
        expect(landing.locator(".pp-chat-panel")).to_have_js_property("open", True)
        landing.locator("[data-chat-close]").click()
        expect(landing.locator(".pp-chat-panel")).to_have_js_property("open", False)
        assert not errors, errors
        context.close()
    print(f"PASS {browser.browser_type.name} landing, chat dialog and console at 390 and 1366 px")


with sync_playwright() as playwright:
    engine = os.getenv("PP_QA_BROWSER", "chromium")
    browsers = {"chromium": playwright.chromium, "firefox": playwright.firefox, "webkit": playwright.webkit}
    options = {"channel": "chrome", "args": ["--use-fake-device-for-media-stream"]} if engine == "chromium" else {}
    browser = browsers[engine].launch(**options)
    for check in (responsive, workspace, inquiry, chat, compatibility):
        if not sys.argv[1:] or check.__name__ in sys.argv[1:]:
            check(browser)
