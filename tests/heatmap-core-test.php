<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
define('PP_CONSOLE_ENTRY',true);
require dirname(__DIR__).'/partner-console/core.php';
require dirname(__DIR__).'/partner-console/analytics.php';
require dirname(__DIR__).'/partner-console/heatmap.php';
$n=0;function ck(bool $ok,string $label):void{global $n;if(!$ok)throw new RuntimeException($label);echo "PASS $label\n";$n++;}
$f=pp_heatmap_filters([]);
ck($f===['days'=>'7','section'=>'why-partner','viewport'=>'desktop','theme'=>'dark','state'=>'print','mode'=>'click'],'simple filters');
ck(pp_heatmap_filters(['section'=>'testimonials','viewport'=>'mobile'])['state']==='r0-s1','mobile review state');
ck(pp_heatmap_filters(['section'=>'../','days'=>'1 OR 1','theme'=>[]])['days']==='7','invalid filters');
ck(pp_heatmap_filters(['section'=>'faq','state'=>'g9-q0'])['state']==='g0-q0','invalid component state');
ck(pp_heatmap_filters(['alignment'=>'matched','reference_size'=>'1536x864','view'=>'compare'])===$f,'legacy URL parameters ignored');
ck(pp_heatmap_bin(100)===100&&pp_heatmap_bin(0)===0&&pp_heatmap_bin(5)===5,'cell edges');
ck(pp_heatmap_color(0,3)==='transparent'&&pp_heatmap_color(3,3)===PP_HEATMAP_COLORS[5],'zero and peak color');
ck(pp_heatmap_depth([['depth'=>10,'n'=>2],['depth'=>5,'n'=>3],['depth'=>0,'n'=>1]])===[6,5,5,5,5,5,2,2,2,2,2],'cumulative session depth');
ck(!pp_heatmap_spatial('hero-intro','click')&&!pp_heatmap_spatial('project-handoff','pointer')&&pp_heatmap_spatial('faq','click'),'old coordinate exclusions retained');
ck(pp_heatmap_filters(['section'=>'hero-intro'])['state']==='p0'&&pp_heatmap_filters(['section'=>'work-section'])['state']==='p10','independent stage defaults');
ck(!pp_heatmap_spatial('site-header','click','menu-open')&&pp_heatmap_spatial('site-header','click','default'),'open header controls only');
ck(!function_exists('pp_heatmap_manifest')&&!function_exists('pp_heatmap_serve_reference'),'no screenshot runtime');
echo "$n checks passed.\n";
