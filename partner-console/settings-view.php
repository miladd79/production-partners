<?php
declare(strict_types=1);
if(!defined('PP_CONSOLE_ENTRY')||empty($user)){http_response_code(404);exit;}
$locked=(bool)$user['must_change_password'];
?>
<div class="pp-settings">
  <?php if(!$locked): ?>
  <nav class="pp-settings-tabs" aria-label="Settings sections"><a href="?page=settings" <?=($settingsTab??'account')==='account'?'aria-current="page"':''?>>Account &amp; security</a><a href="?page=settings&amp;tab=telegram" <?=($settingsTab??'account')==='telegram'?'aria-current="page"':''?>><?=pp_settings_icon('telegram')?> Telegram Integration</a><a href="?page=settings&amp;tab=notifications" <?=($settingsTab??'account')==='notifications'?'aria-current="page"':''?>>Notifications</a></nav>
  <?php if(($settingsTab??'account')==='notifications'): ?>
  <article class="card pp-settings-card pn-console-card"><?php require dirname(__DIR__).'/components/chat-notification-preferences.php'; ?><p class="pn-hint">Admin Web Push subscriptions expire with the current console session. Sign in and enable again after expiry.</p></article>
  </div><?php return; endif; ?>
  <?php if(($settingsTab??'account')==='telegram'): require __DIR__.'/telegram-view.php'; ?>
  </div><?php return; endif; ?>
  <?php endif; ?>
  <?php if(!$locked): ?>
  <header class="pp-settings-profile">
    <div class="pp-settings-avatar"><?=pp_settings_icon('person')?></div>
    <div class="pp-settings-identity"><span class="eyebrow">Administrator account</span><h2><?=pp_e($user['display_name'])?></h2><p>@<?=pp_e($user['username'])?><?php if(!empty($user['email'])): ?> · <?=pp_e($user['email'])?><?php endif; ?></p></div>
    <span class="pp-settings-state"><?=pp_settings_icon('shield')?> Signed in</span>
  </header>
  <?php if($profilePending): ?>
  <section class="card pp-settings-confirm" aria-labelledby="pp-settings-confirm-title">
    <div class="pp-settings-heading"><?=pp_settings_icon('lock')?><div><h2 id="pp-settings-confirm-title">Confirm account changes</h2><p>Changing your username or email requires password verification. Confirmation expires after five minutes.</p></div></div>
    <dl class="pp-settings-summary"><?php foreach(['display_name'=>'Display name','username'=>'Username','email'=>'Email'] as $key=>$label): ?><div><dt><?=pp_e($label)?></dt><dd><?=pp_e($profilePending['values'][$key]?:'Not specified')?></dd></div><?php endforeach; ?></dl>
    <form method="post" class="pp-settings-confirm-form"><?php pp_fields('profile_confirm'); pp_field('Current password','current','password','','required autocomplete="current-password" maxlength="72"'); ?><button class="btn primary" type="submit">Confirm changes</button></form>
    <form method="post"><?php pp_fields('profile_cancel'); ?><button class="btn" type="submit">Cancel changes</button></form>
  </section>
  <?php endif; ?>
  <?php endif; ?>
  <div class="pp-settings-grid">
    <?php if(!$locked): ?>
    <article class="card pp-settings-card">
      <div class="pp-settings-heading"><?=pp_settings_icon('person')?><div><h2>Account settings</h2><p>Update your personal and sign-in details.</p></div></div>
      <form class="pp-settings-form" method="post">
        <?php pp_fields('profile'); pp_field('Display name','display_name','text',$user['display_name'],'required maxlength="100" autocomplete="name"'); pp_field('Username','username','text',$user['username'],'required maxlength="48" autocomplete="username"'); pp_field('Email','email','email',$user['email']??'','maxlength="254" autocomplete="email"'); ?>
        <div class="pp-settings-form-end"><button class="btn primary" type="submit">Save account</button><small>Username or email changes require confirmation.</small></div>
      </form>
    </article>
    <?php endif; ?>
    <article class="card pp-settings-card <?=$locked?'pp-settings-locked':''?>">
      <div class="pp-settings-heading"><?=pp_settings_icon('shield')?><div><h2>Password &amp; security</h2><p>Protect access to your workspace.</p></div></div>
      <?php if($locked): ?><p class="notice">Change the temporary password to unlock your workspace.</p><?php endif; ?>
      <form class="pp-settings-form" method="post">
        <?php pp_fields('password'); pp_field('Current password','current','password','','required autocomplete="current-password" maxlength="72"'); pp_field('New password','new','password','','required autocomplete="new-password" minlength="14" maxlength="72"'); pp_field('Confirm password','confirm','password','','required autocomplete="new-password" minlength="14" maxlength="72"'); ?>
        <small>Use a unique password of 14–72 bytes. Changing it signs out all devices.</small>
        <div class="pp-settings-form-end"><button class="btn primary" type="submit">Change password</button></div>
      </form>
    </article>
  </div>
  <?php if(!$locked): ?>
  <article class="card pp-settings-card pp-settings-health">
    <div class="pp-settings-heading"><?=pp_settings_icon('pulse')?><div><h2>System health</h2><p>Live runtime and connection details.</p></div></div>
    <dl class="pp-settings-health-grid">
      <div><dt>Database</dt><dd class="pp-settings-good">Connected</dd></div>
      <div><dt>PHP version</dt><dd><?=pp_e(PHP_VERSION)?></dd></div>
      <div><dt>Transport</dt><dd><?=pp_https()?'HTTPS':'Local HTTP'?></dd></div>
      <div><dt>Analytics collector</dt><dd class="<?=pp_analytics_enabled()?'pp-settings-good':'muted'?>"><?=pp_analytics_enabled()?(pp_analytics_local_auto()?'Local auto enabled':(pp_analytics_production_auto()?'Automatic enabled':'Opt-in enabled')):'Disabled'?></dd></div>
    </dl>
  </article>
  <article class="card pp-settings-card">
    <div class="pp-settings-heading"><?=pp_settings_icon('device')?><div><h2>Active sessions</h2><p>Manage devices signed in to your account. Times shown in Toronto.</p></div><span class="pp-settings-count"><?=count($sessions)?><?=count($sessions)===100?'+':''?></span></div>
    <div class="pp-settings-session-list">
      <?php foreach($sessions as $session): $current=(string)$session['id']===(string)$user['session_id']; ?>
      <div class="pp-settings-session"><span class="pp-settings-session-icon"><?=pp_settings_icon('device')?></span><div class="pp-settings-session-info"><b><?=pp_e($session['client_label'])?></b><small>Last active <?=pp_e(pp_date($session['last_seen_at']))?></small><small>Signed in <?=pp_e(pp_date($session['created_at']))?></small></div>
        <?php if($current): ?><span class="pp-settings-state">Current session</span><?php else: ?><form method="post"><?php pp_fields('revoke'); ?><input type="hidden" name="session_id" value="<?=pp_e($session['id'])?>"><button class="btn danger" type="submit">Revoke</button></form><?php endif; ?>
      </div><?php endforeach; ?>
      <?php if(!$sessions): ?><p class="muted">No active sessions reported.</p><?php endif; ?>
    </div><small>Sessions expire after 30 minutes idle or 12 hours total.</small>
  </article>
  <article class="card pp-settings-card">
    <div class="pp-settings-heading"><?=pp_settings_icon('history')?><div><h2>Activity log</h2><p>Latest account and workspace security events · Toronto time.</p></div></div>
    <div class="tablewrap pp-settings-audit"><table><thead><tr><th>Activity</th><th>Outcome</th><th>Toronto time</th></tr></thead><tbody>
      <?php foreach($audit as $a): ?><tr><td data-label="Activity"><?=pp_e(ucfirst(str_replace('_',' ',$a['action'])))?></td><td data-label="Outcome"><span class="pp-settings-outcome" data-outcome="<?=pp_e($a['outcome'])?>"><?=pp_e(ucfirst($a['outcome']))?></span></td><td data-label="Toronto time"><?=pp_e(pp_date($a['occurred_at']))?></td></tr><?php endforeach; ?>
      <?php if(!$audit): ?><tr><td colspan="3">No activity recorded.</td></tr><?php endif; ?>
    </tbody></table></div><small>Showing up to 50 most recent events.</small>
  </article>
  <?php endif; ?>
</div>
