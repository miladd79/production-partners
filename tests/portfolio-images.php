<?php
require __DIR__.'/../components/portfolio-images.php';
$dir = sys_get_temp_dir().'/pp-portfolio-'.bin2hex(random_bytes(6));
mkdir($dir);
function check($condition,$message) { if (!$condition) throw new RuntimeException($message); }
try {
    $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=');
    foreach (['Cover.PNG','cover.webp','10.jpg','2.jpg','1 space.png','.hidden.png'] as $name) file_put_contents($dir.'/'.$name,$png);
    file_put_contents($dir.'/broken.jpg','bad');file_put_contents($dir.'/note.txt','ignored');
    $actual=pp_portfolio_images($dir,'media');
    check($actual===['media/cover.webp','media/1%20space.png','media/2.jpg','media/10.jpg'],'Cover priority, URL encoding and natural sorting');
    unlink($dir.'/cover.webp');unlink($dir.'/Cover.PNG');
    check(pp_portfolio_images($dir,'media')[0]==='media/1%20space.png','First image fallback');
    check(pp_portfolio_images($dir.'/missing','media')===[],'Empty or missing folder');
    echo "PASS portfolio image discovery\n";
} finally {foreach (scandir($dir) as $n) if ($n!=='.'&&$n!=='..') unlink($dir.'/'.$n);rmdir($dir);}
