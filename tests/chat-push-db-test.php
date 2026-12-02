<?php
declare(strict_types=1);
if (getenv('PP_TELEGRAM_TEST_DB') !== '1' || getenv('PP_DB_NAME') !== 'pp_webhook_test') {
    throw new RuntimeException('Dedicated pp_webhook_test database required.');
}
define('PP_CONSOLE_ENTRY', true);
require dirname(__DIR__).'/partner-console/core.php';
require dirname(__DIR__).'/partner-console/chat.php';
require pp_push_dir().'/vendor/autoload.php';

function push_check(bool $ok, string $label): void {
    if (!$ok) throw new RuntimeException($label);
    echo "PASS $label\n";
}

$db = pp_db();
push_check(pp_push_ready($db) && pp_push_keys() !== null, 'push migration and private test runtime');
if ((int)$db->query('SELECT COUNT(*) FROM chat_push_subscriptions')->fetchColumn() !== 0) {
    throw new RuntimeException('An empty test push subscription table is required.');
}
$browserKeys = \Minishlink\WebPush\VAPID::createVapidKeys();
$endpoint = 'https://fcm.googleapis.com/fcm/send/isolated-test-fixture';
$conversation = pp_chat_start($db, bin2hex(random_bytes(32)), [
    'name' => 'Push QA', 'email' => 'push-test@example.invalid', 'phone' => '+1 416 555 0100', 'notice' => true,
]);
$id = (int)$conversation['id'];
try {
    pp_push_manage($db, 'visitor', $id, [
        'action' => 'subscribe',
        'subscription' => ['endpoint' => $endpoint, 'keys' => [
            'p256dh' => $browserKeys['publicKey'],
            'auth' => rtrim(strtr(base64_encode(random_bytes(16)), '+/', '-_'), '='),
        ]],
    ]);
    $read = static fn() => pp_query($db, 'SELECT cursor_id,delivery_state FROM chat_push_subscriptions WHERE conversation_id=?', [$id])->fetch();
    $send = static function () use ($db, $id): void {
        pp_chat_append($db, $id, 'admin', 'Disposable private reply', bin2hex(random_bytes(16)));
        pp_query($db, 'UPDATE chat_push_subscriptions SET next_check=UTC_TIMESTAMP() WHERE conversation_id=?', [$id]);
    };
    $responses = new \GuzzleHttp\Handler\MockHandler([
        new \GuzzleHttp\Psr7\Response(302, ['Location' => 'https://example.invalid/']),
        new \GuzzleHttp\Exception\ConnectException('simulated network loss', new \GuzzleHttp\Psr7\Request('POST', $endpoint)),
        new \GuzzleHttp\Psr7\Response(201),
        new \GuzzleHttp\Psr7\Response(410),
    ]);
    $history = [];
    $stack = \GuzzleHttp\HandlerStack::create($responses);
    $stack->push(\GuzzleHttp\Middleware::history($history));
    $client = new \GuzzleHttp\Client(['handler' => $stack, 'allow_redirects' => false]);

    $send();
    $stats = pp_push_tick($db, $client);
    push_check($stats['failed'] === 1 && $read()['delivery_state'] === 'failed' && count($history) === 1, 'redirect response is rejected without following it');
    push_check($history[0]['request']->hasHeader('Authorization') && $history[0]['request']->getHeaderLine('Content-Encoding') === 'aes128gcm', 'real Minishlink VAPID and encrypted notification request');
    push_check(!str_contains((string)$history[0]['request']->getBody(), 'Disposable private reply'), 'request carries no plaintext chat content');

    $send();
    $stats = pp_push_tick($db, $client);
    $reserved = $read();
    push_check($stats['uncertain'] === 1 && $reserved['delivery_state'] === 'uncertain', 'network failure persists an uncertain outcome');
    pp_query($db, 'UPDATE chat_push_subscriptions SET next_check=UTC_TIMESTAMP() WHERE conversation_id=?', [$id]);
    $other = pp_db();
    pp_push_tick($other, $client);
    push_check(count($history) === 2 && $read() === $reserved, 'restarted worker does not resend an uncertain message');
    $send();
    $stats = pp_push_tick($db, $client);
    push_check($stats['accepted'] === 1 && $read()['delivery_state'] === 'accepted', 'next message can be accepted');
    $send();
    $stats = pp_push_tick($db, $client);
    push_check($stats['failed'] === 1 && $read() === false, 'expired subscription removed');
} finally {
    pp_query($db, 'DELETE FROM chat_conversations WHERE id=?', [$id]);
    pp_query($db, 'DELETE FROM chat_contacts WHERE source_reference=?', [$conversation['public_id']]);
}
