<?php
/**
 * Allowlisted inline SVG icon helper for Production Partners.
 * Stroke icons use currentColor; decorative icons are aria-hidden by default.
 */
function pp_icon(string $name, array $attrs = []): string
{
    static $paths = [
        'arrow-diagonal' => [
            'type' => 'stroke',
            'path' => 'M5 19L19 5M8 5H19V16',
        ],
        'arrow-down' => [
            'type' => 'stroke',
            'path' => 'M12 3V21M6 15L12 21L18 15',
        ],
        'arrow-forward' => [
            'type' => 'stroke',
            'path' => 'M3 12H21M15 6L21 12L15 18',
        ],
        'arrow-prev' => [
            'type' => 'stroke',
            'path' => 'M21 12H3M9 6L3 12L9 18',
        ],
        'external' => [
            'type' => 'stroke',
            'path' => 'M10 5H19V14M19 5L5 19',
        ],
        'menu' => [
            'type' => 'stroke',
            'path' => 'M3 8H21M3 16H15',
        ],
        'close' => [
            'type' => 'stroke',
            'path' => 'M5 5L19 19M19 5L5 19',
        ],
        'tiles' => [
            'type' => 'tiles',
        ],
        'pause' => [
            'type' => 'stroke',
            'path' => 'M8 5V19M16 5V19',
        ],
        'play' => [
            'type' => 'stroke',
            'path' => 'M8 5L19 12L8 19V5',
        ],
    ];

    if (!isset($paths[$name])) {
        return '';
    }

    $class = trim('pp-icon pp-icon--' . $name . ' ' . (string)($attrs['class'] ?? ''));
    $label = $attrs['label'] ?? null;
    $decorative = !empty($attrs['decorative']) || $label === null;
    $size = (string)($attrs['size'] ?? '24');

    $a11y = $decorative
        ? ' aria-hidden="true" focusable="false"'
        : ' role="img" aria-label="' . e((string)$label) . '"';

    if ($paths[$name]['type'] === 'tiles') {
        return '<svg class="' . e($class) . '" width="' . e($size) . '" height="' . e($size) . '" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"' . $a11y . '>'
            . '<rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1.2" fill="currentColor" opacity=".95"/>'
            . '<rect x="13" y="3.5" width="7.5" height="7.5" rx="1.2" fill="currentColor" opacity=".55"/>'
            . '<rect x="3.5" y="13" width="7.5" height="7.5" rx="1.2" fill="currentColor" opacity=".7"/>'
            . '<rect x="13" y="13" width="7.5" height="7.5" rx="1.2" fill="currentColor" opacity=".35"/>'
            . '</svg>';
    }

    return '<svg class="' . e($class) . '" width="' . e($size) . '" height="' . e($size) . '" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"' . $a11y . '>'
        . '<path d="' . $paths[$name]['path'] . '" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>'
        . '</svg>';
}

/** Shared SVG master; namespace gradient IDs for independent inline instances. */
function pp_brand_logo(string $instance): string
{
    static $svg = null;
    if ($svg === null) $svg = file_get_contents(__DIR__ . '/../assets/images/iasidea-brand.svg');
    $prefix = 'brand-' . preg_replace('/[^a-zA-Z0-9_-]/', '', $instance) . '-';
    return str_replace(['id="brand-', 'url(#brand-'], ['id="' . $prefix, 'url(#' . $prefix], $svg);
}
