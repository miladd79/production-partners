<?php
declare(strict_types=1);
if(!defined('PP_CONSOLE_ENTRY')||empty($user)||(int)$user['must_change_password']){http_response_code(404);exit;}
$r=$funnelReport;$f=$funnelFilters;$t=$r['totals'];$crm=$r['crm'];
$pct=static fn(?float $v):string=>$v===null?'—':number_format($v,1).'%';
$num=static fn($v):string=>number_format((int)$v);
$rate=pp_funnel_pct($t['completed'],$t['sessions']);
$biggest=null;
foreach($r['stages'] as $i=>$stage){if(!$i||$stage['previous']===null||$stage['not_advanced']===0)continue;if($biggest===null||$stage['previous']<$biggest['previous'])$biggest=$stage;}
?>
<div class="fn-workspace">
 <form method="get" class="card fn-filter"><input type="hidden" name="page" value="funnel">
  <label class="field"><span class="label">Reporting period</span><select name="days"><?php foreach([7,30,90] as $d):?><option value="<?=$d?>" <?=$d===$f['days']?'selected':''?>>Last <?=$d?> days</option><?php endforeach;?></select></label>
  <label class="field"><span class="label">Device</span><select name="device"><option value="">All devices</option><?php foreach(['Desktop','Tablet','Mobile','Unknown'] as $device):?><option value="<?=pp_e($device)?>" <?=$device===$f['device']?'selected':''?>><?=pp_e($device)?></option><?php endforeach;?></select></label>
  <button type="submit" class="btn primary">Apply</button><a class="btn" href="?page=funnel">Reset</a>
 </form>
 <div class="fn-kpis">
  <article class="card fn-kpi"><small>Tracked sessions</small><strong><?=$num($t['sessions'])?></strong><span>Authorized analytics sessions</span></article>
  <article class="card fn-kpi"><small>Inquiry reached</small><strong><?=$pct(pp_funnel_pct($t['reached'],$t['sessions']))?></strong><span><?=$num($t['reached'])?> sessions</span></article>
  <article class="card fn-kpi fn-highlight"><small>Observed conversion rate</small><strong><?=$pct($rate)?></strong><span><?=$num($t['completed'])?> completed sessions</span></article>
  <article class="card fn-kpi"><small>CRM inquiries</small><strong><?=$num($crm['total'])?></strong><span>All accepted submissions in period</span></article>
 </div>
 <div class="fn-main">
  <article class="card fn-chart">
   <header class="fn-head"><div><span class="eyebrow">Session journey</span><h2>Visit to inquiry</h2><p>Share of tracked sessions reaching each milestone</p></div><span class="fn-period">Last <?=$f['days']?> days</span></header>
   <?php if(!$t['sessions']):?><div class="fn-empty"><b>No tracked sessions</b><p>Conversion rates will appear when authorized visits are recorded.</p></div><?php else:?>
   <div class="fn-stages">
    <?php foreach($r['stages'] as $i=>$s):?>
    <div class="fn-stage"><span class="fn-index"><?=str_pad((string)($i+1),2,'0',STR_PAD_LEFT)?></span><div class="fn-stage-body">
      <div class="fn-stage-title"><b><?=pp_e($s['label'])?></b><span><strong><?=$num($s['n'])?></strong> · <?=$pct($s['share'])?></span></div>
      <div class="fn-track" aria-hidden="true"><i class="fn-stage-fill fn-fill-<?=$i?>" style="width:<?=max(0,min(100,$s['share']??0))?>%"></i></div>
      <?php if($i):?><div class="fn-stage-meta"><span><?=$pct($s['previous'])?> of previous stage</span><span><?=$num($s['not_advanced'])?> not advanced</span></div><?php endif;?>
    </div></div>
    <?php endforeach;?>
   </div>
   <?php endif;?>
   <p class="fn-note">Cumulative observed milestones, not a replay or strict event sequence. Later milestones imply earlier ones. Sessions still in progress may advance later.</p>
  </article>
  <div class="fn-side">
   <article class="card fn-insight"><span class="eyebrow">Largest observed gap</span>
    <?php if($biggest):?><h2><?=pp_e($biggest['label'])?></h2><strong><?=$pct(round(100-$biggest['previous'],1))?></strong><p><?=$num($biggest['not_advanced'])?> sessions have not reached this milestone yet.</p><?php else:?><h2>Not enough progression data</h2><p>A gap will appear once measurable stage differences exist.</p><?php endif;?>
    <small>This identifies a stage to investigate, not the reason for leaving.</small>
   </article>
   <article class="card fn-verification"><h2>Completion evidence</h2>
    <div><span>Server-confirmed sessions</span><b><?=$num($t['verified_sessions'])?></b></div>
    <div><span>Server-confirmed submissions</span><b><?=$num($t['verified_submissions'])?></b></div>
    <div><span>Receipt-only sessions</span><b><?=$num($t['receipt_only'])?></b></div>
    <p class="fn-note">Receipt-only includes historical client observations. Server confirmation applies to new, attributable submissions; not every CRM inquiry has analytics consent or a recorded session.</p>
   </article>
   <article class="card fn-verification"><h2>CRM outcomes</h2>
    <div><span>Accepted submissions</span><b><?=$num($crm['total'])?></b></div>
    <div><span>Marked spam</span><b><?=$num($crm['spam'])?></b></div>
    <div><span>Won projects</span><b><?=$num($crm['won'])?></b></div>
    <a class="btn" href="?page=inquiries">Open inquiry inbox →</a>
   </article>
  </div>
 </div>
 <?php require __DIR__.'/funnel-demand-view.php'; ?>
 <div class="fn-breakdowns">
 <?php foreach(['devices'=>'By device','sources'=>'By acquisition source'] as $key=>$title):?>
  <article class="card fn-table-card"><header class="fn-head"><div><h2><?=pp_e($title)?></h2><p><?=$key==='sources'?'Top 8 sources by tracked sessions':'Observed completion by device'?></p></div></header>
  <?php if(!$r[$key]):?><p class="fn-empty">No measured sessions.</p><?php else:?><div class="fn-table-wrap"><table><thead><tr><th><?=$key==='devices'?'Device':'Source'?></th><th>Sessions</th><th>Reached</th><th>Completed</th><th>Rate</th></tr></thead><tbody>
  <?php foreach($r[$key] as $label=>$row):$pr=pp_funnel_pct($row['completed'],$row['sessions']);?><tr><th scope="row"><?=pp_e((string)$label)?></th><td><?=$num($row['sessions'])?></td><td><?=$num($row['reached'])?></td><td><?=$num($row['completed'])?></td><td class="fn-rate"><?=$pct($pr)?></td></tr><?php endforeach;?>
  </tbody></table></div><?php endif;?></article>
 <?php endforeach;?>
 </div>
 <details class="fn-method"><summary>How these numbers are calculated</summary><p>Analytics uses sessions started during the selected rolling period, within the current local or production scope and retention policy. CRM counts use inquiry creation dates in this database; they are not the same cohort. Completion includes a recorded successful receipt or server-confirmed submission. Historical measurements may miss milestones; sessions without a confirmed attribution are never matched by email, IP or identity. No personal form content is used in conversion analytics.</p></details>
</div>
