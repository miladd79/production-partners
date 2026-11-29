<?php
require_once __DIR__ . '/slider-images.php';

// Use the same natural, case-insensitive discovery as the editorial sliders.
// Only approved local folders are passed here; never derive a path from a request.
function pp_portfolio_images(string $directory, string $urlPrefix): array {
    $names = bd_slider_images($directory);
    $names = array_values(array_filter($names, static function ($name) use ($directory) {
        // Reject obviously corrupt raster files before generating URLs. SVG is
        // displayed only as an image, never inlined or executed as markup.
        return strtolower(pathinfo($name, PATHINFO_EXTENSION)) === 'svg'
            || @getimagesize($directory . DIRECTORY_SEPARATOR . $name) !== false;
    }));
    $rank = ['webp'=>0, 'avif'=>1, 'jpg'=>2, 'jpeg'=>2, 'png'=>3, 'gif'=>4, 'bmp'=>5, 'svg'=>6];
    $covers = array_values(array_filter($names, static fn($n) => strtolower(pathinfo($n, PATHINFO_FILENAME)) === 'cover'));
    usort($covers, static fn($a,$b) => ($rank[strtolower(pathinfo($a, PATHINFO_EXTENSION))] <=> $rank[strtolower(pathinfo($b, PATHINFO_EXTENSION))]) ?: strnatcasecmp($a,$b) ?: strcmp($a,$b));
    // Alternate cover encodings are not separate gallery photographs.
    $ordinary = array_values(array_diff($names, $covers));
    $ordered = $covers ? array_merge([$covers[0]], $ordinary) : $ordinary;
    return array_map(static fn($name) => $urlPrefix . '/' . rawurlencode($name), $ordered);
}

function pp_portfolio_projects(array $projects, string $mediaRoot): array {
    foreach ($projects as &$project) {
        $slug = $project['slug'];
        $images = pp_portfolio_images($mediaRoot . '/' . $slug, 'assets/media/capabilities/' . $slug);
        // An existing approved config photo remains a useful fallback. Never
        // present the old illustrated demo as a real project photograph.
        if (!$images && !str_ends_with($project['url'], '-demo.svg')) $images = [$project['url']];
        $project['images'] = $images;
        $project['placeholder'] = !$images;
        $project['url'] = $images[0] ?? 'assets/images/portfolio-placeholder.svg';
    }
    unset($project);
    return $projects;
}
