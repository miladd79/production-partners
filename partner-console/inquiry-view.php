<?php
declare(strict_types=1);
if (!defined('PP_CONSOLE_ENTRY') || empty($user) || (int)$user['must_change_password']) { http_response_code(404); exit; }
function pp_crm_link(array $f,int $p): string { return '?'.http_build_query(['page'=>'inquiries','q'=>$f['q'],'status'=>$f['status'],'sort'=>$f['sort'],'p'=>$p]); }
function pp_crm_status(string $s): string { return PP_INQUIRY_STATUSES[$s]??'Unknown'; }
?>
<?php if($inquiry): ?>
<?php
$crmIcons=[
 'person'=>'<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
 'mail'=>'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
 'phone'=>'<path d="M7 3h3l2 5-3 2a12 12 0 0 0 5 5l2-3 5 2v3a4 4 0 0 1-4 4A18 18 0 0 1 3 7a4 4 0 0 1 4-4Z"/>',
 'file'=>'<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
 'globe'=>'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18m0-18a15 15 0 0 0 0 18"/>',
 'monitor'=>'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v4m-4 0h8"/>',
 'clock'=>'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 'note'=>'<path d="M5 3h14v14l-4 4H5zM15 21v-4h4M8 8h8m-8 4h6"/>',
 'status'=>'<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="2" fill="currentColor" stroke="none"/>'
];
$crmIcon=static fn(string $key):string=>'<svg class="crm-record-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">'.$crmIcons[$key].'</svg>';
$crmServices=array_filter(array_map('trim',explode(',',(string)($inquiry['services']??''))));
$crmSource=$inquiry['source_label']??'Not recorded';
?>
<section id="crm-detail-content" class="crm-record" data-inquiry-id="<?=pp_e($inquiry['id'])?>" data-status="<?=pp_e($inquiry['status'])?>" aria-label="Inquiry details">
  <?php if(empty($fragment)): ?><a class="btn crm-back" href="?page=inquiries">← Back to inquiries</a><?php endif; ?>
  <?php if(!empty($fragment)&&$flash): ?><div class="notice live-flash" role="status"><?=pp_e($flash)?></div><?php endif; ?>
  <header class="crm-record-summary">
    <div class="crm-record-identity">
      <div class="crm-record-avatar"><?=$crmIcon('person')?></div>
      <div class="crm-record-person"><div class="crm-record-ref"><?=pp_e($inquiry['public_reference'])?></div><h2><?=pp_e($inquiry['name'])?></h2><p><?=pp_e($inquiry['company']?:'Independent / not specified')?></p></div>
    </div>
    <div class="crm-record-state"><span class="crm-status" data-status="<?=pp_e($inquiry['status'])?>"><?=pp_e(pp_crm_status($inquiry['status']))?></span><span class="crm-record-received"><?=$crmIcon('clock')?> <?=pp_e(pp_date($inquiry['created_at']))?> · Toronto</span></div>
    <form method="post" class="crm-record-status-form" data-crm-action="status">
      <?php pp_fields('inquiry_status'); ?><input type="hidden" name="inquiry_id" value="<?=pp_e($inquiry['id'])?>">
      <label class="field"><span class="label">Manage status</span><select name="status"><?php foreach(PP_INQUIRY_STATUSES as $key=>$label): ?><option value="<?=pp_e($key)?>" <?=$key===$inquiry['status']?'selected':''?>><?=pp_e($label)?></option><?php endforeach; ?></select></label>
      <button class="btn primary" type="submit">Update</button>
    </form>
  </header>
  <div class="crm-record-tabs" data-crm-tabs hidden aria-label="Inquiry sections">
    <button type="button" data-crm-tab="overview"><?=$crmIcon('file')?> Overview</button>
    <button type="button" data-crm-tab="activity"><?=$crmIcon('note')?> Notes &amp; activity <span class="crm-record-tab-count"><?=count($inquiryNotes)?><?=count($inquiryNotes)===100?'+':''?></span></button>
  </div>
  <section class="crm-record-panel" data-crm-panel="overview" aria-label="Overview">
    <div class="crm-record-layout">
      <article class="crm-record-card">
        <div class="crm-record-heading"><?=$crmIcon('file')?><div><h3>Project details</h3><p>Submitted by the client</p></div></div>
        <div class="crm-record-brief-field"><span class="crm-record-label crm-record-brief-label" id="crm-record-brief-label">Project brief</span>
        <p class="crm-record-brief" aria-labelledby="crm-record-brief-label"><?=pp_e($inquiry['brief'])?></p></div>
        <div class="crm-record-services"><span class="crm-record-label">Requested services</span><div class="crm-service-chips"><?php foreach($crmServices as $service): ?><span><?=pp_e($service)?></span><?php endforeach; ?><?php if(!$crmServices): ?><span class="crm-record-empty">Not specified</span><?php endif; ?></div></div>
        <dl class="crm-record-grid"><div><dt>Project stage</dt><dd><?=pp_e($inquiry['stage']?:'Not specified')?></dd></div><div><dt>Target timeline</dt><dd><?=pp_e($inquiry['timeline']?:'Not specified')?></dd></div></dl>
      </article>
      <article class="crm-record-card">
        <div class="crm-record-heading"><?=$crmIcon('person')?><div><h3>Contact information</h3><p>Reach the client directly</p></div></div>
        <dl class="crm-record-contact">
          <div><?=$crmIcon('mail')?><div><dt>Email</dt><dd><a href="mailto:<?=pp_e(str_replace('%40','@',rawurlencode($inquiry['email'])))?>"><?=pp_e($inquiry['email'])?></a></dd></div></div>
          <div><?=$crmIcon('phone')?><div><dt>Phone</dt><dd><?=pp_e($inquiry['phone']?:'Not specified')?></dd></div></div>
        </dl>
        <a class="btn crm-record-email" href="mailto:<?=pp_e(str_replace('%40','@',rawurlencode($inquiry['email'])))?>"><?=$crmIcon('mail')?> Email client <span aria-hidden="true">↗</span></a>
      </article>
      <article class="crm-record-card crm-record-acquisition">
        <div class="crm-record-heading"><?=$crmIcon('globe')?><div><h3>Acquisition source</h3><p>Reported by the visitor's browser</p></div></div>
        <div class="crm-record-source"><strong><?=pp_e($crmSource)?></strong><?php if(!empty($inquiry['source_medium'])): ?><span class="crm-record-medium"><?=pp_e($inquiry['source_medium'])?></span><?php endif; ?></div>
        <?php if(!empty($inquiry['source_host'])): ?><div class="crm-record-host"><?=pp_e($inquiry['source_host'])?></div><?php endif; ?>
      </article>
      <article class="crm-record-card">
        <div class="crm-record-heading"><?=$crmIcon('monitor')?><div><h3>Submission context</h3><p>Technical details · Toronto time</p></div></div>
        <dl class="crm-record-grid"><div><dt>Browser (reported)</dt><dd><?=pp_e($inquiry['browser']?:'Unknown')?></dd></div><div><dt>Device (estimated)</dt><dd><?=pp_e($inquiry['device']?:'Unknown')?></dd></div></dl>
        <dl class="crm-record-times"><div><dt>Received</dt><dd><?=pp_e(pp_date($inquiry['created_at']))?></dd></div><div><dt>Last updated</dt><dd><?=pp_e(pp_date($inquiry['updated_at']))?></dd></div></dl>
      </article>
    </div>
  </section>
  <section class="crm-record-panel" data-crm-panel="activity" aria-label="Notes and activity">
    <div class="crm-record-activity">
      <article class="crm-record-card crm-record-compose">
        <div class="crm-record-heading"><?=$crmIcon('note')?><div><h3>Add internal note</h3><p>Visible only to authorized administrators</p></div></div>
        <form method="post" class="live-form" data-crm-action="note">
          <?php pp_fields('inquiry_note'); ?><input type="hidden" name="inquiry_id" value="<?=pp_e($inquiry['id'])?>">
          <label class="field"><span class="label">Note</span><textarea name="note" required maxlength="2000" rows="5" placeholder="Next steps, conversation details or follow-up…"></textarea></label>
          <button class="btn primary" type="submit">Save internal note</button>
        </form>
      </article>
      <article class="crm-record-card">
        <div class="crm-record-heading"><?=$crmIcon('clock')?><div><h3>Activity timeline</h3><p>Newest first · Toronto time</p></div></div>
        <div class="crm-record-timeline">
          <?php foreach($inquiryNotes as $n): ?><div class="crm-record-event"><div class="crm-record-event-icon"><?=$crmIcon($n['kind']==='status'?'status':'note')?></div><div><div class="crm-record-event-meta"><b><?=pp_e($n['kind']==='status'?'Status changed':'Internal note')?></b><small><?=pp_e(pp_date($n['created_at']))?></small></div><small><?=pp_e($n['display_name'])?></small><p><?=pp_e($n['note'])?></p></div></div><?php endforeach; ?>
          <?php if(count($inquiryNotes)<100): ?><div class="crm-record-event"><div class="crm-record-event-icon"><?=$crmIcon('file')?></div><div><div class="crm-record-event-meta"><b>Inquiry received</b><small><?=pp_e(pp_date($inquiry['created_at']))?></small></div><small>Project inquiry form</small></div></div><?php else: ?><small>Showing the 100 most recent entries.</small><?php endif; ?>
        </div>
      </article>
    </div>
  </section>
