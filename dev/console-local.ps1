param(
    [ValidateSet('Setup','Migrate','Check','Serve','Prune','ChatTick','TelegramWorker','TelegramTick','PushSetup','PushWorker','PushTick')][string]$Action = 'Setup',
    [ValidateRange(1,65535)][int]$Port = 8001,
    [string]$Username = 'admin',
    [switch]$EnableAnalytics,
    [switch]$EnableTelegramPolling
)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$repo = (Get-Location).Path
$parent = Split-Path -Parent $repo
$dbEnv = Join-Path $parent 'production-partners-db.local.env'
$secretFile = Join-Path $parent 'production-partners-console.local.key'
$sessionDir = Join-Path $parent 'production-partners-console-sessions'
function New-Secret {
    $bytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return ([BitConverter]::ToString($bytes)).Replace('-','').ToLowerInvariant()
}
if ($Action -eq 'Setup') {
    if (-not (Test-Path -LiteralPath $dbEnv)) {
        @("PP_DB_PASSWORD=$(New-Secret)","PP_DB_ROOT_PASSWORD=$(New-Secret)") | Set-Content -LiteralPath $dbEnv -Encoding ASCII
    }
    if (-not (Test-Path -LiteralPath $secretFile)) { New-Secret | Set-Content -LiteralPath $secretFile -Encoding ASCII }
    if (-not (Test-Path -LiteralPath $sessionDir)) { New-Item -ItemType Directory -Path $sessionDir | Out-Null }
}
foreach ($path in @($dbEnv,$secretFile,$sessionDir)) { if (-not (Test-Path -LiteralPath $path)) { throw "Run Setup first; missing $path" } }
$lines = @(Get-Content -LiteralPath $dbEnv | Where-Object { $_ -match '^PP_DB_PASSWORD=' })
if ($lines.Count -ne 1) { throw 'Expected exactly one PP_DB_PASSWORD in the external database file.' }
$env:PP_DB_PASSWORD = $lines[0].Substring('PP_DB_PASSWORD='.Length).Trim()
$env:PP_CONSOLE_KEY = (Get-Content -LiteralPath $secretFile -Raw).Trim()
$env:PP_DB_HOST = '127.0.0.1'; $env:PP_DB_PORT = '3307'; $env:PP_DB_NAME = 'production_partners'; $env:PP_DB_USER = 'pp_app'
$env:PP_CONSOLE_SESSION_PATH = $sessionDir
$env:PP_PUSH_RUNTIME = Join-Path $parent 'production-partners-push-runtime'
if ($Action -in @('PushSetup','PushWorker','PushTick') -and -not $env:OPENSSL_CONF) {
    # Herd can lack a default OpenSSL configuration. Minishlink also generates
    # an ephemeral P-256 key for encrypted delivery, so workers need it too.
    $env:OPENSSL_CONF = Join-Path $PSScriptRoot 'push-openssl.cnf'
}
$phpExe = (php -r 'echo PHP_BINARY;').Trim()
if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $phpExe)) { throw 'PHP executable not found.' }
$modules = @(& $phpExe -m)
if ($modules -notcontains 'pdo_mysql') { throw 'Enable pdo_mysql in the PHP configuration used by Herd first.' }
if ($modules -notcontains 'fileinfo') { throw 'Enable fileinfo in the PHP configuration used by Herd first.' }
if ($Action -eq 'Setup') {
    $compose = @('compose','-p','pp-console-dev','--env-file',$dbEnv,'-f','dev/compose.console.yml')
    & docker @compose up -d
    if ($LASTEXITCODE -ne 0) { throw 'Docker Compose failed. Start Docker Desktop and retry.' }
    $ready = $false
    for ($i=0; $i -lt 30; $i++) {
        & docker @compose exec -T db healthcheck.sh --connect --innodb_initialized 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { $ready=$true; break }
        Start-Sleep -Seconds 2
    }
    if (-not $ready) { throw 'Database not ready. Inspect docker compose logs; do not delete the volume.' }
    & $phpExe dev/console-admin.php migrate
    if ($LASTEXITCODE -ne 0) { throw 'Migration failed.' }
    & $phpExe dev/console-admin.php create-admin $Username
    if ($LASTEXITCODE -ne 0) { throw 'Admin creation did not complete (an existing admin is never overwritten). Run Serve if already configured.' }
} elseif ($Action -eq 'Migrate') {
    & $phpExe dev/console-admin.php migrate
    if ($LASTEXITCODE -ne 0) { throw 'Migration failed.' }
} elseif ($Action -eq 'Check') {
    & $phpExe dev/console-admin.php check
    if ($LASTEXITCODE -ne 0) { throw 'Readiness check failed. Review the preceding error; do not delete your database.' }
} elseif ($Action -eq 'PushSetup') {
    if (-not (Get-Command composer -ErrorAction SilentlyContinue)) { throw 'Composer is required for Web Push. Install Composer first.' }
    New-Item -ItemType Directory -Force -Path $env:PP_PUSH_RUNTIME | Out-Null
    Copy-Item -LiteralPath (Join-Path $repo 'dev/push-composer.json') -Destination (Join-Path $env:PP_PUSH_RUNTIME 'composer.json') -Force
    & composer --working-dir="$env:PP_PUSH_RUNTIME" install --no-dev --no-interaction --prefer-dist --no-plugins --no-scripts
    if ($LASTEXITCODE -ne 0) { throw 'Private push runtime installation failed.' }
    & $phpExe dev/push-keys.php
    if ($LASTEXITCODE -ne 0) { throw 'VAPID setup failed.' }
} elseif ($Action -eq 'PushWorker' -or $Action -eq 'PushTick') {
    $pushCommand = if ($Action -eq 'PushWorker') { 'push-worker' } else { 'push-tick' }
    & $phpExe dev/console-admin.php $pushCommand
    if ($LASTEXITCODE -ne 0) { throw 'Push worker failed.' }
 } elseif ($Action -eq 'TelegramWorker' -or $Action -eq 'TelegramTick') {
    $env:PP_TELEGRAM_WORKER_ENABLED = '1'
    $telegramCommand = if ($Action -eq 'TelegramWorker') { 'telegram-worker' } else { 'telegram-tick' }
    $telegramArgs = @('dev/console-admin.php',$telegramCommand)
    if ($EnableTelegramPolling) { $telegramArgs += '--poll' }
    Write-Host "Telegram worker: sends enabled notifications; Ctrl+C to stop."
    & $phpExe @telegramArgs
    if ($LASTEXITCODE -ne 0) { throw 'Telegram worker failed.' }
} elseif ($Action -eq 'ChatTick') {
    & $phpExe dev/console-admin.php chat-tick
    if ($LASTEXITCODE -ne 0) { throw 'Chat tick failed.' }
} elseif ($Action -eq 'Prune') {
    & $phpExe dev/console-admin.php prune
    if ($LASTEXITCODE -ne 0) { throw 'Prune failed.' }
} else {
    & $phpExe dev/console-admin.php check
    if ($LASTEXITCODE -ne 0) { Write-Warning 'Console/inquiry database is not ready. The landing may run, but submissions can fail. Run -Action Check or Migrate.' }
    $env:PP_ANALYTICS_ENABLED = if ($EnableAnalytics) { '1' } else { '0' }
    Write-Host "Optional analytics: $($env:PP_ANALYTICS_ENABLED) (automatic on direct loopback when enabled; production configured separately)"
    Write-Host "Landing: http://127.0.0.1:$Port/"
    Write-Host "Partner Console: http://127.0.0.1:$Port/partner-console/"
    & $phpExe -d upload_max_filesize=10M -d post_max_size=12M -S "127.0.0.1:$Port" -t $repo dev/public-router.php
}
