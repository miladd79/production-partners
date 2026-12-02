<?php
declare(strict_types=1);
define('PP_CONSOLE_ENTRY',true);
require dirname(__DIR__,2).'/partner-console/core.php';
require dirname(__DIR__,2).'/partner-console/inquiries.php';
require dirname(__DIR__,2).'/partner-console/analytics.php';
require dirname(__DIR__,2).'/partner-console/funnel.php';
header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');header('X-Robots-Tag: noindex, nofollow');
function pp_inquiry_response(int $code,array $payload): never {
    http_response_code($code);
    echo json_encode($payload,JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
function pp_inquiry_unavailable(Throwable $e): never {
    $ticket=bin2hex(random_bytes(6));
    $state=$e instanceof PDOException?(string)($e->errorInfo[0]??$e->getCode()):'';
    $driver=$e instanceof PDOException?(string)($e->errorInfo[1]??''):'';
    $state=preg_match('/\A[A-Z0-9]{5}\z/',$state)?$state:'n/a';
    $driver=ctype_digit($driver)?$driver:'n/a';
    // Never log the request body, SQL values, connection details or exception message.
    error_log("Project inquiry [$ticket] ".get_class($e)." SQLSTATE=$state driver=$driver");
    $error='Unable to confirm receipt. Please try again or email us directly.';
    if(pp_local()) {
        if(in_array($driver,['1146','1054'],true)) $error='Local inquiry schema is incomplete. Run the console Migrate action and retry.';
        elseif(in_array($driver,['1044','1045','1049','2002','2003','2006','2013'],true)) $error='Local database connection failed. Run the console Check action.';
        else $error='Local submission failed. Run the console Check action and inspect the PHP terminal.';
    }
    pp_inquiry_response(503,['error'=>$error,'error_id'=>$ticket]);
}
if (($_SERVER['REQUEST_METHOD']??'')!=='POST') {header('Allow: POST');pp_inquiry_response(405,['error'=>'Method not allowed.']);}
if (!pp_https()&&!pp_local()) pp_inquiry_response(404,['error'=>'Unavailable.']);
$host=$_SERVER['HTTP_HOST']??'';
$origin=(pp_https()?'https':'http').'://'.$host;
if (!preg_match('/\A[a-zA-Z0-9.-]+(?::[0-9]{1,5})?\z/',$host)||($_SERVER['HTTP_ORIGIN']??'')!==$origin||in_array($_SERVER['HTTP_SEC_FETCH_SITE']??'',['cross-site','same-site'],true)) pp_inquiry_response(403,['error'=>'Invalid request origin.']);
if (strtolower(trim(explode(';',$_SERVER['CONTENT_TYPE']??'')[0]))!=='application/json') pp_inquiry_response(415,['error'=>'JSON required.']);
if ((int)($_SERVER['CONTENT_LENGTH']??0)>16384) pp_inquiry_response(413,['error'=>'Request too large.']);
try {
    $body=file_get_contents('php://input',false,null,0,16385);
    if ($body===false||strlen($body)>16384) pp_inquiry_response(413,['error'=>'Request too large.']);
    $input=json_decode($body,true,16,JSON_THROW_ON_ERROR);
    if (!is_array($input)||array_is_list($input)) throw new InvalidArgumentException('Invalid submission.');
    $data=pp_inquiry_payload($input);
    $db=pp_db();$ua=substr($_SERVER['HTTP_USER_AGENT']??'',0,512);
    $result=pp_inquiry_create($db,$data,$_SERVER['REMOTE_ADDR']??'unknown',$ua);
    if($result['created']&&isset($input['analytics_context'])){
        try{pp_funnel_record($db,$input['analytics_context'],$ua);}catch(Throwable $analyticsError){error_log('Inquiry conversion: '.get_class($analyticsError));}
    }
    pp_inquiry_response($result['created']?201:200,['ok'=>true,'reference'=>$result['reference']]);
} catch(JsonException|InvalidArgumentException $e) { pp_inquiry_response(422,['error'=>'Please check your project details and try again.']); }
catch(DomainException $e) { pp_inquiry_response(409,['error'=>'This submission reference is already used. Contact us directly if you need to amend a submitted inquiry.']); }
catch(OverflowException $e) { header('Retry-After: 900');pp_inquiry_response(429,['error'=>'Too many inquiries. Please wait before trying again.']); }
catch(Throwable $e) { pp_inquiry_unavailable($e); }
