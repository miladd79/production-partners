<?php
if(!defined('PP_CONSOLE_ENTRY')||empty($user)||(int)$user['must_change_password']){http_response_code(404);exit;}
$demand=$r['demand'];
$definitions=[
 'service'=>['What do you need support with?','Share of inquiries selecting each service','Services requested'],
 'stage'=>['Project stage','Stage of the project at submission','Project readiness'],
 'timeline'=>['Target timeline','Requested timing at submission','Delivery expectations']
];
?>
<section class="fn-demand" aria-labelledby="fn-demand-title">
 <header class="fn-demand-heading">
  <div><h2 id="fn-demand-title">Inquiry demand</h2><p>Submitted project preferences · Last <?=$f['days']?> days</p></div>
  <div class="fn-demand-base"><strong><?=$num($demand['total'])?></strong><span>Non-spam inquiries</span></div>
 </header>
 <div class="fn-demand-grid">
 <?php foreach($definitions as $kind=>[$title,$subtitle,$eyebrow]):?>
  <article class="card fn-demand-card">
   <header><span class="eyebrow"><?=pp_e($eyebrow)?></span><h3><?=pp_e($title)?></h3><p><?=pp_e($subtitle)?></p></header>
   <?php if($demand['total']===0):?><div class="fn-demand-empty">No submitted preferences yet.</div><?php endif;?>
   <div class="fn-demand-rows">
   <?php foreach($demand['groups'][$kind] as $row):?>
    <div class="fn-demand-row<?=in_array($row['key'],['','__other__'],true)?' fn-demand-muted':''?>">
     <div class="fn-demand-label"><span><?=pp_e($row['label'])?></span><span><b><?=$num($row['n'])?></b><small><?=$pct($row['share'])?></small></span></div>
     <div class="fn-demand-track" aria-hidden="true"><i style="width:<?=max(0,min(100,$row['share']??0))?>%"></i></div>
    </div>
   <?php endforeach;?>
   </div>
   <p class="fn-note"><?=$kind==='service'?'Multiple services may be selected; percentages can exceed 100% in total.':'One response per inquiry, including unspecified values.'?></p>
  </article>
 <?php endforeach;?>
 </div>
 <p class="fn-note fn-demand-note">Based on saved CRM inquiries, excluding spam, with the same period and device filters. These are demand shares, not conversion rates for individual options.</p>
</section>
