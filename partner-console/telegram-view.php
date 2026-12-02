<?php
declare(strict_types=1);
if(!defined('PP_CONSOLE_ENTRY')||empty($user)||(int)$user['must_change_password']){http_response_code(404);exit;}
?>
<?php if(empty($telegramReady)): ?>
<article class="card pp-settings-card"><div class="pp-settings-heading"><?=pp_settings_icon('telegram')?><div><h2>Telegram Integration</h2><p>Run the console migration to prepare the integration.</p></div></div></article>
<?php else: ?>
<?php $tg=$telegram;$ids=$tg['ids'];$verified=$tg['check_state']==='ok';$results=array_column($tg['admin_results'],null,'id');$connected=count(array_filter($tg['admin_results'],static fn($r)=>$r['state']==='connected')); ?>
<section class="pp-tg" data-tg-settings aria-label="Telegram integration">
  <article class="card pp-tg-hero">
    <div class="pp-tg-brand"><?=pp_settings_icon('telegram')?></div>
    <div class="pp-tg-title"><span class="eyebrow">SUPPORT CHANNEL</span><h2>Telegram Integration</h2><p>Connect your support bot and authorize up to four team members.</p></div>
    <span class="pp-tg-state" data-tg-bot-state data-state="<?=$verified?'verified':($tg['has_token']?'configured':'empty')?>"><i aria-hidden="true"></i><span data-tg-bot-label><?=$verified?'Verified':($tg['has_token']?'Token saved':'Not connected')?></span></span>
  </article>
  <div class="pp-tg-health">
    <div class="pp-tg-metric"><span>Authorized admins</span><strong><?=count($ids)?> <small>/ 4</small></strong><small data-tg-admin-count><?=$connected?> of <?=count($ids)?> reachable</small><div class="pp-tg-slots" aria-hidden="true"><?php for($i=0;$i<4;$i++): ?><i data-filled="<?=$i<count($ids)?'1':'0'?>" data-delivery="<?=pp_e($results[$ids[$i]??'']['state']??'neutral')?>"></i><?php endfor; ?></div></div>
    <div class="pp-tg-metric"><span>Bot identity</span><strong class="pp-tg-botname" data-tg-bot-name><?=$verified?'@'.pp_e($tg['bot_username']):'Not verified'?></strong><small data-tg-bot-id><?=$verified?'ID '.pp_e($tg['bot_id']):'Test the saved token'?></small></div>
    <div class="pp-tg-metric"><span>Transport</span><strong class="pp-tg-botname" data-tg-transport><?=$verified?($tg['webhook_present']?'Webhook registered':'No webhook'):'Not checked'?></strong><small data-tg-pending><?=$verified?pp_e($tg['pending_updates']).' pending updates':'Read-only diagnostics'?></small></div>
  </div>
  <div class="pp-tg-grid">
    <article class="card pp-settings-card">
      <div class="pp-settings-heading"><?=pp_settings_icon('lock')?><div><h2>Connection &amp; access</h2><p>Credentials are encrypted and never displayed again.</p></div></div>
      <form class="pp-settings-form pp-tg-form" method="post" action="/partner-console/?page=settings&amp;tab=telegram" autocomplete="off">
        <?php pp_fields('telegram_save'); ?>
        <input type="hidden" name="revision" value="<?=pp_e($tg['revision'])?>">
        <label class="field"><span class="label">Bot token</span><input type="password" name="bot_token" maxlength="117" autocomplete="new-password" spellcheck="false" placeholder="<?=$tg['has_token']?'Token saved — leave blank to keep it':'Paste your BotFather token'?>"></label>
        <small class="pp-tg-hint">Create a bot in <a href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer">@BotFather</a>. Keep the token private.</small>
        <div class="pp-tg-section-title"><h3>Authorized Telegram admin IDs</h3><small><?=count($ids)?> of 4 saved</small></div>
        <p class="pp-tg-hint">Personal numeric user IDs only. Leave unused slots blank. Each ID must be unique. These IDs are an allowlist, not Telegram account verification.</p>
        <div class="pp-tg-admins">
          <?php for($i=0;$i<4;$i++): $savedId=$ids[$i]??'';$result=$results[$savedId]??null; ?>
          <label class="pp-tg-admin" data-tg-admin data-saved-id="<?=pp_e($savedId)?>" data-delivery="<?=pp_e($result['state']??'neutral')?>"><span class="pp-tg-admin-icon"><?=pp_settings_icon('person')?></span><span class="pp-tg-admin-field"><span class="label">Administrator <?=$i+1?></span><input name="admin_ids[]" type="text" inputmode="numeric" maxlength="16" pattern="[1-9][0-9]{0,15}" autocomplete="off" spellcheck="false" placeholder="Telegram user ID" value="<?=pp_e($savedId)?>"><small class="pp-tg-admin-result" data-tg-admin-result><?=pp_e($result['label']??($savedId!==''?'Not tested':''))?></small></span><span class="pp-tg-slot-num"><?=str_pad((string)($i+1),2,'0',STR_PAD_LEFT)?></span></label>
          <?php endfor; ?>
        </div>
        <div class="pp-tg-section-title"><h3>Notification preferences</h3><small>Live delivery</small></div>
        <div class="pp-tg-preferences">
          <label class="pp-tg-enable"><span><b>Enable customer notifications</b><small>Share disclosed support contact details and presence with authorized Telegram administrators. Verify your privacy notice before enabling.</small></span><input type="checkbox" name="notifications_enabled" value="1" <?=!empty($tg['notifications_enabled'])?'checked':''?>></label>
          <?php foreach(['notify_new'=>['New conversations','Contact details after the first actual message'],'notify_messages'=>['New visitor messages','Contact-only alerts for unread visitor messages'],'notify_media'=>['Image and voice messages','Contact-only alerts; open a reply session to receive the actual file']] as $key=>[$title,$description]): ?>
          <label><span><b><?=pp_e($title)?></b><small><?=pp_e($description)?></small></span><input type="checkbox" name="<?=pp_e($key)?>" value="1" <?=$tg[$key]?'checked':''?>></label>
          <?php endforeach; ?>
        </div>
        <small class="pp-tg-hint">Save and test credentials before enabling. To replace a token or administrator ID, disable notifications, save, then test and enable again. A separate worker must be running.</small>
        <p class="pp-tg-hint">Panel link: <?=pp_e(pp_tg_console_url('')?strtok(pp_tg_console_url(''),'?'):'Configure PP_TELEGRAM_CONSOLE_ORIGIN')?>. Confirm this HTTPS address is reachable from Telegram.</p>
        <?php pp_field('Confirm current console password','current','password','','required autocomplete="current-password" maxlength="72"'); ?>
        <div class="pp-settings-form-end"><button class="btn primary" type="submit">Save settings</button><small>Changes apply to the shared support integration.</small></div>
      </form>
    </article>
    <div class="pp-tg-side">
      <article class="card pp-settings-card">
        <div class="pp-settings-heading"><?=pp_settings_icon('pulse')?><div><h2>Connection diagnostics</h2><p>Check the currently saved credentials with Telegram.</p></div></div>
        <dl class="pp-tg-diagnostic">
          <div><dt>Last result</dt><dd data-tg-last-result class="<?=$verified?'pp-settings-good':''?>"><?=pp_e(pp_tg_state_label($tg['check_state']))?></dd></div>
          <div><dt>Last checked · Toronto</dt><dd data-tg-last-checked><?=$tg['checked_at']?pp_e(pp_date($tg['checked_at'])):'Not tested yet'?></dd></div>
          <div><dt>PHP runtime</dt><dd><?=function_exists('curl_init')&&function_exists('openssl_encrypt')?'cURL / OpenSSL available':'cURL / OpenSSL required'?></dd></div>
        </dl>
        <form data-tg-test method="post" action="/partner-console/?page=settings&amp;tab=telegram"><?php pp_fields('telegram_test'); ?><input type="hidden" name="revision" value="<?=pp_e($tg['revision'])?>"><button class="btn" type="submit" <?=$tg['has_token']?'':'disabled'?>><?=pp_settings_icon('pulse')?> <span data-tg-test-label>Test saved connection</span></button></form><p class="pp-tg-test-feedback" data-tg-feedback role="status" aria-live="polite"></p>
        <p class="pp-tg-hint">Checks the saved bot and sends one silent test message to each saved administrator. No customer data is sent. Save changes before testing.</p>
        <p class="pp-tg-warning" data-tg-webhook-warning <?=$verified&&$tg['webhook_present']?'':'hidden'?>>Telegram reports a registered webhook. Long polling is unavailable until it is removed. See Connection method below.</p>
      </article>
      <article class="card pp-settings-card pp-tg-transport">
        <div class="pp-settings-heading"><?=pp_settings_icon('telegram')?><div><h2>Connection method</h2><p>Choose how incoming Telegram updates reach the support system.</p></div></div>
        <?php $mode=$tg['transport_mode']??'polling';$origin=pp_tg_webhook_url();$canActivate=$origin&&pp_https()&&!pp_local()&&$verified&&!empty($tg['notifications_enabled']);$inbox=array_column($inboxQueue??[],'total','state'); ?>
        <form class="pp-settings-form" method="post" action="/partner-console/?page=settings&amp;tab=telegram">
          <?php pp_fields('telegram_transport'); ?><input type="hidden" name="revision" value="<?=pp_e($tg['revision'])?>">
          <fieldset class="pp-tg-modes"><legend class="pp-tg-hint">Incoming transport</legend>
            <label><input type="radio" name="transport" value="polling" <?=$mode==='polling'?'checked':''?>><span><b>Long Polling</b><small>Local development · CLI worker with --poll</small></span><i><?=$mode==='polling'?'Selected':''?></i></label>
            <label><input type="radio" name="transport" value="webhook" <?=$mode==='webhook'?'checked':''?> <?=!$canActivate&&$mode!=='webhook'?'disabled':''?>><span><b>Production Webhook</b><small>HTTPS endpoint · durable incoming queue</small></span><i><?=$mode==='webhook'?'Selected':''?></i></label>
          </fieldset>
          <div class="pp-tg-webhook-url"><small>Webhook endpoint</small><code><?=pp_e($tg['webhook_url']??$origin??'Configure PP_TELEGRAM_WEBHOOK_ORIGIN on the server')?></code></div>
          <p class="pp-tg-hint">Secret: <?=($mode==='webhook'?'Managed privately by the server':'Generated on activation')?>. Pending Telegram updates are preserved; an unrelated registered webhook is never overwritten.</p>
          <?php if(!$canActivate): ?><p class="pp-tg-warning">Webhook activation requires an explicitly configured public HTTPS origin, verified bot and enabled customer notifications. Local polling stays available.</p><?php endif; ?>
          <?php pp_field('Confirm current console password','current','password','','required autocomplete="current-password" maxlength="72"'); ?>
          <button type="submit" class="btn primary" <?=$tg['has_token']?'':'disabled'?>>Apply connection method</button>
        </form>
        <div class="pp-tg-section-title"><h3>Webhook health</h3><small>Last verified remote status</small></div>
        <dl class="pp-tg-diagnostic">
          <div><dt>Transport</dt><dd><?=pp_e($tg['transport_state']??'Not checked')?></dd></div>
          <div><dt>Last health check · Toronto</dt><dd><?=$tg['transport_checked_at']?pp_e(pp_date($tg['transport_checked_at'])):'Never'?></dd></div>
          <div><dt>Telegram pending updates</dt><dd><?=pp_e($tg['pending_updates']??'Unknown')?></dd></div>
          <div><dt>Last delivery error · Toronto</dt><dd><?=$tg['transport_error_at']?pp_e(pp_date($tg['transport_error_at'])):'None reported / not checked'?></dd></div>
          <div><dt>Last accepted webhook · Toronto</dt><dd><?=$tg['webhook_seen_at']?pp_e(pp_date($tg['webhook_seen_at'])):'None yet'?></dd></div>
          <div><dt>Last accepted update · Toronto</dt><dd><?=$tg['inbound_seen_at']?pp_e(pp_date($tg['inbound_seen_at'])):'None yet'?></dd></div>
        </dl>
        <div class="pp-tg-queue"><?php foreach(['queued'=>'Queued','processing'=>'Processing','processed'=>'Handled','failed'=>'Failed','uncertain'=>'Unconfirmed','discarded'=>'Discarded'] as $key=>$label): ?><div><small><?=pp_e($label)?></small><strong><?=pp_e($inbox[$key]??0)?></strong></div><?php endforeach; ?></div>
        <form method="post" action="/partner-console/?page=settings&amp;tab=telegram"><?php pp_fields('telegram_health'); ?><input type="hidden" name="revision" value="<?=pp_e($tg['revision'])?>"><button type="submit" class="btn" <?=$tg['has_token']?'':'disabled'?>>Refresh transport health</button></form>
        <p class="pp-tg-hint">Registered means Telegram reports the configured URL, not proof of endpoint delivery. Send an authorized test message or callback and check Last accepted webhook and worker status. Remote health is refreshed by the running worker approximately once per minute. Queue counts cover retained records, not lifetime totals.</p>
      </article>
      <article class="card pp-settings-card">
        <div class="pp-settings-heading"><?=pp_settings_icon('pulse')?><div><h2>Delivery worker</h2><p>Background notification queue · last recorded activity</p></div></div>
        <?php $queue=array_column($telegramQueue??[],'total','state');$seen=$tg['worker_seen_at']??null;$recent=$seen&&strtotime($seen.' UTC')>time()-120; ?>
        <dl class="pp-tg-diagnostic">
          <div><dt>Notifications</dt><dd><?=!empty($tg['notifications_enabled'])?'Enabled':'Disabled'?></dd></div>
          <div><dt>Worker heartbeat</dt><dd><?=$recent?'Recently active':'Not running or no recent heartbeat'?></dd></div>
          <div><dt>Last activity · Toronto</dt><dd><?=$seen?pp_e(pp_date($seen)):'Never'?></dd></div>
          <div><dt>Last transport result</dt><dd><?=pp_e($tg['worker_state']??'Not started')?></dd></div>
        </dl>
        <div class="pp-tg-queue"><?php foreach(['queued'=>'Queued','sent'=>'Sent','failed'=>'Failed','uncertain'=>'Unconfirmed'] as $key=>$label): ?><div><small><?=pp_e($label)?></small><strong><?=pp_e($queue[$key]??0)?></strong></div><?php endforeach; ?></div>
        <div class="pp-tg-section-title"><h3>Conversation cleanup</h3><small><?=!empty($cleanupReady)?'Automatic':'Migration required'?></small></div>
        <?php $clean=array_column($cleanupQueue??[],'total','bucket'); ?>
        <div class="pp-tg-queue"><?php foreach(['active'=>'Active session','pending'=>'Pending cleanup','deleted'=>'Deleted / already absent','failed'=>'Failed','expired'=>'Expired','skipped'=>'Protected'] as $key=>$label): ?><div><small><?=pp_e($label)?></small><strong><?=pp_e($clean[$key]??0)?></strong></div><?php endforeach; ?></div>
        <p class="pp-tg-hint">Only recorded temporary messages in authorized private bot chats are deleted after exit. Entry notifications and website history are protected. Telegram limits deletion to 48 hours; counts retain recent results for seven days.</p>
        <p class="pp-tg-hint">Direct replies require a running worker, an active session and Reply to a message in that session. A session expires after 30 minutes without a manager reply.</p>
        <p class="pp-tg-hint">Counts are from retained conversations, not lifetime totals. Refresh this tab to see new activity. Pending alerts expire after 30 minutes.</p>
      </article>
      <article class="card pp-settings-card">
        <div class="pp-settings-heading"><?=pp_settings_icon('shield')?><div><h2>Setup checklist</h2><p>Private bot access, step by step.</p></div></div>
        <div class="pp-tg-step"><span>01</span><div><b>Create your bot</b><p>Use /newbot in @BotFather and copy the token into this panel.</p></div></div>
        <div class="pp-tg-step"><span>02</span><div><b>Authorize your team</b><p>Add up to four personal numeric Telegram IDs. Each member should open the bot and press Start before future notifications.</p></div></div>
        <div class="pp-tg-step"><span>03</span><div><b>Verify connection</b><p>Save settings, then test. Green means Telegram accepted the test message; red means delivery failed or could not be confirmed.</p></div></div>
        <div class="pp-tg-step"><span>04</span><div><b>Activate notifications</b><p>Enable delivery and run the Telegram worker. Use polling for a dedicated local bot. Tap Reply to message on a new notification, then use Telegram Reply on a message in that session. On a public HTTPS deployment, select Production Webhook and run the worker without --poll.</p></div></div>
      </article>
      <?php if($tg['has_token']): ?>
      <article class="card pp-settings-card pp-tg-disconnect">
        <div class="pp-settings-heading"><?=pp_settings_icon('shield')?><div><h2>Disconnect integration</h2><p>Remove local token and all authorized IDs. Switch a managed webhook to Long Polling first. This removes local configuration, not the token at BotFather or an unrelated webhook.</p></div></div>
        <form class="pp-settings-form" method="post" action="/partner-console/?page=settings&amp;tab=telegram"><?php pp_fields('telegram_disconnect'); ?><input type="hidden" name="revision" value="<?=pp_e($tg['revision'])?>"><?php pp_field('Current console password','current','password','','required autocomplete="current-password" maxlength="72"'); ?><button class="btn danger" type="submit">Disconnect &amp; clear</button></form>
      </article>
      <?php endif; ?>
    </div>
  </div>
</section>
<?php endif; ?>
