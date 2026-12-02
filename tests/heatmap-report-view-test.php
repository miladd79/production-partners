<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
define('PP_CONSOLE_ENTRY',true);
require dirname(__DIR__).'/partner-console/core.php';
require dirname(__DIR__).'/partner-console/analytics.php';
require dirname(__DIR__).'/partner-console/settings-actions.php';
require dirname(__DIR__).'/partner-console/heatmap.php';
$n=0;
function ck(bool $ok,string $label):void{global $n;if(!$ok)throw new RuntimeException($label);echo "PASS $label\n";$n++;}
function renderReport(array $filters,array $report):string{
    $user=['must_change_password'=>0];
    $heatmapFilters=pp_heatmap_filters($filters);$heatmapReport=$report;
    ob_start();require dirname(__DIR__).'/partner-console/heatmap-view.php';return ob_get_clean();
}
$empty=['summary'=>['events'=>0,'sessions'=>0,'metric'=>0],'rows'=>[],'depth'=>array_fill(0,11,0),'points'=>[],'spatial'=>false];
$scroll=$empty;$scroll['summary']=['events'=>12,'sessions'=>6,'metric'=>0];
$scroll['depth']=pp_heatmap_depth([['depth'=>10,'n'=>2],['depth'=>5,'n'=>3],['depth'=>0,'n'=>1]]);
$html=renderReport(['section'=>'why-partner','mode'=>'scroll'],$scroll);
ck(!str_contains($html,'<iframe')&&!str_contains($html,'data-hm-live'),'scroll no live preview');
ck(str_contains($html,'33.3%')&&str_contains($html,'58.3%')&&str_contains($html,'Measured sessions'),'scroll computed metrics');
$html=renderReport(['section'=>'why-partner','mode'=>'scroll'],$empty);
ck(str_contains($html,'No depth measurements')&&!str_contains($html,'<iframe'),'empty scroll no iframe');
$active=$empty;$active['summary']=['events'=>9,'sessions'=>3,'metric'=>60000];
$active['rows']=[['label'=>'print','n'=>40000,'sessions'=>2],['label'=>'install','n'=>20000,'sessions'=>2]];
$html=renderReport(['section'=>'why-partner','mode'=>'engagement','state'=>'print'],$active);
ck(!str_contains($html,'<iframe')&&!str_contains($html,'data-hm-live'),'active time no live preview');
ck(str_contains($html,'1m 0s')&&str_contains($html,'20s')&&str_contains($html,'66.7%')&&str_contains($html,'33.3%'),'active totals average and shares');
ck(!str_contains($html,'<select name="state"')&&str_contains($html,'All states'),'active report all states');
$html=renderReport(['section'=>'why-partner','mode'=>'engagement'],$empty);
ck(str_contains($html,'No active time recorded')&&!str_contains($html,'<iframe'),'empty active no iframe');
$html=renderReport(['section'=>'site-header','mode'=>'click'],$empty);
ck(str_contains($html,'<iframe')&&!str_contains($html,'Scroll depth')&&!str_contains($html,'Active time'),'desktop header only supported visual reports');
ck(!str_contains($html,'data-hm-show')&&!str_contains($html,'data-hm-opacity')&&!str_contains($html,'type="range"'),'no visibility or opacity controls');
$html=renderReport(['section'=>'site-header','viewport'=>'mobile','mode'=>'pointer'],$empty);
ck(str_contains($html,'<iframe')&&!str_contains($html,'Movement map')&&!str_contains($html,'class="hm-modes"'),'mobile header click-only avoids redundant tab');
$html=renderReport(['section'=>'beyond-design','mode'=>'pointer'],$empty);
ck(str_contains($html,'<iframe')&&str_contains($html,'Pointer samples')&&!str_contains($html,'<select name="state"'),'movement preview with single-state filter omitted');
$html=renderReport(['section'=>'faq','viewport'=>'mobile','mode'=>'scroll'],$scroll);
ck(!str_contains($html,'Movement map')&&str_contains($html,'Scroll distribution'),'mobile stats without unsupported pointer mode');
echo "$n view checks passed.\n";
