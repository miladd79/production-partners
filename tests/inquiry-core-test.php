<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
define('PP_CONSOLE_ENTRY',true);
require dirname(__DIR__).'/partner-console/core.php';
require dirname(__DIR__).'/partner-console/inquiries.php';
$n=0;function check(bool $ok,string $label):void{global $n;if(!$ok)throw new RuntimeException($label);echo 'PASS '.$label.PHP_EOL;$n++;}
function rejected(array $v):bool{try{pp_inquiry_payload($v);return false;}catch(InvalidArgumentException){return true;}}
$valid=['request_key'=>str_repeat('a',32),'name'=>' A Test ','email'=>'test@example.invalid','brief'=>'Project description','services'=>['Print','Fabrication','Print']];
$p=pp_inquiry_payload($valid);
check($p['name']==='A Test','trim');
check($p['services']===['Fabrication','Print'],'canonical services');
check($p['stage']===''&&$p['phone']==='','optional fields');
foreach(['name'=>' ','email'=>'not-an-email','brief'=>str_repeat('x',2001),'services'=>['Unknown'],'stage'=>'Unknown','timeline'=>'Unknown','request_key'=>'bad'] as $k=>$v) check(rejected(array_replace($valid,[$k=>$v])),'reject '.$k);
check(rejected(array_replace($valid,['services'=>['Print','Not sure yet']])),'exclusive unsure service');
check(rejected(array_replace($valid,['name'=>"a\nb"])),'reject newline in single-line field');
check(pp_inquiry_payload(array_replace($valid,['brief'=>"a\nb"]))['brief']==="a\nb",'allow multiline brief');
check(pp_inquiry_device('Mozilla iPhone Mobile')==='Mobile','mobile');
check(pp_inquiry_device('Mozilla Android Tablet')==='Tablet','tablet');
check(pp_inquiry_browser('Chrome/123 Edg/123')==='Edge','edge');
check(pp_inquiry_id('1')==='1'&&pp_inquiry_id('0')===null&&pp_inquiry_id('1 OR 1')===null,'id');
check(pp_inquiry_csv_cell('  =1+1')==="'  =1+1"&&pp_inquiry_csv_cell('normal')==='normal','CSV formula escaping');
$f=pp_inquiry_filters(['status'=>'new','q'=>'a%b_c!','p'=>'0','sort'=>'oldest']);
[$where,$params]=pp_inquiry_where($f);
check($f['p']===1&&$params[1]==='%a!%b!_c!!%','filters and LIKE escaping');
check(pp_e('<script>')==='&lt;script&gt;','output escaping');
for($i=0;$i<100;$i++) if(!preg_match('/\APP-[0-9A-HJKMNP-TV-Z]{8}\z/',pp_inquiry_reference())) throw new RuntimeException('Invalid reference');
check(true,'short reference format');
check(pp_inquiry_attribution(['source'=>'google','medium'=>'cpc','host'=>'www.google.ca'])===['label'=>'Google','host'=>'www.google.ca','medium'=>'cpc'],'tagged Google source');
check(pp_inquiry_attribution(['host'=>'l.instagram.com'])['label']==='Instagram','social referrer');
check(pp_inquiry_attribution(['host'=>'google.com.evil.example'])['label']==='Referral','domain boundary');
check(pp_inquiry_attribution(['host'=>'https://example.com/private?email=x'])['host']===null,'reject full referrer URL');
check(pp_inquiry_attribution([])['label']==='Direct / unknown','unknown source');
check(pp_inquiry_attribution(null)['label']===null,'legacy source not recorded');
echo "$n checks passed.\n";