</section>
<?php else: ?>
<div class="crm-metrics"><?php foreach(['total'=>'All inquiries','new'=>'New requests','contacted'=>'Contacted','won'=>'Won projects'] as $k=>$label): ?><a class="card crm-metric" href="?page=inquiries<?=$k==='total'?'':'&amp;status='.pp_e($k)?>"><div class="eyebrow"><?=pp_e($label)?></div><strong><?=pp_e($k==='total'?array_sum($inquiryTotals):$inquiryTotals[$k])?></strong></a><?php endforeach; ?></div>
<article class="card crm-inbox"><div class="crm-heading"><div><div class="eyebrow">Incoming projects</div><h2>Inquiry inbox</h2><p class="muted"><?=pp_e($inquiryTotal)?> matching inquiries · Toronto time</p></div><form method="post"><?php pp_fields('inquiry_export'); foreach(['q','status','sort'] as $k): ?><input type="hidden" name="<?=pp_e($k)?>" value="<?=pp_e($inquiryFilters[$k])?>"><?php endforeach; ?><button class="btn" <?=!$inquiryTotal?'disabled':''?>>Export CSV ↓</button></form></div>
<form class="crm-filters" method="get"><input type="hidden" name="page" value="inquiries"><label class="field"><span class="label">Search inquiries</span><input name="q" maxlength="60" value="<?=pp_e($inquiryFilters['q'])?>" placeholder="Name, company, email or reference"></label><label class="field"><span class="label">Status</span><select name="status"><option value="">All statuses</option><?php foreach(PP_INQUIRY_STATUSES as $key=>$label): ?><option value="<?=pp_e($key)?>" <?=$inquiryFilters['status']===$key?'selected':''?>><?=pp_e($label)?></option><?php endforeach; ?></select></label><label class="field"><span class="label">Sort</span><select name="sort"><option value="newest">Newest first</option><option value="oldest" <?=$inquiryFilters['sort']==='oldest'?'selected':''?>>Oldest first</option></select></label><button class="btn primary">Apply</button><a class="btn" href="?page=inquiries">Clear</a></form>
<?php if(!$inquiryRows): ?><div class="crm-empty"><div class="eyebrow">Inbox / <?=pp_e($inquiryTotal)?></div><h3><?=$inquiryFilters['q']||$inquiryFilters['status']?'No matching inquiries':'Your inbox is ready.'?></h3><p class="muted">New requests will appear here after successful submission from the landing page.</p></div><?php else: ?><div class="crm-list"><?php foreach($inquiryRows as $r): ?><a class="crm-row" data-crm-open href="?page=inquiries&amp;id=<?=pp_e($r['id'])?>"><div class="crm-row-person"><small><?=pp_e($r['public_reference'])?></small><b><?=pp_e($r['name'])?></b><span class="muted"><?=pp_e($r['company']?:$r['email'])?></span></div><div class="crm-row-services"><small>Services</small><span><?=pp_e($r['services']?:'Not specified')?></span></div><div><small>Received</small><span><?=pp_e(pp_date($r['created_at']))?></span></div><span class="crm-status" data-status="<?=pp_e($r['status'])?>"><?=pp_e(pp_crm_status($r['status']))?></span><span class="crm-arrow" aria-hidden="true">↗</span></a><?php endforeach; ?></div><div class="crm-pagination"><span class="muted">Page <?=pp_e($inquiryFilters['p'])?> / <?=pp_e(max(1,(int)ceil($inquiryTotal/20)))?></span><div><?php if($inquiryFilters['p']>1): ?><a class="btn" href="<?=pp_e(pp_crm_link($inquiryFilters,$inquiryFilters['p']-1))?>">← Previous</a><?php endif; ?><?php if($inquiryFilters['p']*20<$inquiryTotal): ?><a class="btn" href="<?=pp_e(pp_crm_link($inquiryFilters,$inquiryFilters['p']+1))?>">Next →</a><?php endif; ?></div></div><?php endif; ?>
</article>
<dialog id="crm-inquiry-dialog" class="crm-dialog" aria-labelledby="crm-dialog-title"><div class="crm-dialog-shell"><header class="crm-dialog-header"><div><div class="eyebrow">Project inquiries / record</div><h2 id="crm-dialog-title" tabindex="-1">Inquiry details</h2></div><button class="btn crm-dialog-close" type="button" aria-label="Close inquiry" data-crm-close>×</button></header><div class="crm-dialog-body" data-crm-body></div><div class="crm-record-announcement" data-crm-announcement role="status" aria-live="polite"></div></div></dialog>
<?php endif; ?>
