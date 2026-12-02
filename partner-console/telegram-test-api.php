<?php
declare(strict_types=1);
define('PP_CONSOLE_ENTRY',true);
require __DIR__.'/core.php';
require __DIR__.'/telegram.php';
header('Cache-Control: no-store');
header('Content-Type: application/json; charset=UTF-8');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, nofollow');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
function pp_tg_test_json(int $status,array $body): never {http_response_code($status);echo json_encode($body,JSON_THROW_ON_ERROR|JSON_INVALID_UTF8_SUBSTITUTE);exit;}
if(!pp_https()&&!pp_local())pp_tg_test_json(404,['error'=>'Not found']);
if(($_SERVER['REQUEST_METHOD']??'')!=='POST'){header('Allow: POST');pp_tg_test_json(405,['error'=>'POST required']);}
if((int)($_SERVER['CONTENT_LENGTH']??0)>4096)pp_tg_test_json(413,['error'=>'Request too large']);
try{
    pp_session_start();$db=pp_db();$user=pp_actor($db);
    if(!$user||(int)$user['must_change_password'])pp_tg_test_json(401,['error'=>'Sign in again.']);
    if(!pp_csrf_ok($_POST['csrf']??null))pp_tg_test_json(403,['error'=>'Invalid request. Reload the page.']);
    if(($_POST['action']??null)!=='telegram_test')pp_tg_test_json(400,['error'=>'Invalid action.']);
    $revision=pp_tg_revision($_POST['revision']??null);
    session_write_close();
    if(!pp_tg_ready($db))pp_tg_test_json(503,['error'=>'Run the Telegram migration first.']);
    set_time_limit(65);
    $result=pp_tg_test($db,(int)$user['id'],$revision);
    pp_tg_test_json(200,['ok'=>true]+$result);
}catch(InvalidArgumentException|DomainException $e){pp_tg_test_json(409,['error'=>$e->getMessage()]);}
catch(Throwable $e){error_log('Telegram test: '.get_class($e));pp_tg_test_json(503,['error'=>'Connection test unavailable. Check server configuration.']);}
