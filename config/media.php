<?php
// Central media configuration. Relative paths are from index.php.
// Prefer local WebP/AVIF/MP4 files; direct https:// image URLs also work for image mode.
return [
    'hero' => [
        // 'image' | 'video' — video falls back to image/poster automatically when unsupported.
        'mode' => 'video',

        // Image-mode source and shared fallback / LCP poster for video mode.
        // In video mode these point at the approved first-frame posters (not unrelated thumbs).
        'url' => 'assets/media/hero/hero-desktop-v6.1-poster.webp',
        'monochrome_url' => null,
        'alt' => 'Commercial interior with environmental graphics',
        'focal' => [50, 50], // X and Y percentages for object-position / native video crop.

        'image' => [
            'url' => 'assets/images/hero-demo.svg',
            'monochrome_url' => null,
        ],

        'video' => [
            'desktop' => 'assets/media/hero/hero-desktop-v6.1-web.mp4',
            'mobile' => 'assets/media/hero/hero-mobile-v6.1.mp4',
            'mobile_lite' => 'assets/media/hero/hero-mobile-v6.1-lite.mp4',

            'desktop_poster' => 'assets/media/hero/hero-desktop-v6.1-poster.webp',
            'mobile_poster' => 'assets/media/hero/hero-mobile-v6.1-poster.webp',

            // 'lite' (default) | 'full' — mobile quality preference; never driven by DPR alone.
            'mobile_quality' => 'lite',
            'autoplay' => true,
            'loop' => true,
            'muted' => true,
            'playsinline' => true,
            // CSS viewport width at/under which the mobile source is selected.
            'mobile_max_width' => 800,
        ],
    ],
    'logo' => '', // Optional: assets/images/logo-white.svg (use a light/white logo).
    'projects' => [
        ['slug'=>'wall-graphics', 'url'=>'assets/images/project-01-demo.svg', 'title'=>'Wall Graphics', 'alt'=>'Wall graphics project', 'focal'=>[50,50], 'description'=>'Custom wall graphics, branded murals and environmental applications for workplace and commercial interiors.', 'tags'=>['Interior branding','Large-format printing','Installation']],
        ['slug'=>'window-graphics-film', 'url'=>'assets/images/project-02-demo.svg', 'title'=>'Window Graphics & Film', 'alt'=>'Window graphics and film project', 'focal'=>[50,50], 'description'=>'Custom graphics and decorative films for glass surfaces, designed around the needs of each space.', 'tags'=>['Glass graphics','Decorative film','Installation']],
        ['slug'=>'dimensional-signage', 'url'=>'assets/images/project-03-demo.svg', 'title'=>'Dimensional Signage', 'alt'=>'Dimensional signage project', 'focal'=>[50,50], 'description'=>'Custom multi-layer, dimensional and branded signage that brings a visual identity into physical form.', 'tags'=>['Dimensional signage','Custom fabrication','Brand identity']],
        ['slug'=>'exterior-signage', 'url'=>'assets/images/project-04-demo.svg', 'title'=>'Exterior Signage', 'alt'=>'Exterior signage project', 'focal'=>[50,50], 'description'=>'Branded signage and graphic applications for exterior environments.', 'tags'=>['Outdoor signage','Custom production','Installation']],
        ['slug'=>'floor-graphics', 'url'=>'assets/images/project-05-demo.svg', 'title'=>'Floor Graphics', 'alt'=>'Floor graphics project', 'focal'=>[50,50], 'description'=>'Custom printed floor graphics for branded spaces and environmental applications.', 'tags'=>['Floor applications','Custom printing','Installation']],
    ],
];
