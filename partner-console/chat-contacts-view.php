<?php
if(!defined('PP_CONSOLE_ENTRY')||empty($user)){http_response_code(404);exit;}
if(!pp_chat_ready($db)){?><div class="notice">Chat contacts database is not ready. Run Migrate first.</div><?php return;}
$rawPage=$_GET['p']??'1';
$contactPage=is_string($rawPage)&&ctype_digit($rawPage)?max(1,min(100000,(int)$rawPage)):1;
$contactTotal=(int)$db->query('SELECT COUNT(*) FROM chat_contacts')->fetchColumn();
$contactPages=max(1,(int)ceil($contactTotal/50));$contactPage=min($contactPage,$contactPages);
$contactRows=pp_query($db,'SELECT * FROM chat_contacts ORDER BY created_at DESC,id DESC LIMIT 50 OFFSET '.(($contactPage-1)*50))->fetchAll();
?>
<section class="card" data-chat-contacts data-csrf="<?=pp_e($_SESSION['csrf'])?>">
  <div class="cardhead"><div><h2>Contact directory</h2><p><?=pp_e($contactTotal)?> saved contact records · Conversation history is stored separately.</p></div></div>
  <p class="lc-contact-note">Contact records remain available after chat history expires. Only records with explicit, non-revoked promotional email permission are marked eligible. Phone numbers are retained for support; email consent does not permit calls or texts. Verify contact details and permission before any campaign.</p>
  <label class="field"><span class="label">Filter this page</span><input type="search" data-contact-search placeholder="Search name, email or phone"></label>
  <p role="status" data-contact-feedback class="muted"></p>
  <div class="lc-contacts">
    <table><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Received (Toronto)</th><th>Email marketing</th><th>Action</th></tr></thead><tbody>
    <?php foreach($contactRows as $contact): $allowed=$contact['marketing_email_at']!==null&&$contact['marketing_revoked_at']===null; ?>
      <tr data-contact-row><td><strong><?=pp_e($contact['name'])?></strong></td><td><?=pp_e($contact['email'])?></td><td><?=pp_e($contact['phone'])?></td><td><?=pp_e((new DateTimeImmutable($contact['created_at'],new DateTimeZone('UTC')))->setTimezone(new DateTimeZone('America/Toronto'))->format('M j, Y'))?></td>
        <td><span data-contact-permission class="chip"><?= $allowed?'Opted in':($contact['marketing_revoked_at']!==null?'Withdrawn':'Support only') ?></span></td><td><?php if($allowed): ?><button class="btn" type="button" data-contact-revoke="<?=pp_e($contact['source_reference'])?>">Revoke permission</button><?php else: ?>—<?php endif; ?></td>
      </tr>
    <?php endforeach; ?>
    <?php if(!$contactRows): ?><tr><td colspan="6">No contacts yet.</td></tr><?php endif; ?>
    </tbody></table>
  </div>
  <?php if($contactPages>1): ?><div class="flex between" style="margin-top:14px"><?php if($contactPage>1): ?><a class="btn" href="?page=chat-contacts&amp;p=<?=($contactPage-1)?>">Previous</a><?php endif; ?><small>Page <?=pp_e($contactPage)?> of <?=pp_e($contactPages)?></small><?php if($contactPage<$contactPages): ?><a class="btn" href="?page=chat-contacts&amp;p=<?=($contactPage+1)?>">Next</a><?php endif; ?></div><?php endif; ?>
</section>
