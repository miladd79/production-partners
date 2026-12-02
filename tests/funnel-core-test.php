<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
define('PP_CONSOLE_ENTRY',true);
require dirname(__DIR__).'/partner-console/core.php';
require dirname(__DIR__).'/partner-console/inquiries.php';
require dirname(__DIR__).'/partner-console/analytics.php';
require dirname(__DIR__).'/partner-console/funnel.php';
$n=0;
function ck(bool $ok,string $label):void{global $n;if(!$ok)throw new RuntimeException($label);echo "PASS $label\n";$n++;}
ck(pp_funnel_filters(['days'=>'30','device'=>'Mobile'])===['days'=>30,'device'=>'Mobile'],'valid cohort filters');
ck(pp_funnel_filters(['days'=>'7 OR 1','device'=>[]])===['days'=>7,'device'=>''],'invalid filters fall back');
$token=str_repeat('a',64);$page=str_repeat('b',32);
ck(pp_funnel_context(['token'=>$token,'page'=>$page])===['token'=>$token,'page'=>$page],'valid context');
foreach([null,[],['token'=>'bad','page'=>$page],['token'=>$token,'page'=>$page,'email'=>'test@example.test'],['token'=>strtoupper($token),'page'=>$page]] as $raw)ck(pp_funnel_context($raw)===null,'invalid context rejected');
ck(!in_array('conversion',PP_ANALYTICS_TYPES,true),'public event type cannot forge conversion');
ck(pp_funnel_pct(0,0)===null&&pp_funnel_pct(0,20)===0.0&&pp_funnel_pct(2,3)===66.7,'percentage and zero denominator');
$c=array_replace(pp_funnel_empty(),['sessions'=>100,'reached'=>70,'started'=>40,'reviewed'=>20,'completed'=>10,'verified_sessions'=>8,'verified_submissions'=>9,'receipt_only'=>2]);
$s=pp_funnel_stages($c);
ck(count($s)===5&&$s[0]['previous']===null&&$s[0]['share']===100.0,'five cumulative stages');
ck($s[2]['previous']===57.1&&$s[2]['not_advanced']===30,'adjacent stage gap');
ck($s[4]['share']===10.0&&$s[4]['previous']===50.0,'conversion rate');
$empty=pp_funnel_stages(pp_funnel_empty());
ck($empty[0]['share']===null&&$empty[4]['previous']===null,'empty data does not imply zero rate');
$t=pp_funnel_empty();pp_funnel_accumulate($t,$c);pp_funnel_accumulate($t,$c);
ck($t['sessions']===200&&$t['verified_submissions']===18,'group accumulation');
$user=['must_change_password'=>0];$funnelFilters=['days'=>7,'device'=>''];
$funnelReport=['totals'=>$c,'stages'=>$s,'devices'=>['Desktop'=>$c],'sources'=>['Direct / unknown'=>$c],'crm'=>['total'=>14,'spam'=>1,'won'=>3],'demand'=>pp_funnel_demand_summary([])];
ob_start();require dirname(__DIR__).'/partner-console/funnel-view.php';$html=ob_get_clean();
ck(str_contains($html,'10.0%')&&str_contains($html,'Server-confirmed submissions')&&str_contains($html,'Receipt-only sessions'),'report renders actual fixture data');
ck(!str_contains($html,'<iframe')&&str_contains($html,'fn-filter'),'no live preview or new tracking in report');
echo "$n checks passed.\n";
