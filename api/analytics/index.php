<?php
declare(strict_types=1);
define('PP_CONSOLE_ENTRY',true);
require dirname(__DIR__,2).'/partner-console/core.php';
require dirname(__DIR__,2).'/partner-console/inquiries.php';
require dirname(__DIR__,2).'/partner-console/analytics.php';
header('Content-Type: application/json; charset=UTF-8');header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');header('X-Robots-Tag: noindex, nofollow');
function pp_analytics_response(int $status,array $data):never{http_response_code($status);echo json_encode($data,JSON_THROW_ON_ERROR);exit;}
if(($_SERVER['REQUEST_METHOD']??'')!=='POST'){header('Allow: POST');pp_analytics_response(405,['error'=>'Method not allowed']);}
if(!pp_https()&&!pp_local())pp_analytics_response(404,['error'=>'Unavailable']);
$host=$_SERVER['HTTP_HOST']??'';
if(!preg_match('/\A[a-zA-Z0-9.-]+(?::[0-9]{1,5})?\z/',$host)||($_SERVER['HTTP_ORIGIN']??'')!==(pp_https()?'https':'http').'://'.$host||in_array($_SERVER['HTTP_SEC_FETCH_SITE']??'',['cross-site','same-site'],true))pp_analytics_response(403,['error'=>'Invalid origin']);
if(strtolower(trim(explode(';',$_SERVER['CONTENT_TYPE']??'')[0]))!=='application/json')pp_analytics_response(415,['error'=>'JSON required']);
if((int)($_SERVER['CONTENT_LENGTH']??0)>32768)pp_analytics_response(413,['error'=>'Too large']);
try{
    $body=file_get_contents('php://input',false,null,0,32769);
    if($body===false||strlen($body)>32768)pp_analytics_response(413,['error'=>'Too large']);
    $input=json_decode($body,true,12,JSON_THROW_ON_ERROR);
    if(!is_array($input)||array_is_list($input))throw new InvalidArgumentException('Invalid payload');
    $action=pp_analytics_enum($input['action']??null,['grant','events','revoke']);
    $token=pp_analytics_token($input['token']??null);
    if(array_diff(array_keys($input),$action==='events'?['action','token','events','source']:['action','token','visitor']))throw new InvalidArgumentException('Unexpected field');
    $visitor=isset($input['visitor'])?pp_analytics_token($input['visitor']):null;
    if($action==='revoke'){pp_analytics_revoke(pp_db(),$token,$visitor);pp_analytics_response(200,['ok'=>true]);}
    if(!pp_analytics_enabled()||($_SERVER['HTTP_SEC_GPC']??'')==='1')pp_analytics_response(403,['error'=>'Collection disabled']);
    $ua=substr($_SERVER['HTTP_USER_AGENT']??'',0,512);
    if($ua===''||preg_match('/bot\b|crawler|spider|headless|preview/i',$ua))pp_analytics_response(403,['error'=>'Collection excluded']);
    $events=$action==='events'?pp_analytics_batch($input['events']??null):[];
    $db=pp_db();pp_analytics_rate($db,$_SERVER['REMOTE_ADDR']??'unknown');
    if($action==='grant'){pp_analytics_grant($db,$token,$visitor);pp_analytics_response(200,['ok'=>true]);}
    // Only coarse, allowlisted source labels reach the collector.
    $source=pp_analytics_source($input['source']??null);
    $n=pp_analytics_store($db,$token,$events,$source,$ua,pp_analytics_request_country($_SERVER,pp_analytics_scope()));
    pp_analytics_response(200,['ok'=>true,'accepted'=>$n]);
}catch(JsonException|InvalidArgumentException $e){pp_analytics_response(422,['error'=>'Invalid analytics data']);}
catch(DomainException $e){pp_analytics_response(410,['error'=>'Consent expired or withdrawn']);}
catch(OverflowException $e){header('Retry-After: 60');pp_analytics_response(429,['error'=>'Collection limited']);}
catch(Throwable $e){error_log('Analytics collector: '.get_class($e));pp_analytics_response(503,['error'=>'Collector unavailable']);}
