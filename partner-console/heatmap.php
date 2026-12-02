<?php
declare(strict_types=1);
if(!defined('PP_CONSOLE_ENTRY')){http_response_code(404);exit;}
const PP_HEATMAP_MODES=['click'=>'Click map','pointer'=>'Movement map','scroll'=>'Scroll depth','engagement'=>'Active time'];
const PP_HEATMAP_COLORS=['#3865d9','#2ca8e0','#48d6b4','#e2db58','#f6a43c','#e54432'];
function pp_heatmap_states(string $section):array{
    $states=match($section){
        'site-header'=>['menu-open'],
        'hero-experience'=>array_map(static fn($i)=>'p'.$i,range(0,10)),
        'hero-intro'=>array_map(static fn($i)=>'p'.$i,range(0,7)),
        'work-section'=>array_map(static fn($i)=>'p'.$i,range(8,10)),
        'why-partner'=>['print','fabricate','install'],
        'how-we-work'=>['a1','a2','a3','a4'],
        'testimonials'=>array_merge(array_map(static fn($i)=>'r'.$i.'-s4',[0,4]),array_map(static fn($i)=>'r'.$i.'-s2',[0,2,4,6]),array_map(static fn($i)=>'r'.$i.'-s1',range(0,7))),
        'faq'=>array_merge(...array_map(static fn($g)=>array_map(static fn($q)=>'g'.$g.'-q'.$q,['0','1','2','none']),range(0,3))),
        'project-handoff'=>['step1','step2','step3','step4'],
        default=>[]
    };
    return array_merge($states,['default']);
}
function pp_heatmap_is_visual(string $mode):bool{return in_array($mode,['click','pointer'],true);}
function pp_heatmap_modes(string $section,string $viewport,string $state):array{
    $modes=PP_HEATMAP_MODES;
    if($viewport==='mobile'||!pp_heatmap_spatial($section,'pointer',$state))unset($modes['pointer']);
    if($section==='site-header')unset($modes['scroll'],$modes['engagement']);
    return $modes;
}
function pp_heatmap_filters(array $get):array{
    $pick=static fn($v,$allowed,$default)=>is_string($v)&&in_array($v,$allowed,true)?$v:$default;
    $section=$pick($get['section']??null,array_merge(array_keys(PP_ANALYTICS_SECTIONS),[PP_ANALYTICS_LEGACY_SECTION]),'why-partner');
    $viewport=$pick($get['viewport']??null,['desktop','tablet','mobile'],'desktop');
    $states=pp_heatmap_states($section);
    $default=$section==='testimonials'?match($viewport){'mobile'=>'r0-s1','tablet'=>'r0-s2',default=>'r0-s4'}:($section==='work-section'?'p10':($section==='site-header'?'default':$states[0]));
    $state=$pick($get['state']??null,$states,$default);
    return ['days'=>$pick($get['days']??null,['7','30','90'],'7'),'section'=>$section,'viewport'=>$viewport,'theme'=>$pick($get['theme']??null,['dark','light'],'dark'),'state'=>$state,'mode'=>$pick($get['mode']??null,array_keys(pp_heatmap_modes($section,$viewport,$state)),'click')];
}
function pp_heatmap_spatial(string $section,string $mode,string $state='default'):bool{return in_array($mode,['click','pointer'],true)&&!in_array($section,['hero-experience','hero-intro','work-section','project-handoff'],true)&&!($section==='site-header'&&$state==='menu-open');}
function pp_heatmap_bin(int $coordinate):int{return max(0,min(100,$coordinate));}
function pp_heatmap_color(int $count,int $peak):string{
    if($count<=0||$peak<=0)return 'transparent';
    return PP_HEATMAP_COLORS[min(5,max(0,(int)ceil(sqrt($count/$peak)*6)-1))];
}
function pp_heatmap_depth(array $rows):array{
    $counts=array_fill(0,11,0);
    foreach($rows as $r){$d=(int)$r['depth'];if($d>=0&&$d<=10)$counts[$d]+=(int)$r['n'];}
    $out=[];$running=0;for($i=10;$i>=0;$i--){$running+=$counts[$i];$out[$i]=$running;}
    ksort($out);return array_values($out);
}
function pp_heatmap_depth_summary(array $depth,int $sessions):array{
    if($sessions<=0)return ['completion'=>null,'average'=>null];
    // Each measured session contributes its highest observed decile once.
    $sum=0;for($d=1;$d<=10;$d++)$sum+=(int)($depth[$d]??0)*10;
    return ['completion'=>round((int)($depth[10]??0)*100/$sessions,1),'average'=>round($sum/$sessions,1)];
}
function pp_heatmap_average_time(int $ms,int $sessions):?int{return $sessions>0?(int)round($ms/$sessions):null;}
function pp_heatmap_report(PDO $db,array $f):array{
    $days=(int)$f['days'];
    $from=' FROM analytics_events e JOIN visitor_sessions s ON s.id=e.session_id JOIN privacy_consents c ON c.id=s.consent_id';
    $where=" WHERE c.scope=? AND c.withdrawn_at IS NULL AND c.granted_at>=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 90 DAY) AND e.layout_version=? AND e.viewport=? AND e.theme=? AND e.section_id=? AND e.component_state=? AND e.received_at>=DATE_SUB(UTC_TIMESTAMP(),INTERVAL $days DAY)";
    $params=[pp_analytics_scope(),PP_ANALYTICS_LAYOUT,$f['viewport'],$f['theme'],$f['section'],$f['state']];
    $mode=$f['mode'];$spatial=pp_heatmap_spatial($f['section'],$mode,$f['state']);
    $extra=$spatial?' AND e.x BETWEEN 0 AND 100 AND e.y BETWEEN 0 AND 100':($mode==='scroll'?' AND e.metric BETWEEN 0 AND 10':($mode==='engagement'?' AND e.metric BETWEEN 1 AND 5000':''));
    $filter=$where.' AND e.event_type=?'.$extra;$args=array_merge($params,[$mode]);
    // Active time compares all states; totals and distinct-session denominator must use that same cohort.
    if($mode==='engagement'){$filter=str_replace(' AND e.component_state=?','',$filter);array_splice($args,5,1);}
    $summary=pp_query($db,'SELECT COUNT(*) events,COUNT(DISTINCT e.session_id) sessions,COALESCE(SUM(e.metric),0) metric'.$from.$filter,$args)->fetch();
    $rows=[];$depth=[];$points=[];
    if($mode==='click'||$mode==='pointer'){
        // Group within semantic anchors, falling back to section-normalized coordinates.
        // No viewport-size predicate; every recorded sample remains in the summary.
        $points=pp_query($db,"SELECT e.anchor_id anchor, e.element_id target_id, ROUND(COALESCE(e.anchor_x_bp,e.x_bp,e.x*100)/100) bx, ROUND(COALESCE(e.anchor_y_bp,e.y_bp,e.y*100)/100) byy, AVG(e.anchor_x_bp)/10000 ax, AVG(e.anchor_y_bp)/10000 ay, AVG(COALESCE(e.x_bp,e.x*100))/10000 x, AVG(COALESCE(e.y_bp,e.y*100))/10000 y, CASE WHEN COUNT(e.geometry_key)=COUNT(*) AND MIN(e.geometry_key)=MAX(e.geometry_key) THEN MIN(e.geometry_key) ELSE NULL END gkey, COUNT(*) n".$from.$filter.' GROUP BY anchor,target_id,bx,byy ORDER BY n DESC,anchor,target_id,bx,byy LIMIT 20000',$args)->fetchAll();
        $rows=pp_query($db,'SELECT e.element_id label,COUNT(*) n,COUNT(DISTINCT e.session_id) sessions'.$from.$filter.' GROUP BY e.element_id ORDER BY n DESC,e.element_id',$args)->fetchAll();
    }elseif($mode==='scroll'){
        $depth=pp_heatmap_depth(pp_query($db,'SELECT q.depth,COUNT(*) n FROM (SELECT e.session_id,MAX(e.metric) depth'.$from.$filter.' GROUP BY e.session_id) q GROUP BY q.depth',$args)->fetchAll());
    }elseif($mode==='engagement'){
        $rows=pp_query($db,'SELECT e.component_state label,SUM(e.metric) n,COUNT(DISTINCT e.session_id) sessions'.$from.$filter.' GROUP BY e.component_state ORDER BY n DESC,e.component_state',$args)->fetchAll();
    }
    return ['summary'=>$summary,'rows'=>$rows,'depth'=>$depth,'points'=>$points,'spatial'=>$spatial];
}
function pp_heatmap_url(array $f,array $extra=[]):string{return '?'.http_build_query(array_replace(['page'=>'heatmaps'],$f,$extra),'','&',PHP_QUERY_RFC3986);}
function pp_heatmap_state_label(string $state):string{
    if($state==='menu-open')return 'Menu open';
    if(preg_match('/\Ap(\d+)\z/',$state,$m))return 'Stage '.((int)$m[1]*10).'%';
    if(preg_match('/\Ag([0-3])-q([0-2]|none)\z/',$state,$m))return ['Partnership','Production','Project Planning','Delivery & Installation'][(int)$m[1]].' / '.($m[2]==='none'?'Collapsed':'Question '.((int)$m[2]+1));
    if(preg_match('/\Ar(\d)-s(\d)\z/',$state,$m))return 'Reviews '.((int)$m[1]+1).'–'.min(8,(int)$m[1]+(int)$m[2]);
    if(preg_match('/\Astep(\d)\z/',$state,$m))return 'Step '.$m[1];
    return ucfirst($state);
}
