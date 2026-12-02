#!/usr/bin/env bash
# Optional cron adapter, for trusted private shell-compatible environment only.
set -euo pipefail
umask 077
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
envfile="${PP_RUNTIME_ENV_FILE:-/etc/production-partners/runtime.env}"
[[ -r "$envfile" ]] || { echo "Private runtime environment unavailable" >&2; exit 1; }
set -a
# shellcheck disable=SC1090
source "$envfile"
set +a
export PP_TELEGRAM_WORKER_ENABLED=1
cd "$root"
exec "${PP_PHP_BINARY:-php}" dev/console-admin.php telegram-tick "$@"
