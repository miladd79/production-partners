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
$page=array_replace($e,['id'=>$e['page'],'type'=>'page_view','section'=>'page','state'=>'default','element'=>'section','x'=>null,'y'=>null]);
check(pp_analytics_event($page)===$page,'explicit page view');
check(rejects(array_replace($page,['id'=>str_repeat('c',32)])),'page event key equals document key');
check(rejects(array_replace($page,['section'=>'faq'])),'page view cannot pollute section reach');
check(rejects(array_replace($page,['x'=>10])),'page view has no coordinates');
check(rejects(array_replace($page,['type'=>'reach'])),'page pseudo section not a heatmap target');
check(pp_analytics_visitor_hash(null)===null,'unidentified browser remains unknown');
check(pp_analytics_country_code('ca')==='CA','valid ISO country');
check(pp_analytics_country_code('XX')===null&&pp_analytics_country_code('T1')===null&&pp_analytics_country_code('ZZ')===null,'unknown or non-country codes rejected');
check(pp_analytics_request_country(['HTTP_CF_IPCOUNTRY'=>'CA'],'production')===null,'untrusted header rejected');
check(pp_analytics_request_country(['GEOIP_COUNTRY_CODE'=>'CA'],'local')===null,'loopback has no invented location');
check(pp_analytics_request_country(['GEOIP_COUNTRY_CODE'=>'CA'],'production')==='CA','trusted server geo variable');
check(pp_analytics_request_country(['PP_GEO_COUNTRY'=>['CA'],'MM_COUNTRY_CODE'=>'GB'],'production')==='GB','invalid value falls back to valid server variable');
check(pp_analytics_country_label(null,'local')==='Local test'&&pp_analytics_country_label(null,'production')==='Unknown','accurate missing geography labels');
$hero=array_replace($e,['section'=>'hero-intro','state'=>'p7','element'=>'hero-explore-work','x'=>null,'y'=>null]);
$work=array_replace($hero,['section'=>'work-section','state'=>'p10','element'=>'work-card-1']);
check(pp_analytics_event($hero)===$hero&&pp_analytics_event($work)===$work,'independent hero and work controls');
check(rejects(array_replace($hero,['element'=>'work-card-1']))&&rejects(array_replace($work,['element'=>'hero-project-cta'])),'cross-section control rejected');
check(rejects(array_replace($hero,['state'=>'p8']))&&rejects(array_replace($work,['state'=>'p7'])),'state boundary enforced');
check(rejects(array_replace($work,['x'=>10,'y'=>20])),'no shared-stage spatial coordinates');
check(pp_analytics_event(array_replace($hero,['section'=>'hero-experience','state'=>'p10','element'=>'section']))['section']==='hero-experience','cached legacy collector stays historical');
check(count(PP_ANALYTICS_SECTIONS)===11&&!isset(PP_ANALYTICS_SECTIONS['hero-experience']),'eleven distinct current sections');
$precise=array_replace($e,['x'=>50,'y'=>50,'x_bp'=>5000,'y_bp'=>4999,'geometry'=>'v1:1920:1080:1920:1200']);
check(pp_analytics_event($precise)['x_bp']===5000,'fine coordinate accepted');
check(rejects(array_replace($precise,['geometry'=>'v1:0:1080:1920:1200'])),'invalid geometry rejected');
check(rejects(array_replace($precise,['x_bp'=>2000])),'inconsistent coordinate rejected');
$header=array_replace($precise,['section'=>'site-header','state'=>'default','element'=>'header-theme']);
check(pp_analytics_event($header)['section']==='site-header','header spatial click');
check(rejects(array_replace($header,['state'=>'menu-open'])),'open menu spatial excluded');
$anchored=array_replace($header,['anchor'=>'header-toggle','ax'=>5000,'ay'=>5000]);
check(pp_analytics_event($anchored)['anchor']==='header-toggle','allowlisted anchor accepted');
check(rejects(array_replace($anchored,['anchor'=>'wp-print'])),'foreign section anchor rejected');
check(rejects(array_replace($anchored,['ax'=>10001])),'anchor coordinate bounds');
check(rejects(array_replace($anchored,['anchor'=>'input[name=email]'])),'arbitrary selector not accepted');
$anchoredHero=array_replace($hero,['anchor'=>'hero-explore','ax'=>1000,'ay'=>9000]);
check(pp_analytics_event($anchoredHero)['anchor']==='hero-explore','nonspatial hero control anchor allowed');
foreach(['capabilities','partnership','process'] as $name){
    $nav=array_replace($header,['element'=>'header-'.$name,'anchor'=>'header-'.$name.'-link','ax'=>5000,'ay'=>5000]);
    check(pp_analytics_event($nav)['anchor']==='header-'.$name.'-link','new header navigation accepted: '.$name);
}
echo "$n checks passed.\n";
