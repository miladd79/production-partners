<?php
declare(strict_types=1);
if (!defined('PP_CONSOLE_ENTRY')) { http_response_code(404); exit; }

const PP_IDLE = 1800;
const PP_ABSOLUTE = 43200;
function pp_env(string $key, ?string $default = null): string {
    $v = getenv($key);
    if ($v === false || $v === '') {
        if ($default !== null) return $default;
        throw new RuntimeException('Missing configuration: ' . $key);
    }
    return $v;
}
function pp_db(): PDO {
    $host = pp_env('PP_DB_HOST', '127.0.0.1'); $port = pp_env('PP_DB_PORT', '3307');
    $name = pp_env('PP_DB_NAME', 'production_partners');
    if (!preg_match('/\A[a-zA-Z0-9.:-]+\z/', $host) || !ctype_digit($port) || (int)$port < 1 || (int)$port > 65535 || !preg_match('/\A[a-zA-Z0-9_]+\z/', $name)) throw new RuntimeException('Invalid database configuration');
    $db = new PDO("mysql:host=$host;port=$port;dbname=$name;charset=utf8mb4", pp_env('PP_DB_USER', 'pp_app'), pp_env('PP_DB_PASSWORD'), [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
    $db->exec("SET time_zone = '+00:00'"); return $db;
}
function pp_query(PDO $db, string $sql, array $params = []): PDOStatement { $s = $db->prepare($sql); $s->execute($params); return $s; }
function pp_audit(PDO $db, ?int $id, string $action, string $outcome = 'success'): void { pp_query($db, 'INSERT INTO admin_audit_logs (admin_id,action,outcome) VALUES (?,?,?)', [$id,$action,$outcome]); }
function pp_username(string $s): string { return strtolower(trim($s)); }
function pp_valid_username(string $s): bool { return (bool)preg_match('/\A[a-z0-9_.-]{3,48}\z/', $s); }
function pp_valid_password(string $s): bool { return strlen($s) >= 14 && strlen($s) <= 72 && !str_contains($s,"\0"); }
function pp_hash(string $s): string { return password_hash($s, defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_DEFAULT); }
function pp_e(mixed $v): string { return htmlspecialchars((string)$v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function pp_local(): bool { return PHP_SAPI === 'cli-server' && in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1','::1'], true) && (bool)preg_match('/\A(?:localhost|127\.0\.0\.1)(?::[0-9]{1,5})?\z/i', $_SERVER['HTTP_HOST'] ?? ''); }
function pp_https(): bool { return in_array(strtolower((string)($_SERVER['HTTPS'] ?? '')), ['on','1'], true); }
function pp_session_start(): void {
    if (!pp_https() && !pp_local()) { http_response_code(404); exit('Not found'); }
    if (strlen(pp_env('PP_CONSOLE_KEY')) < 32) throw new RuntimeException('Console key too short');
    $path = realpath(pp_env('PP_CONSOLE_SESSION_PATH'));
    $root = realpath($_SERVER['DOCUMENT_ROOT'] ?? dirname(__DIR__));
    $repo = realpath(dirname(__DIR__));
    if (!$path || !is_dir($path) || !is_writable($path) || !$root || !$repo) throw new RuntimeException('Invalid private session directory');
    $p = str_replace('\\','/',$path); if (DIRECTORY_SEPARATOR === '\\') $p = strtolower($p);
    foreach ([$root,$repo] as $base) { $b = str_replace('\\','/',$base); if (DIRECTORY_SEPARATOR === '\\') $b = strtolower($b); if ($p === $b || str_starts_with($p, rtrim($b,'/').'/')) throw new RuntimeException('Session directory must be outside public root and repository'); }
    ini_set('session.use_strict_mode','1'); ini_set('session.use_cookies','1'); ini_set('session.use_only_cookies','1'); ini_set('session.use_trans_sid','0'); ini_set('session.gc_maxlifetime',(string)PP_ABSOLUTE);
    session_save_path($path); session_name('PP_CONSOLE_SID');
    session_set_cookie_params(['lifetime'=>0,'path'=>'/partner-console/','secure'=>pp_https(),'httponly'=>true,'samesite'=>'Strict']);
    if (!session_start()) throw new RuntimeException('Session unavailable');
    $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
}
function pp_csrf_ok(mixed $value): bool { return is_string($value) && isset($_SESSION['csrf']) && hash_equals($_SESSION['csrf'],$value); }
function pp_token_hash(): string { return hash('sha256', (string)($_SESSION['token'] ?? '')); }
function pp_actor(PDO $db, bool $touch = true): ?array {
    if (!isset($_SESSION['token'])) return null;
    $user = pp_query($db, 'SELECT u.*, s.id AS session_id FROM admin_sessions s JOIN admin_users u ON u.id=s.admin_id WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>UTC_TIMESTAMP() AND s.last_seen_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 30 MINUTE) AND s.session_version=u.session_version', [pp_token_hash()])->fetch();
    if (!$user) { unset($_SESSION['token']); return null; }
    if($touch) pp_query($db,'UPDATE admin_sessions SET last_seen_at=UTC_TIMESTAMP() WHERE id=? AND revoked_at IS NULL',[$user['session_id']]); return $user;
}
// Reserve attempts under row locks before password verification. No raw IP or username stored here.
function pp_reserve_attempt(PDO $db, string $username, string $ip): bool {
    $secret = pp_env('PP_CONSOLE_KEY'); if (strlen($secret)<32) throw new RuntimeException('Console key too short');
    $buckets = [hash_hmac('sha256','ip:'.$ip,$secret)=>30,hash_hmac('sha256','user:'.$username,$secret)=>8]; ksort($buckets);
    $db->beginTransaction();
    try {
        $allowed = true;
        foreach ($buckets as $key=>$limit) {
            pp_query($db,'INSERT INTO admin_login_attempts (bucket_key,window_started,attempts) VALUES (?,UTC_TIMESTAMP(),0) ON DUPLICATE KEY UPDATE bucket_key=bucket_key',[$key]);
            $row = pp_query($db,'SELECT attempts,window_started<=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 15 MINUTE) AS expired FROM admin_login_attempts WHERE bucket_key=? FOR UPDATE',[$key])->fetch();
            if ((int)$row['expired']) { pp_query($db,'UPDATE admin_login_attempts SET window_started=UTC_TIMESTAMP(),attempts=0 WHERE bucket_key=?',[$key]); $row['attempts']=0; }
            if ((int)$row['attempts'] >= $limit) $allowed=false;
        }
        if ($allowed) foreach ($buckets as $key=>$limit) pp_query($db,'UPDATE admin_login_attempts SET attempts=attempts+1 WHERE bucket_key=?',[$key]);
        $db->commit(); return $allowed;
    } catch (Throwable $e) { $db->rollBack(); throw $e; }
}
function pp_login(PDO $db, string $username, string $password): bool {
    $username=pp_username($username);
    if (!pp_valid_username($username) || !pp_valid_password($password) || !pp_reserve_attempt($db,$username,$_SERVER['REMOTE_ADDR'] ?? 'unknown')) return false;
    $user = pp_query($db,'SELECT * FROM admin_users WHERE username=?',[$username])->fetch();
    // Fixed dummy bcrypt hash prevents skipping password verification for unknown users.
    $valid = password_verify($password, $user['password_hash'] ?? '$2y$12$4G9CNBzLeSvVJBDR4p0FTuKl5SnRjOdM0VXHqGpO7jg5lPVEOr16S');
    if (!$user || !$valid) { pp_audit($db,null,'login','denied'); return false; }
    if (!session_regenerate_id(true)) throw new RuntimeException('Session rotation failed');
    $_SESSION = ['csrf'=>bin2hex(random_bytes(32)), 'token'=>bin2hex(random_bytes(32))];
    $db->beginTransaction();
    try {
        pp_query($db,'INSERT INTO admin_sessions (admin_id,token_hash,session_version,client_label,expires_at) VALUES (?,?,?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 12 HOUR))',[$user['id'],pp_token_hash(),$user['session_version'],pp_client_label($_SERVER['HTTP_USER_AGENT'] ?? '')]);
        pp_audit($db,(int)$user['id'],'login'); $db->commit(); return true;
    } catch(Throwable $e) { $db->rollBack(); unset($_SESSION['token']); throw $e; }
}
function pp_client_label(string $ua): string { foreach (['Edg/'=>'Edge','Firefox/'=>'Firefox','Chrome/'=>'Chrome','Safari/'=>'Safari'] as $k=>$v) if (str_contains($ua,$k)) return $v; return 'Other browser'; }
function pp_logout(PDO $db, array $u): void {
    pp_query($db,'UPDATE admin_sessions SET revoked_at=UTC_TIMESTAMP() WHERE id=? AND admin_id=?',[$u['session_id'],$u['id']]); pp_audit($db,(int)$u['id'],'logout');
    $_SESSION=[]; setcookie(session_name(),'', ['expires'=>time()-3600,'path'=>'/partner-console/','secure'=>pp_https(),'httponly'=>true,'samesite'=>'Strict']); session_destroy();
}
function pp_change_password(PDO $db,array $u,string $current,string $new,string $confirm): bool {
    if (!pp_valid_password($new) || $new!==$confirm || $new===$current || !pp_valid_password($current) || !password_verify($current,$u['password_hash'])) return false;
    $db->beginTransaction();
    try {
        $changed=pp_query($db,'UPDATE admin_users SET password_hash=?,must_change_password=0,session_version=session_version+1 WHERE id=? AND session_version=?',[pp_hash($new),$u['id'],$u['session_version']])->rowCount();
        if ($changed!==1) { $db->rollBack(); return false; }
        pp_query($db,'UPDATE admin_sessions SET revoked_at=UTC_TIMESTAMP() WHERE admin_id=? AND revoked_at IS NULL',[$u['id']]); pp_audit($db,(int)$u['id'],'password_changed'); $db->commit();
    } catch(Throwable $e) { $db->rollBack(); throw $e; }
    unset($_SESSION['token']); session_regenerate_id(true); $_SESSION['csrf']=bin2hex(random_bytes(32)); return true;
}
function pp_redirect(string $page=''): never { header('Location: /partner-console/'.$page,true,303); exit; }
function pp_date(string $s): string { return (new DateTimeImmutable($s,new DateTimeZone('UTC')))->setTimezone(new DateTimeZone('America/Toronto'))->format('M j, Y · H:i'); }
