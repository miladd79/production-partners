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
function demandRow(string $dimension,string $option,int $n):array{return ['dimension'=>$dimension,'option_value'=>$option,'n'=>$n];}
function pickRow(array $d,string $kind,string $key):array{foreach($d['groups'][$kind] as $r)if($r['key']===$key)return $r;throw new RuntimeException('missing row');}
$rows=[demandRow('stage','Exploring ideas',1),demandRow('stage','Ready for production',2),demandRow('stage','',1),
 demandRow('timeline','Within 2 weeks',2),demandRow('timeline','Flexible',1),demandRow('timeline','',1),
 demandRow('service','Print',3),demandRow('service','Fabrication',2),demandRow('service','',1)];
$d=pp_funnel_demand_summary($rows);
ck($d['total']===4,'one denominator from CRM inquiries');
ck(count($d['groups']['service'])===5&&count($d['groups']['stage'])===4&&count($d['groups']['timeline'])===6,'all form options plus blank');
ck(pickRow($d,'service','Print')['share']===75.0&&pickRow($d,'service','Fabrication')['share']===50.0,'multiple service shares independent');
ck(pickRow($d,'service','Not sure yet')['n']===0&&pickRow($d,'service','')['label']==='No service selected','explicit uncertainty distinct from no selection');
ck(pickRow($d,'stage','')['share']===25.0&&pickRow($d,'timeline','')['label']==='Not specified','optional values included');
ck(pickRow($d,'timeline','Still planning')['share']===0.0,'zero selected options visible');
$legacy=pp_funnel_demand_summary([demandRow('stage','legacy',2),demandRow('timeline','legacy',2),demandRow('service','__other__',2)]);
ck($legacy['total']===2&&pickRow($legacy,'stage','__other__')['share']===100.0,'legacy options preserved');
$empty=pp_funnel_demand_summary([]);
ck($empty['total']===0&&pickRow($empty,'service','Print')['share']===null,'empty report no invented percentages');
[$sql,$args]=pp_funnel_demand_query(['days'=>30,'device'=>'Mobile']);
ck(substr_count($sql,"i.status<>'spam'")===3&&substr_count($sql,'INTERVAL 30 DAY')===3&&substr_count($sql,'i.device=?')===3,'common period device and spam scope');
ck($args===array_merge(['Mobile','Mobile'],PP_INQUIRY_SERVICES,['Mobile'])&&substr_count($sql,'?')===count($args),'bound parameter order');
ck(str_contains($sql,'LEFT JOIN inquiry_services')&&str_contains($sql,'COUNT(DISTINCT i.id)'),'distinct service count and unselected inquiries');
[$sql,$args]=pp_funnel_demand_query(['days'=>7,'device'=>'']);
ck($args===PP_INQUIRY_SERVICES&&!str_contains($sql,'i.device=?'),'all device query');
try{pp_funnel_demand_query(['days'=>14,'device'=>'']);ck(false,'reject invalid period');}catch(InvalidArgumentException){ck(true,'reject invalid period');}
$user=['must_change_password'=>0];$f=['days'=>7,'device'=>''];$r=['demand'=>$d];$pct=static fn(?float $v):string=>$v===null?'—':number_format($v,1).'%';$num=static fn($v):string=>number_format((int)$v);
ob_start();require dirname(__DIR__).'/partner-console/funnel-demand-view.php';$html=ob_get_clean();
ck(str_contains($html,'What do you need support with?')&&str_contains($html,'Project stage')&&str_contains($html,'Target timeline'),'three report cards');
ck(str_contains($html,'75.0%')&&str_contains($html,'50.0%')&&str_contains($html,'Non-spam inquiries'),'real fixture values rendered');
ck(!str_contains($html,'<iframe')&&!str_contains($html,'<script'),'no live renderer or tracking');
$r=['demand'=>$empty];ob_start();require dirname(__DIR__).'/partner-console/funnel-demand-view.php';$html=ob_get_clean();
ck(str_contains($html,'No submitted preferences yet.')&&str_contains($html,'—'),'empty view explicit');
echo "$n checks passed.\n";
