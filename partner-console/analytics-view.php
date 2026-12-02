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
 <div class="pa-metrics"><?php foreach([['Total sessions',$total,'Recorded sessions','device'],['Unique visitors',(int)$t['unique_visitors'],'Recognized browsers · estimate','person'],['Page views',(int)$t['page_views'],'Recorded page loads','device'],['Avg. engagement',$total?pp_analytics_duration((int)round($t['active_ms']/$total)):'—','Active time / session','history']] as [$label,$value,$note,$icon]): ?><article class="card pa-metric"><div class="pa-metric-top"><span><?=pp_e($label)?></span><?=pp_settings_icon($icon)?></div><strong><?=pp_e(is_int($value)?number_format($value):$value)?></strong><small><?=pp_e($note)?></small></article><?php endforeach; ?></div>
 <div class="pa-secondary-metrics card"><div><span>Events</span><strong><?=number_format((int)$t['events'])?></strong></div><div><span>Clicks</span><strong><?=number_format((int)$t['clicks'])?></strong></div><div><span>Visitor coverage</span><strong><?=$total?round((int)$t['identified_sessions']/$total*100):0?>%</strong></div></div>
 <p class="pa-metric-note">Unique visitors estimates distinct recognized browsers, not people. Coverage is the share of sessions with a browser identifier. Page views count explicit page loads recorded since this update. Earlier sessions remain in the totals.</p>
 <div class="pa-insights">
  <article class="card pa-card"><div class="pa-heading"><?=pp_settings_icon('pulse')?><div><h2>Section reach</h2><p>Unique sessions reaching each section · split-stage coverage shown separately</p></div></div>
  <?php if($total): ?><div class="pa-bars"><?php foreach(PP_ANALYTICS_SECTIONS as $id=>$label): $n=(int)($r['reach'][$id]??0);$split=in_array($id,['hero-intro','work-section'],true);$denominator=$id==='site-header'?(int)$r['header_sessions']:($split?(int)$r['split_sessions']:$total);$pct=$denominator?min(100,round($n/$denominator*100)):0; ?><div class="pa-bar"><div><span><?=pp_e($label)?></span><small><?=$denominator?pp_e($n.' / '.$denominator.' · '.$pct.'%'):'Not measured yet'?></small></div><div class="pa-track"><span style="width:<?=$pct?>%"></span></div></div><?php endforeach; ?></div><?php if(!empty($r['reach'][PP_ANALYTICS_LEGACY_SECTION])): ?><p class="pa-metric-note">Historical shared-stage reach: <?=number_format((int)$r['reach'][PP_ANALYTICS_LEGACY_SECTION])?> sessions. Earlier combined events are not assigned to either new section. <a href="?page=heatmaps&amp;section=hero-experience">View legacy report</a>.</p><?php endif; ?><p class="pa-metric-note">Hero and Selected Work use <?=number_format((int)$r['split_sessions'])?> sessions with at least one split-stage reach event as their denominator. Header reach uses sessions with recorded header exposure; other sections use all selected sessions. Earlier unseparated data is excluded from the split-stage percentages.</p><?php else: ?><p class="pa-empty">No measured section reach for this period.</p><?php endif; ?></article>
  <div class="pa-column">
   <article class="card pa-card"><div class="pa-heading"><?=pp_settings_icon('device')?><div><h2>Device distribution</h2><p>Browser-reported device categories</p></div></div>
   <?php if($total): ?><?php foreach($r['devices'] as $d): ?><div class="pa-stat"><span><?=pp_e($d['device'])?></span><b><?=pp_e($d['n'])?></b><small><?=round($d['n']/$total*100)?>%</small></div><?php endforeach; ?><?php else: ?><p class="pa-empty">No device data yet.</p><?php endif; ?></article>
   <article class="card pa-card"><div class="pa-heading"><?=pp_settings_icon('person')?><div><h2>Top acquisition sources</h2><p>Reported, not verified</p></div></div>
   <?php if($total): ?><?php foreach($r['sources'] as $d): ?><div class="pa-stat"><span><?=pp_e($d['source_label'])?></span><b><?=pp_e($d['n'])?></b><small><?=round($d['n']/$total*100)?>%</small></div><?php endforeach; ?><?php else: ?><p class="pa-empty">No attributed sessions yet.</p><?php endif; ?></article>
  </div>
 </div>
 <article class="card pa-card pa-geo">
  <div class="pa-heading"><svg class="pp-settings-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18m0-18a15 15 0 0 0 0 18"/></svg><div><h2>Audience geography</h2><p>Sessions by approximate country · selected period and device</p></div></div>
  <?php $known=0;foreach($r['countries'] as $country)if($country['country_code']!==null)$known+=(int)$country['n']; ?>
  <div class="pa-geo-summary"><div><small>Countries detected</small><strong><?=count(array_filter($r['countries'],static fn($c)=>$c['country_code']!==null))?></strong></div><div><small>Location coverage</small><strong><?=$total?round($known/$total*100):0?>%</strong></div></div>
  <?php if($total): ?><div class="pa-bars pa-geo-bars"><?php foreach($r['countries'] as $country): $n=(int)$country['n'];$pct=round($n/$total*100,1);$code=$country['country_code']; ?>
   <div class="pa-bar"><div><span class="pa-geo-name"><span class="pa-country-code"><?=pp_e($code??(pp_analytics_scope()==='local'?'DEV':'—'))?></span><?=pp_e(pp_analytics_country_label($code,pp_analytics_scope()))?></span><small><?=number_format($n)?> · <?=$pct?>%</small></div><div class="pa-track"><span class="<?=$code===null?'pa-geo-unknown':''?>" style="width:<?=$pct?>%"></span></div></div>
  <?php endforeach; ?></div><?php else: ?><p class="pa-empty">No geographic session data for this period.</p><?php endif; ?>
  <p class="pa-metric-note"><?=pp_analytics_scope()==='local'?'Loopback sessions do not have a geographic location.':'Country data requires a trusted server GeoIP integration. VPNs and proxies can affect accuracy. Unknown sessions are included in the denominator.'?></p>
 </article>
 <?php if(isset($_GET['sid'])): ?>
 <article class="card pa-card" id="visitor-record">
  <div class="pa-heading"><?=pp_settings_icon('device')?><div><h2>Session record</h2><p>Observed visitor activity</p></div><a class="btn" href="<?=pp_e($link())?>#visitor-inbox">Close record</a></div>
  <?php if(!$visitorDetail): ?><p class="pa-empty">This session is unavailable or was withdrawn.</p><?php else: require __DIR__.'/session-record.php'; endif; ?>
 </article>
 <?php endif; ?>
 <article class="card pa-card" id="visitor-inbox">
  <div class="pa-heading"><?=pp_settings_icon('device')?><div><h2>Visitor sessions</h2><p><?=pp_e($total)?> matching sessions · Toronto time</p></div></div>
  <?php if(!$r['rows']): ?><div class="pa-empty pa-empty-large"><div class="pa-empty-icon"><?=pp_settings_icon('pulse')?></div><h3>No visitor sessions yet.</h3><p><?=pp_analytics_local_auto()?'Open the local landing page and interact. Test sessions are collected automatically.':'When a visitor allows analytics and interacts with the landing page, their session will appear here. Declining does not affect project inquiries.'?></p><a class="btn" href="/" target="_blank" rel="noopener noreferrer">Open landing page ↗</a></div><?php else: ?>
  <div class="pa-session-list"><?php foreach($r['rows'] as $s): ?><a class="pa-session" data-pa-open href="<?=pp_e($link(['sid'=>$s['public_id']]))?>#visitor-record"><span class="pa-session-icon"><?=pp_settings_icon('device')?></span><div><b><?=pp_e($s['device'].' · '.$s['browser'])?></b><small><?=pp_e($s['public_id'])?> · <?=pp_e(pp_analytics_country_label($s['country_code'],pp_analytics_scope()))?></small></div><div><small>Source</small><b><?=pp_e($s['source_label'])?></b></div><div><small>Active time</small><b><?=pp_e(pp_analytics_duration((int)$s['active_ms']))?></b></div><div><small>Views / clicks</small><b><?=pp_e($s['page_views'].' / '.$s['click_count'])?></b></div><div><small>Started</small><b><?=pp_e(pp_date($s['started_at']))?></b></div><span aria-hidden="true">↗</span></a><?php endforeach; ?></div>
  <div class="pa-pagination"><small>Page <?=$r['p']?> / <?=$r['pages']?></small><div><?php if($r['p']>1): ?><a class="btn" href="<?=pp_e($link(['p'=>$r['p']-1]))?>">← Previous</a><?php endif; ?><?php if($r['p']<$r['pages']): ?><a class="btn" href="<?=pp_e($link(['p'=>$r['p']+1]))?>">Next →</a><?php endif; ?></div></div>
  <?php endif; ?>
 </article>
 <dialog id="pa-session-dialog" class="pa-session-dialog" aria-labelledby="pa-dialog-title">
  <header class="pa-dialog-header"><div><span class="eyebrow">Visitor sessions / Record</span><h2 id="pa-dialog-title" tabindex="-1">Session record</h2></div><button class="btn pa-dialog-close" type="button" data-pa-close aria-label="Close session record"><svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="1.7" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></header>
  <div class="pa-dialog-body" data-pa-body></div>
  <p class="pa-sr-only" role="status" aria-live="polite" data-pa-announcement></p>
 </dialog>
 <p class="pa-footnote">Only sessions in the selected environment are shown. Local test grants are not evidence of production visitor consent. Active time is an estimate; pointer movement is not gaze. No identity or inquiry link is inferred.</p>
</div>
