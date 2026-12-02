<?php
declare(strict_types=1);
if(!defined('PP_CONSOLE_ENTRY')){http_response_code(404);exit;}
const PP_HEATMAP_MODES=['click'=>'Click density','pointer'=>'Pointer density','scroll'=>'Scroll depth','engagement'=>'Active time'];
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
function pp_heatmap_reference_size(mixed $value,string $profile):string{
    if(!is_string($value)||!preg_match('/\A([1-9][0-9]{2,3})x([1-9][0-9]{2,3})\z/',$value,$m))return 'standard';
    $w=(int)$m[1];$h=(int)$m[2];$bucket=$w<768?'mobile':($w<1024?'tablet':'desktop');
    return $w>=320&&$w<=4096&&$h>=300&&$h<=2160&&$bucket===$profile?$value:'standard';
}
function pp_heatmap_filters(array $get):array{
    $pick=static fn($v,$allowed,$default)=>is_string($v)&&in_array($v,$allowed,true)?$v:$default;
    $section=$pick($get['section']??null,array_merge(array_keys(PP_ANALYTICS_SECTIONS),[PP_ANALYTICS_LEGACY_SECTION]),'why-partner');
    $viewport=$pick($get['viewport']??null,['desktop','tablet','mobile'],'desktop');
    $states=pp_heatmap_states($section);
    $default=$section==='testimonials'?match($viewport){'mobile'=>'r0-s1','tablet'=>'r0-s2',default=>'r0-s4'}:($section==='work-section'?'p10':($section==='site-header'?'default':$states[0]));
    return ['days'=>$pick($get['days']??null,['7','30','90'],'7'),'section'=>$section,'viewport'=>$viewport,'theme'=>$pick($get['theme']??null,['dark','light'],'dark'),'state'=>$pick($get['state']??null,$states,$default),'mode'=>$pick($get['mode']??null,array_keys(PP_HEATMAP_MODES),'click'),'alignment'=>$pick($get['alignment']??null,['matched','all'],'matched'),'reference_size'=>pp_heatmap_reference_size($get['reference_size']??null,$viewport),'view'=>'overlay'];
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
function pp_heatmap_report(PDO $db,array $f,?array $reference=null):array{
    $days=(int)$f['days'];
    $from=' FROM analytics_events e JOIN visitor_sessions s ON s.id=e.session_id JOIN privacy_consents c ON c.id=s.consent_id';
    $where=" WHERE c.scope=? AND c.withdrawn_at IS NULL AND c.granted_at>=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 90 DAY) AND e.layout_version=? AND e.viewport=? AND e.theme=? AND e.section_id=? AND e.component_state=? AND e.received_at>=DATE_SUB(UTC_TIMESTAMP(),INTERVAL $days DAY)";
    $params=[pp_analytics_scope(),PP_ANALYTICS_LAYOUT,$f['viewport'],$f['theme'],$f['section'],$f['state']];
    $mode=$f['mode'];$spatial=pp_heatmap_spatial($f['section'],$mode,$f['state']);
    $extra=$spatial?' AND e.x BETWEEN 0 AND 100 AND e.y BETWEEN 0 AND 100':($mode==='scroll'?' AND e.metric BETWEEN 0 AND 10':($mode==='engagement'?' AND e.metric BETWEEN 1 AND 5000':''));
    $filter=$where.' AND e.event_type=?'.$extra;$args=array_merge($params,[$mode]);
    $allSpatial=0;$matchingSpatial=0;$sizes=[];$referenceKey=$reference['geometry_key']??null;
    if($spatial){
        $allSpatial=(int)pp_query($db,'SELECT COUNT(*)'.$from.$filter,$args)->fetchColumn();
        $dimensions=pp_query($db,"SELECT SUBSTRING_INDEX(e.geometry_key,':',3) size_key,COUNT(*) n".$from.$filter.' AND e.geometry_key IS NOT NULL GROUP BY size_key ORDER BY n DESC LIMIT 8',$args)->fetchAll();
        foreach($dimensions as $row){$size=str_replace(':','x',substr((string)$row['size_key'],3));if(pp_heatmap_reference_size($size,$f['viewport'])===$size)$sizes[$size]=(int)$row['n'];}
        if($referenceKey!==null)$matchingSpatial=(int)pp_query($db,'SELECT COUNT(*)'.$from.$filter.' AND e.geometry_key=?',array_merge($args,[$referenceKey]))->fetchColumn();
        if(($f['alignment']??'matched')==='matched'&&$reference){if($referenceKey===null)$filter.=' AND 1=0';else{$filter.=' AND e.geometry_key=?';$args[]=$referenceKey;}}
    }
    $summary=pp_query($db,'SELECT COUNT(*) events,COUNT(DISTINCT e.session_id) sessions,COALESCE(SUM(e.metric),0) metric'.$from.$filter,$args)->fetch();
    $rows=[];$depth=[];$peak=0;
    if($spatial){
        $rows=pp_query($db,'SELECT ROUND(COALESCE(e.x_bp,e.x*100)/100) bx,ROUND(COALESCE(e.y_bp,e.y*100)/100) byy,AVG(COALESCE(e.x_bp,e.x*100))/100 cx,AVG(COALESCE(e.y_bp,e.y*100))/100 cy,COUNT(*) n,COUNT(DISTINCT e.session_id) sessions'.$from.$filter.' GROUP BY bx,byy ORDER BY n DESC,bx,byy',$args)->fetchAll();
        foreach($rows as $r)$peak=max($peak,(int)$r['n']);
    }elseif($mode==='scroll'){
        $depth=pp_heatmap_depth(pp_query($db,'SELECT q.depth,COUNT(*) n FROM (SELECT e.session_id,MAX(e.metric) depth'.$from.$filter.' GROUP BY e.session_id) q GROUP BY q.depth',$args)->fetchAll());
    }elseif($mode==='click'){
        $rows=pp_query($db,'SELECT e.element_id label,COUNT(*) n,COUNT(DISTINCT e.session_id) sessions'.$from.$filter.' GROUP BY e.element_id ORDER BY n DESC,e.element_id',$args)->fetchAll();
    }elseif($mode==='engagement'){
        // Compare all component states for the same device/theme/section and period, not mixed spatial coordinates.
        $all=str_replace(' AND e.component_state=?','',$filter);$allArgs=$args;array_splice($allArgs,5,1);
        $rows=pp_query($db,'SELECT e.component_state label,SUM(e.metric) n,COUNT(DISTINCT e.session_id) sessions'.$from.$all.' GROUP BY e.component_state ORDER BY n DESC,e.component_state',$allArgs)->fetchAll();
    }
    return ['summary'=>$summary,'rows'=>$rows,'depth'=>$depth,'peak'=>$peak,'spatial'=>$spatial,'all_spatial'=>$allSpatial,'matching_spatial'=>$matchingSpatial,'sizes'=>$sizes];
}
function pp_heatmap_path_within(string $path,string $parent):bool{
    $norm=static fn($s)=>rtrim(str_replace('\\','/',$s),'/');
    $path=$norm($path);$parent=$norm($parent);
    if(DIRECTORY_SEPARATOR==='\\'){$path=strtolower($path);$parent=strtolower($parent);}
    return $path===$parent||str_starts_with($path,$parent.'/');
}
function pp_heatmap_library_root(bool $header=false,?array $filters=null):?string{
    $size=$filters['reference_size']??'standard';
    if($size!=='standard'){
        $base=getenv('PP_HEATMAP_CUSTOM_DIR');
        if(!$base&&pp_local())$base=dirname(__DIR__,2).'/production-partners-heatmap-library/'.PP_ANALYTICS_LAYOUT.'-custom';
        if(!$base)return null;
        $section=$filters['section'];
        if(in_array($section,['hero-intro','work-section'],true))$section='hero-experience';
        $configured=rtrim($base,'/\\').'/'.$filters['viewport'].'/'.$size.'/'.$section;
    }else $configured=getenv($header?'PP_HEATMAP_HEADER_DIR':'PP_HEATMAP_SNAPSHOT_DIR');
    if(!$configured&&pp_local()&&$size==='standard')$configured=dirname(__DIR__,2).'/production-partners-heatmap-library/'.PP_ANALYTICS_LAYOUT.($header?'-header':'');
    if(!$configured)return null;
    $root=realpath($configured);$web=realpath($_SERVER['DOCUMENT_ROOT']??'');$repo=realpath(dirname(__DIR__));
    if(!$root||!is_dir($root)||($web&&pp_heatmap_path_within($root,$web))||($repo&&pp_heatmap_path_within($root,$repo)))return null;
    return $root;
}
function pp_heatmap_manifest(?string $root):?array{
    if($root===null)return null;
    $path=realpath($root.'/manifest.json');
    if(!$path||!pp_heatmap_path_within($path,$root)||!is_file($path)||filesize($path)>2*1024*1024)return null;
    try{$m=json_decode(file_get_contents($path),true,32,JSON_THROW_ON_ERROR);}catch(Throwable){return null;}
    if(!is_array($m)||($m['schema']??null)!==1||($m['complete']??null)!==true||($m['layout_version']??null)!==PP_ANALYTICS_LAYOUT||!is_string($m['git_commit']??null)||!preg_match('/\A[a-f0-9]{40}\z/',$m['git_commit'])||!is_array($m['snapshots']??null)||count($m['snapshots'])>1000)return null;
    return $m;
}
function pp_heatmap_geometry_key(array $s):?string{
    $g=$s['geometry']??[];$v=$g['viewport']??[];
    $nums=[$v['width']??null,$v['height']??null,$g['width']??null,$g['height']??null];
    $scrolls=$g['scrolls']??null;if(!is_array($scrolls)||count($scrolls)>8)return null;
    foreach($scrolls as $scroll){$nums[]=$scroll['left']??null;$nums[]=$scroll['width']??null;$nums[]=$scroll['scrollWidth']??null;}
    foreach($nums as &$num){if(!is_int($num)&&!is_float($num))return null;$num=(int)round($num);}unset($num);
    try{return pp_analytics_geometry('v1:'.implode(':',$nums));}catch(InvalidArgumentException){return null;}
}
function pp_heatmap_reference(?array $m,array $f):?array{
    if(!$m)return null;
    // Shared-stage PNGs remain immutable visual references, not split spatial maps.
    $sourceSection=in_array($f['section'],['hero-intro','work-section'],true)?PP_ANALYTICS_LEGACY_SECTION:$f['section'];
    $variant=$sourceSection===PP_ANALYTICS_LEGACY_SECTION?'hero-viewport':'section';
    $referenceState=$f['section']==='work-section'?'p10':$f['state'];
    $expected=$f['viewport'].'/'.$f['theme'].'/'.$sourceSection.'/'.$referenceState.'-'.$variant.'.png';
    foreach($m['snapshots'] as $s){
        if(!is_array($s)||($s['file']??null)!==$expected||($s['profile']??null)!==$f['viewport']||($s['section']??null)!==$sourceSection||($s['state']??null)!==$referenceState||($s['variant']??null)!==$variant||($s['geometry']['theme']??null)!==$f['theme']||($s['geometry']['bucket']??null)!==$f['viewport']||!is_string($s['sha256']??null)||!preg_match('/\A[a-f0-9]{64}\z/',$s['sha256']))continue;
        $w=$s['png']['width']??null;$h=$s['png']['height']??null;
        if(!is_int($w)||!is_int($h)||$w<1||$h<1||$w>4096||$h>20000)continue;
        if($variant==='section'&&(($s['coordinate_space']??null)!=='section-box'||!is_numeric($s['geometry']['width']??null)||!is_numeric($s['geometry']['height']??null)||abs($w-$s['geometry']['width'])>2||abs($h-$s['geometry']['height'])>2))continue;
        return ['file'=>$expected,'sha256'=>$s['sha256'],'width'=>$w,'height'=>$h,'variant'=>$variant,'commit'=>$m['git_commit'],'geometry_key'=>$variant==='section'?pp_heatmap_geometry_key($s):null];
    }
    return null;
}
function pp_heatmap_serve_reference(array $get):never{
    $f=pp_heatmap_filters($get);$root=pp_heatmap_library_root($f['section']==='site-header',$f);$r=pp_heatmap_reference(pp_heatmap_manifest($root),$f);
    $p=$r&&$root?realpath($root.'/'.$r['file']):false;
    if(!$p||!pp_heatmap_path_within($p,$root)||!is_file($p)||filesize($p)>30*1024*1024){http_response_code(404);exit('Reference unavailable');}
    $hash=hash_file('sha256',$p);if(!is_string($hash)||!hash_equals($r['sha256'],$hash)){http_response_code(404);exit('Reference unavailable');}
    $size=getimagesize($p);if(!$size||$size[2]!==IMAGETYPE_PNG||$size[0]!==$r['width']||$size[1]!==$r['height']){http_response_code(404);exit;}
    session_write_close();header('Content-Type: image/png');header('Content-Length: '.filesize($p));if(($_SERVER['REQUEST_METHOD']??'')!=='HEAD')readfile($p);exit;
}
function pp_heatmap_url(array $f,array $extra=[]):string{return '?'.http_build_query(array_replace(['page'=>'heatmaps'],$f,$extra),'','&',PHP_QUERY_RFC3986);}
function pp_heatmap_state_label(string $state):string{
    if($state==='menu-open')return 'Menu open';
    if(preg_match('/\Ap(\d+)\z/',$state,$m))return 'Stage reference '.((int)$m[1]*10).'%';
    if(preg_match('/\Ag([0-3])-q([0-2]|none)\z/',$state,$m))return ['Partnership','Production','Project Planning','Delivery & Installation'][(int)$m[1]].' / '.($m[2]==='none'?'Collapsed':'Question '.((int)$m[2]+1));
    if(preg_match('/\Ar(\d)-s(\d)\z/',$state,$m))return 'Reviews '.((int)$m[1]+1).'–'.min(8,(int)$m[1]+(int)$m[2]);
    if(preg_match('/\Astep(\d)\z/',$state,$m))return 'Step '.$m[1];
    return ucfirst($state);
}
