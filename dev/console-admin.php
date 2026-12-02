<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('PP_CONSOLE_ENTRY',true); require dirname(__DIR__).'/partner-console/core.php'; require dirname(__DIR__).'/partner-console/inquiries.php'; require dirname(__DIR__).'/partner-console/analytics.php'; require dirname(__DIR__).'/partner-console/chat.php'; require_once dirname(__DIR__).'/partner-console/telegram.php';

function pp_cli_worker(callable $tick, string $label, int $interval, bool $continuous): void {
    $running = true;
    if ($continuous && function_exists('pcntl_async_signals')) {
        pcntl_async_signals(true);
        $stop = static function () use (&$running): void { $running = false; };
        pcntl_signal(SIGTERM, $stop, false);
        pcntl_signal(SIGINT, $stop, false);
    }

    $db = null;
    do {
        try {
            $db ??= pp_db();
            if (!$running) break;
            echo json_encode($tick($db), JSON_THROW_ON_ERROR)."\n";
        } catch (Throwable $e) {
            fwrite(STDERR, "$label tick failed: ".get_class($e)."\n");
            if (!$continuous) exit(1);
            // Releasing the connection also releases any MariaDB advisory locks.
            $db = null;
        }
        if ($continuous && $running) sleep($interval);
    } while ($continuous && $running);
}

