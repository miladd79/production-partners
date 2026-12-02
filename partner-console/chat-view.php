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
    </div>
    <div class="lc-list" data-lc-list aria-label="Conversation list"></div>
  </aside>
  <section class="lc-conversation" aria-label="Selected conversation">
    <div data-lc-empty class="lc-empty"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 8h34v25H23L12 41v-8H7Z"/><path d="M14 17h20m-20 8h13"/></svg><h2>Every project starts with a conversation.</h2><p>Select a conversation to reply. New messages appear here automatically.</p></div>
    <div data-lc-thread class="lc-thread" hidden>
      <header class="lc-thread-head">
        <button class="lc-back" type="button" data-lc-back aria-label="Back to conversations"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6M9 12h12"/></svg></button>
        <button class="lc-person" type="button" data-lc-open-profile aria-label="View contact details" aria-haspopup="dialog"><span class="lc-avatar" data-lc-header-avatar></span><span><strong data-lc-name></strong><small data-lc-state class="muted"></small></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button>
      </header>
      <div class="lc-messages" role="log" aria-live="polite" data-lc-messages></div>
      <form class="lc-compose" data-lc-compose>
        <?php require dirname(__DIR__).'/components/chat-media-controls.php'; ?>
        <textarea name="body" aria-label="Reply" rows="1" enterkeyhint="send" title="Enter to send · Shift+Enter for a new line" maxlength="1500" placeholder="Reply to visitor…"></textarea>
        <button type="submit" class="btn primary">Send <span aria-hidden="true">↗</span></button>
      </form>
    </div>
    <p class="lc-feedback" role="status" data-lc-feedback></p>
  </section>
  <dialog class="lc-profile" data-lc-profile-dialog aria-labelledby="lc-profile-title">
    <header><div><span class="eyebrow">Website visitor</span><h2 id="lc-profile-title">Contact details</h2></div><button type="button" class="btn" data-lc-close-profile aria-label="Close contact details">✕</button></header>
    <div class="lc-profile-body" data-lc-profile><div class="lc-avatar" data-lc-avatar></div><strong data-lc-profile-name></strong><dl><dt>Email address</dt><dd data-lc-email></dd><dt>Phone number</dt><dd data-lc-phone></dd><dt>Channel</dt><dd>Website chat</dd><dt>Conversation</dt><dd data-lc-reference></dd></dl></div>
    <div class="lc-revoke-section">
      <div data-lc-revoke-summary><button type="button" class="lc-revoke-btn" data-lc-revoke>Revoke conversation</button><p>End this chat and return the visitor to the contact form.</p></div>
      <div data-lc-revoke-confirm hidden>
        <strong>Revoke this conversation?</strong>
        <p>The visitor must enter their details again. Saved contact information is retained. Previous messages expire under the existing 10-day policy.</p>
        <div class="lc-revoke-actions"><button class="btn" type="button" data-lc-revoke-cancel>Cancel</button><button class="lc-revoke-btn" type="button" data-lc-revoke-submit>Confirm revoke</button></div>
      </div>
      <p class="lc-revoke-feedback" role="status" data-lc-revoke-feedback></p>
    </div>
  </dialog>
</section>
<?php endif; ?>
