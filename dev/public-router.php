<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli-server') {
    http_response_code(404);
    exit;
}

$root = dirname(__DIR__);
$path = rawurldecode(explode('?', $_SERVER['REQUEST_URI'], 2)[0]);
$routes = [
    '/' => '/index.php',
    '/index.php' => '/index.php',
    '/partner-console/' => '/partner-console/index.php',
    '/partner-console/index.php' => '/partner-console/index.php',
    '/partner-console/chat-api.php' => '/partner-console/chat-api.php',
    '/partner-console/telegram-test-api.php' => '/partner-console/telegram-test-api.php',
    '/api/chat/' => '/api/chat/index.php',
    '/api/chat/index.php' => '/api/chat/index.php',
    '/api/inquiries/' => '/api/inquiries/index.php',
    '/api/inquiries/index.php' => '/api/inquiries/index.php',
    '/api/analytics/' => '/api/analytics/index.php',
    '/api/analytics/index.php' => '/api/analytics/index.php',
    '/api/telegram/webhook.php' => '/api/telegram/webhook.php',
];

if (isset($routes[$path])) {
    require $root.$routes[$path];
    return true;
}
if ($path === '/partner-console') {
    $query = $_SERVER['QUERY_STRING'] ?? '';
    header('Location: /partner-console/'.($query === '' ? '' : '?'.$query), true, 308);
    return true;
}

$publicStatic = $path === '/chat-push-sw.js'
    || preg_match('~\A/partner-console/[a-z0-9-]+\.(?:css|js|svg)\z~D', $path)
    || preg_match('~\A/assets/(?:audio|css|fonts|images|js|media|vendor)/.+\.(?:css|js|woff2|svg|jpe?g|png|gif|webp|avif|ico|mp[34]|webm|ogg|mov)\z~iD', $path);
if ($publicStatic && !str_contains($path, chr(92)) && !preg_match('~(?:^|/)\.|[[:cntrl:]]~', $path)
    && is_file($root.$path) && realpath($root.$path) === $root.str_replace('/', DIRECTORY_SEPARATOR, $path)) {
    return false;
}

http_response_code(404);
header('Content-Type: text/plain; charset=UTF-8');
echo 'Not found';
