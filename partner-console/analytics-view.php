<?php
declare(strict_types=1);
if(!defined('PP_CONSOLE_ENTRY')||empty($user)||(int)$user['must_change_password']){http_response_code(404);exit;}
$r=$visitorReport;$t=$r['totals'];$total=(int)$t['sessions'];
$base=['page'=>'sessions','days'=>$visitorFilters['days'],'device'=>$visitorFilters['device'],'p'=>$r['p']];
$link=static fn(array $extra=[]):string=>'?'.http_build_query(array_replace($base,$extra),'','&',PHP_QUERY_RFC3986);
?>
<div class="pa-workspace">
 <div class="pa-intro card">
  <div><div class="eyebrow">Behavior / visitor activity</div><h2>Understand the visitor journey.</h2><p class="muted">Pseudonymous session activity, section reach and engagement. No form contents or identity reconstruction.</p></div>
  <div class="pa-collector"><span class="pa-dot <?=pp_analytics_enabled()?'pa-on':''?>"></span><b><?=pp_analytics_enabled()?(pp_analytics_local_auto()?'Automatic local test collection':(pp_analytics_production_auto()?'Automatic collection enabled':'Opt-in collection enabled')):'Collection disabled'?></b><small><?=pp_analytics_scope()==='local'?'Local test environment':'Production environment'?> · 90-day retention policy</small></div>
 </div>
 <form class="pa-filter card" method="get">
   <input type="hidden" name="page" value="sessions">
   <label class="field"><span class="label">Reporting period</span><select name="days"><?php foreach([7,30,90] as $d): ?><option value="<?=$d?>" <?=$visitorFilters['days']===$d?'selected':''?>>Last <?=$d?> days</option><?php endforeach; ?></select></label>
   <label class="field"><span class="label">Device</span><select name="device"><option value="">All devices</option><?php foreach(['Desktop','Mobile','Tablet','Unknown'] as $d): ?><option value="<?=pp_e($d)?>" <?=$visitorFilters['device']===$d?'selected':''?>><?=pp_e($d)?></option><?php endforeach; ?></select></label>
   <button class="btn primary" type="submit">Apply filters</button><a class="btn" href="?page=sessions">Reset</a>
 </form>
 <div class="pa-metrics"><?php foreach([['Sessions',$total,(pp_analytics_local_auto()?'Local test sessions':'Recorded sessions'),'device'],['Events',(int)$t['events'],'Accepted events','pulse'],['Active time',$total?pp_analytics_duration((int)round($t['active_ms']/$total)):'—','Average / session','history'],['Clicks',(int)$t['clicks'],'Recorded clicks','person']] as [$label,$value,$note,$icon]): ?><article class="card pa-metric"><div class="pa-metric-top"><span><?=pp_e($label)?></span><?=pp_settings_icon($icon)?></div><strong><?=pp_e(is_int($value)?number_format($value):$value)?></strong><small><?=pp_e($note)?></small></article><?php endforeach; ?></div>
 <div class="pa-insights">
  <article class="card pa-card"><div class="pa-heading"><?=pp_settings_icon('pulse')?><div><h2>Section reach</h2><p>Unique sessions reaching each section / selected sessions</p></div></div>
  <?php if($total): ?><div class="pa-bars"><?php foreach(PP_ANALYTICS_SECTIONS as $id=>$label): $n=(int)($r['reach'][$id]??0);$pct=min(100,round($n/$total*100)); ?><div class="pa-bar"><div><span><?=pp_e($label)?></span><small><?=pp_e($n)?> / <?=pp_e($total)?> · <?=$pct?>%</small></div><div class="pa-track"><span style="width:<?=$pct?>%"></span></div></div><?php endforeach; ?></div><?php else: ?><p class="pa-empty">No measured section reach for this period.</p><?php endif; ?></article>
  <div class="pa-column">
   <article class="card pa-card"><div class="pa-heading"><?=pp_settings_icon('device')?><div><h2>Device distribution</h2><p>Browser-reported device categories</p></div></div>
   <?php if($total): ?><?php foreach($r['devices'] as $d): ?><div class="pa-stat"><span><?=pp_e($d['device'])?></span><b><?=pp_e($d['n'])?></b><small><?=round($d['n']/$total*100)?>%</small></div><?php endforeach; ?><?php else: ?><p class="pa-empty">No device data yet.</p><?php endif; ?></article>
   <article class="card pa-card"><div class="pa-heading"><?=pp_settings_icon('person')?><div><h2>Top acquisition sources</h2><p>Reported, not verified</p></div></div>
   <?php if($total): ?><?php foreach($r['sources'] as $d): ?><div class="pa-stat"><span><?=pp_e($d['source_label'])?></span><b><?=pp_e($d['n'])?></b><small><?=round($d['n']/$total*100)?>%</small></div><?php endforeach; ?><?php else: ?><p class="pa-empty">No attributed sessions yet.</p><?php endif; ?></article>
  </div>
 </div>
 <?php if(isset($_GET['sid'])): ?><article class="card pa-card pa-detail" id="visitor-record">
  <div class="pa-heading"><?=pp_settings_icon('device')?><div><h2>Session record</h2><p>Observed interactions, not a person or video replay</p></div><a class="btn" href="<?=pp_e($link())?>#visitor-inbox">Close record</a></div>
  <?php if(!$visitorDetail): ?><p class="pa-empty">This session is unavailable or was withdrawn.</p><?php else: $v=$visitorDetail; ?>
  <div class="pa-record-summary"><div><small>Session ID</small><b><?=pp_e($v['public_id'])?></b></div><div><small>Device / browser</small><b><?=pp_e($v['device'].' / '.$v['browser'])?></b></div><div><small>Started / Toronto</small><b><?=pp_e(pp_date($v['started_at']))?></b></div><div><small>Active time</small><b><?=pp_e(pp_analytics_duration((int)$v['active_ms']))?></b></div><div><small>Source</small><b><?=pp_e($v['source_label'])?></b></div><div><small>Layout / viewport</small><b><?=pp_e($v['layout_version'].' / '.$v['viewport'])?></b></div></div>
  <h3>Section activity</h3><div class="tablewrap"><table><thead><tr><th>Section</th><th>Events</th><th>Active time</th><th>Depth observed</th></tr></thead><tbody><?php foreach($v['sections'] as $s): ?><tr><td data-label="Section"><?=pp_e(PP_ANALYTICS_SECTIONS[$s['section_id']]??$s['section_id'])?></td><td data-label="Events"><?=pp_e($s['events'])?></td><td data-label="Active time"><?=pp_e(pp_analytics_duration((int)$s['active_ms']))?></td><td data-label="Depth"><?=$s['progress']===null?'—':(int)$s['progress']*10 . '%'?></td></tr><?php endforeach; ?></tbody></table></div>
  <h3>Recent interactions</h3><div class="pa-timeline"><?php foreach($v['timeline'] as $e): ?><div class="pa-timeline-row"><span class="pa-timeline-dot"></span><div><b><?=pp_e(ucfirst($e['event_type']))?> · <?=pp_e(PP_ANALYTICS_SECTIONS[$e['section_id']]??$e['section_id'])?></b><small><?=pp_e($e['component_state'].' / '.$e['element_id'])?></small></div><small><?=pp_e(pp_date($e['received_at']))?></small></div><?php endforeach; ?><?php if(!$v['timeline']): ?><p class="muted">No discrete interactions recorded.</p><?php endif; ?></div><small>Latest 40 reach, state and click events by server receipt. Individual spatial overlays are planned for Phase 13.6.</small>
  <?php endif; ?>
 </article><?php endif; ?>
 <article class="card pa-card" id="visitor-inbox">
  <div class="pa-heading"><?=pp_settings_icon('device')?><div><h2>Visitor sessions</h2><p><?=pp_e($total)?> matching sessions · Toronto time</p></div></div>
  <?php if(!$r['rows']): ?><div class="pa-empty pa-empty-large"><div class="pa-empty-icon"><?=pp_settings_icon('pulse')?></div><h3>No visitor sessions yet.</h3><p><?=pp_analytics_local_auto()?'Open the local landing page and interact. Test sessions are collected automatically.':'When a visitor allows analytics and interacts with the landing page, their session will appear here. Declining does not affect project inquiries.'?></p><a class="btn" href="/" target="_blank" rel="noopener noreferrer">Open landing page ↗</a></div><?php else: ?>
  <div class="pa-session-list"><?php foreach($r['rows'] as $s): ?><a class="pa-session" href="<?=pp_e($link(['sid'=>$s['public_id']]))?>#visitor-record"><span class="pa-session-icon"><?=pp_settings_icon('device')?></span><div><b><?=pp_e($s['device'].' · '.$s['browser'])?></b><small><?=pp_e($s['public_id'])?></small></div><div><small>Source</small><b><?=pp_e($s['source_label'])?></b></div><div><small>Active time</small><b><?=pp_e(pp_analytics_duration((int)$s['active_ms']))?></b></div><div><small>Events / clicks</small><b><?=pp_e($s['event_count'].' / '.$s['click_count'])?></b></div><div><small>Started</small><b><?=pp_e(pp_date($s['started_at']))?></b></div><span aria-hidden="true">↗</span></a><?php endforeach; ?></div>
  <div class="pa-pagination"><small>Page <?=$r['p']?> / <?=$r['pages']?></small><div><?php if($r['p']>1): ?><a class="btn" href="<?=pp_e($link(['p'=>$r['p']-1]))?>">← Previous</a><?php endif; ?><?php if($r['p']<$r['pages']): ?><a class="btn" href="<?=pp_e($link(['p'=>$r['p']+1]))?>">Next →</a><?php endif; ?></div></div>
  <?php endif; ?>
 </article>
 <p class="pa-footnote">Only sessions in the selected environment are shown. Local test grants are not evidence of production visitor consent. Active time is an estimate; pointer movement is not gaze. No identity or inquiry link is inferred.</p>
</div>
