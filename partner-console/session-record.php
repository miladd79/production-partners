<?php
declare(strict_types=1);
if(!defined('PP_CONSOLE_ENTRY')||empty($user)||(int)$user['must_change_password']||empty($visitorDetail)){http_response_code(404);exit;}
$v=$visitorDetail;
$sections=array_column($v['sections'],null,'section_id');
$sectionCount=count(array_intersect_key($sections,PP_ANALYTICS_SECTIONS));
$legacy=$sections[PP_ANALYTICS_LEGACY_SECTION]??null;
$events=['reach'=>'Section reached','state'=>'State changed','click'=>'Click'];
?>
<section class="pa-record" id="<?=!empty($sessionFragment)?'pa-record-content':'pa-record-inline'?>" aria-label="Session details">
 <div class="pa-record-identity">
  <div class="pa-record-avatar"><?=pp_settings_icon('device')?></div>
  <div class="pa-record-person"><span class="eyebrow">Session / <?=pp_e($v['public_id'])?></span><h3><?=pp_e($v['device'].' · '.$v['browser'])?></h3><p><?=pp_e(pp_analytics_country_label($v['country_code'],pp_analytics_scope()))?> · <?=pp_e($v['source_label'])?></p></div>
 </div>
 <div class="pa-record-metrics">
  <?php foreach([['Active time',pp_analytics_duration((int)$v['active_ms'])],['Page views',number_format((int)$v['page_views'])],['Clicks',number_format((int)$v['click_count'])],['Events',number_format((int)$v['event_count'])]] as [$label,$value]): ?><div><small><?=pp_e($label)?></small><strong><?=pp_e($value)?></strong></div><?php endforeach; ?>
 </div>
 <nav class="pa-record-tabs" data-pa-tabs hidden aria-label="Session sections"><button type="button" data-pa-tab="overview"><?=pp_settings_icon('device')?>Overview</button><button type="button" data-pa-tab="sections"><?=pp_settings_icon('pulse')?>Section activity</button><button type="button" data-pa-tab="timeline"><?=pp_settings_icon('history')?>Timeline</button></nav>
 <section class="pa-record-panel" data-pa-panel="overview" aria-label="Overview">
  <article class="pa-record-card">
   <div class="pa-record-heading"><?=pp_settings_icon('device')?><div><h3>Visit context</h3><p>Browser, acquisition and approximate location</p></div></div>
   <dl class="pa-record-facts">
    <?php foreach([['Session ID',$v['public_id']],['Browser',$v['browser']],['Device',$v['device']],['Viewport',$v['viewport']],['Approx. country',pp_analytics_country_label($v['country_code'],pp_analytics_scope())],['Acquisition source',$v['source_label']],['Source medium',$v['source_medium']??'Not recorded'],['Layout version',$v['layout_version']]] as [$label,$value]): ?><div><dt><?=pp_e($label)?></dt><dd><?=pp_e($value)?></dd></div><?php endforeach; ?>
   </dl>
  </article>
  <article class="pa-record-card">
   <div class="pa-record-heading"><?=pp_settings_icon('history')?><div><h3>Visit timing</h3><p>All dates shown in Toronto time</p></div></div>
   <dl class="pa-record-facts"><div><dt>Started</dt><dd><?=pp_e(pp_date($v['started_at']))?></dd></div><div><dt>Last recorded activity</dt><dd><?=pp_e(pp_date($v['last_seen_at']))?></dd></div><div><dt>Observed active time</dt><dd><?=pp_e(pp_analytics_duration((int)$v['active_ms']))?></dd></div><div><dt>Sections with events</dt><dd><?=$sectionCount?> / <?=count(PP_ANALYTICS_SECTIONS)?></dd></div></dl>
  </article>
 </section>
 <section class="pa-record-panel" data-pa-panel="sections" aria-label="Section activity">
  <article class="pa-record-card">
   <div class="pa-record-heading"><?=pp_settings_icon('pulse')?><div><h3>Section activity</h3><p>In landing-page order · recorded events and observed depth</p></div></div>
   <div class="pa-record-sections">
    <?php foreach(PP_ANALYTICS_SECTIONS as $id=>$label): $s=$sections[$id]??null;$depth=isset($s['progress'])?max(0,min(100,(int)$s['progress']*10)):null; ?>
    <div class="pa-record-section"><div class="pa-record-section-top"><b><?=pp_e($label)?></b><small><?=$s?pp_e(number_format((int)$s['events']).' events · '.pp_analytics_duration((int)$s['active_ms'])):'No recorded activity'?></small></div>
     <?php if($depth!==null): ?><div class="pa-record-depth"><div class="pa-track" role="meter" aria-label="<?=pp_e($label.' observed depth')?>" aria-valuemin="0" aria-valuemax="100" aria-valuenow="<?=$depth?>"><span style="width:<?=$depth?>%"></span></div><small><?=$depth?>%</small></div><?php else: ?><small class="muted">Depth not measured</small><?php endif; ?>
    </div>
    <?php endforeach; ?>
   </div>
   <?php if($legacy): ?><div class="pa-record-section"><b><?=pp_e(PP_ANALYTICS_LEGACY_LABEL)?></b><small><?=number_format((int)$legacy['events'])?> events · <?=pp_e(pp_analytics_duration((int)$legacy['active_ms']))?></small><p class="pa-metric-note">Recorded before independent tracking. Not attributed to either Hero or Selected Work.</p></div><?php endif; ?>
   <p class="pa-metric-note">Depth measures observed section progress, not proof of reading. Hero and Selected Work use separate progress ranges in motion mode and native section depth in static mode. No recorded activity does not prove a section was never visited.</p>
  </article>
 </section>
 <section class="pa-record-panel" data-pa-panel="timeline" aria-label="Timeline">
  <article class="pa-record-card">
   <div class="pa-record-heading"><?=pp_settings_icon('history')?><div><h3>Recent interactions</h3><p>Latest 40 events · newest first · server receipt time</p></div></div>
   <div class="pa-record-timeline"><?php foreach($v['timeline'] as $e): ?>
    <div class="pa-record-event" data-event-type="<?=pp_e($e['event_type'])?>"><span class="pa-record-event-icon"><?=pp_settings_icon($e['event_type']==='click'?'person':($e['event_type']==='state'?'pulse':'device'))?></span><div class="pa-record-event-content"><div class="pa-record-event-head"><b><?=pp_e($events[$e['event_type']]??$e['event_type'])?></b><small><?=pp_e(pp_date($e['received_at']))?></small></div><p><?=pp_e(pp_analytics_section_label($e['section_id']))?></p><small><?=pp_e(pp_analytics_control_label($e['element_id']))?><?php if($e['component_state']!=='default'): ?> · State: <?=pp_e($e['component_state'])?><?php endif; ?></small></div></div>
   <?php endforeach; ?><?php if(!$v['timeline']): ?><p class="pa-empty">No reach, state or click events recorded yet.</p><?php endif; ?></div>
  </article>
 </section>
 <p class="pa-metric-note">Pseudonymous session activity, not a person or video replay. Location and active time are estimates.</p>
</section>
