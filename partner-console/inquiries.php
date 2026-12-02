<?php
declare(strict_types=1);
if (!defined('PP_CONSOLE_ENTRY')) { http_response_code(404); exit; }

const PP_INQUIRY_STATUSES = ['new'=>'New','reviewing'=>'Reviewing','contacted'=>'Contacted','quoted'=>'Quoted','won'=>'Won','closed'=>'Closed','spam'=>'Spam'];
const PP_INQUIRY_SERVICES = ['Print','Fabrication','Installation','Not sure yet'];
const PP_INQUIRY_STAGES = ['','Exploring ideas','Design in progress','Ready for production'];
const PP_INQUIRY_TIMELINES = ['','Still planning','Within 2 weeks','Within 1 month','1–3 months','Flexible'];
function pp_inquiry_migrate(PDO $db): void {
    if (pp_query($db,'SELECT version FROM schema_migrations WHERE version=?',['13.3.001'])->fetch()) return;
    foreach ([
        "CREATE TABLE IF NOT EXISTS project_inquiries (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, public_reference CHAR(23) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE, request_key CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE, payload_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, name VARCHAR(100) NOT NULL, company VARCHAR(120) NOT NULL DEFAULT '', email VARCHAR(180) NOT NULL, phone VARCHAR(40) NOT NULL DEFAULT '', brief TEXT NOT NULL, stage VARCHAR(40) NOT NULL DEFAULT '', timeline VARCHAR(40) NOT NULL DEFAULT '', status ENUM('new','reviewing','contacted','quoted','won','closed','spam') NOT NULL DEFAULT 'new', browser VARCHAR(32) NOT NULL, device VARCHAR(16) NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, INDEX(status,created_at,id), INDEX(created_at,id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        "CREATE TABLE IF NOT EXISTS inquiry_services (inquiry_id BIGINT UNSIGNED NOT NULL, service VARCHAR(32) NOT NULL, PRIMARY KEY(inquiry_id,service), FOREIGN KEY(inquiry_id) REFERENCES project_inquiries(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        "CREATE TABLE IF NOT EXISTS inquiry_notes (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, inquiry_id BIGINT UNSIGNED NOT NULL, admin_id BIGINT UNSIGNED NOT NULL, kind ENUM('note','status') NOT NULL DEFAULT 'note', note TEXT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX(inquiry_id,id), FOREIGN KEY(inquiry_id) REFERENCES project_inquiries(id) ON DELETE CASCADE, FOREIGN KEY(admin_id) REFERENCES admin_users(id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        "CREATE TABLE IF NOT EXISTS inquiry_rate_limits (bucket_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, window_started DATETIME NOT NULL, attempts INT UNSIGNED NOT NULL, INDEX(window_started)) ENGINE=InnoDB"
    ] as $sql) $db->exec($sql);
    pp_query($db,'INSERT INTO schema_migrations (version) VALUES (?)',['13.3.001']);
}
function pp_inquiry_attribution_migrate(PDO $db): void {
    if (pp_query($db,'SELECT version FROM schema_migrations WHERE version=?',['13.3.002'])->fetch()) return;
    $db->exec("ALTER TABLE project_inquiries ADD COLUMN IF NOT EXISTS source_label VARCHAR(64) NULL, ADD COLUMN IF NOT EXISTS source_host VARCHAR(253) NULL, ADD COLUMN IF NOT EXISTS source_medium VARCHAR(32) NULL");
    pp_query($db,'INSERT INTO schema_migrations(version) VALUES (?)',['13.3.002']);
}
function pp_inquiry_attribution(mixed $raw): array {
    if (!is_array($raw)) return ['label'=>null,'host'=>null,'medium'=>null];
    $token=static function(string $key) use ($raw): string {
        $v=$raw[$key]??null;
        return is_string($v)&&strlen($v)<=64?strtolower(trim($v)):'';
    };
    $host=$raw['host']??'';
    $host=is_string($host)&&strlen($host)<=253?strtolower(rtrim($host,'.')):'';
    if (!preg_match('/\A(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}\z/',$host)) $host='';
    $brands=['google'=>'Google','bing'=>'Bing','duckduckgo'=>'DuckDuckGo','yahoo'=>'Yahoo','instagram'=>'Instagram','facebook'=>'Facebook','fb'=>'Facebook','linkedin'=>'LinkedIn','tiktok'=>'TikTok','youtube'=>'YouTube','whatsapp'=>'WhatsApp','telegram'=>'Telegram','chatgpt'=>'ChatGPT','chatgpt.com'=>'ChatGPT','openai'=>'ChatGPT','newsletter'=>'Newsletter','email'=>'Email','direct'=>'Direct / unknown','x'=>'X','twitter'=>'X'];
    $medium=$token('medium');
    $medium=in_array($medium,['organic','cpc','ppc','paid','paid_social','social','email','referral','display','affiliate','sms','qr','video'],true)?$medium:null;
    $source=$token('source');
    if ($source!=='') return ['label'=>$brands[$source]??'Tagged campaign','host'=>$host?:null,'medium'=>$medium];
    $domains=['google.com'=>'Google','google.ca'=>'Google','google.co.uk'=>'Google','bing.com'=>'Bing','duckduckgo.com'=>'DuckDuckGo','yahoo.com'=>'Yahoo','instagram.com'=>'Instagram','facebook.com'=>'Facebook','fb.com'=>'Facebook','linkedin.com'=>'LinkedIn','tiktok.com'=>'TikTok','youtube.com'=>'YouTube','youtu.be'=>'YouTube','whatsapp.com'=>'WhatsApp','t.me'=>'Telegram','telegram.org'=>'Telegram','chatgpt.com'=>'ChatGPT','x.com'=>'X','twitter.com'=>'X','t.co'=>'X'];
    foreach($domains as $domain=>$label) if($host===$domain||str_ends_with($host,'.'.$domain)) return ['label'=>$label,'host'=>$host,'medium'=>$medium];
    return ['label'=>$host!==''?'Referral':'Direct / unknown','host'=>$host?:null,'medium'=>$medium];
}
function pp_inquiry_reference(): string {
    $alphabet='0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    $code='PP-';
    for($i=0;$i<8;$i++) $code.=$alphabet[random_int(0,31)];
    return $code;
}
function pp_inquiry_text(mixed $value,int $max,bool $required=false,bool $multiline=false): string {
    if (!is_string($value) || strlen($value)>$max*4 || !preg_match('//u',$value)) throw new InvalidArgumentException('Invalid text field.');
    $value=trim($value);
    if (($required && $value==='') || preg_match($multiline?'/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/':'/[\x00-\x1F\x7F]/',$value) || preg_match_all('/./us',$value)>$max) throw new InvalidArgumentException('Check the required fields and maximum lengths.');
    return $value;
}
function pp_inquiry_payload(array $input): array {
    $key=$input['request_key']??null;
    if (!is_string($key)||!preg_match('/\A[a-f0-9]{32}\z/',$key)) throw new InvalidArgumentException('Invalid submission reference.');
    $out=['request_key'=>$key];
    foreach (['name'=>100,'company'=>120,'email'=>180,'phone'=>40,'brief'=>2000,'stage'=>40,'timeline'=>40] as $field=>$max) {
        $out[$field]=pp_inquiry_text($input[$field]??'',$max,in_array($field,['name','email','brief'],true),$field==='brief');
    }
    if (!filter_var($out['email'],FILTER_VALIDATE_EMAIL)) throw new InvalidArgumentException('Enter a valid email address.');
    if (!in_array($out['stage'],PP_INQUIRY_STAGES,true)||!in_array($out['timeline'],PP_INQUIRY_TIMELINES,true)) throw new InvalidArgumentException('Invalid project option.');
    $services=$input['services']??[];
    if (!is_array($services)||!array_is_list($services)||count($services)>4) throw new InvalidArgumentException('Invalid services.');
    foreach ($services as $service) if (!in_array($service,PP_INQUIRY_SERVICES,true)) throw new InvalidArgumentException('Invalid service.');
    $services=array_values(array_unique($services)); sort($services,SORT_STRING);
    if (count($services)>1 && in_array('Not sure yet',$services,true)) throw new InvalidArgumentException('Check the selected services.');
    $out['services']=$services; $out['attribution']=pp_inquiry_attribution($input['attribution']??null); return $out;
}
function pp_inquiry_device(string $ua): string {
    if (preg_match('/iPad|Tablet|Android(?!.*Mobile)/i',$ua)) return 'Tablet';
    if (preg_match('/Mobile|iPhone|iPod/i',$ua)) return 'Mobile';
    return preg_match('/Windows|Macintosh|Linux|CrOS/i',$ua)?'Desktop':'Unknown';
}
function pp_inquiry_browser(string $ua): string {
    foreach (['Edg/'=>'Edge','EdgiOS/'=>'Edge','EdgA/'=>'Edge','OPR/'=>'Opera','CriOS/'=>'Chrome','FxiOS/'=>'Firefox'] as $token=>$label) if (str_contains($ua,$token)) return $label;
    return pp_client_label($ua);
}
function pp_inquiry_existing(PDO $db,string $key,string $hash): ?string {
    $row=pp_query($db,'SELECT public_reference,payload_hash FROM project_inquiries WHERE request_key=?',[$key])->fetch();
    if (!$row) return null;
    if (!hash_equals($row['payload_hash'],$hash)) throw new DomainException('Submission reference already used.');
    return $row['public_reference'];
}
function pp_inquiry_create(PDO $db,array $data,string $ip,string $ua): array {
    $key=$data['request_key']; $attribution=$data['attribution']??pp_inquiry_attribution(null); unset($data['request_key'],$data['attribution']);
    $secret=pp_env('PP_CONSOLE_KEY'); if(strlen($secret)<32) throw new RuntimeException('Missing private key');
    $hash=hash_hmac('sha256',json_encode($data,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE),$secret);
    $bucket=hash_hmac('sha256','inquiry:'.$ip,$secret);
    $existing=pp_inquiry_existing($db,$key,$hash); if ($existing!==null) return ['reference'=>$existing,'created'=>false];
    for($attempt=0;$attempt<5;$attempt++) {
    $db->beginTransaction();
    try {
        // Acquire the exclusive lock directly. INSERT IGNORE on an existing row
        // permits concurrent shared locks that deadlock on the following read.
        pp_query($db,'INSERT INTO inquiry_rate_limits(bucket_key,window_started,attempts) VALUES (?,UTC_TIMESTAMP(),0) ON DUPLICATE KEY UPDATE bucket_key=bucket_key',[$bucket]);
        $limit=pp_query($db,'SELECT attempts,window_started<=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 15 MINUTE) AS expired FROM inquiry_rate_limits WHERE bucket_key=? FOR UPDATE',[$bucket])->fetch();
        if ((int)$limit['expired']) { pp_query($db,'UPDATE inquiry_rate_limits SET window_started=UTC_TIMESTAMP(),attempts=0 WHERE bucket_key=?',[$bucket]); $limit['attempts']=0; }
        $existing=pp_inquiry_existing($db,$key,$hash);
        if ($existing!==null) { $db->commit(); return ['reference'=>$existing,'created'=>false]; }
        if ((int)$limit['attempts']>=10) { $db->rollBack(); throw new OverflowException('Too many requests. Try again later.'); }
        $reference=pp_inquiry_reference();
        pp_query($db,'INSERT INTO project_inquiries (public_reference,request_key,payload_hash,name,company,email,phone,brief,stage,timeline,browser,device,source_label,source_host,source_medium) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[$reference,$key,$hash,$data['name'],$data['company'],$data['email'],$data['phone'],$data['brief'],$data['stage'],$data['timeline'],pp_inquiry_browser($ua),pp_inquiry_device($ua),$attribution['label'],$attribution['host'],$attribution['medium']]);
        $id=$db->lastInsertId(); foreach($data['services'] as $service) pp_query($db,'INSERT INTO inquiry_services(inquiry_id,service) VALUES (?,?)',[$id,$service]);
        pp_query($db,'UPDATE inquiry_rate_limits SET attempts=attempts+1 WHERE bucket_key=?',[$bucket]);
        $db->commit(); return ['reference'=>$reference,'created'=>true];
    } catch(Throwable $e) {
        if ($db->inTransaction()) $db->rollBack();
        $driverCode=$e instanceof PDOException?(int)($e->errorInfo[1]??0):0;
        if ($driverCode===1213 && $attempt<4) continue; // MariaDB rolled back the transaction.
        if ($driverCode===1062) {
            $existing=pp_inquiry_existing($db,$key,$hash); if ($existing!==null) return ['reference'=>$existing,'created'=>false];
            if ($attempt<4) continue; // unique reference collision: retry with fresh random code
        }
        throw $e;
    }
    }
    throw new RuntimeException('Reference allocation failed');
}
function pp_inquiry_id(mixed $v): ?string {
    return is_string($v)&&preg_match('/\A[1-9][0-9]{0,18}\z/',$v)?$v:null;
}
function pp_inquiry_filters(array $get): array {
    $status=is_string($get['status']??null)&&isset(PP_INQUIRY_STATUSES[$get['status']])?$get['status']:'';
    $q=is_string($get['q']??null)?trim($get['q']):'';
    if (strlen($q)>240||!preg_match('//u',$q)) $q='';
    $sort=($get['sort']??null)==='oldest'?'oldest':'newest';
    $page=is_string($get['p']??null)&&ctype_digit($get['p'])?max(1,min(100000,(int)$get['p'])):1;
    return ['status'=>$status,'q'=>$q,'sort'=>$sort,'p'=>$page];
}
function pp_inquiry_where(array $f): array {
    $where=[]; $params=[];
    if($f['status']!=='') {$where[]='i.status=?';$params[]=$f['status'];}
    if($f['q']!=='') {
        $term='%'.strtr($f['q'],['!'=>'!!','%'=>'!%','_'=>'!_']).'%';
        $where[]="(i.public_reference LIKE ? ESCAPE '!' OR i.name LIKE ? ESCAPE '!' OR i.company LIKE ? ESCAPE '!' OR i.email LIKE ? ESCAPE '!')";
        array_push($params,$term,$term,$term,$term);
    }
    return [$where?' WHERE '.implode(' AND ',$where):'',$params];
}
function pp_inquiry_list(PDO $db,array $f,int $limit=20,int $offset=0): array {
    [$where,$params]=pp_inquiry_where($f);
    $order=$f['sort']==='oldest'?'ASC':'DESC';
    $limit=max(1,min(5001,$limit));$offset=max(0,$offset);
    return pp_query($db,"SELECT i.*, (SELECT GROUP_CONCAT(s.service ORDER BY s.service SEPARATOR ', ') FROM inquiry_services s WHERE s.inquiry_id=i.id) AS services FROM project_inquiries i".$where." ORDER BY i.created_at $order,i.id $order LIMIT $limit OFFSET $offset",$params)->fetchAll();
}
function pp_inquiry_count(PDO $db,array $f): int {
    [$where,$params]=pp_inquiry_where($f);return (int)pp_query($db,'SELECT COUNT(*) FROM project_inquiries i'.$where,$params)->fetchColumn();
}
function pp_inquiry_totals(PDO $db): array {
    $totals=array_fill_keys(array_keys(PP_INQUIRY_STATUSES),0);
    foreach($db->query('SELECT status,COUNT(*) AS n FROM project_inquiries GROUP BY status') as $row) $totals[$row['status']]=(int)$row['n'];
    return $totals;
}
function pp_inquiry_update(PDO $db,array $user,string $id,string $action,string $value): bool {
    if ($action==='inquiry_status' && !isset(PP_INQUIRY_STATUSES[$value])) throw new InvalidArgumentException('Invalid status.');
    if ($action==='inquiry_note') $value=pp_inquiry_text($value,2000,true,true);
    if (!in_array($action,['inquiry_status','inquiry_note'],true)) throw new InvalidArgumentException('Invalid action.');
    $db->beginTransaction();
    try {
        $row=pp_query($db,'SELECT status FROM project_inquiries WHERE id=? FOR UPDATE',[$id])->fetch();
        if (!$row) { $db->rollBack();return false; }
        if ($action==='inquiry_status' && $row['status']!==$value) {
            pp_query($db,'UPDATE project_inquiries SET status=? WHERE id=?',[$value,$id]);
            pp_query($db,'INSERT INTO inquiry_notes(inquiry_id,admin_id,kind,note) VALUES (?,?,?,?)',[$id,$user['id'],'status',PP_INQUIRY_STATUSES[$row['status']].' → '.PP_INQUIRY_STATUSES[$value]]);
            pp_audit($db,(int)$user['id'],'inquiry_status_changed');
        } elseif ($action==='inquiry_note') {
            pp_query($db,'INSERT INTO inquiry_notes(inquiry_id,admin_id,kind,note) VALUES (?,?,?,?)',[$id,$user['id'],'note',$value]);
            pp_query($db,'UPDATE project_inquiries SET updated_at=UTC_TIMESTAMP() WHERE id=?',[$id]);
            pp_audit($db,(int)$user['id'],'inquiry_note_added');
        }
        $db->commit();return true;
    } catch(Throwable $e) { if($db->inTransaction())$db->rollBack();throw $e; }
}
function pp_inquiry_csv_cell(mixed $v): string {
    $s=(string)$v;
    return preg_match('/\A(?:[\x00-\x20]*[=+\-@]|\t|\r|\n)/',$s)?"'".$s:$s;
}
function pp_inquiry_export(PDO $db,array $user,array $f): never {
    $rows=pp_inquiry_list($db,$f,5001);
    if(count($rows)>5000){http_response_code(413);exit('Too many rows. Narrow the filters before exporting.');}
    pp_audit($db,(int)$user['id'],'inquiry_csv_exported');
    header('Content-Type: text/csv; charset=UTF-8');header('Content-Disposition: attachment; filename="project-inquiries.csv"');
    $out=fopen('php://output','wb');fwrite($out,"\xEF\xBB\xBF");
    fputcsv($out,['Reference','Status','Name','Company','Email','Phone','Services','Stage','Timeline','Brief','Browser','Device','Received UTC','Source','Referrer host','Source medium'],',','"','');
    foreach($rows as $r) fputcsv($out,array_map('pp_inquiry_csv_cell',[$r['public_reference'],$r['status'],$r['name'],$r['company'],$r['email'],$r['phone'],$r['services'],$r['stage'],$r['timeline'],$r['brief'],$r['browser'],$r['device'],$r['created_at'],$r['source_label']??'Not recorded',$r['source_host']??'',$r['source_medium']??'']),',','"','');
    fclose($out);exit;
}
