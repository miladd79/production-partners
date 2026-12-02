"""Exercise reconnection of a live worker using the dedicated local Docker fixture."""
import json
import os
from queue import Queue
import subprocess
from threading import Thread
import time


assert os.getenv("PP_TELEGRAM_TEST_DB") == "1"
assert os.getenv("PP_DB_NAME") == "pp_webhook_test"
assert os.getenv("PP_DB_HOST") == "127.0.0.1" and os.getenv("PP_DB_PORT") == "33337"
assert os.getenv("PP_DB_USER") == "qa_app"
php = os.environ.get("PP_QA_PHP", "php")
sql_command = ["docker", "exec", "pp-phase1437-qa", "mariadb", "--user=root", "--batch",
               "--skip-column-names", "--execute"]


def sql(query):
    return subprocess.check_output(sql_command + [query], text=True, timeout=10).strip()


assert sql("SELECT COUNT(*) FROM pp_webhook_test.telegram_integration WHERE token_cipher IS NOT NULL") == "0"
assert sql("SELECT COUNT(*) FROM pp_webhook_test.chat_push_subscriptions") == "0"


def worker(kind, expected):
    process = subprocess.Popen([php, "dev/console-admin.php", kind + "-worker"],
                               stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
                               env={**os.environ, "PP_TELEGRAM_WORKER_ENABLED": "1"})
    lines = Queue()

    def watch(stream, source):
        for line in stream:
            lines.put((source, line.strip()))

    for source, stream in (("output", process.stdout), ("error", process.stderr)):
        Thread(target=watch, args=(stream, source), daemon=True).start()

    def wait_for(source, predicate):
        deadline = time.monotonic() + 16
        while time.monotonic() < deadline:
            observed, line = lines.get(timeout=max(0.1, deadline - time.monotonic()))
            if observed == source and predicate(line):
                return
        raise AssertionError(f"{kind} worker did not report expected {source}")

    def healthy(line):
        return json.loads(line)["state"] == expected

    try:
        wait_for("output", healthy)
        connections = sql("SELECT ID FROM information_schema.processlist WHERE USER='qa_app' AND DB='pp_webhook_test'")
        assert connections.isdecimal(), "Run without other fixture database clients or workers"
        sql("KILL CONNECTION " + connections)
        wait_for("error", lambda line: "PDOException" in line)
        wait_for("output", healthy)
        assert process.poll() is None
        print(f"PASS {kind} stayed alive and resumed after its MariaDB connection closed")
    finally:
        process.terminate()
        process.wait(timeout=10)


worker("telegram", "outbound_only")
worker("push", "ok")
