<?php
declare(strict_types=1);
if(!defined('PP_CONSOLE_ENTRY')){http_response_code(404);exit;}
require_once __DIR__.'/funnel-demand.php';
const PP_FUNNEL_STEPS=['sessions'=>'Visitor sessions','reached'=>'Inquiry reached','started'=>'Details opened','reviewed'=>'Review reached','completed'=>'Submission confirmed'];
function pp_funnel_filters(array $get):array{
    $f=pp_analytics_filters($get);return ['days'=>$f['days'],'device'=>$f['device']];
}
function pp_funnel_context(mixed $raw):?array{
    if(!is_array($raw)||count($raw)!==2||!isset($raw['token'],$raw['page']))return null;
    try{return ['token'=>pp_analytics_token($raw['token']),'page'=>pp_analytics_token($raw['page'],32)];}catch(InvalidArgumentException){return null;}
}
function pp_funnel_record(PDO $db,mixed $raw,string $ua):bool{
    $ctx=pp_funnel_context($raw);
    if(!$ctx||!pp_analytics_enabled()||($_SERVER['HTTP_SEC_GPC']??'')==='1'||$ua===''||preg_match('/bot\b|crawler|spider|headless|preview/i',$ua))return false;
    $db->beginTransaction();
    try{
        // Same lock ordering as collector and withdrawal. Never create a session for an inquiry.
        $c=pp_query($db,'SELECT id,event_count FROM privacy_consents WHERE token_hash=? AND scope=? AND policy_version=? AND withdrawn_at IS NULL AND expires_at>UTC_TIMESTAMP() FOR UPDATE',[hash('sha256',$ctx['token']),pp_analytics_scope(),pp_analytics_policy()])->fetch();
        if(!$c||(int)$c['event_count']>=10000){$db->rollBack();return false;}
        $s=pp_query($db,"SELECT s.id,e.viewport,e.theme,e.layout_version FROM visitor_sessions s JOIN analytics_events e ON e.session_id=s.id AND e.event_type='page_view' AND e.page_key=? WHERE s.consent_id=? AND s.last_seen_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 30 MINUTE) AND s.started_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 12 HOUR) AND e.layout_version=? ORDER BY s.id DESC LIMIT 1",[$ctx['page'],$c['id'],PP_ANALYTICS_LAYOUT])->fetch();
        if(!$s){$db->rollBack();return false;}
        // Server-only type; no CRM identifiers, form text, or coordinates in this row.
        pp_query($db,"INSERT INTO analytics_events(event_key,session_id,page_key,sequence_no,event_type,section_id,component_state,element_id,viewport,theme,layout_version,x,y,metric,offset_ms) VALUES (?,?,?,0,'conversion','project-handoff','step4','section',?,?,?,NULL,NULL,NULL,0)",[bin2hex(random_bytes(16)),$s['id'],$ctx['page'],$s['viewport'],$s['theme'],$s['layout_version']]);
        pp_query($db,'UPDATE visitor_sessions SET event_count=event_count+1 WHERE id=?',[$s['id']]);
        pp_query($db,'UPDATE privacy_consents SET event_count=event_count+1 WHERE id=?',[$c['id']]);
        $db->commit();return true;
    }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function pp_funnel_pct(int $n,int $den):?float{return $den>0?round(100*$n/$den,1):null;}
function pp_funnel_empty():array{return array_fill_keys(array_merge(array_keys(PP_FUNNEL_STEPS),['verified_sessions','verified_submissions','receipt_only']),0);}
function pp_funnel_accumulate(array &$a,array $row):void{foreach($a as $k=>$v)$a[$k]+=(int)($row[$k]??0);}
function pp_funnel_stages(array $counts):array{
    $out=[];$previous=null;$base=(int)$counts['sessions'];
    foreach(PP_FUNNEL_STEPS as $key=>$label){
        $n=(int)$counts[$key];
        $out[]=['key'=>$key,'label'=>$label,'n'=>$n,'share'=>pp_funnel_pct($n,$base),'previous'=>($previous===null?null:pp_funnel_pct($n,$previous)),'not_advanced'=>($previous===null?null:max(0,$previous-$n))];$previous=$n;
    }return $out;
}
function pp_funnel_report(PDO $db,array $f):array{
    $days=$f['days'];if(!in_array($days,[7,30,90],true))throw new InvalidArgumentException('Invalid period');
    $params=[PP_ANALYTICS_LAYOUT,pp_analytics_scope()];
    $where=" WHERE c.scope=? AND c.withdrawn_at IS NULL AND c.granted_at>=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 90 DAY) AND s.started_at>=DATE_SUB(UTC_TIMESTAMP(),INTERVAL $days DAY)";
    if($f['device']!==''){$where.=' AND s.device=?';$params[]=$f['device'];}
    // Cumulative observed milestones per session. Later stages imply earlier stages.
    $inner="SELECT s.id,s.device,s.source_label,
      MAX(CASE WHEN e.event_type='reach' THEN 1 ELSE 0 END) reached,
      MAX(CASE WHEN e.component_state IN ('step2','step3','step4') THEN 1 ELSE 0 END) started,
      MAX(CASE WHEN e.component_state IN ('step3','step4') THEN 1 ELSE 0 END) reviewed,
      MAX(CASE WHEN e.component_state='step4' THEN 1 ELSE 0 END) completed,
      SUM(CASE WHEN e.event_type='conversion' THEN 1 ELSE 0 END) verified
      FROM visitor_sessions s JOIN privacy_consents c ON c.id=s.consent_id
      LEFT JOIN analytics_events e ON e.session_id=s.id AND e.layout_version=? AND e.section_id='project-handoff' AND e.event_type IN ('reach','state','conversion')".$where.' GROUP BY s.id,s.device,s.source_label';
    $sql="SELECT q.device,q.source_label,COUNT(*) sessions,
      SUM(GREATEST(q.reached,q.started,q.reviewed,q.completed)) reached,
      SUM(GREATEST(q.started,q.reviewed,q.completed)) started,
      SUM(GREATEST(q.reviewed,q.completed)) reviewed,SUM(q.completed) completed,
      SUM(CASE WHEN q.verified>0 THEN 1 ELSE 0 END) verified_sessions,
      SUM(q.verified) verified_submissions,
      SUM(CASE WHEN q.completed=1 AND q.verified=0 THEN 1 ELSE 0 END) receipt_only
      FROM (".$inner.") q GROUP BY q.device,q.source_label";
    $totals=pp_funnel_empty();$devices=[];$sources=[];
    foreach(pp_query($db,$sql,$params)->fetchAll() as $row){
        pp_funnel_accumulate($totals,$row);
        $device=$row['device'];$source=$row['source_label'];
        if(!isset($devices[$device]))$devices[$device]=pp_funnel_empty();
        if(!isset($sources[$source]))$sources[$source]=pp_funnel_empty();
        pp_funnel_accumulate($devices[$device],$row);pp_funnel_accumulate($sources[$source],$row);
    }
    $sort=static fn($a,$b)=>$b['sessions']<=>$a['sessions'];uasort($devices,$sort);uasort($sources,$sort);
    // CRM calendar-window counts are independent of the tracked-session cohort.
    $crmParams=[];$crmWhere=" WHERE created_at>=DATE_SUB(UTC_TIMESTAMP(),INTERVAL $days DAY)";
    if($f['device']!==''){$crmWhere.=' AND device=?';$crmParams[]=$f['device'];}
    $crm=pp_query($db,"SELECT COUNT(*) total,COALESCE(SUM(status='spam'),0) spam,COALESCE(SUM(status='won'),0) won FROM project_inquiries".$crmWhere,$crmParams)->fetch();
    return ['totals'=>$totals,'stages'=>pp_funnel_stages($totals),'devices'=>$devices,'sources'=>array_slice($sources,0,8,true),'crm'=>$crm,'demand'=>pp_funnel_demand($db,$f)];
}
