<?php
declare(strict_types=1);
if(!defined('PP_CONSOLE_ENTRY')||empty($user)||(int)$user['must_change_password']){http_response_code(404);exit;}
$f=$heatmapFilters;$r=$heatmapReport;$ref=$heatmapReference;$summary=$r['summary'];$n=(int)$summary['events'];$sessions=(int)$summary['sessions'];
$spatial=$r['spatial'];$overlay=$spatial&&$ref&&$f['view']==='overlay';
$aspect=$ref?$ref['width'].' / '.$ref['height']:'16 / 10';
$img=pp_heatmap_url($f,['fragment'=>'heatmap-image']);
$mode=PP_HEATMAP_MODES[$f['mode']];
$renderGrid=static function()use($r,$n):void{?>
<svg class="hm-grid-svg" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Normalized interaction density, 20 by 20 cells">
 <defs><pattern id="hm-grid-pattern" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M5 0H0V5" stroke="#929e9a" stroke-opacity=".24" stroke-width=".16" fill="none"/></pattern></defs>
 <rect width="100" height="100" fill="url(#hm-grid-pattern)"/>
 <?php foreach($r['rows'] as $cell):$x=(int)$cell['bx'];$y=(int)$cell['byy'];$count=(int)$cell['n'];if($x<0||$x>19||$y<0||$y>19)continue;?><rect x="<?=$x*5?>" y="<?=$y*5?>" width="5" height="5" rx=".5" fill="<?=pp_heatmap_color($count,$r['peak'])?>"><title><?=pp_e($count.' samples · '.$cell['sessions'].' sessions · x '.($x*5).'–'.(($x+1)*5).'%, y '.($y*5).'–'.(($y+1)*5).'%')?></title></rect><?php endforeach;?>
</svg>
<?php if(!$n):?><div class="hm-grid-empty"><strong>No recorded samples</strong><small>Change the filters or interact with the local landing.</small></div><?php endif;
};
?>
<div class="hm-workspace">
 <article class="card hm-intro"><div><div class="eyebrow">Behavior / aggregate explorer</div><h2>Understand interaction across every section.</h2><p>Compare recorded interactions with versioned references from the real landing page.</p></div><div class="hm-library-status"><span class="hm-status-dot <?=$heatmapManifest?'is-ready':''?>"></span><div><b><?=$heatmapManifest?'Reference library connected':'Reference library not imported'?></b><small><?=pp_e(PP_ANALYTICS_LAYOUT)?> · <?=$heatmapManifest?count($heatmapManifest['snapshots']).' references':'Normalized data still available'?></small></div></div></article>
 <nav class="hm-section-rail" aria-label="Landing sections"><?php foreach(PP_ANALYTICS_SECTIONS as $id=>$label):$next=$f;$next['section']=$id;unset($next['state']);?><a class="<?=$id===$f['section']?'is-active':''?>" <?=$id===$f['section']?'aria-current="page"':''?> href="<?=pp_e(pp_heatmap_url($next))?>"><span><?=str_pad((string)(array_search($id,array_keys(PP_ANALYTICS_SECTIONS),true)+1),2,'0',STR_PAD_LEFT)?></span><?=pp_e($label)?></a><?php endforeach;?></nav>
 <form class="card hm-filter" method="get"><input type="hidden" name="page" value="heatmaps"><input type="hidden" name="section" value="<?=pp_e($f['section'])?>"><input type="hidden" name="mode" value="<?=pp_e($f['mode'])?>"><input type="hidden" name="view" value="<?=pp_e($f['view'])?>">
 <?php foreach(['days'=>['7'=>'Last 7 days','30'=>'Last 30 days','90'=>'Last 90 days'],'viewport'=>['desktop'=>'Desktop','tablet'=>'Tablet','mobile'=>'Mobile'],'theme'=>['dark'=>'Dark landing','light'=>'Light landing'],'state'=>array_combine(pp_heatmap_states($f['section']),array_map('pp_heatmap_state_label',pp_heatmap_states($f['section'])))] as $key=>$options):?><label class="field"><span class="label"><?=pp_e(['days'=>'Period','viewport'=>'Viewport','theme'=>'Landing theme','state'=>'Component state'][$key])?></span><select name="<?=pp_e($key)?>"><?php foreach($options as $k=>$label):?><option value="<?=pp_e($k)?>" <?=(string)$k===$f[$key]?'selected':''?>><?=pp_e($label)?></option><?php endforeach;?></select></label><?php endforeach;?>
 <button type="submit" class="btn primary">Apply filters</button><a class="btn" href="?page=heatmaps">Reset</a></form>
 <nav class="hm-modes" aria-label="Heatmap metric"><?php foreach(PP_HEATMAP_MODES as $key=>$label):?><a class="<?=$f['mode']===$key?'is-active':''?>" <?=$f['mode']===$key?'aria-current="page"':''?> href="<?=pp_e(pp_heatmap_url($f,['mode'=>$key]))?>"><?=pp_settings_icon(['click'=>'person','pointer'=>'pulse','scroll'=>'device','engagement'=>'history'][$key])?><span><?=pp_e($label)?></span></a><?php endforeach;?></nav>
 <div class="hm-metrics"><?php foreach([['Matching events',number_format($n),$mode],['Sessions contributing',number_format($sessions),'Distinct sessions in selection'],['Selected state',pp_heatmap_state_label($f['state']),PP_ANALYTICS_SECTIONS[$f['section']]],['Scope',pp_analytics_scope()==='local'?'Local test':'Production','Server receipt / last '.$f['days'].' days']] as [$label,$value,$caption]):?><article class="card"><small><?=pp_e($label)?></small><strong><?=pp_e($value)?></strong><small><?=pp_e($caption)?></small></article><?php endforeach;?></div>
 <article class="card hm-lab hm-profile-<?=pp_e($f['viewport'])?>">
  <header class="hm-heading"><div><div class="eyebrow">Selected section</div><h2><?=pp_e(PP_ANALYTICS_SECTIONS[$f['section']])?></h2><p><?=pp_e(ucfirst($f['viewport']).' · '.ucfirst($f['theme']).' · '.pp_heatmap_state_label($f['state']))?></p></div><?php if($spatial&&$ref):?><nav class="hm-display-switch" aria-label="Display mode"><a class="<?=!$overlay?'is-active':''?>" href="<?=pp_e(pp_heatmap_url($f,['view'=>'compare']))?>">Compare</a><a class="<?=$overlay?'is-active':''?>" href="<?=pp_e(pp_heatmap_url($f,['view'=>'overlay']))?>">Approx. overlay</a></nav><?php endif;?></header>
  <?php if($spatial):?>
   <p class="hm-note"><b>Normalized coordinate map.</b> Each tile is 5% × 5% of the recorded section. The exact viewport and geometry were not captured in historical events; any overlay is an approximate visual aid, not pixel-accurate. Pointer samples are not gaze.</p>
   <div class="hm-canvases <?=$overlay?'hm-overlay-mode':''?>">
   <?php if($ref):?><figure class="hm-figure"><figcaption><b><?=$overlay?'Approximate overlay':'Versioned section reference'?></b><small><?=$ref['width']?> × <?=$ref['height']?> · <?=pp_e(substr($ref['commit'],0,8))?></small></figcaption><div class="hm-stage" style="aspect-ratio:<?=$aspect?>"><img src="<?=pp_e($img)?>" width="<?=$ref['width']?>" height="<?=$ref['height']?>" alt="<?=pp_e(PP_ANALYTICS_SECTIONS[$f['section']].' reference snapshot')?>"><?php if($overlay):?><div class="hm-overlay"><?php $renderGrid();?></div><?php endif;?></div></figure><?php endif;?>
   <?php if(!$overlay):?><figure class="hm-figure"><figcaption><b>Measured density</b><small>20 × 20 normalized cells</small></figcaption><div class="hm-stage hm-grid" style="aspect-ratio:<?=$aspect?>"><?php $renderGrid();?></div></figure><?php endif;?>
   </div>
   <?php if(!$ref):?><p class="hm-note">No matching reference for this state, theme and viewport. The measured grid remains independent of screenshots.</p><?php endif;?>
   <div class="hm-legend"><span>Low</span><div><?php foreach(PP_HEATMAP_COLORS as $color):?><i style="background:<?=$color?>"></i><?php endforeach;?></div><span>High · peak <?=$r['peak']?></span></div>
   <?php if($n):?><div class="hm-hotspots"><h3>Top observed cells</h3><div class="tablewrap"><table><thead><tr><th>Position X / Y</th><th>Samples</th><th>Sessions</th></tr></thead><tbody><?php foreach(array_slice($r['rows'],0,8) as $cell):?><tr><td data-label="Position"><?=((int)$cell['bx']*5)?>% / <?=((int)$cell['byy']*5)?>%</td><td data-label="Samples"><?=number_format((int)$cell['n'])?></td><td data-label="Sessions"><?=number_format((int)$cell['sessions'])?></td></tr><?php endforeach;?></tbody></table></div></div><?php endif;?>
  <?php else:?>
   <div class="hm-nonspatial">
    <?php if($ref):?><figure class="hm-figure"><figcaption><b>Visual reference only</b><small><?=$ref['width']?> × <?=$ref['height']?></small></figcaption><img class="hm-reference-img" src="<?=pp_e($img)?>" width="<?=$ref['width']?>" height="<?=$ref['height']?>" alt="Selected landing section"></figure><?php endif;?>
    <div class="hm-breakdown">
     <?php if($f['mode']==='scroll'):?><h3>Observed depth by session</h3><p class="muted">Share of sessions with recorded depth reaching each threshold; Hero uses controller progress, not page scroll.</p>
      <?php if($sessions):?><?php foreach(range(0,10) as $d):$value=$r['depth'][$d]??0;$percent=round($value/$sessions*100,1);?><div class="hm-depth-row"><span><?=$d*10?>%</span><div class="hm-meter"><i style="width:<?=$percent?>%"></i></div><small><?=$value?> · <?=$percent?>%</small></div><?php endforeach;?><?php else:?><p class="pa-empty">No depth observations for these filters.</p><?php endif;?>
     <?php elseif($f['mode']==='engagement'):?><h3>Active time by component state</h3><p class="muted">Comparison includes all states for this section, viewport, theme and period. Selected state total: <?=pp_e(pp_analytics_duration((int)$summary['metric']))?>.</p>
       <?php $max=max(array_merge([1],array_map(static fn($a)=>(int)$a['n'],$r['rows'])));foreach($r['rows'] as $row):?><div class="hm-activity-row"><div><b><?=pp_e(pp_heatmap_state_label($row['label']))?></b><small><?=pp_e(pp_analytics_duration((int)$row['n']))?> · <?=$row['sessions']?> sessions</small></div><div class="hm-meter"><i style="width:<?=round($row['n']/$max*100,2)?>%"></i></div></div><?php endforeach;if(!$r['rows']):?><p class="pa-empty">No active time recorded.</p><?php endif;?>
     <?php elseif($f['mode']==='click'):?><h3>Recorded controls</h3><p class="muted">Spatial coordinates are intentionally excluded for this section.</p><?php foreach($r['rows'] as $row):?><div class="hm-activity-row"><div><b><?=pp_e(ucfirst(str_replace('-',' ',$row['label'])))?></b><small><?=$row['n']?> clicks · <?=$row['sessions']?> sessions</small></div><div class="hm-meter"><i style="width:<?=$n?round($row['n']/$n*100,2):0?>%"></i></div></div><?php endforeach;if(!$r['rows']):?><p class="pa-empty">No control clicks recorded.</p><?php endif;?>
     <?php else:?><h3>Pointer map unavailable</h3><p class="pa-empty">Pointer coordinates are not collected for the sticky Hero or the inquiry form. Choose another section or metric.</p><?php endif;?>
    </div>
   </div>
  <?php endif;?>
 </article>
 <p class="hm-footnote">Real recorded activity only. Results use the selected layout, viewport, landing theme, state and reporting period; withdrawn and out-of-retention sessions are excluded. No cross-user identity, raw form values or session replay.</p>
</div>
