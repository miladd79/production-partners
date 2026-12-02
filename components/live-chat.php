<?php
$chatPhone=preg_replace('/[^+0-9]/','',$site['phone']??'');
require_once __DIR__.'/../config/chat-contact.php';
$chatWa=pp_chat_contact_url();
?>
<div class="pp-chat" data-pp-chat hidden>
  <section class="pp-chat-panel" id="pp-chat-panel" aria-labelledby="pp-chat-title" inert hidden>
    <header class="pp-chat-head">
      <span class="pp-chat-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 4h16v12H9l-5 4V4Z"/><path d="M8 9h8m-8 4h5"/></svg></span>
      <div class="pp-chat-title"><strong id="pp-chat-title">Let's talk.</strong><span>Production Partners</span></div>
      <?php if($chatWa): ?><a class="pp-chat-wa" href="<?=e($chatWa)?>" target="_blank" rel="noopener noreferrer" title="WhatsApp" aria-label="Contact on WhatsApp"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 11.6a8.6 8.6 0 0 1-12.8 7.5L3 20.5l1.5-4.6A8.6 8.6 0 1 1 20.5 11.6Z"/><path d="m8 7 2 3-1 1c1 2 2 3 4 4l1-1 3 2c-1 3-5 1-7-1s-4-6-2-8Z"/></svg></a><?php else: ?><button class="pp-chat-wa" type="button" disabled title="WhatsApp is not configured" aria-label="WhatsApp is not configured"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 11.6a8.6 8.6 0 0 1-12.8 7.5L3 20.5l1.5-4.6A8.6 8.6 0 1 1 20.5 11.6Z"/><path d="m8 7 2 3-1 1c1 2 2 3 4 4l1-1 3 2c-1 3-5 1-7-1s-4-6-2-8Z"/></svg></button><?php endif; ?>
      <?php if($chatPhone): ?><a href="tel:<?=e($chatPhone)?>" title="Call us" aria-label="Call us"><svg viewBox="0 0 24 24"><path d="m7 3 4 5-3 3a15 15 0 0 0 5 5l3-3 5 4-2 4C9 21 3 15 3 5Z"/></svg></a><?php endif; ?>
      <button type="button" data-chat-close aria-label="Minimize chat"><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button>
    </header>
    <div class="pp-chat-content">
      <div data-chat-loading class="pp-chat-loading">Connecting to our workspace…</div>
      <form data-chat-start class="pp-chat-start" hidden>
        <div class="pp-chat-intro"><span class="pp-chat-kicker">YOUR NEXT PROJECT</span><strong>How can we help?</strong><p>Share your details to start a conversation with our production team.</p></div>
        <label>Full name<input name="name" autocomplete="name" placeholder="Your name" maxlength="120" required></label>
        <label>Phone number<input name="phone" type="tel" autocomplete="tel" placeholder="+1 416 …" maxlength="40" required></label>
        <label>Email address<input name="email" type="email" autocomplete="email" placeholder="you@studio.com" maxlength="254" required></label>
        <label class="pp-chat-consent"><input name="notice" type="checkbox" required><span>I understand my contact details are retained for support, and conversation history is deleted after 10 days of inactivity.</span></label>
        <label class="pp-chat-consent"><input name="marketing_email" type="checkbox"><span>Optional: I agree to receive promotional emails from I as Idea. I can unsubscribe at any time.</span></label>
        <button class="pp-chat-primary" type="submit">Start conversation <span aria-hidden="true">↗</span></button>
      </form>
      <div data-chat-thread class="pp-chat-thread" hidden>
        <div class="pp-chat-messages" data-chat-messages role="log" aria-live="polite" aria-label="Conversation messages">
          <div class="pp-chat-welcome">Hi! Tell us about your next project. We're here to help.</div>
        </div>
        <form data-chat-send class="pp-chat-compose">
          <textarea name="body" rows="2" maxlength="1500" aria-label="Message" placeholder="Write a message…" required></textarea>
          <button class="pp-chat-send" type="submit" aria-label="Send message"><svg viewBox="0 0 24 24"><path d="M12 19V5m-6 6 6-6 6 6"/></svg></button>
        </form>
      </div>
      <p class="pp-chat-error" data-chat-error role="status" hidden></p>
    </div>
    <footer class="pp-chat-foot"><span aria-hidden="true"></span> Private conversation · I as Idea</footer>
  </section>
  <button class="pp-chat-launch" type="button" aria-label="Open live chat" aria-controls="pp-chat-panel" aria-expanded="false">
    <svg class="pp-chat-launch-icon" viewBox="0 0 32 32" aria-hidden="true"><path d="M5 5h22v17H15l-7 5v-5H5V5Z"/><path d="M10 12h12m-12 5h8"/></svg><svg class="pp-chat-x" viewBox="0 0 32 32" aria-hidden="true"><path d="m9 9 14 14M23 9 9 23"/></svg>
    <span class="pp-chat-unread" hidden aria-hidden="true"></span>
    <span class="pp-chat-sr" data-chat-announcement aria-live="polite"></span>
  </button>
</div>
