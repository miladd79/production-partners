import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const server=read('partner-console/heatmap.php'),view=read('partner-console/heatmap-view.php'),live=read('partner-console/live.php'),parent=read('partner-console/heatmap-live.js'),preview=read('partner-console/heatmap-preview.js'),css=read('partner-console/heatmap-preview.css');
test('visual controls fully retired and fixed opacity',()=>{
 assert.ok(!/data-hm-(show|opacity)/.test(view+parent));
 assert.ok(!view.includes('type="range"')&&!view.includes('type="checkbox"'));
 assert.match(parent,/preview\.render\(points,mode\)/);
 assert.match(preview,/render\(points,kind\)/);
 assert.ok(!preview.includes('show?alpha:0'));
 assert.match(css,/#pp-hm-live-layer\{opacity:\.8;/);
});
test('iframe and script are gated by visual mode',()=>{
 assert.match(view,/\$visual=pp_heatmap_is_visual\(\$f\['mode'\]\)/);
 assert.ok(view.indexOf('<?php if($visual):\n')<view.indexOf('<iframe')&&view.indexOf('<iframe')<view.indexOf("<?php elseif($f['mode']==='scroll')"));
 assert.match(live,/isset\(\$heatmapFilters\) && pp_heatmap_is_visual\(\$heatmapFilters\['mode'\]\)/);
 assert.match(live,/if\(!pp_heatmap_is_visual\(\$heatmapFilters\['mode'\]\)/);
});
test('engagement uses one cohort for totals and state breakdown',()=>{
 const begin=server.indexOf("if($mode==='engagement'){$filter=str_replace");
 const summary=server.indexOf('$summary=pp_query');
 assert.ok(begin>=0&&begin<summary);
 assert.match(server,/COUNT\(DISTINCT e\.session_id\) sessions,COALESCE\(SUM\(e\.metric\),0\) metric/);
 assert.match(server,/SUM\(e\.metric\) n,COUNT\(DISTINCT e\.session_id\) sessions'\.\$from\.\$filter\.' GROUP BY e\.component_state/);
 assert.match(view,/if\(!\$engagement&&count\(\$states\)>1\)/);
});
