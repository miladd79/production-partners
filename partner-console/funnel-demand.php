<?php
declare(strict_types=1);
if(!defined('PP_CONSOLE_ENTRY')){http_response_code(404);exit;}

// The CRM is the source of truth for submitted preferences, not click events.
function pp_funnel_demand_options():array{
    return ['service'=>array_merge(PP_INQUIRY_SERVICES,['']),
            'stage'=>PP_INQUIRY_STAGES,'timeline'=>PP_INQUIRY_TIMELINES];
}
function pp_funnel_demand_summary(array $rows):array{
    $groups=[];
    foreach(pp_funnel_demand_options() as $kind=>$options){
        $groups[$kind]=array_fill_keys($options,0);
        $groups[$kind]['__other__']=0;
    }
    foreach($rows as $row){
        $kind=$row['dimension'];if(!isset($groups[$kind]))continue;
        $key=(string)($row['option_value']??'');
        if(!array_key_exists($key,$groups[$kind]))$key='__other__';
        $groups[$kind][$key]+=(int)$row['n'];
    }
    $total=array_sum($groups['stage']);
    $result=['total'=>$total,'groups'=>[]];
    foreach($groups as $kind=>$counts){
        // Keep every real option visible, even with zero selections.
        // Missing and legacy values are explicit rather than redistributed.
        if($counts['__other__']===0)unset($counts['__other__']);
        $entries=[];
        foreach($counts as $key=>$n){
            $label=match($key){''=>$kind==='service'?'No service selected':'Not specified',
                '__other__'=>'Other / legacy',default=>$key};
            $entries[]=['key'=>$key,'label'=>$label,'n'=>$n,'share'=>pp_funnel_pct($n,$total)];
        }
        $result['groups'][$kind]=$entries;
    }
    return $result;
}
function pp_funnel_demand_query(array $f):array{
    $days=$f['days'];if(!in_array($days,[7,30,90],true))throw new InvalidArgumentException('Invalid period');
    $where=" WHERE i.status<>'spam' AND i.created_at>=DATE_SUB(UTC_TIMESTAMP(),INTERVAL $days DAY)";
    $args=[];
    if($f['device']!==''){$where.=' AND i.device=?';$args[]=$f['device'];}
    // One statement provides a consistent read of all three distributions.
    // Distinct inquiry IDs prevent double counting multi-service inquiries per option.
    $services=implode(',',array_fill(0,count(PP_INQUIRY_SERVICES),'?'));
    $sql="SELECT 'stage' dimension, i.stage option_value, COUNT(*) n FROM project_inquiries i".$where." GROUP BY i.stage
        UNION ALL SELECT 'timeline', i.timeline, COUNT(*) FROM project_inquiries i".$where." GROUP BY i.timeline
        UNION ALL SELECT 'service', CASE WHEN s.service IS NULL THEN '' WHEN s.service IN ($services) THEN s.service ELSE '__other__' END AS option_value, COUNT(DISTINCT i.id)
        FROM project_inquiries i LEFT JOIN inquiry_services s ON s.inquiry_id=i.id".$where." GROUP BY option_value";
    return [$sql,array_merge($args,$args,PP_INQUIRY_SERVICES,$args)];
}
function pp_funnel_demand(PDO $db,array $f):array{
    [$sql,$params]=pp_funnel_demand_query($f);
    return pp_funnel_demand_summary(pp_query($db,$sql,$params)->fetchAll());
}
