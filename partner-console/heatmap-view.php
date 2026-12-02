<?php
declare(strict_types=1);
if(!defined('PP_CONSOLE_ENTRY')||empty($user)||(int)$user['must_change_password']){http_response_code(404);exit;}
$f=$heatmapFilters;$r=$heatmapReport;$summary=$r['summary'];$n=(int)$summary['events'];$sessions=(int)$summary['sessions'];
$visual=pp_heatmap_is_visual($f['mode']);$modes=pp_heatmap_modes($f['section'],$f['viewport'],$f['state']);
$engagement=$f['mode']==='engagement';
$fields=['days'=>['7'=>'Last 7 days','30'=>'Last 30 days','90'=>'Last 90 days'],'viewport'=>['desktop'=>'Desktop','tablet'=>'Tablet','mobile'=>'Mobile'],'theme'=>['dark'=>'Dark','light'=>'Light']];
$states=pp_heatmap_states($f['section']);
if(!$engagement&&count($states)>1)$fields['state']=array_combine($states,array_map('pp_heatmap_state_label',$states));
?>
<div class="hm-workspace">
 <nav class="hm-section-rail" aria-label="Landing sections"><?php foreach(PP_ANALYTICS_SECTIONS as $id=>$label):$next=$f;$next['section']=$id;unset($next['state']);$next=pp_heatmap_filters($next);?><a class="<?=$id===$f['section']?'is-active':''?>" <?=$id===$f['section']?'aria-current="page"':''?> href="<?=pp_e(pp_heatmap_url($next))?>"><?=pp_e($label)?></a><?php endforeach;?></nav>
 <form class="card hm-filter" method="get"><input type="hidden" name="page" value="heatmaps"><input type="hidden" name="section" value="<?=pp_e($f['section'])?>"><input type="hidden" name="mode" value="<?=pp_e($f['mode'])?>"><?php if(!isset($fields['state'])):?><input type="hidden" name="state" value="<?=pp_e($f['state'])?>"><?php endif;?>
 <?php foreach($fields as $key=>$options):?><label class="field"><span class="label"><?=pp_e(['days'=>'Period','viewport'=>'Device','theme'=>'Landing theme','state'=>'State'][$key])?></span><select name="<?=pp_e($key)?>"><?php foreach($options as $k=>$label):?><option value="<?=pp_e($k)?>" <?=(string)$k===$f[$key]?'selected':''?>><?=pp_e($label)?></option><?php endforeach;?></select></label><?php endforeach;?>
 <button type="submit" class="btn primary">Apply</button></form>
 <?php if(count($modes)>1):?><nav class="hm-modes" aria-label="Heatmap metric"><?php foreach($modes as $key=>$label):?><a class="<?=$f['mode']===$key?'is-active':''?>" <?=$f['mode']===$key?'aria-current="page"':''?> href="<?=pp_e(pp_heatmap_url($f,['mode'=>$key]))?>"><?=pp_settings_icon(['click'=>'person','pointer'=>'pulse','scroll'=>'device','engagement'=>'history'][$key])?><span><?=pp_e($label)?></span></a><?php endforeach;?></nav><?php endif;?>
 <article class="card hm-lab">
  <header class="hm-heading"><div><h2><?=pp_e(pp_analytics_section_label($f['section']))?></h2><p><?=pp_e(ucfirst($f['viewport']).' · '.ucfirst($f['theme']).($engagement?' · All states':($f['state']==='default'?'':' · '.pp_heatmap_state_label($f['state']))))?></p></div><?php if($visual):?><div class="hm-summary"><div><small><?=$f['mode']==='click'?'Clicks':'Pointer samples'?></small><strong><?=number_format($n)?></strong></div><div><small>Sessions</small><strong><?=number_format($sessions)?></strong></div></div><?php endif;?></header>
  <?php if($visual):
  [$width,$height]=match($f['viewport']){'mobile'=>[390,844],'tablet'=>[820,1180],default=>[1920,1080]};
  $preview=pp_heatmap_url($f,['fragment'=>'heatmap-preview']);
  $points=json_encode($r['points'],JSON_THROW_ON_ERROR|JSON_INVALID_UTF8_SUBSTITUTE);
  ?>
  <div class="hm-live" data-hm-live data-mode="<?=pp_e($f['mode'])?>" data-total="<?=$n?>" data-points="<?=pp_e($points)?>">
   <div class="hm-live-toolbar"><span data-hm-status role="status">Loading live section…</span></div>
   <div class="hm-live-stage" style="height:220px"><iframe title="<?=pp_e(pp_analytics_section_label($f['section']).' read-only live preview')?>" sandbox="allow-scripts allow-same-origin" src="<?=pp_e($preview)?>" width="<?=$width?>" height="<?=$height?>" tabindex="0" referrerpolicy="no-referrer"></iframe></div>
   <div class="hm-legend"><span>Low</span><div class="hm-gradient-legend"></div><span>High</span></div><details class="hm-mapping"><summary>Mapping details</summary><p data-hm-details>Waiting for live geometry.</p></details>
  </div>
  <?php if($n===0):?><p class="hm-empty">No recorded activity for this selection.</p><?php endif;?>
  <?php if($f['mode']==='click'&&$r['rows']):?><details class="hm-mapping"><summary>Click breakdown</summary><div class="hm-breakdown"><?php foreach($r['rows'] as $row):?><div class="hm-activity-row"><div><b><?=pp_e(pp_analytics_control_label($row['label']))?></b><small><?=number_format((int)$row['n'])?> clicks · <?=number_format((int)$row['sessions'])?> sessions</small></div><div class="hm-meter"><i style="width:<?=$n?round($row['n']/$n*100,2):0?>%"></i></div></div><?php endforeach;?></div></details><?php endif;?>
  <?php elseif($f['mode']==='scroll'):
  $depth=pp_heatmap_depth_summary($r['depth'],$sessions);
  ?>
  <div class="hm-stat-grid">
   <div class="hm-stat"><small>Completion rate</small><strong><?=$depth['completion']===null?'—':pp_e(number_format($depth['completion'],1).'%')?></strong><span>Reached the final decile</span></div>
   <div class="hm-stat"><small>Average depth</small><strong><?=$depth['average']===null?'—':pp_e(number_format($depth['average'],1).'%')?></strong><span>Highest observed depth per session</span></div>
   <div class="hm-stat"><small>Measured sessions</small><strong><?=number_format($sessions)?></strong><span>Sessions with depth samples</span></div>
  </div>
  <?php if($sessions>0):?>
   <section class="hm-breakdown hm-report"><header><h3>Scroll distribution</h3><small>Share of measured sessions reaching each depth</small></header>
   <?php foreach(range(0,10) as $d):$count=(int)($r['depth'][$d]??0);$pct=round($count/$sessions*100,1);$tone=$pct>=90?'hot':($pct>=70?'warm':($pct>=40?'mid':'cool'));?><div class="hm-depth-row"><span class="hm-depth-label"><?=$d*10?>%</span><div class="hm-meter hm-depth-meter" aria-hidden="true"><i class="hm-tone-<?=$tone?>" style="width:<?=$pct?>%"></i></div><span class="hm-depth-value"><strong><?=number_format($pct,1)?>%</strong><small><?=number_format($count)?> sessions</small></span></div><?php endforeach;?>
   <p class="hm-report-note">Depth is observed progress, not proof of reading. For Hero and Selected Work, progress is measured within each scroll stage.</p></section>
  <?php else:?><div class="hm-report-empty"><b>No depth measurements</b><p>There are no recorded depth samples for this selection.</p></div><?php endif;?>
  <?php elseif($engagement):
  $ms=(int)$summary['metric'];$avg=pp_heatmap_average_time($ms,$sessions);
  ?>
  <div class="hm-stat-grid">
   <div class="hm-stat"><small>Total active time</small><strong><?=pp_e(pp_analytics_duration($ms))?></strong><span>All states combined</span></div>
   <div class="hm-stat"><small>Average per session</small><strong><?=$avg===null?'—':pp_e(pp_analytics_duration($avg))?></strong><span>Sessions with active time</span></div>
   <div class="hm-stat"><small>Active sessions</small><strong><?=number_format($sessions)?></strong><span>Distinct contributing sessions</span></div>
  </div>
  <?php if($sessions>0&&$r['rows']):?>
   <section class="hm-breakdown hm-report"><header><h3>Time by component state</h3><small>Share of total recorded active time</small></header>
   <?php foreach($r['rows'] as $row):$time=(int)$row['n'];$share=$ms>0?round($time/$ms*100,1):0;?><div class="hm-activity-row hm-time-row"><div><b><?=pp_e(pp_heatmap_state_label($row['label']))?></b><small><?=number_format((int)$row['sessions'])?> sessions</small><strong><?=pp_e(pp_analytics_duration($time))?> <span><?=number_format($share,1)?>%</span></strong></div><div class="hm-meter" aria-hidden="true"><i style="width:<?=$share?>%"></i></div></div><?php endforeach;?>
   <p class="hm-report-note">Active time is sampled while a section is dominant, the page is visible and recent interaction is detected. It is not total page-open time.</p></section>
  <?php else:?><div class="hm-report-empty"><b>No active time recorded</b><p>There are no engagement samples for this selection.</p></div><?php endif;?>
  <?php endif;?>
 </article>
</div>
