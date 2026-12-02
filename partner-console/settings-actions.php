<?php
declare(strict_types=1);
if (!defined('PP_CONSOLE_ENTRY')) { http_response_code(404); exit; }

function pp_settings_identity(array $user): array {
    return ['id'=>(string)$user['id'],'version'=>(string)$user['session_version'],'username'=>(string)$user['username'],'display_name'=>(string)$user['display_name'],'email'=>(string)($user['email']??'')];
}
function pp_settings_profile_values(array $input): ?array {
    foreach(['username','display_name','email'] as $key) if(!is_string($input[$key]??null)) return null;
    $username=pp_username($input['username']); $name=trim($input['display_name']); $email=trim($input['email']);
    if (!pp_valid_username($username)||$name===''||strlen($name)>100||!preg_match('//u',$name)||preg_match('/[\x00-\x1f\x7f]/',$name)||strlen($email)>254||($email!==''&&!filter_var($email,FILTER_VALIDATE_EMAIL))) return null;
    return ['username'=>$username,'display_name'=>$name,'email'=>$email];
}
function pp_settings_sensitive(array $values,array $user): bool {
    return $values['username']!==(string)$user['username'] || $values['email']!==(string)($user['email']??'');
}
function pp_settings_pending(array $user,mixed $pending,int $now): ?array {
    if (!is_array($pending)||!is_int($pending['expires']??null)||$pending['expires']<=$now||($pending['base']??null)!==pp_settings_identity($user)||!is_array($pending['values']??null)) return null;
    $values=pp_settings_profile_values($pending['values']);
    return $values!==null&&pp_settings_sensitive($values,$user)?['values'=>$values,'base'=>$pending['base'],'expires'=>$pending['expires']]:null;
}
function pp_settings_save_profile(PDO $db,array $user,array $values,bool $confirmed): bool {
    if (pp_settings_sensitive($values,$user)&&!$confirmed) return false;
    $db->beginTransaction();
    try {
        $row=pp_query($db,'SELECT * FROM admin_users WHERE id=? FOR UPDATE',[$user['id']])->fetch();
        if (!$row||pp_settings_identity($row)!==pp_settings_identity($user)) { $db->rollBack(); return false; }
        if ($confirmed) pp_query($db,'UPDATE admin_users SET username=?,display_name=?,email=? WHERE id=? AND session_version=?',[$values['username'],$values['display_name'],$values['email']?:null,$user['id'],$user['session_version']]);
        else pp_query($db,'UPDATE admin_users SET display_name=? WHERE id=? AND session_version=?',[$values['display_name'],$user['id'],$user['session_version']]);
        pp_audit($db,(int)$user['id'],'profile_changed');
        $db->commit(); return true;
    } catch(Throwable $e) {
        if($db->inTransaction())$db->rollBack();
        if($e instanceof PDOException && (int)($e->errorInfo[1]??0)===1062)return false;
        throw $e;
    }
}
function pp_settings_return(array $get,array $pages): string {
    $page=is_string($get['page']??null)&&isset($pages[$get['page']])?$get['page']:'overview';
    $query=['page'=>$page];
    if($page==='settings'&&in_array($get['tab']??null,['telegram','notifications'],true))$query['tab']=$get['tab'];
    if($page==='inquiries') {
        $filters=pp_inquiry_filters($get);
        foreach(['q','status','sort','p'] as $key) if(isset($get[$key])) $query[$key]=$filters[$key];
        $id=pp_inquiry_id($get['id']??null); if($id!==null)$query['id']=$id;
    }
    if($page==='sessions'){
        if(in_array($get['days']??null,['7','30','90'],true))$query['days']=$get['days'];
        if(in_array($get['device']??null,['Desktop','Mobile','Tablet','Unknown'],true))$query['device']=$get['device'];
        if(is_string($get['p']??null)&&ctype_digit($get['p']))$query['p']=max(1,min(10000,(int)$get['p']));
        if(is_string($get['sid']??null)&&preg_match('/\A[a-f0-9]{16}\z/',$get['sid']))$query['sid']=$get['sid'];
    }
    if($page==='funnel'&&function_exists('pp_funnel_filters'))$query=array_merge($query,pp_funnel_filters($get));
    if($page==='heatmaps'&&function_exists('pp_heatmap_filters'))$query=array_merge($query,pp_heatmap_filters($get));
    return '?'.http_build_query($query,'','&',PHP_QUERY_RFC3986);
}
function pp_settings_icon(string $key): string {
    $icons=[
        'telegram'=>'<path d="m3 11 18-7-4 16-6-5-3 3 1-5 9-6-11 5Z"/>',
        'sun'=>'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
        'moon'=>'<path d="M20.9 13.3A9 9 0 0 1 10.7 3.1 9 9 0 1 0 20.9 13.3Z"/>',
        'logout'=>'<path d="M10 4H5v16h5m3-12 4 4-4 4m-5-4h13"/>',
        'person'=>'<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
        'shield'=>'<path d="m12 3 8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6l8-3Z"/><path d="m9 12 2 2 4-4"/>',
        'device'=>'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v4m-4 0h8"/>',
        'pulse'=>'<path d="M3 12h4l3-7 4 14 3-7h4"/>',
        'history'=>'<path d="M3 12a9 9 0 1 1 3 6.7M3 4v8h8M12 7v5l3 2"/>',
        'lock'=>'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'
    ];
    return '<svg class="pp-settings-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'.($icons[$key]??'').'</svg>';
}
