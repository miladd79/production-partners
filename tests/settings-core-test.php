<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
define('PP_CONSOLE_ENTRY',true);
require dirname(__DIR__).'/partner-console/core.php';
require dirname(__DIR__).'/partner-console/inquiries.php';
require dirname(__DIR__).'/partner-console/settings-actions.php';
$n=0;function check(bool $ok,string $label):void{global $n;if(!$ok)throw new RuntimeException($label);echo "PASS $label\n";$n++;}
$u=['id'=>1,'session_version'=>2,'username'=>'admin','display_name'=>'Admin','email'=>null];
$v=pp_settings_profile_values(['username'=>' ADMIN ','display_name'=>' New name ','email'=>'']);
check($v===['username'=>'admin','display_name'=>'New name','email'=>''],'normalize profile');
check(!pp_settings_sensitive($v,$u),'display name only');
$s=array_replace($v,['email'=>'test@example.invalid']);
check(pp_settings_sensitive($s,$u),'email sensitive');
check(pp_settings_sensitive(array_replace($v,['username'=>'another']),$u),'username sensitive');
check(pp_settings_profile_values(array_replace($v,['email'=>'bad']))===null,'invalid email');
check(pp_settings_profile_values(array_replace($v,['display_name'=>["x"]]))===null,'array rejected');
check(pp_settings_profile_values(array_replace($v,['display_name'=>"a\nb"]))===null,'control rejected');
$p=['values'=>$s,'base'=>pp_settings_identity($u),'expires'=>200];
check(pp_settings_pending($u,$p,100)!==null,'valid pending');
check(pp_settings_pending($u,$p,200)===null,'expired pending');
check(pp_settings_pending(array_replace($u,['session_version'=>3]),$p,100)===null,'version binding');
check(pp_settings_pending(array_replace($u,['email'=>'changed@example.invalid']),$p,100)===null,'identity binding');
check(pp_settings_pending($u,array_replace($p,['values'=>$v]),100)===null,'non-sensitive pending rejected');
$pages=['overview'=>'Overview','inquiries'=>'Project inquiries','settings'=>'Settings'];
check(pp_settings_return(['page'=>'https://example.com'],$pages)==='?page=overview','reject external return');
check(pp_settings_return(['page'=>'inquiries','p'=>'2','status'=>'new','id'=>'7','fragment'=>'inquiry'],$pages)==='?page=inquiries&status=new&p=2&id=7','safe return with filters');
echo "$n checks passed.\n";
