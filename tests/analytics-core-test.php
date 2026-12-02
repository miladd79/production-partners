<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
define('PP_CONSOLE_ENTRY',true);
require dirname(__DIR__).'/partner-console/core.php';
require dirname(__DIR__).'/partner-console/inquiries.php';
require dirname(__DIR__).'/partner-console/analytics.php';
$n=0;function check(bool $ok,string $label):void{global $n;if(!$ok)throw new RuntimeException($label);echo "PASS $label\n";$n++;}
function rejects(array $data):bool{try{pp_analytics_event($data);return false;}catch(InvalidArgumentException){return true;}}
$e=['id'=>str_repeat('a',32),'page'=>str_repeat('b',32),'seq'=>1,'type'=>'click','section'=>'faq','state'=>'g1-q2','element'=>'faq-question','viewport'=>'mobile','theme'=>'dark','layout'=>PP_ANALYTICS_LAYOUT,'x'=>42,'y'=>70,'metric'=>null,'offset'=>1000];
check(pp_analytics_event($e)===$e,'valid normalized spatial event');
check(count(pp_analytics_batch([$e,$e]))===1,'batch deduplication');
foreach(['x'=>101,'y'=>-1,'type'=>'keydown','section'=>'admin','state'=>'email@example.com','element'=>'input','viewport'=>'800px','layout'=>'arbitrary','offset'=>-1,'seq'=>0,'theme'=>'other','id'=>'bad','metric'=>2,'typed_text'=>'secret'] as $k=>$v)check(rejects(array_replace($e,[$k=>$v])),'reject '.$k);
check(rejects(array_replace($e,['section'=>'project-handoff','state'=>'step2','element'=>'inquiry-send'])),'no form coordinates');
$form=array_replace($e,['section'=>'project-handoff','state'=>'step3','element'=>'inquiry-send','x'=>null,'y'=>null]);check(pp_analytics_event($form)===$form,'allow approved form control without coordinates');
check(rejects(array_replace($form,['element'=>'section'])),'no arbitrary form click');
check(rejects(array_replace($e,['section'=>'hero-experience','state'=>'p10','type'=>'pointer','element'=>'section'])),'no sticky hero pointer');
check(pp_analytics_state('testimonials','r4-s4')==='r4-s4','review page state');
check(pp_analytics_filters(['days'=>'90','device'=>'Mobile','p'=>'2'])===['days'=>90,'device'=>'Mobile','p'=>2],'filter cohort');
check(pp_analytics_filters(['days'=>'1 OR 1','device'=>['x'],'p'=>'0'])===['days'=>7,'device'=>'','p'=>1],'invalid filters');
check(pp_analytics_duration(65000)==='1m 5s','duration formatting');
check(pp_analytics_source(['label'=>'Google','medium'=>'cpc'])===['label'=>'Google','medium'=>'cpc'],'coarse source');
try{pp_analytics_source(['label'=>'Google','host'=>'private.example']);check(false,'raw host rejected');}catch(InvalidArgumentException){check(true,'raw host rejected');}
try{pp_analytics_source(['label'=>'person@example.com']);check(false,'raw source rejected');}catch(InvalidArgumentException){check(true,'raw source rejected');}
echo "$n checks passed.\n";
