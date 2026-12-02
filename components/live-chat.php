<?php
$chatPhone=preg_replace('/[^+0-9]/','',$site['phone']??'');
require_once __DIR__.'/../config/chat-contact.php';
$chatWa=pp_chat_contact_url();
?>
<div class="pp-chat" data-pp-chat hidden>
  <dialog class="pp-chat-panel" id="pp-chat-panel" aria-labelledby="pp-chat-title">
    <header class="pp-chat-head">
      <span class="pp-chat-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 4h16v12H9l-5 4V4Z"/><path d="M8 9h8m-8 4h5"/></svg></span>
      <div class="pp-chat-title"><strong id="pp-chat-title">Let's talk.</strong><span>Production Partners</span></div>
      <?php if($chatWa): ?><a class="pp-chat-wa" href="<?=e($chatWa)?>" target="_blank" rel="noopener noreferrer" title="WhatsApp" aria-label="Contact on WhatsApp"><svg class="pp-chat-wa-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg></a><?php else: ?><button class="pp-chat-wa" type="button" disabled title="WhatsApp is not configured" aria-label="WhatsApp is not configured"><svg class="pp-chat-wa-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg></button><?php endif; ?>
      <?php if($chatPhone): ?><a href="tel:<?=e($chatPhone)?>" title="Call us" aria-label="Call us"><svg viewBox="0 0 24 24"><path d="m7 3 4 5-3 3a15 15 0 0 0 5 5l3-3 5 4-2 4C9 21 3 15 3 5Z"/></svg></a><?php endif; ?>
      <button type="button" data-pn-toggle aria-label="Notification preferences" title="Notification preferences" aria-expanded="false" aria-controls="pp-chat-notifications"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/></svg></button>
      <button type="button" data-chat-close aria-label="Minimize chat" autofocus><svg viewBox="0 0 24 24" aria-hidden="true"><path class="pp-chat-minimize-icon" d="M5 12h14"/><path class="pp-chat-close-icon" d="m6 6 12 12M18 6 6 18"/></svg></button>
    </header>
    <div id="pp-chat-notifications" class="pn-visitor-panel" data-pn-panel hidden><?php require __DIR__.'/chat-notification-preferences.php'; ?></div>
    <div class="pp-chat-content">
      <div data-chat-loading class="pp-chat-loading">Connecting to our workspace…</div>
      <form data-chat-start class="pp-chat-start" hidden>
        <div class="pp-chat-intro"><span class="pp-chat-kicker">YOUR NEXT PROJECT</span><strong>How can we help?</strong><p>Share your details to start a conversation with our production team.</p></div>
        <label>Full name<input name="name" autocomplete="name" placeholder="Your name" maxlength="120" required></label>
        <label>Phone number<input name="phone" type="tel" autocomplete="tel" placeholder="+1 416 …" maxlength="40" required></label>
        <label>Email address<input name="email" type="email" autocomplete="email" placeholder="you@studio.com" maxlength="254" required></label>
        <label class="pp-chat-consent"><input name="marketing_email" type="checkbox"><span>I'd like to receive offers from I as Idea by email. I can unsubscribe at any time.</span></label>
        <p class="pp-chat-notice">By starting a conversation, you agree to the use of your contact details for support. Our support team may receive chat notifications via Telegram.</p>
        <input type="hidden" name="notice" value="on">
        <button class="pp-chat-primary" type="submit">Start conversation <span aria-hidden="true">↗</span></button>
      </form>
      <div data-chat-thread class="pp-chat-thread" hidden>
        <div class="pp-chat-messages" data-chat-messages role="log" aria-live="polite" aria-label="Conversation messages">
          <div class="pp-chat-welcome">Hi! Tell us about your next project. We're here to help.</div>
        </div>
        <form data-chat-send class="pp-chat-compose">
          <?php require __DIR__.'/chat-media-controls.php'; ?>
          <textarea name="body" rows="1" enterkeyhint="send" title="Enter to send · Shift+Enter for a new line" maxlength="1500" aria-label="Message" placeholder="Write a message…"></textarea>
          <button class="pp-chat-send" type="submit" aria-label="Send message"><svg viewBox="0 0 24 24"><path d="M12 19V5m-6 6 6-6 6 6"/></svg></button>
        </form>
      </div>
      <p class="pp-chat-error" data-chat-error role="status" hidden></p>
    </div>
    <footer class="pp-chat-foot"><span aria-hidden="true"></span> Private conversation · I as Idea</footer>
  </dialog>
  <button class="pp-chat-launch" type="button" aria-label="Open live chat" aria-controls="pp-chat-panel" aria-expanded="false">
    <svg class="pp-chat-launch-icon" viewBox="0 0 32 32" aria-hidden="true"><path d="M5 5h22v17H15l-7 5v-5H5V5Z"/><path d="M10 12h12m-12 5h8"/></svg><svg class="pp-chat-x" viewBox="0 0 32 32" aria-hidden="true"><path d="m9 9 14 14M23 9 9 23"/></svg>
    <span class="pp-chat-unread" hidden aria-hidden="true"></span>
    <span class="pp-chat-sr" data-chat-announcement aria-live="polite"></span>
  </button>
</div>
