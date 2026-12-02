<?php
$heatmapPreview=defined('PP_HEATMAP_PREVIEW')&&PP_HEATMAP_PREVIEW===true;
$media = require __DIR__ . '/config/media.php';
$site = require __DIR__ . '/config/site.php';
function e($v): string { return htmlspecialchars((string)$v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function focal(array $image): string {
    $f = $image['focal'] ?? [50, 50];
    return max(0,min(100,(float)($f[0] ?? 50))) . '% ' . max(0,min(100,(float)($f[1] ?? 50))) . '%';
}
function demo(array $image): bool { return str_ends_with($image['url'], '-demo.svg'); }
$hero = $media['hero'];
require_once __DIR__ . '/components/portfolio-images.php';
$projects = pp_portfolio_projects($media['projects'], __DIR__ . '/assets/media/capabilities');
$heroMode = ($hero['mode'] ?? 'image') === 'video' ? 'video' : 'image';
$heroVideo = is_array($hero['video'] ?? null) ? $hero['video'] : [];
$heroImage = is_array($hero['image'] ?? null) ? $hero['image'] : [];
// Active LCP/fallback still lives on hero.url; video mode uses approved posters there.
if ($heroMode === 'image' && !empty($heroImage['url'])) {
    $hero['url'] = $heroImage['url'];
    if (array_key_exists('monochrome_url', $heroImage)) {
        $hero['monochrome_url'] = $heroImage['monochrome_url'];
    }
}
if ($heroMode === 'video') {
    $hero['url'] = $heroVideo['desktop_poster'] ?? $hero['url'];
    $hero['monochrome_url'] = null;
}
$heroMediaConfig = [
    'mode' => $heroMode,
    'url' => $hero['url'],
    'alt' => $hero['alt'] ?? '',
    'focal' => $hero['focal'] ?? [50, 50],
    'image' => [
        'url' => $heroImage['url'] ?? $hero['url'],
        'monochrome_url' => $heroImage['monochrome_url'] ?? ($hero['monochrome_url'] ?? null),
    ],
    'video' => $heroMode === 'video' ? [
        'desktop' => $heroVideo['desktop'] ?? '',
        'mobile' => $heroVideo['mobile'] ?? '',
        'mobile_lite' => $heroVideo['mobile_lite'] ?? '',
        'desktop_poster' => $heroVideo['desktop_poster'] ?? $hero['url'],
        'mobile_poster' => $heroVideo['mobile_poster'] ?? ($heroVideo['desktop_poster'] ?? $hero['url']),
        'mobile_quality' => $heroVideo['mobile_quality'] ?? 'lite',
        'autoplay' => ($heroVideo['autoplay'] ?? true) ? true : false,
        'loop' => ($heroVideo['loop'] ?? true) ? true : false,
        'muted' => ($heroVideo['muted'] ?? true) ? true : false,
        'playsinline' => ($heroVideo['playsinline'] ?? true) ? true : false,
        'mobile_max_width' => isset($heroVideo['mobile_max_width']) ? (int)$heroVideo['mobile_max_width'] : 800,
    ] : null,
];
$hasDemo = demo($hero) || count(array_filter($projects, static fn($p) => $p['placeholder'] || demo($p))) > 0;
$host = $_SERVER['HTTP_HOST'] ?? '';
$hostname = trim(preg_replace('/:\\d+$/', '', strtolower($host)), '[]');
$isLocalHost = in_array($hostname, ['localhost', '127.0.0.1', '::1'], true)
    || str_ends_with($hostname, '.localhost');
$debug = $isLocalHost && isset($_GET['debug']) && $_GET['debug'] === '1';
$performanceDebug = false;
$forwarded = isset($_SERVER['HTTP_FORWARDED']) || isset($_SERVER['HTTP_X_FORWARDED_FOR'])
    || isset($_SERVER['HTTP_X_FORWARDED_HOST']) || isset($_SERVER['HTTP_X_FORWARDED_PROTO'])
    || isset($_SERVER['HTTP_X_REAL_IP']) || isset($_SERVER['HTTP_VIA']);
if (PHP_SAPI === 'cli-server' && getenv('PP_PERF_DEV') === '1' && !$forwarded
    && ($_GET['debug'] ?? null) === '1' && ($_GET['perf'] ?? null) === '1') {
    $remote = $_SERVER['REMOTE_ADDR'] ?? '';
    $performanceDebug = $isLocalHost && in_array($remote, ['127.0.0.1', '::1', '::ffff:127.0.0.1'], true);
    if (!$performanceDebug) {
        $devHost = getenv('PP_PERF_DEV_HOST');
        $devClient = getenv('PP_PERF_DEV_CLIENT');
        $performanceDebug = filter_var($devHost, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)
            && filter_var($devClient, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)
            && $hostname === $devHost && $remote === $devClient;
    }
}
// Automatic analytics is an operator-enabled, direct loopback test mode only.
$chatVisible = !$heatmapPreview && !$debug && ((PHP_SAPI==='cli-server' && !$forwarded && in_array($_SERVER['REMOTE_ADDR']??'', ['127.0.0.1','::1'],true) && preg_match('/\A(?:localhost|127\.0\.0\.1)(?::[0-9]{1,5})?\z/i',$host)) || (getenv('PP_CHAT_ENABLED')==='1' && in_array(strtolower((string)($_SERVER['HTTPS']??'')),['on','1'],true)));
$analyticsLocalAuto = !$debug && !$forwarded && getenv('PP_ANALYTICS_ENABLED')==='1'
    && PHP_SAPI==='cli-server' && in_array($_SERVER['REMOTE_ADDR']??'', ['127.0.0.1','::1'], true)
    && preg_match('/\A(?:localhost|127\.0\.0\.1)(?::[0-9]{1,5})?\z/i', $host);
$analyticsProductionAuto = !$debug && getenv('PP_ANALYTICS_ENABLED')==='1'
    && getenv('PP_ANALYTICS_AUTO_APPROVED')==='1'
    && in_array(strtolower((string)($_SERVER['HTTPS']??'')), ['on','1'], true);
require __DIR__ . '/components/icons.php';
?><!doctype html>
<html lang="en-CA"<?= $heatmapPreview ? ' data-heatmap-preview="1" data-preview-theme="'.e($heatmapFilters['theme']).'" data-preview-section="'.e($heatmapFilters['section']).'" data-preview-state="'.e($heatmapFilters['state']).'"' : '' ?> data-analytics-local-auto="<?= !$heatmapPreview && $analyticsLocalAuto ? '1' : '0' ?>" data-analytics-production-auto="<?= !$heatmapPreview && $analyticsProductionAuto ? '1' : '0' ?>" data-analytics-enabled="<?= (!$heatmapPreview && !$debug && getenv('PP_ANALYTICS_ENABLED')==='1' && (($isLocalHost && PHP_SAPI==='cli-server' && in_array($_SERVER['REMOTE_ADDR']??'', ['127.0.0.1','::1'], true)) || in_array(strtolower((string)($_SERVER['HTTPS']??'')), ['on','1'], true)))?'1':'0' ?>" data-hero-mode="<?= e($heroMode) ?>"<?= $debug ? ' data-debug="1"' : '' ?><?= $performanceDebug ? ' data-performance-debug="1"' : '' ?>>
<head>
<?php if($heatmapPreview): ?><base href="/"><meta name="robots" content="noindex,nofollow"><?php endif; ?>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<script><?php readfile(__DIR__ . "/assets/js/theme-boot.js"); ?></script>
<?php if ($heroMode === 'video'): ?><style>html[data-hero-mode="video"]{background:#202322}</style><?php endif; ?>
<title>Production &amp; Installation Partners in Toronto | <?= e($site['name']) ?></title>
<link rel="icon" href="data:,">
<meta name="description" content="White-label print production, custom fabrication and professional installation for interior design firms and creative agencies in Toronto.">
<?php if ($hasDemo): ?><meta name="robots" content="noindex,nofollow"><?php endif; ?>
<link rel="preload" as="font" type="font/woff2" href="assets/fonts/SpaceGrotesk-Variable.woff2" crossorigin>
<link rel="preload" as="font" type="font/woff2" href="assets/fonts/Manrope-Variable.woff2" crossorigin>
<link rel="stylesheet" href="assets/css/fonts.css">
<link rel="stylesheet" href="assets/css/main.css?v=13.7.3">
<link rel="stylesheet" href="assets/css/beyond-design.css">
<link rel="stylesheet" href="assets/css/kinetic-text.css">
<link rel="stylesheet" href="assets/css/design-tokens.css">
<link rel="stylesheet" href="assets/css/layout-system.css">
<link rel="stylesheet" href="assets/css/why-partner.css">
<link rel="stylesheet" href="assets/css/portfolio.css">
<link rel="stylesheet" href="assets/css/how-we-work.css">
<link rel="stylesheet" href="assets/css/partnership.css">
<link rel="stylesheet" href="assets/css/layout-polish.css">
<link rel="stylesheet" href="assets/css/brand-logo.css?v=13.7.3">
<link rel="stylesheet" href="assets/css/testimonials.css">
<link rel="stylesheet" href="assets/css/faq.css">
<link rel="stylesheet" href="assets/css/project-handoff.css?v=13.7.2">
<link rel="stylesheet" href="assets/css/footer.css">
<link rel="stylesheet" href="assets/css/analytics-privacy.css?v=13.4.2">
<?php if($chatVisible): ?><link rel="stylesheet" href="assets/css/live-chat.css?v=14.3.6.11"><link rel="stylesheet" href="assets/css/chat-media.css?v=14.2.1"><script defer src="assets/js/chat-media.js?v=14.2.1"></script><link rel="stylesheet" href="assets/css/chat-notification.css?v=14.3.5"><script defer src="assets/js/chat-notification.js?v=14.3.6.2"></script><script defer src="assets/js/live-chat.js?v=14.3.6.4"></script><?php endif; ?>
<?php if ($debug || $performanceDebug): ?><link rel="stylesheet" href="assets/css/debug.css"><?php endif; ?>
<link rel="preload" as="image" href="<?= e($hero['url']) ?>"<?= $heroMode === 'video' ? ' media="not all and (max-width: ' . max(1, (int)$heroMediaConfig['video']['mobile_max_width']) . 'px)"' : '' ?>>
<?php if ($heroMode === 'video' && !empty($heroVideo['mobile_poster'])): ?>
<link rel="preload" as="image" href="<?= e($heroVideo['mobile_poster']) ?>" media="(max-width: <?= max(1, (int)$heroMediaConfig['video']['mobile_max_width']) ?>px)">
<?php endif; ?>
<?php /* Sync boot: hash cleanup + manual scroll restoration before body/deferred modules. */ ?>
<script id="boot-scroll"><?php readfile(__DIR__ . '/assets/js/boot-scroll.js'); ?></script>
<?php if ($debug && !$performanceDebug): ?><script src="assets/js/debug-boot.js"></script><?php endif; ?>
<script type="module" src="assets/js/theme.js?v=13.5.4"></script>
<script type="module" src="assets/js/main.js?v=14.1"></script>
<script type="module" src="assets/js/beyond-design.js"></script>
<script type="module" src="assets/js/why-partner.js"></script>
<script type="module" src="assets/js/how-we-work.js"></script>
<script type="module" src="assets/js/partnership.js"></script>
<script type="module" src="assets/js/testimonials.js"></script>
<script type="module" src="assets/js/faq.js"></script>
<script type="module" src="assets/js/project-handoff.js?v=13.7.2"></script>
<script type="module" src="assets/js/footer.js"></script>
<script defer src="assets/js/heatmap-anchors.js?v=13.7.3"></script>
<?php if($heatmapPreview): ?><link rel="stylesheet" href="/partner-console/heatmap-preview.css?v=13.5.5"><script defer src="/partner-console/heatmap-preview.js?v=13.7.3"></script><?php else: ?><script defer src="assets/js/analytics.js?v=14.1"></script><?php endif; ?>
</head>
<body id="page-top" data-hero-mode="<?= e($heroMode) ?>">
<a class="skip-link" href="#main">Skip to content</a>
<?php require __DIR__.'/components/header.php'; ?>
<main id="main" tabindex="-1">
<?php require __DIR__.'/components/hero.php'; ?>
<?php require __DIR__.'/components/beyond-design.php'; ?>
<?php require __DIR__.'/components/why-partner.php'; ?>
<?php require __DIR__.'/components/partnership.php'; ?>
<?php require __DIR__.'/components/how-we-work.php'; ?>
<?php require __DIR__.'/components/testimonials.php'; ?>
<?php require __DIR__.'/components/faq.php'; ?>
<?php require __DIR__.'/components/project-handoff.php'; ?>
</main>
<?php require __DIR__.'/components/footer.php'; ?>
<?php require __DIR__.'/components/portfolio-dialog.php'; ?>
<?php if($chatVisible) require __DIR__.'/components/live-chat.php'; ?>

</body></html>
