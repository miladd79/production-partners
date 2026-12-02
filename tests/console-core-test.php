<?php
declare(strict_types=1);
if (PHP_SAPI!=='cli') { http_response_code(404); exit; }
define('PP_CONSOLE_ENTRY',true); require dirname(__DIR__).'/partner-console/core.php';
$n=0;
function check(bool $value,string $label): void { global $n; if (!$value) { fwrite(STDERR,"FAIL $label\n"); exit(1); } $n++; echo "PASS $label\n"; }
check(pp_username(' ADMIN ') === 'admin','normalized username');
check(pp_valid_username('admin.one-2'),'valid username');
check(!pp_valid_username('admin@site'),'invalid username');
check(!pp_valid_username('ab'),'short username');
check(!pp_valid_password('short'),'short password');
check(!pp_valid_password(str_repeat('x',73)),'oversized password');
check(!pp_valid_password(str_repeat('x',15)."\0"),'NUL password');
check(pp_valid_password('test-example-1234'),'valid password');
$hash=pp_hash('test-example-1234');
check(password_verify('test-example-1234',$hash),'real password hash');
check(!password_verify('incorrect',$hash),'wrong password rejected');
$_SESSION=['csrf'=>'abc'];
check(pp_csrf_ok('abc'),'valid CSRF');
check(!pp_csrf_ok('wrong'),'wrong CSRF');
check(!pp_csrf_ok(['abc']),'array CSRF rejected');
check(!pp_csrf_ok(null),'missing CSRF');
check(pp_e('<script>"')==='&lt;script&gt;&quot;','output escaping');
check(pp_client_label('Chrome/123 Edg/123')==='Edge','browser precedence');
check(pp_date('2026-12-02 12:00:00')==='Dec 2, 2026 · 07:00','UTC to Toronto');
echo "$n checks passed.\n";
