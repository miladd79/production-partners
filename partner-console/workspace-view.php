<?php
if(!defined('PP_CONSOLE_ENTRY')||empty($user)){http_response_code(404);exit;}
?>
<div class="pageintro"><div><div class="eyebrow">Management workspace</div><h1><?=pp_e($pages[$page])?></h1><?php if($page==='settings'): ?><p>Manage your profile, security and workspace health.</p><?php endif; ?></div></div><?php if ($flash): ?><div class="notice live-flash" role="status"><?=pp_e($flash)?></div><?php endif; ?>
<?php if ($page==='settings'): require __DIR__.'/settings-view.php'; ?>
<?php elseif($page==='inquiries'): require __DIR__.'/inquiry-view.php'; ?>
<?php elseif($page==='chat'): require __DIR__.'/chat-view.php'; ?>
<?php elseif($page==='chat-contacts'): require __DIR__.'/chat-contacts-view.php'; ?>
<?php elseif($page==='sessions'): require __DIR__.'/analytics-view.php'; ?>
<?php elseif($page==='heatmaps'): require __DIR__.'/heatmap-view.php'; ?>
<?php elseif($page==='funnel'): require __DIR__.'/funnel-view.php'; ?>
<?php elseif($page==='overview'): ?><article class="card live-hero"><div class="eyebrow">Workspace operational</div><h2>Welcome, <?=pp_e($user['display_name'])?>.</h2><p>Project inquiries are connected. Visitor analytics is <?=pp_analytics_enabled()?(pp_analytics_local_auto()?'automatic in local testing':(pp_analytics_production_auto()?'automatic':'available by opt-in')):'disabled'?>. Aggregate heatmaps are available.</p><a class="btn" href="?page=inquiries">Open inquiry inbox →</a> <a class="btn" href="?page=sessions">Explore visitor sessions →</a></article><div class="crm-metrics"><?php foreach(['total'=>'All inquiries','new'=>'New requests','reviewing'=>'Reviewing','won'=>'Won projects'] as $key=>$label): ?><article class="card"><div class="eyebrow"><?=pp_e($label)?></div><strong><?=pp_e($key==='total'?array_sum($inquiryTotals):$inquiryTotals[$key])?></strong></article><?php endforeach; ?></div><div class="live-phases"><article class="card"><div class="eyebrow">Conversion analytics</div><h3>From visit to inquiry</h3><p>Measure form progress and confirmed submissions.</p><a class="btn" href="?page=funnel">Explore conversion →</a></article></div>
<?php else: ?><article class="card live-hero"><div class="eyebrow">Scheduled integration</div><h2><?=pp_e($pages[$page])?> is not connected yet.</h2><p>Live data is intentionally unavailable until its backend phase is implemented and verified. Synthetic values are never presented as real activity.</p></article><?php endif; ?>
<div class="footer-note"><span>I as Idea / Partner Console</span></div>
