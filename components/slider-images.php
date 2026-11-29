<?php
// Discover local, browser-readable images; no upload or directory listing endpoint.
function bd_slider_images(string $directory): array {
    if (!is_dir($directory) || !is_readable($directory)) return [];
    $names = scandir($directory);
    if ($names === false) return [];
    $files = array_filter($names, static function ($name) use ($directory) {
        $path = $directory . DIRECTORY_SEPARATOR . $name;
        return $name[0] !== '.' && is_file($path) && !is_link($path)
            && in_array(strtolower(pathinfo($name, PATHINFO_EXTENSION)), ['jpg','jpeg','png','webp','avif','gif','bmp','svg'], true);
    });
    natcasesort($files);
    return array_values($files);
}
