<?php
declare(strict_types=1);
if (!defined('PP_CONSOLE_ENTRY')) { http_response_code(404); exit; }
require __DIR__.'/core.php';
require __DIR__.'/inquiries.php';
require __DIR__.'/settings-actions.php';
require __DIR__.'/analytics.php';
require __DIR__.'/heatmap.php';
require __DIR__.'/funnel.php';
require __DIR__.'/chat.php';
require_once __DIR__.'/telegram.php';
header('Cache-Control: no-store'); header('Vary: X-PP-Workspace'); header('X-Robots-Tag: noindex, nofollow'); header('X-Content-Type-Options: nosniff'); header('Referrer-Policy: no-referrer'); header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; worker-src 'self'; connect-src 'self'; frame-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
header('Content-Type: text/html; charset=UTF-8');
$method=$_SERVER['REQUEST_METHOD']??''; if (!in_array($method,['GET','HEAD','POST'],true)) { header('Allow: GET, HEAD, POST'); http_response_code(405); exit; }
if (!pp_https() && !pp_local()) { http_response_code(404); exit('Not found'); }
function pp_post(string $k): string { return is_string($_POST[$k]??null)?$_POST[$k]:''; }
function pp_flash(string $s): void { $_SESSION['flash']=$s; }
function pp_fields(string $action): void { echo '<input type="hidden" name="action" value="'.pp_e($action).'"><input type="hidden" name="csrf" value="'.pp_e($_SESSION['csrf']).'">'; }
function pp_field(string $label,string $name,string $type='text',string $value='',string $extra=''): void { echo '<label class="field"><span class="label">'.pp_e($label).'</span><input name="'.pp_e($name).'" type="'.pp_e($type).'" value="'.pp_e($value).'" '.$extra.'></label>'; }
$workspaceRequest=($_SERVER['HTTP_X_PP_WORKSPACE']??'')==='1'&&!isset($_GET['fragment']);
$pages=['overview'=>'Overview','inquiries'=>'Project inquiries','chat'=>'Live Chat','chat-contacts'=>'Chat Contacts','heatmaps'=>'Heatmap explorer','sessions'=>'Visitor sessions','funnel'=>'Conversion funnel','settings'=>'Settings'];
try {
    pp_session_start(); $db=pp_db(); $user=pp_actor($db);
    $fragment=($_GET['fragment']??null)==='inquiry';
    if($workspaceRequest){
        if(!$user){http_response_code(401);exit('Sign in again.');}
        if((int)$user['must_change_password']){http_response_code(403);exit('Password change required.');}
        if(!in_array($method,['GET','POST'],true)){header('Allow: GET, POST');http_response_code(405);exit;}
    }
    if(($_GET['fragment']??null)==='heatmap-preview'){
        if(!$user||(int)$user['must_change_password']){http_response_code(401);exit('Sign in again.');}
        if(!in_array($method,['GET','HEAD'],true)){header('Allow: GET, HEAD');http_response_code(405);exit;}
        if(($_GET['page']??null)!=='heatmaps'){http_response_code(404);exit;}
        $heatmapFilters=pp_heatmap_filters($_GET);
        if(!pp_heatmap_is_visual($heatmapFilters['mode'])||!pp_heatmap_is_visual(is_string($_GET['mode']??null)?$_GET['mode']:'click')){http_response_code(404);exit;}
        session_write_close();
        header_remove('X-Frame-Options');header('X-Frame-Options: SAMEORIGIN');
        header("Content-Security-Policy: default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; media-src 'self' blob:; connect-src 'none'; form-action 'none'; base-uri 'self'; frame-ancestors 'self'; object-src 'none'");
        define('PP_HEATMAP_PREVIEW',true);
        require dirname(__DIR__).'/index.php';exit;
    }
    if(($_GET['fragment']??null)==='session'){
        if(!$user||(int)$user['must_change_password']){http_response_code(401);exit('Sign in again.');}
        if(!in_array($method,['GET','HEAD'],true)){header('Allow: GET, HEAD');http_response_code(405);exit;}
        if(($_GET['page']??null)!=='sessions'){http_response_code(404);exit('Session not found');}
        $visitorDetail=pp_analytics_detail($db,$_GET['sid']??null);
        if(!$visitorDetail){http_response_code(404);exit('Session unavailable');}
        session_write_close();
        $sessionFragment=true;
        require __DIR__.'/session-record.php';exit;
    }
    if($fragment && (!$user || (int)$user['must_change_password'])) {http_response_code(401);exit('Sign in again.');}
    if ($method==='POST') {
        if ((int)($_SERVER['CONTENT_LENGTH']??0)>16384) { http_response_code(413); exit('Request too large'); }
        if (!pp_csrf_ok($_POST['csrf']??null)) { http_response_code(403); exit('Invalid request. Reload the page.'); }
        $action=pp_post('action');
        if($workspaceRequest&&!in_array($action,['profile','profile_confirm','profile_cancel','revoke','inquiry_status','inquiry_note'],true)){http_response_code(400);exit('Use the standard form for this action.');}
        if (!$user) {
            if ($action!=='login') { http_response_code(401); exit('Authentication required'); }
            $returnRef=$_SESSION['chat_login_reference']??null;
            if (pp_login($db,pp_post('username'),pp_post('password'))) pp_redirect(is_string($returnRef)&&preg_match('/\A[a-f0-9]{24}\z/',$returnRef)?'?page=chat&reference='.$returnRef:'');
            pp_flash('Unable to sign in. Check your credentials or try again later.'); pp_redirect();
        }
        if ($action==='logout') { pp_logout($db,$user); pp_redirect(); }
        if ((int)$user['must_change_password'] && $action!=='password') { http_response_code(403); exit('Password change required'); }
        switch ($action) {
            case 'telegram_save':
            case 'telegram_disconnect':
            case 'telegram_test':
            case 'telegram_transport':
            case 'telegram_health':
                if(!pp_tg_ready($db)){pp_flash('Run the Telegram migration first.');pp_redirect('?page=settings&tab=telegram');}
                try{
                    if($action==='telegram_test'){
                        set_time_limit(65);$result=pp_tg_test($db,(int)$user['id'],pp_tg_revision($_POST['revision']??null));pp_flash($result['message']);
                    }elseif($action==='telegram_health'){
                        pp_flash(pp_tg_transport_change($db,(int)$user['id'],pp_tg_revision($_POST['revision']??null),'health'));
                    }else{
                        if(!pp_valid_password(pp_post('current'))||!pp_reserve_attempt($db,$user['username'],$_SERVER['REMOTE_ADDR']??'unknown')||!password_verify(pp_post('current'),$user['password_hash'])){
                            pp_audit($db,(int)$user['id'],'telegram_settings_change','denied');pp_flash('Unable to verify current password.');pp_redirect('?page=settings&tab=telegram');
                        }
                        if($action==='telegram_transport'){
                            set_time_limit(40);
                            pp_flash(pp_tg_transport_change($db,(int)$user['id'],pp_tg_revision($_POST['revision']??null),pp_post('transport')));
                        }else{
                            pp_tg_save($db,$_POST,(int)$user['id'],$action==='telegram_disconnect');
                            pp_flash($action==='telegram_disconnect'?'Local Telegram configuration removed.':'Telegram settings saved. Test the saved connection next.');
                        }
                    }
                }catch(InvalidArgumentException|DomainException $e){pp_flash($e->getMessage());}
                catch(Throwable $e){pp_flash('Telegram settings could not be processed. Check private runtime configuration.');error_log('Telegram settings: '.get_class($e));}
                pp_redirect('?page=settings&tab=telegram');

            case 'password':
                // Bound expensive password verification and audit failures as well as successes.
                if (!pp_reserve_attempt($db,$user['username'],$_SERVER['REMOTE_ADDR']??'unknown') || !pp_change_password($db,$user,pp_post('current'),pp_post('new'),pp_post('confirm'))) { pp_audit($db,(int)$user['id'],'password_change','denied'); pp_flash('Unable to change password. Check the current password, confirmation and length (14–72 bytes), or try later.'); pp_redirect('?page=settings'); }
                pp_flash('Password changed. Sign in again. All previous sessions were revoked.'); pp_redirect();
            case 'profile':
                unset($_SESSION['profile_pending']);
                $values=pp_settings_profile_values($_POST);
                if (!$values) { pp_flash('Check the account fields.'); pp_redirect('?page=settings'); }
                if (pp_settings_sensitive($values,$user)) {
                    $_SESSION['profile_pending']=['values'=>$values,'base'=>pp_settings_identity($user),'expires'=>time()+300];
                    pp_redirect('?page=settings');
                }
                if (!pp_settings_save_profile($db,$user,$values,false)) { pp_flash('Account changed elsewhere. Reload and try again.'); pp_redirect('?page=settings'); }
                pp_flash('Account saved.'); pp_redirect('?page=settings');
            case 'profile_cancel':
                unset($_SESSION['profile_pending']); pp_flash('Account changes cancelled.'); pp_redirect('?page=settings');
            case 'profile_confirm':
                $pending=pp_settings_pending($user,$_SESSION['profile_pending']??null,time());
                if (!$pending) { unset($_SESSION['profile_pending']); pp_flash('Confirmation expired or account changed. Review the account fields again.'); pp_redirect('?page=settings'); }
                if (!pp_valid_password(pp_post('current')) || !pp_reserve_attempt($db,$user['username'],$_SERVER['REMOTE_ADDR']??'unknown') || !password_verify(pp_post('current'),$user['password_hash'])) { pp_audit($db,(int)$user['id'],'profile_change','denied'); pp_flash('Unable to verify current password.'); pp_redirect('?page=settings'); }
                if (!pp_settings_save_profile($db,$user,$pending['values'],true)) { unset($_SESSION['profile_pending']); pp_flash('Account changed elsewhere or username is unavailable. Review the fields again.'); pp_redirect('?page=settings'); }
                unset($_SESSION['profile_pending']); pp_flash('Account saved.'); pp_redirect('?page=settings');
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
                pp_query($db,'UPDATE admin_users SET theme=? WHERE id=? AND session_version=?',[$theme,$user['id'],$user['session_version']]);
                if (($_SERVER['HTTP_ACCEPT']??'')==='application/json') { header('Content-Type: application/json; charset=UTF-8'); echo json_encode(['ok'=>true,'theme'=>$theme],JSON_THROW_ON_ERROR); exit; }
                pp_redirect(pp_settings_return($_GET,$pages));
            case 'revoke':
                $id=pp_post('session_id'); if (!ctype_digit($id)||$id===(string)$user['session_id']) { http_response_code(400); exit; }
                pp_query($db,'UPDATE admin_sessions SET revoked_at=UTC_TIMESTAMP() WHERE id=? AND admin_id=? AND revoked_at IS NULL',[$id,$user['id']]); pp_audit($db,(int)$user['id'],'session_revoked'); pp_flash('Session revoked.'); pp_redirect('?page=settings');
            default: http_response_code(400); exit('Unknown action');
        }
    }
    if(!$user&&$method==='GET'&&($_GET['page']??null)==='chat'&&is_string($_GET['reference']??null)&&preg_match('/\A[a-f0-9]{24}\z/',$_GET['reference']))$_SESSION['chat_login_reference']=$_GET['reference'];
    $page=is_string($_GET['page']??null)?$_GET['page']:'overview'; if (!isset($pages[$page])) $page='overview';
    if ($user && (int)$user['must_change_password']) $page='settings';
    $settingsTab=($page==='settings'&&in_array($_GET['tab']??null,['telegram','notifications'],true))?$_GET['tab']:'account';
    $sessions=$audit=[]; $profilePending=null; $visitorReport=$visitorDetail=null; $visitorFilters=pp_analytics_filters($_GET);
    $chatUnread=0;$chatLatest='0';$inquiryTotals=[];$inquiryRows=[];$inquiry=null;$inquiryNotes=[];$inquiryTotal=0;$inquiryFilters=pp_inquiry_filters($_GET);
    if ($user && !(int)$user['must_change_password']) {
        $inquiryTotals=pp_inquiry_totals($db);
        if(pp_chat_ready($db)){$chatUnread=(int)pp_query($db,'SELECT COALESCE(SUM(unread_admin),0) FROM chat_conversations WHERE updated_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY) AND status<>\'resolved\'')->fetchColumn();if(!$workspaceRequest)$chatLatest=pp_chat_latest_incoming($db);}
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
    if ($user && $page==='heatmaps' && !(int)$user['must_change_password']) {
        $heatmapFilters=pp_heatmap_filters($_GET);
        $heatmapReport=pp_heatmap_report($db,$heatmapFilters);
    }
    if ($user && $page==='funnel' && !(int)$user['must_change_password']) {
        $funnelFilters=pp_funnel_filters($_GET);$funnelReport=pp_funnel_report($db,$funnelFilters);
    }
    if ($user && $page==='sessions' && !(int)$user['must_change_password']) {
        $visitorReport=pp_analytics_report($db,$visitorFilters);
        if(isset($_GET['sid']))$visitorDetail=pp_analytics_detail($db,$_GET['sid']);
    }
    if ($user && $page==='settings' && !(int)$user['must_change_password']) {
        if($settingsTab==='telegram'){$telegramReady=pp_tg_ready($db);$telegram=$telegramReady?pp_tg_public(pp_tg_config($db)):null;if($telegramReady){$inboxQueue=pp_query($db,'SELECT state,COUNT(*) AS total FROM telegram_inbox GROUP BY state')->fetchAll();$telegramQueue=pp_query($db,'SELECT state,COUNT(*) AS total FROM telegram_outbox GROUP BY state')->fetchAll();$cleanupReady=pp_tg_cleanup_ready($db);if($cleanupReady)$cleanupQueue=pp_query($db,"SELECT CASE WHEN q.state='pending' AND s.closed_at IS NULL AND s.id IS NOT NULL THEN 'active' ELSE q.state END AS bucket,COUNT(*) AS total FROM telegram_cleanup q LEFT JOIN telegram_reply_sessions s ON s.id=q.session_id GROUP BY bucket")->fetchAll();}}
        $profilePending=pp_settings_pending($user,$_SESSION['profile_pending']??null,time()); if(!$profilePending) unset($_SESSION['profile_pending']);
        $sessions=pp_query($db,'SELECT id,client_label,created_at,last_seen_at FROM admin_sessions WHERE admin_id=? AND revoked_at IS NULL AND expires_at>UTC_TIMESTAMP() AND last_seen_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 30 MINUTE) ORDER BY last_seen_at DESC LIMIT 100',[$user['id']])->fetchAll();
        $audit=pp_query($db,'SELECT action,outcome,occurred_at FROM admin_audit_logs WHERE admin_id=? OR admin_id IS NULL ORDER BY id DESC LIMIT 50',[$user['id']])->fetchAll();
    }
    $flash=$_SESSION['flash']??''; unset($_SESSION['flash']);
    if($fragment) {if($page!=='inquiries'||!$inquiry){http_response_code(404);exit('Inquiry not found');} require __DIR__.'/inquiry-view.php'; exit;}
    if($workspaceRequest){
        // Same authenticated queries and same escaped view as the full page. Never cache private content.
        ob_start();
        try{require __DIR__.'/workspace-view.php';$html=ob_get_clean();}
        catch(Throwable $viewError){ob_end_clean();throw $viewError;}
        $response=['version'=>1,'page'=>$page,'title'=>$pages[$page],'account'=>$user['display_name'],'newCount'=>(int)($inquiryTotals['new']??0),'chatUnread'=>$chatUnread,'visual'=>isset($heatmapFilters)&&pp_heatmap_is_visual($heatmapFilters['mode']),'html'=>$html,'themeReturn'=>pp_settings_return($_GET,$pages)];
        session_write_close();
        header('Content-Type: application/json; charset=UTF-8');
        echo json_encode($response,JSON_THROW_ON_ERROR|JSON_INVALID_UTF8_SUBSTITUTE);exit;
    }
    // Design assets are standalone; no dependency on a demo or synthetic dataset.
} catch(Throwable $e) { error_log('Partner Console: '.get_class($e)); http_response_code(503); exit('Console temporarily unavailable. Check private server configuration.'); }
?>
<!doctype html><html lang="en-CA" data-theme="<?=pp_e($user['theme']??'dark')?>"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Partner Console — I as Idea</title><link rel="icon" type="image/svg+xml" href="/partner-console/brand.svg"><link rel="stylesheet" href="/partner-console/console.css?v=13.7.3"><link rel="stylesheet" href="/partner-console/inquiry.css?v=13.3.4"><link rel="stylesheet" href="/partner-console/settings.css?v=14.3.6"><link rel="stylesheet" href="/partner-console/analytics.css?v=13.4.4"><link rel="stylesheet" href="/partner-console/heatmap.css?v=13.5.6"><link rel="stylesheet" href="/partner-console/workspace.css?v=13.5.7"><link rel="stylesheet" href="/partner-console/funnel.css?v=13.7.1"><link rel="stylesheet" href="/partner-console/chat.css?v=14.2.1"><link rel="stylesheet" href="/assets/css/chat-media.css?v=14.2.1"><?php if(!$user): ?><link rel="stylesheet" href="/assets/css/brand-logo.css?v=13.7.3"><link rel="stylesheet" href="/partner-console/login.css?v=13.7.3"><?php endif; ?><style>
.live-form{display:grid;gap:14px}.live-brand{font-family:var(--display);font-size:24px;font-weight:650;letter-spacing:-.04em}.live-brand i{font-style:normal;color:var(--red)}.live-nav{text-decoration:none}.live-stack{display:grid;gap:14px}.live-settings{grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}.live-settings .wide{grid-column:1/-1}.live-settings .card h2{margin-bottom:14px}.live-settings .card p{margin-bottom:10px}.live-flash{margin-bottom:16px}.live-hero{padding:24px}.live-hero h2{font-size:25px;margin:12px 0}.live-hero p{max-width:65ch;color:var(--muted)}.live-phases{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.live-phases h3{margin:8px 0}.live-phases p{color:var(--muted)}.live-side{display:flex;flex-direction:column;gap:5px}.live-side .navitem{margin:0}.live-side .navitem[aria-disabled=true]{opacity:.5}.live-shell .sidebar{overflow-y:auto}.live-logout{margin-top:auto}.live-shell .topbar{position:static}.live-shell .live-current{color:var(--green)}.live-settings .statrow form{flex:none}.live-health{display:grid;gap:6px}.live-shell .brand{padding-bottom:18px}.live-shell .brand small{margin-top:5px}@media(max-width:850px){.live-shell{display:block}.live-shell .sidebar{position:static;width:auto;height:auto;display:flex;padding:12px 16px;gap:8px;transform:none;visibility:visible}.live-shell .brand{padding:0}.live-side{display:flex;flex-direction:row;overflow-x:auto}.live-side .navitem{white-space:nowrap;width:auto;flex:none}.live-shell .live-logout{align-self:flex-end}.live-shell .content{padding:18px 16px}.live-settings,.live-phases{grid-template-columns:1fr}.live-shell .topbar{padding:0 16px;height:52px}}@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
</style><?php if($user && $page==='heatmaps' && !(int)$user['must_change_password'] && isset($heatmapFilters) && pp_heatmap_is_visual($heatmapFilters['mode'])): ?><script src="/partner-console/heatmap-live.js?v=13.5.7" defer></script><?php endif; ?><?php if($user && !(int)$user['must_change_password']): ?><script src="/partner-console/settings.js?v=14.3.2" defer></script><?php endif; ?><?php if($user && $page==='inquiries' && !(int)$user['must_change_password']): ?><script src="/partner-console/inquiry-dialog.js?v=13.5.7" defer></script><?php endif; ?><?php if($user && $page==='sessions' && !(int)$user['must_change_password']): ?><script src="/partner-console/session-dialog.js?v=13.5.7" defer></script><?php endif; ?><?php if($user && !(int)$user['must_change_password']): ?><script src="/assets/js/chat-media.js?v=14.2.1" defer></script><link rel="stylesheet" href="/assets/css/chat-notification.css?v=14.3.6.2"><script src="/assets/js/chat-notification.js?v=14.3.7" defer></script><script src="/partner-console/workspace.js?v=14.3.6.1" defer></script><?php endif; ?><?php if($user): ?><link rel="stylesheet" href="/partner-console/mobile-header.css?v=14.3.6.2"><script src="/partner-console/mobile-header.js?v=14.3.6.1" defer></script><?php endif; ?></head><body>
<?php if (!$user): ?>
<main class="login">
  <section class="login-art" aria-labelledby="login-brand-title">
    <div class="login-logo" role="img" aria-label="I as Idea"><?php readfile(__DIR__.'/brand.svg'); ?></div>
    <div class="login-intro">
      <div class="eyebrow">Partner operations</div>
      <h1 id="login-brand-title">Clarity behind <span>every project.</span></h1>
      <p>Manage project inquiries and understand how creative teams experience your website — in one private workspace.</p>
    </div>
    <small class="login-location">FIRST-PARTY OPERATIONS · TORONTO, CANADA</small>
  </section>
  <section class="login-main" aria-labelledby="login-form-title">
    <article class="login-form">
      <header class="login-form-heading">
        <div class="eyebrow">Partner Console / Secure access</div>
        <h2 id="login-form-title">Welcome back.</h2>
        <p>Sign in to your management workspace.</p>
      </header>
      <?php if ($flash): ?><div class="notice live-flash" role="status"><?=pp_e($flash)?></div><?php endif; ?>
      <form method="post" action="/partner-console/">
        <?php pp_fields('login'); pp_field('Username','username','text','','required autocomplete="username" maxlength="48"'); pp_field('Password','password','password','','required autocomplete="current-password" maxlength="72"'); ?>
        <button class="btn primary" type="submit"><span>Sign in to console</span><span aria-hidden="true">→</span></button>
      </form>
      <div class="login-security"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/></svg><small>Authorized administrators only</small></div>
    </article>
  </section>
</main>
<?php else: ?>
<div class="shell live-shell" <?php if(!(int)$user['must_change_password']): ?>data-pn-console data-pn-latest="<?=pp_e($chatLatest)?>" data-pn-unread="<?=pp_e($chatUnread)?>"<?php endif; ?>><aside class="sidebar" id="pp-console-navigation" aria-label="Partner Console menu"><button class="pp-mobile-close pp-mobile-icon" data-pp-menu-close type="button" aria-label="Close navigation" title="Close navigation"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button><div class="brand"><?php readfile(__DIR__.'/brand.svg'); ?><strong>Partner Console</strong></div><nav class="live-side" aria-label="Console navigation"><?php foreach($pages as $id=>$title): ?><?php if ((int)$user['must_change_password'] && $id!=='settings'): ?><span class="navitem" aria-disabled="true"><?=pp_e($title)?></span><?php else: ?><a class="navitem live-nav <?=$page===$id?'active':''?>" <?=$page===$id?'aria-current="page"':''?> href="?page=<?=pp_e($id)?>"><?=pp_e($title)?><?php if($id==='inquiries'&&!empty($inquiryTotals['new'])): ?><span class="crm-count"><?=pp_e($inquiryTotals['new'])?></span><?php endif; ?><?php if($id==='chat'&&$chatUnread>0): ?><span class="crm-count" data-chat-unread><?=pp_e($chatUnread)?></span><?php endif; ?></a><?php endif; ?><?php endforeach; ?></nav><div class="pp-mobile-account"><?php if(!(int)$user['must_change_password']): ?><button type="button" class="btn pn-audio pn-audio-icon" data-pn-audio aria-label="Enable message sound" title="Enable message sound"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3Z"/><path class="pn-audio-waves" d="M16 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/><path class="pn-audio-slash" d="m3 3 18 18"/></svg></button><?php endif; ?></div><div class="pp-side-controls">
  <?php if (!(int)$user['must_change_password']): ?><form class="pp-side-theme" data-pp-theme method="post" action="/partner-console/<?=pp_e(pp_settings_return($_GET,$pages))?>" aria-label="Colour theme">
    <?php pp_fields('theme'); ?>
    <button class="btn" type="submit" name="theme" value="light" aria-label="Light mode" title="Light mode" aria-pressed="<?=$user['theme']==='light'?'true':'false'?>"><?=pp_settings_icon('sun')?></button>
    <button class="btn" type="submit" name="theme" value="dark" aria-label="Dark mode" title="Dark mode" aria-pressed="<?=$user['theme']==='dark'?'true':'false'?>"><?=pp_settings_icon('moon')?></button>
  </form><?php endif; ?>
  <form class="live-logout" method="post" action="/partner-console/"><?php pp_fields('logout'); ?><button class="btn" type="submit"><?=pp_settings_icon('logout')?> Sign out</button></form>
  <p class="pp-theme-feedback" data-pp-theme-feedback role="status" aria-live="polite"></p>
</div></aside><div class="pp-mobile-backdrop" data-pp-menu-backdrop aria-hidden="true" hidden></div><main class="main"><header class="topbar"><?php require __DIR__.'/mobile-header.php'; ?><div class="breadcrumb">Console / <b><?=pp_e($pages[$page])?></b></div><?php if(!(int)$user['must_change_password']): ?><button type="button" class="btn pn-audio pn-audio-icon" data-pn-audio aria-label="Enable message sound" title="Enable message sound"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3Z"/><path class="pn-audio-waves" d="M16 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/><path class="pn-audio-slash" d="m3 3 18 18"/></svg></button><?php endif; ?></header><?php if(!(int)$user['must_change_password']): ?><aside class="pn-inbox-toast" data-pn-inbox-toast role="status" hidden><div><strong>New support message</strong></div><a class="btn" href="?page=chat">Open chat</a><button type="button" class="btn" data-pn-toast-dismiss aria-label="Dismiss notification">×</button></aside><?php endif; ?><div id="pp-workspace-status" class="pp-workspace-status" role="status" aria-live="polite" hidden><span data-pp-workspace-message></span><button class="btn" type="button" data-pp-workspace-retry hidden>Retry</button></div><div class="content screen" id="pp-workspace" data-page="<?=pp_e($page)?>" data-visual="<?=isset($heatmapFilters)&&pp_heatmap_is_visual($heatmapFilters['mode'])?'1':'0'?>"><?php require __DIR__.'/workspace-view.php'; ?></div></main></div><?php endif; ?></body></html>
