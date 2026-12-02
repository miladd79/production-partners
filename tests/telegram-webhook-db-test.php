<?php
declare(strict_types=1);
// Only run against a dedicated, migrated disposable test database; no Telegram API calls.
if(getenv('PP_TELEGRAM_TEST_DB')!=='1'||getenv('PP_DB_NAME')!=='pp_webhook_test')throw new RuntimeException('Dedicated pp_webhook_test database required.');
define('PP_CONSOLE_ENTRY',true);
require dirname(__DIR__).'/partner-console/core.php';
require dirname(__DIR__).'/partner-console/chat.php';
function db_check(bool $ok,string $label): void {if(!$ok)throw new RuntimeException($label);echo "PASS $label\n";}
$db=pp_db();db_check(pp_tg_webhook_ready($db),'migration exists');
$cfg=pp_tg_config($db);
if(!empty($cfg['token_cipher'])||(int)$db->query('SELECT COUNT(*) FROM telegram_inbox')->fetchColumn()!==0)throw new RuntimeException('Test database must have empty Telegram configuration and inbox.');
$secret=str_repeat('a',64);$token='123456789:'.str_repeat('x',35);
try{
    pp_query($db,"UPDATE telegram_integration SET token_cipher=?,admin_ids=?,notifications_enabled=1,transport_mode='webhook',webhook_secret_hash=? WHERE id=1",[pp_tg_encrypt($token),'["123456789"]',hash('sha256',$secret)]);
    $u=['update_id'=>1234,'message'=>['message_id'=>5,'date'=>time(),'from'=>['id'=>123456789,'is_bot'=>false],'chat'=>['id'=>123456789,'type'=>'private'],'text'=>'fake test']];
    db_check(pp_tg_webhook_accept($db,$u,str_repeat('b',64))===403,'bad secret');
    db_check(pp_tg_webhook_accept($db,$u,$secret)===200,'accepted');
    db_check(pp_tg_webhook_accept($db,$u,$secret)===200,'duplicate acknowledged');
    $row=$db->query('SELECT * FROM telegram_inbox')->fetch();
    db_check((int)$db->query('SELECT COUNT(*) FROM telegram_inbox')->fetchColumn()===1&&!str_contains($row['payload_cipher'],'fake test'),'one encrypted durable record');
    $other=$u;$other['update_id']=1235;$other['message']['from']['id']=987654321;
    db_check(pp_tg_webhook_accept($db,$other,$secret)===200&&(int)$db->query('SELECT COUNT(*) FROM telegram_inbox')->fetchColumn()===1,'unauthorized ignored');
    pp_query($db,"UPDATE telegram_integration SET revision=revision+1 WHERE id=1");
    $stats=pp_tg_inbox_tick($db);db_check($stats['inbox_discarded']===1,'revision change prevents routing');
    $row=$db->query('SELECT * FROM telegram_inbox')->fetch();db_check($row['state']==='discarded'&&$row['payload_cipher']===null,'payload scrubbed');
    $u['update_id']=1236;
    db_check(pp_tg_webhook_accept($db,$u,$secret)===200,'interrupted update fixture accepted');
    pp_query($db,"UPDATE telegram_inbox SET state='processing' WHERE update_id=1236");
    pp_tg_inbox_tick($db);
    $row=pp_query($db,'SELECT state,payload_cipher,result_code FROM telegram_inbox WHERE update_id=1236')->fetch();
    db_check($row['state']==='uncertain'&&$row['payload_cipher']===null&&$row['result_code']==='interrupted','interrupted inbox item is scrubbed and never replayed');
    pp_query($db,"UPDATE telegram_integration SET transport_mode='polling' WHERE id=1");
    db_check(pp_tg_webhook_accept($db,$u,$secret)===403,'polling rejects old secret');
}finally{
    // Dedicated fixture only. Restore empty configuration without touching canonical chat.
    $db->exec("DELETE FROM telegram_inbox WHERE bot_id='123456789' AND update_id IN (1234,1235,1236)");
    pp_query($db,"UPDATE telegram_integration SET token_cipher=NULL,admin_ids='[]',notifications_enabled=0,transport_mode='polling',webhook_secret_hash=NULL,revision=?,inbound_seen_at=NULL,webhook_seen_at=NULL WHERE id=1",[$cfg['revision']]);
}
