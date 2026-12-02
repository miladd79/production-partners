"""Use two independent loopback PHP servers sharing a disposable database."""
from concurrent.futures import ThreadPoolExecutor
import http.cookiejar
import http.cookies
import json
import os
import re
import secrets
from threading import Barrier
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPCookieProcessor, Request, build_opener, urlopen


assert os.getenv("PP_TELEGRAM_TEST_DB") == "1"
assert os.getenv("PP_DB_NAME") == "pp_webhook_test"


def origin(value):
    url = urlsplit(value)
    assert url.scheme == "http" and url.hostname in ("127.0.0.1", "localhost")
    return f"{url.scheme}://{url.netloc}"


first = origin(os.environ["PP_TEST_URL"])
second = origin(os.environ["PP_QA_SECONDARY_URL"])
assert first != second and urlsplit(first).hostname == urlsplit(second).hostname
chat_path = "/api/chat/index.php"
with urlopen(first + chat_path, timeout=10) as response:
    cookies = http.cookies.SimpleCookie(response.headers["Set-Cookie"])
    session = cookies["PP_CHAT"].value


def parallel(path, payload, chat=False):
    barrier = Barrier(2, timeout=5)

    def post(base):
        headers = {"Content-Type": "application/json", "Origin": base}
        headers["User-Agent"] = "Mozilla/5.0 QA Chrome/120"
        if chat:
            headers["Cookie"] = f"PP_CHAT={session}"
        request = Request(base + path, data=json.dumps(payload).encode(), headers=headers)
        barrier.wait()
        with urlopen(request, timeout=15) as result:
            return result.status, json.load(result)

    with ThreadPoolExecutor(max_workers=2) as pool:
        return list(pool.map(post, (first, second)))


inquiries = parallel("/api/inquiries/index.php", {
    "request_key": secrets.token_hex(16), "name": "Concurrent QA", "email": "concurrency@example.invalid",
    "brief": "Two independent disposable HTTP requests.", "services": ["Print"],
})
assert sorted(code for code, _ in inquiries) == [200, 201]
assert inquiries[0][1] == inquiries[1][1]
print("PASS concurrent inquiries return one stored reference")

conversations = parallel(chat_path, {
    "action": "start", "name": "Concurrent Chat QA", "email": "chat-concurrency@example.invalid",
    "phone": "+1 416 555 0100", "notice": True,
}, chat=True)
reference = conversations[0][1]["conversation"]["reference"]
assert all(code == 200 and result["conversation"]["reference"] == reference for code, result in conversations)
print("PASS simultaneous registration shares one conversation")

messages = parallel(chat_path, {
    "action": "send", "reference": reference, "body": "One canonical concurrent message",
    "request_id": secrets.token_hex(16),
}, chat=True)
for code, result in messages:
    assert code == 200 and len(result["conversation"]["messages"]) == 1
    assert result["conversation"]["messages"][0]["body"] == "One canonical concurrent message"
assert messages[0][1] == messages[1][1]
print("PASS concurrent duplicate sends persist one message")

token, visitor = secrets.token_hex(32), secrets.token_hex(32)
grants = parallel("/api/analytics/index.php", {"action": "grant", "token": token, "visitor": visitor})
assert all(code == 200 and result["ok"] for code, result in grants)
print("PASS concurrent analytics consent grants")

barrier = Barrier(2, timeout=5)


def login(base):
    endpoint = base + "/partner-console/"
    client = build_opener(HTTPCookieProcessor(http.cookiejar.CookieJar()))
    with client.open(endpoint, timeout=10) as response:
        form = response.read().decode()
    csrf = re.search(r'name="csrf" value="([a-f0-9]{64})"', form)[1]
    data = urlencode({"action": "login", "csrf": csrf, "username": "reviewer",
                      "password": os.environ["PP_TEST_NEW_PASSWORD"]}).encode()
    barrier.wait()
    with client.open(endpoint, data=data, timeout=15) as response:
        return 'id="pp-workspace" data-page="overview"' in response.read().decode()


with ThreadPoolExecutor(max_workers=2) as pool:
    assert all(pool.map(login, (first, second)))
print("PASS two concurrent sign-ins reach authenticated Overview")
