<?php
declare(strict_types=1);
if (!defined('PP_CONSOLE_ENTRY')) { http_response_code(404); exit; }
require __DIR__.'/core.php';
require __DIR__.'/inquiries.php';
header('Cache-Control: no-store'); header('X-Robots-Tag: noindex, nofollow'); header('X-Content-Type-Options: nosniff'); header('Referrer-Policy: no-referrer'); header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; img-src 'self' data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
header('Content-Type: text/html; charset=UTF-8');
$method=$_SERVER['REQUEST_METHOD']??''; if (!in_array($method,['GET','HEAD','POST'],true)) { header('Allow: GET, HEAD, POST'); http_response_code(405); exit; }
if (!pp_https() && !pp_local()) { http_response_code(404); exit('Not found'); }
function pp_post(string $k): string { return is_string($_POST[$k]??null)?$_POST[$k]:''; }
function pp_flash(string $s): void { $_SESSION['flash']=$s; }
function pp_fields(string $action): void { echo '<input type="hidden" name="action" value="'.pp_e($action).'"><input type="hidden" name="csrf" value="'.pp_e($_SESSION['csrf']).'">'; }
function pp_field(string $label,string $name,string $type='text',string $value='',string $extra=''): void { echo '<label class="field"><span class="label">'.pp_e($label).'</span><input name="'.pp_e($name).'" type="'.pp_e($type).'" value="'.pp_e($value).'" '.$extra.'></label>'; }
$pages=['overview'=>'Overview','inquiries'=>'Project inquiries','heatmaps'=>'Heatmap explorer','sessions'=>'Visitor sessions','funnel'=>'Conversion funnel','settings'=>'Settings'];
try {
    pp_session_start(); $db=pp_db(); $user=pp_actor($db);
    $fragment=($_GET['fragment']??null)==='inquiry';
    if($fragment && (!$user || (int)$user['must_change_password'])) {http_response_code(401);exit('Sign in again.');}
    if ($method==='POST') {
        if ((int)($_SERVER['CONTENT_LENGTH']??0)>16384) { http_response_code(413); exit('Request too large'); }
        if (!pp_csrf_ok($_POST['csrf']??null)) { http_response_code(403); exit('Invalid request. Reload the page.'); }
        $action=pp_post('action');
        if (!$user) {
            if ($action!=='login') { http_response_code(401); exit('Authentication required'); }
            if (pp_login($db,pp_post('username'),pp_post('password'))) pp_redirect();
            pp_flash('Unable to sign in. Check your credentials or try again later.'); pp_redirect();
        }
        if ($action==='logout') { pp_logout($db,$user); pp_redirect(); }
        if ((int)$user['must_change_password'] && $action!=='password') { http_response_code(403); exit('Password change required'); }
        switch ($action) {
            case 'password':
                // Bound expensive password verification and audit failures as well as successes.
                if (!pp_reserve_attempt($db,$user['username'],$_SERVER['REMOTE_ADDR']??'unknown') || !pp_change_password($db,$user,pp_post('current'),pp_post('new'),pp_post('confirm'))) { pp_audit($db,(int)$user['id'],'password_change','denied'); pp_flash('Unable to change password. Check the current password, confirmation and length (14–72 bytes), or try later.'); pp_redirect('?page=settings'); }
                pp_flash('Password changed. Sign in again. All previous sessions were revoked.'); pp_redirect();
            case 'profile':
                $username=pp_username(pp_post('username')); $name=trim(pp_post('display_name')); $email=trim(pp_post('email'));
                if (!pp_valid_username($username)||$name===''||strlen($name)>100||strlen($email)>254||($email!==''&&!filter_var($email,FILTER_VALIDATE_EMAIL))) { pp_flash('Check the account fields.'); pp_redirect('?page=settings'); }
                if (!pp_valid_password(pp_post('current')) || !pp_reserve_attempt($db,$user['username'],$_SERVER['REMOTE_ADDR']??'unknown') || !password_verify(pp_post('current'),$user['password_hash'])) { pp_audit($db,(int)$user['id'],'profile_change','denied'); pp_flash('Unable to verify current password.'); pp_redirect('?page=settings'); }
                $db->beginTransaction(); try { if (pp_query($db,'UPDATE admin_users SET username=?,display_name=?,email=? WHERE id=? AND session_version=?',[$username,$name,$email?:null,$user['id'],$user['session_version']])->rowCount()===0 && !pp_query($db,'SELECT id FROM admin_users WHERE id=? AND session_version=?',[$user['id'],$user['session_version']])->fetch()) throw new RuntimeException('Session changed'); pp_audit($db,(int)$user['id'],'profile_changed'); $db->commit(); } catch(Throwable $e) { $db->rollBack(); throw $e; }
                pp_flash('Account saved.'); pp_redirect('?page=settings');
            case 'inquiry_status':
            case 'inquiry_note':
                $id=pp_inquiry_id(pp_post('inquiry_id')); if (!$id) { http_response_code(400); exit('Invalid inquiry'); }
                try {
                    if(!pp_inquiry_update($db,$user,$id,$action,pp_post($action==='inquiry_status'?'status':'note'))) { http_response_code(404);exit('Inquiry not found'); }
                    pp_flash($action==='inquiry_status'?'Status updated.':'Internal note saved.');
                } catch(InvalidArgumentException $e) { pp_flash('Check the status or note and try again.'); }
                pp_redirect('?page=inquiries&id='.$id.($fragment?'&fragment=inquiry':''));
            case 'inquiry_export':
                pp_inquiry_export($db,$user,pp_inquiry_filters($_POST));
            case 'theme':
                $theme=pp_post('theme'); if (!in_array($theme,['light','dark'],true)) { http_response_code(400); exit; }
                pp_query($db,'UPDATE admin_users SET theme=? WHERE id=?',[$theme,$user['id']]); pp_redirect('?page=settings');
            case 'revoke':
                $id=pp_post('session_id'); if (!ctype_digit($id)||$id===(string)$user['session_id']) { http_response_code(400); exit; }
                pp_query($db,'UPDATE admin_sessions SET revoked_at=UTC_TIMESTAMP() WHERE id=? AND admin_id=? AND revoked_at IS NULL',[$id,$user['id']]); pp_audit($db,(int)$user['id'],'session_revoked'); pp_flash('Session revoked.'); pp_redirect('?page=settings');
            default: http_response_code(400); exit('Unknown action');
        }
    }
    $page=is_string($_GET['page']??null)?$_GET['page']:'overview'; if (!isset($pages[$page])) $page='overview';
    if ($user && (int)$user['must_change_password']) $page='settings';
    $sessions=$audit=[];
    $inquiryTotals=[];$inquiryRows=[];$inquiry=null;$inquiryNotes=[];$inquiryTotal=0;$inquiryFilters=pp_inquiry_filters($_GET);
    if ($user && !(int)$user['must_change_password']) {
        $inquiryTotals=pp_inquiry_totals($db);
        if($page==='inquiries') {
            if(isset($_GET['id'])) {
                $id=pp_inquiry_id($_GET['id']); if(!$id) {http_response_code(404);exit('Inquiry not found');}
                $inquiry=pp_query($db,"SELECT i.*, (SELECT GROUP_CONCAT(s.service ORDER BY s.service SEPARATOR ', ') FROM inquiry_services s WHERE s.inquiry_id=i.id) AS services FROM project_inquiries i WHERE i.id=?",[$id])->fetch();
                if(!$inquiry) {http_response_code(404);exit('Inquiry not found');}
                $inquiryNotes=pp_query($db,'SELECT n.*,u.display_name FROM inquiry_notes n JOIN admin_users u ON u.id=n.admin_id WHERE n.inquiry_id=? ORDER BY n.id DESC LIMIT 100',[$id])->fetchAll();
            } else {
                $inquiryTotal=pp_inquiry_count($db,$inquiryFilters);
                $inquiryFilters['p']=min($inquiryFilters['p'],max(1,(int)ceil($inquiryTotal/20)));
                $inquiryRows=pp_inquiry_list($db,$inquiryFilters,20,($inquiryFilters['p']-1)*20);
            }
        }
    }
    if ($user && $page==='settings' && !(int)$user['must_change_password']) {
        $sessions=pp_query($db,'SELECT id,client_label,created_at,last_seen_at FROM admin_sessions WHERE admin_id=? AND revoked_at IS NULL AND expires_at>UTC_TIMESTAMP() AND last_seen_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 30 MINUTE) ORDER BY last_seen_at DESC LIMIT 100',[$user['id']])->fetchAll();
        $audit=pp_query($db,'SELECT action,outcome,occurred_at FROM admin_audit_logs WHERE admin_id=? OR admin_id IS NULL ORDER BY id DESC LIMIT 50',[$user['id']])->fetchAll();
    }
    $flash=$_SESSION['flash']??''; unset($_SESSION['flash']);
    if($fragment) {if($page!=='inquiries'||!$inquiry){http_response_code(404);exit('Inquiry not found');} require __DIR__.'/inquiry-view.php'; exit;}
    // Design assets are standalone; no dependency on a demo or synthetic dataset.
} catch(Throwable $e) { error_log('Partner Console: '.get_class($e)); http_response_code(503); exit('Console temporarily unavailable. Check private server configuration.'); }
?>
<!doctype html><html lang="en-CA" data-theme="<?=pp_e($user['theme']??'dark')?>"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Partner Console — I as Idea</title><link rel="stylesheet" href="/partner-console/console.css"><link rel="stylesheet" href="/partner-console/inquiry.css?v=13.3.2"><style>
.live-login{min-height:100dvh;display:grid;place-items:center;padding:24px}.live-login>.card{width:min(100%,440px);padding:30px}.live-login form,.live-form{display:grid;gap:14px}.live-login h1{margin:18px 0 8px}.live-login form{margin-top:24px}.live-brand{font-family:var(--display);font-size:24px;font-weight:650;letter-spacing:-.04em}.live-brand i{font-style:normal;color:var(--red)}.live-nav{text-decoration:none}.live-stack{display:grid;gap:14px}.live-settings{grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}.live-settings .wide{grid-column:1/-1}.live-settings .card h2{margin-bottom:14px}.live-settings .card p{margin-bottom:10px}.live-flash{margin-bottom:16px}.live-hero{padding:24px}.live-hero h2{font-size:25px;margin:12px 0}.live-hero p{max-width:65ch;color:var(--muted)}.live-phases{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.live-phases h3{margin:8px 0}.live-phases p{color:var(--muted)}.live-side{display:flex;flex-direction:column;gap:5px}.live-side .navitem{margin:0}.live-side .navitem[aria-disabled=true]{opacity:.5}.live-shell .sidebar{overflow-y:auto}.live-logout{margin-top:auto}.live-shell .topbar{position:static}.live-shell .live-current{color:var(--green)}.live-settings .statrow form{flex:none}.live-health{display:grid;gap:6px}.live-login .eyebrow{margin-top:12px}.live-shell .brand{padding-bottom:18px}.live-shell .brand small{margin-top:5px}@media(max-width:850px){.live-shell{display:block}.live-shell .sidebar{position:static;width:auto;height:auto;display:flex;padding:12px 16px;gap:8px;transform:none;visibility:visible}.live-shell .brand{padding:0}.live-side{display:flex;flex-direction:row;overflow-x:auto}.live-side .navitem{white-space:nowrap;width:auto;flex:none}.live-shell .live-logout{align-self:flex-end}.live-shell .content{padding:18px 16px}.live-settings,.live-phases{grid-template-columns:1fr}.live-shell .topbar{padding:0 16px;height:52px}}@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
</style><?php if($user && $page==='inquiries' && !(int)$user['must_change_password']): ?><script src="/partner-console/inquiry-dialog.js?v=13.3.2" defer></script><?php endif; ?></head><body>
<?php if (!$user): ?>
<main class="login"><section class="login-art"><?php readfile(__DIR__.'/brand.svg'); ?><div><div class="eyebrow">Partner operations / 01</div><h1>Clarity behind <span>every project.</span></h1><p>Manage project inquiries and understand how creative teams experience your website — in one private workspace.</p></div><?php readfile(__DIR__.'/blueprint.svg'); ?><small>FIRST-PARTY OPERATIONS · TORONTO, CANADA</small></section><section class="login-main"><article class="login-form"><div class="eyebrow">Partner Console / Secure access</div><h2>Welcome back.</h2><p class="muted">Sign in to your management workspace.</p><?php if ($flash): ?><div class="notice live-flash" role="status"><?=pp_e($flash)?></div><?php endif; ?><form method="post" action="/partner-console/"><?php pp_fields('login'); pp_field('Username','username','text','','required autocomplete="username" maxlength="48"'); pp_field('Password','password','password','','required autocomplete="current-password" maxlength="72"'); ?><button class="btn primary" type="submit">Sign in to console →</button></form><div class="divider"></div><small>Authorized administrators only · I as Idea</small></article></section></main>
<?php else: ?>
<div class="shell live-shell"><aside class="sidebar"><div class="brand"><?php readfile(__DIR__.'/brand.svg'); ?><strong>Partner Console</strong><small>Management workspace</small></div><nav class="live-side" aria-label="Console navigation"><?php foreach($pages as $id=>$title): ?><?php if ((int)$user['must_change_password'] && $id!=='settings'): ?><span class="navitem" aria-disabled="true"><?=pp_e($title)?></span><?php else: ?><a class="navitem live-nav <?=$page===$id?'active':''?>" <?=$page===$id?'aria-current="page"':''?> href="?page=<?=pp_e($id)?>"><?=pp_e($title)?><?php if($id==='inquiries'&&!empty($inquiryTotals['new'])): ?><span class="crm-count"><?=pp_e($inquiryTotals['new'])?></span><?php endif; ?></a><?php endif; ?><?php endforeach; ?></nav><form class="live-logout" method="post" action="/partner-console/"><?php pp_fields('logout'); ?><button class="btn" type="submit">Sign out</button></form></aside><main class="main"><header class="topbar"><div class="breadcrumb">Console / <b><?=pp_e($pages[$page])?></b></div><span class="account"><?=pp_e($user['display_name'])?></span></header><div class="content screen"><div class="pageintro"><div><div class="eyebrow">Phase 13.3 / Live workspace</div><h1><?=pp_e($pages[$page])?></h1><p>Real administrator account · No synthetic analytics</p></div></div><?php if ($flash): ?><div class="notice live-flash" role="status"><?=pp_e($flash)?></div><?php endif; ?>
<?php if ($page==='settings'): ?>
<div class="grid live-settings">
<?php if (!(int)$user['must_change_password']): ?><article class="card"><h2>Account settings</h2><form class="live-form" method="post"><?php pp_fields('profile'); pp_field('Display name','display_name','text',$user['display_name'],'required maxlength="100"'); pp_field('Username','username','text',$user['username'],'required maxlength="48"'); pp_field('Email','email','email',$user['email']??'','maxlength="254"'); pp_field('Current password','current','password','','required autocomplete="current-password" maxlength="72"'); ?><button class="btn primary">Save account</button></form></article><?php endif; ?>
<article class="card"><h2>Password &amp; security</h2><?php if ((int)$user['must_change_password']): ?><p class="notice">Change the temporary password to unlock your workspace.</p><?php else: ?><p class="muted">Changing your password signs out all devices.</p><?php endif; ?><form class="live-form" method="post"><?php pp_fields('password'); pp_field('Current password','current','password','','required autocomplete="current-password" maxlength="72"'); pp_field('New password (at least 14 bytes)','new','password','','required autocomplete="new-password" minlength="14" maxlength="72"'); pp_field('Confirm password','confirm','password','','required autocomplete="new-password" minlength="14" maxlength="72"'); ?><button class="btn primary">Change password</button></form></article>
<?php if (!(int)$user['must_change_password']): ?><article class="card"><h2>Appearance</h2><form method="post"><?php pp_fields('theme'); ?><button class="btn" name="theme" value="<?=$user['theme']==='dark'?'light':'dark'?>">Switch to <?=$user['theme']==='dark'?'light':'dark'?> mode</button></form></article><article class="card live-health"><h2>System health</h2><div class="statrow"><span>Database</span><b class="live-current">Connected</b></div><div class="statrow"><span>PHP</span><span><?=pp_e(PHP_VERSION)?></span></div><div class="statrow"><span>Transport</span><span><?=pp_https()?'HTTPS':'Local HTTP'?></span></div><div class="statrow"><span>Analytics collector</span><span>Not enabled</span></div></article>
<article class="card wide"><h2>Active sessions</h2><p class="muted">Times shown in Toronto time. Sessions expire after 30 minutes idle or 12 hours total.</p><?php foreach($sessions as $s): ?><div class="statrow wrap"><div><b><?=pp_e($s['client_label'])?></b><br><small>Last active <?=pp_e(pp_date($s['last_seen_at']))?></small></div><?php if ((string)$s['id']===(string)$user['session_id']): ?><span class="chip">Current session</span><?php else: ?><form method="post"><?php pp_fields('revoke'); ?><input type="hidden" name="session_id" value="<?=pp_e($s['id'])?>"><button class="btn danger">Revoke</button></form><?php endif; ?></div><?php endforeach; ?></article>
<article class="card wide"><h2>Activity log</h2><div class="tablewrap"><table><thead><tr><th>Activity</th><th>Outcome</th><th>Toronto time</th></tr></thead><tbody><?php foreach($audit as $a): ?><tr><td data-label="Activity"><?=pp_e(str_replace('_',' ',$a['action']))?></td><td data-label="Outcome"><?=pp_e($a['outcome'])?></td><td data-label="Toronto time"><?=pp_e(pp_date($a['occurred_at']))?></td></tr><?php endforeach; ?></tbody></table></div></article><?php endif; ?></div>
<?php elseif($page==='inquiries'): require __DIR__.'/inquiry-view.php'; ?>
<?php elseif($page==='overview'): ?><article class="card live-hero"><div class="eyebrow">Workspace operational</div><h2>Welcome, <?=pp_e($user['display_name'])?>.</h2><p>Project inquiries are now connected to the live database. Visitor analytics is not enabled.</p><a class="btn" href="?page=inquiries">Open inquiry inbox →</a></article><div class="crm-metrics"><?php foreach(['total'=>'All inquiries','new'=>'New requests','reviewing'=>'Reviewing','won'=>'Won projects'] as $key=>$label): ?><article class="card"><div class="eyebrow"><?=pp_e($label)?></div><strong><?=pp_e($key==='total'?array_sum($inquiryTotals):$inquiryTotals[$key])?></strong></article><?php endforeach; ?></div><div class="live-phases"><?php foreach(['13.4'=>'Visitor tracking','13.5–13.7'=>'Heatmaps & conversion'] as $phase=>$title): ?><article class="card"><span class="chip">Phase <?=pp_e($phase)?></span><h3><?=pp_e($title)?></h3><p>Not connected yet.</p></article><?php endforeach; ?></div>
<?php else: ?><article class="card live-hero"><div class="eyebrow">Scheduled integration</div><h2><?=pp_e($pages[$page])?> is not connected yet.</h2><p>Live data is intentionally unavailable until its backend phase is implemented and verified. Synthetic values are never presented as real activity.</p></article><?php endif; ?>
<div class="footer-note"><span>I as Idea / Partner Console</span><span>Phase 13.3 · Live</span></div></div></main></div><?php endif; ?></body></html>