try {
    $command=$argv[1]??'';
    if (!in_array($command, ['telegram-tick','telegram-worker','push-tick','push-worker'], true)) $db=pp_db();
    if ($command==='migrate') {
        // MariaDB DDL auto-commits. Each statement is retry-safe; mark only after completion.
        if ((int)$db->query("SELECT GET_LOCK('pp_console_migrate',10)")->fetchColumn()!==1) throw new RuntimeException('Migration lock unavailable');
        try {
            $db->exec('CREATE TABLE IF NOT EXISTS schema_migrations (version VARCHAR(64) PRIMARY KEY, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB');
            if (!pp_query($db,'SELECT version FROM schema_migrations WHERE version=?',['13.2.001'])->fetch()) {
                foreach ([
                    "CREATE TABLE IF NOT EXISTS admin_users (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, username VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE, display_name VARCHAR(100) NOT NULL, email VARCHAR(254) NULL, password_hash VARCHAR(255) NOT NULL, must_change_password TINYINT NOT NULL DEFAULT 1, session_version INT UNSIGNED NOT NULL DEFAULT 1, theme ENUM('dark','light') NOT NULL DEFAULT 'dark', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
                    "CREATE TABLE IF NOT EXISTS admin_sessions (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, admin_id BIGINT UNSIGNED NOT NULL, token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE, session_version INT UNSIGNED NOT NULL, client_label VARCHAR(32) NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, expires_at DATETIME NOT NULL, revoked_at DATETIME NULL, INDEX (admin_id,revoked_at), INDEX(expires_at), FOREIGN KEY(admin_id) REFERENCES admin_users(id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
                    "CREATE TABLE IF NOT EXISTS admin_audit_logs (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, admin_id BIGINT UNSIGNED NULL, action VARCHAR(64) NOT NULL, outcome VARCHAR(32) NOT NULL, occurred_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX(admin_id,occurred_at), FOREIGN KEY(admin_id) REFERENCES admin_users(id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
                    "CREATE TABLE IF NOT EXISTS admin_login_attempts (bucket_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, window_started DATETIME NOT NULL, attempts INT UNSIGNED NOT NULL, INDEX(window_started)) ENGINE=InnoDB",
                    "CREATE TABLE IF NOT EXISTS settings (setting_key VARCHAR(64) PRIMARY KEY, setting_value VARCHAR(255) NOT NULL, updated_by BIGINT UNSIGNED NULL, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, FOREIGN KEY(updated_by) REFERENCES admin_users(id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
                ] as $sql) $db->exec($sql);
                pp_query($db,'INSERT INTO schema_migrations (version) VALUES (?)',['13.2.001']);
            }
            pp_inquiry_migrate($db);
            pp_inquiry_attribution_migrate($db);
            pp_analytics_migrate($db);
            pp_analytics_metrics_migrate($db);
            pp_analytics_geo_migrate($db);
            pp_analytics_precision_migrate($db);
            pp_analytics_anchor_migrate($db);
            pp_chat_migrate($db);
            pp_chat_retention_migrate($db);
            pp_chat_presence_migrate($db);
            pp_chat_media_migrate($db);
            pp_tg_migrate($db);
            pp_tg_delivery_migrate($db);
            pp_tg_notifications_migrate($db);
            pp_tg_direct_migrate($db);
            pp_push_migrate($db);
            pp_tg_cleanup_migrate($db);
            pp_tg_webhook_migrate($db);
            pp_push_delivery_migrate($db);
        } finally { $db->query("SELECT RELEASE_LOCK('pp_console_migrate')"); }
        echo "Migrations 13.2.001 through 14.3.008 ready.\n";
    } elseif ($command==='check') {
        echo "Database connection: OK\n";
        if (strlen(pp_env('PP_CONSOLE_KEY'))<32) throw new RuntimeException('Console key is missing or too short');
        echo "Console key: configured\n";
        $versions=$db->query('SELECT version FROM schema_migrations')->fetchAll(PDO::FETCH_COLUMN);
        foreach (['13.2.001','13.3.001','13.3.002','13.4.001','13.4.002','13.4.003','13.5.001','13.5.002','14.1.001','14.1.002','14.1.003','14.2.001','14.3.001','14.3.002','14.3.003','14.3.004','14.3.005','14.3.006','14.3.007','14.3.008'] as $version) {
            if (!in_array($version,$versions,true)) throw new RuntimeException('Missing migration '.$version.'; run -Action Migrate');
            echo "Migration $version: OK\n";
        }
        if(!extension_loaded('fileinfo'))throw new RuntimeException('Enable PHP fileinfo for chat attachments.');
        if((int)$db->query('SELECT @@max_allowed_packet')->fetchColumn()<12*1024*1024)throw new RuntimeException('MariaDB max_allowed_packet must be at least 12 MiB for chat attachments.');
        $db->query('SELECT revision,token_cipher,admin_ids,check_state,checked_at,admin_results FROM telegram_integration LIMIT 0');
        echo 'Telegram runtime: '.(function_exists('curl_init')&&function_exists('openssl_encrypt')?'ready for diagnostics':'enable PHP cURL and OpenSSL for diagnostics')."\n";
        $db->query('SELECT notifications_enabled,poll_offset,worker_seen_at,worker_state FROM telegram_integration LIMIT 0');
        $db->query('SELECT id,conversation_id,message_id,event_key,recipient,revision,kind,state,attempts,available_at,telegram_message_id FROM telegram_outbox LIMIT 0');
        $db->query('SELECT telegram_notice FROM chat_conversations LIMIT 0');
        $db->query('SELECT telegram_actor FROM chat_messages LIMIT 0');
        $db->query('SELECT id,recipient,conversation_id,revision,cursor_id,opened_at,expires_at,closed_at FROM telegram_reply_sessions LIMIT 0');
        $db->query('SELECT session_id,telegram_message_id,direction FROM telegram_reply_messages LIMIT 0');
        $db->query('SELECT endpoint_hash,scope,conversation_id,admin_session_id,subscription_json,cursor_id,next_check,delivery_state FROM chat_push_subscriptions LIMIT 0');
        echo 'Web Push runtime: '.(pp_push_keys()?'configured':'optional; run PushSetup')."\n";
        $db->query('SELECT bot_id,recipient,session_id,message_id,message_at,state,next_try FROM telegram_cleanup LIMIT 0');
        $db->query('SELECT transport_mode,webhook_url,webhook_secret_cipher,webhook_secret_hash,transport_state,transport_checked_at,transport_error_at,inbound_seen_at,webhook_seen_at,poll_cursor_at FROM telegram_integration LIMIT 0');
        $db->query('SELECT bot_id,update_id,revision,recipient,source,payload_cipher,state,received_at,finished_at FROM telegram_inbox LIMIT 0');
        // Check actual columns and tables, not only migration markers.
        foreach ([
            'SELECT id,public_reference,request_key,payload_hash,name,company,email,phone,brief,stage,timeline,status,browser,device,created_at,updated_at,source_label,source_host,source_medium FROM project_inquiries LIMIT 0',
            'SELECT inquiry_id,service FROM inquiry_services LIMIT 0',
            'SELECT id,inquiry_id,admin_id,kind,note,created_at FROM inquiry_notes LIMIT 0',
            'SELECT bucket_key,window_started,attempts FROM inquiry_rate_limits LIMIT 0',
            'SELECT id,password_hash FROM admin_users LIMIT 0'
        ] as $sql) $db->query($sql);
        echo "Inquiry schema: OK\n";
        foreach (['SELECT public_id,token_hash,waiting_since,fallback_sent_at,unread_admin,visitor_last_seen_at FROM chat_conversations LIMIT 0','SELECT conversation_id,request_id,sender,body,read_at FROM chat_messages LIMIT 0','SELECT message_id,kind,mime,bytes,sha256,width,height,content FROM chat_media LIMIT 0','SELECT source_reference,marketing_email_at,marketing_revoked_at FROM chat_contacts LIMIT 0','SELECT bucket_key,window_started,attempts FROM chat_rate_limits LIMIT 0','SELECT id,token_hash,scope,policy_version,expires_at,withdrawn_at,event_count,visitor_hash FROM privacy_consents LIMIT 0','SELECT id,public_id,consent_id,viewport,event_count,active_ms,click_count,page_views,country_code FROM visitor_sessions LIMIT 0','SELECT event_key,session_id,page_key,sequence_no,event_type,section_id,component_state,element_id,viewport,theme,layout_version,x,y,metric,offset_ms,x_bp,y_bp,geometry_key,anchor_id,anchor_x_bp,anchor_y_bp FROM analytics_events LIMIT 0','SELECT bucket_key,window_started,attempts FROM analytics_rate_limits LIMIT 0'] as $sql) $db->query($sql);
        echo "Analytics schema: OK\n";
        echo "Read-only readiness check complete. No inquiry was created.\n";
    } elseif ($command==='create-admin') {
        $name=pp_username($argv[2]??'admin'); if (!pp_valid_username($name)) throw new RuntimeException('Username must be 3–48 ASCII letters, numbers, dot, dash or underscore');
        if ((int)$db->query("SELECT GET_LOCK('pp_console_bootstrap',10)")->fetchColumn()!==1) throw new RuntimeException('Bootstrap lock unavailable');
        try {
            if ((int)$db->query('SELECT COUNT(*) FROM admin_users')->fetchColumn()!==0) throw new RuntimeException('An admin already exists; bootstrap disabled');
            $password=bin2hex(random_bytes(20));
            $db->beginTransaction();
            try { pp_query($db,'INSERT INTO admin_users (username,display_name,password_hash) VALUES (?,?,?)',[$name,'Administrator',pp_hash($password)]); pp_audit($db,(int)$db->lastInsertId(),'admin_bootstrapped'); $db->commit(); } catch(Throwable $e) { $db->rollBack(); throw $e; }
            echo "Username: $name\nTemporary password (change on first login): $password\n";
        } finally { $db->query("SELECT RELEASE_LOCK('pp_console_bootstrap')"); }
    } elseif ($command==='prune') {
        pp_analytics_prune($db);
        $db->exec('DELETE FROM admin_login_attempts WHERE window_started<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 DAY)');
        $db->exec('DELETE FROM inquiry_rate_limits WHERE window_started<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 DAY)');
        $db->exec('DELETE FROM admin_sessions WHERE expires_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 7 DAY)');
        if(pp_chat_ready($db))pp_chat_prune($db,1000);
        $db->exec('DELETE FROM chat_rate_limits WHERE window_started<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 DAY)');
        $db->exec('DELETE FROM admin_audit_logs WHERE occurred_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 90 DAY)'); echo "Pruned expired records.\n";
    } elseif (in_array($command,['telegram-tick','telegram-worker'],true)) {
        // Explicit CLI opt-in: never send customer notifications as part of web requests or Check.
        if(getenv('PP_TELEGRAM_WORKER_ENABLED')!=='1')throw new RuntimeException('Set PP_TELEGRAM_WORKER_ENABLED=1 to run Telegram delivery.');
        $poll=in_array('--poll',$argv,true);
        pp_cli_worker(static fn(PDO $db) => pp_tg_worker_tick($db,$poll), 'Telegram worker', 3, $command==='telegram-worker');
    } elseif (in_array($command,['push-tick','push-worker'],true)) {
        if(!pp_push_keys())throw new RuntimeException('Run PushSetup or configure the private push runtime.');
        pp_cli_worker('pp_push_tick', 'Push worker', 4, $command==='push-worker');
    } elseif ($command==='chat-tick') {
        if(!pp_chat_ready($db)) throw new RuntimeException('Run Migrate first');
        pp_chat_prune($db,1000);
        foreach(pp_query($db,"SELECT id FROM chat_conversations WHERE status='waiting' AND fallback_sent_at IS NULL AND waiting_since<=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 3 MINUTE) ORDER BY waiting_since LIMIT 200")->fetchAll(PDO::FETCH_COLUMN) as $id) pp_chat_fallback($db,(int)$id);
        echo "Chat tick complete.\n";
    } else { fwrite(STDERR,"Usage: php dev/console-admin.php migrate|check|create-admin [username]|prune|chat-tick|telegram-tick|telegram-worker [--poll]|push-tick|push-worker\n"); exit(2); }
} catch(Throwable $e) { fwrite(STDERR,"Console command failed: ".$e->getMessage()."\n"); exit(1); }
