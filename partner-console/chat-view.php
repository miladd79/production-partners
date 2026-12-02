<?php
if(!defined('PP_CONSOLE_ENTRY')||empty($user)){http_response_code(404);exit;}
?>
<?php if(!pp_chat_ready($db)): ?>
<div class="notice">Live chat database is not ready. Run the console Migrate action.</div>
<?php else: ?>
<section class="lc-workspace" data-live-chat data-csrf="<?=pp_e($_SESSION['csrf'])?>">
  <aside class="lc-inbox" aria-label="Conversations">
    <header><div><span class="eyebrow">Customer support</span><h2>Conversations</h2></div><span class="lc-unread" data-lc-total>0</span></header>
    <input type="search" data-lc-search placeholder="Search conversations…" aria-label="Search conversations">
    <div class="lc-filters" role="group" aria-label="Filter conversations">
      <button type="button" data-lc-filter="all" aria-pressed="true">All</button>
      <button type="button" data-lc-filter="waiting" aria-pressed="false">Waiting</button>
      <button type="button" data-lc-filter="active" aria-pressed="false">Active</button>
      <button type="button" data-lc-filter="resolved" aria-pressed="false">Resolved</button>
    </div>
    <div class="lc-list" data-lc-list aria-label="Conversation list"></div>
  </aside>
  <section class="lc-conversation" aria-label="Selected conversation">
    <div data-lc-empty class="lc-empty"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 8h34v25H23L12 41v-8H7Z"/><path d="M14 17h20m-20 8h13"/></svg><h2>Every project starts with a conversation.</h2><p>Select a conversation to reply. New messages appear here automatically.</p></div>
    <div data-lc-thread class="lc-thread" hidden>
      <header class="lc-thread-head"><div><h2 data-lc-name></h2><p data-lc-state class="muted"></p></div><button class="btn" type="button" data-lc-resolve>Resolve</button></header>
      <div class="lc-messages" role="log" aria-live="polite" data-lc-messages></div>
      <form class="lc-compose" data-lc-compose>
        <textarea name="body" aria-label="Reply" rows="2" maxlength="1500" placeholder="Reply to visitor…" required></textarea>
        <button type="submit" class="btn primary">Send <span aria-hidden="true">↗</span></button>
      </form>
    </div>
    <p class="lc-feedback" role="status" data-lc-feedback></p>
  </section>
  <aside class="lc-profile" aria-label="Contact details">
    <header><span class="eyebrow">Website visitor</span><h2>Contact details</h2></header>
    <div class="lc-profile-body" data-lc-profile hidden><div class="lc-avatar" data-lc-avatar></div><strong data-lc-profile-name></strong><dl><dt>Email address</dt><dd data-lc-email></dd><dt>Phone number</dt><dd data-lc-phone></dd><dt>Channel</dt><dd>Website chat</dd><dt>Conversation</dt><dd data-lc-reference></dd></dl></div>
    <p class="muted" data-lc-profile-empty>Contact information will appear when you select a conversation.</p>
  </aside>
</section>
<?php endif; ?>
