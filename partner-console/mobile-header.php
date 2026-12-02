<?php
if(!defined('PP_CONSOLE_ENTRY')||empty($user)){http_response_code(404);exit;}
$mobileUnlocked=!(int)$user['must_change_password'];
?>
<div class="pp-mobile-header">
  <button class="pp-mobile-icon pp-mobile-menu" type="button" data-pp-menu-toggle aria-controls="pp-console-navigation" aria-expanded="false" aria-label="Open navigation" title="Open navigation">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5h16M4 12h16M4 17.5h11"/></svg>
  </button>
  <a class="pp-mobile-brand" href="?page=<?=$mobileUnlocked?'overview':'settings'?>" aria-label="I as Idea — Partner Console">
    <?php
    // Namespace SVG gradient IDs; the same original logo is present in the drawer.
    echo str_replace(['id="brand-','url(#brand-'],['id="mobile-brand-','url(#mobile-brand-'],file_get_contents(__DIR__.'/brand.svg'));
    ?>
  </a>
  <?php if($mobileUnlocked): ?>
  <a href="?page=chat" class="pp-mobile-icon pp-mobile-chat" data-pp-mobile-chat <?=$page==='chat'?'aria-current="page"':''?> aria-label="Live Chat<?=$chatUnread>0?', '.pp_e($chatUnread).' unread messages':''?>" title="Live Chat">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a7.8 7.8 0 0 1-8 7.5 9 9 0 0 1-3.1-.55L4 20l1.3-4.2A7.2 7.2 0 0 1 4 11.5 7.8 7.8 0 0 1 12 4a7.8 7.8 0 0 1 8 7.5Z"/><path d="M8.5 10h7M8.5 13h4.5"/></svg>
    <span class="pp-mobile-chat-count" data-pp-mobile-unread aria-hidden="true" <?=$chatUnread>0?'':'hidden'?>><?=$chatUnread>99?'99+':pp_e($chatUnread)?></span>
  </a>
  <?php else: ?><span class="pp-mobile-spacer" aria-hidden="true"></span><?php endif; ?>
</div>
