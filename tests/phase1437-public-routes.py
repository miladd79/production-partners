"""Verify the documented route allowlist on a local server."""
import os
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import urlopen


url = urlsplit(os.environ["PP_TEST_URL"])
assert url.scheme in ("http", "https") and url.hostname in ("127.0.0.1", "localhost")
origin = f"{url.scheme}://{url.netloc}"


def status(path):
    try:
        with urlopen(origin + path, timeout=10) as response:
            return response.status
    except HTTPError as error:
        return error.code


for path in (
    "/", "/index.php", "/partner-console/", "/partner-console/console.css",
    "/chat-push-sw.js", "/partner-console/chat-push-sw.js",
    "/assets/css/main.css", "/assets/images/iasidea-brand.svg", "/api/chat/?mode=status",
):
    assert status(path) == 200, path
for path in (
    "/README.md", "/package-lock.json", "/dev/push-composer.json", "/dev/public-router.php",
    "/tests/console-core-test.php", "/partner-console/live.php",
    "/assets/vendor/flip-tiles/README.md",
):
    assert status(path) == 404, path
assert status("/api/inquiries/") == 405
print("17 public and private route checks passed.")
