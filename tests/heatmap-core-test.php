<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
define('PP_CONSOLE_ENTRY',true);
require dirname(__DIR__).'/partner-console/core.php';
require dirname(__DIR__).'/partner-console/analytics.php';
require dirname(__DIR__).'/partner-console/heatmap.php';
$n=0;function ck(bool $ok,string $label):void{global $n;if(!$ok)throw new RuntimeException($label);echo "PASS $label\n";$n++;}
$f=pp_heatmap_filters([]);
ck($f['section']==='why-partner'&&$f['state']==='print'&&$f['view']==='overlay'&&$f['alignment']==='matched','defaults');
ck(pp_heatmap_filters(['section'=>'testimonials','viewport'=>'mobile'])['state']==='r0-s1','mobile review state');
ck(pp_heatmap_filters(['section'=>'../','days'=>'1 OR 1','theme'=>[]])['days']==='7','invalid filters');
ck(pp_heatmap_filters(['section'=>'faq','state'=>'g9-q0'])['state']==='g0-q0','invalid component state');
ck(pp_heatmap_bin(100)===100&&pp_heatmap_bin(0)===0&&pp_heatmap_bin(5)===5,'cell edges');
ck(pp_heatmap_color(0,3)==='transparent'&&pp_heatmap_color(3,3)===PP_HEATMAP_COLORS[5],'zero and peak color');
ck(pp_heatmap_depth([['depth'=>10,'n'=>2],['depth'=>5,'n'=>3],['depth'=>0,'n'=>1]])===[6,5,5,5,5,5,2,2,2,2,2],'cumulative session depth');
ck(!pp_heatmap_spatial('hero-experience','click')&&!pp_heatmap_spatial('project-handoff','pointer')&&pp_heatmap_spatial('faq','click'),'spatial exclusions');
ck(pp_heatmap_path_within('/private/run/image.png','/private/run')&&!pp_heatmap_path_within('/private/run-other/a','/private/run'),'path boundary');
$m=['git_commit'=>str_repeat('a',40),'snapshots'=>[['file'=>'desktop/dark/why-partner/print-section.png','profile'=>'desktop','section'=>'why-partner','state'=>'print','variant'=>'section','coordinate_space'=>'section-box','geometry'=>['theme'=>'dark','bucket'=>'desktop','width'=>1920,'height'=>1144.8],'png'=>['width'=>1920,'height'=>1145],'sha256'=>str_repeat('b',64)]]];
ck(pp_heatmap_reference($m,$f)['height']===1145,'exact reference');
ck(pp_heatmap_reference($m,array_replace($f,['theme'=>'light']))===null,'no incompatible theme fallback');
ck(pp_heatmap_reference($m,array_replace($f,['state'=>'install']))===null,'no incompatible state fallback');
$m['snapshots'][0]['geometry']['width']=390;ck(pp_heatmap_reference($m,$f)===null,'geometry mismatch rejected');
ck(pp_heatmap_filters(['section'=>'hero-intro'])['state']==='p0'&&pp_heatmap_filters(['section'=>'work-section'])['state']==='p10','independent stage filters');
ck(!pp_heatmap_spatial('hero-intro','click')&&!pp_heatmap_spatial('work-section','pointer'),'shared stage spatial exclusions retained');
$stage=['git_commit'=>str_repeat('a',40),'snapshots'=>[['file'=>'desktop/dark/hero-experience/p10-hero-viewport.png','profile'=>'desktop','section'=>'hero-experience','state'=>'p10','variant'=>'hero-viewport','geometry'=>['theme'=>'dark','bucket'=>'desktop'],'png'=>['width'=>1920,'height'=>1080],'sha256'=>str_repeat('b',64)]]];
ck(pp_heatmap_reference($stage,pp_heatmap_filters(['section'=>'work-section','state'=>'p10']))['variant']==='hero-viewport','reuse matching shared stage reference');
ck(pp_heatmap_reference($stage,pp_heatmap_filters(['section'=>'hero-intro','state'=>'p10']))===null,'never reuse work frame as hero');
ck(pp_heatmap_reference($stage,pp_heatmap_filters(['section'=>'work-section','state'=>'p8']))['file']==='desktop/dark/hero-experience/p10-hero-viewport.png','settled gallery reference even for transition events');
ck(pp_heatmap_geometry_key(['geometry'=>['viewport'=>['width'=>1920,'height'=>1080],'width'=>1920,'height'=>1144.8,'scrolls'=>[]]])==='v1:1920:1080:1920:1145','matching geometry key');
ck(!pp_heatmap_spatial('site-header','click','menu-open')&&pp_heatmap_spatial('site-header','click','default'),'header expanded menu control counts only');
ck(pp_heatmap_reference_size('1536x864','desktop')==='1536x864','actual viewport selection');
ck(pp_heatmap_reference_size('../','desktop')==='standard'&&pp_heatmap_reference_size('390x844','desktop')==='standard','invalid custom reference selection rejected');
echo "$n checks passed.\n";
