<?php
declare(strict_types=1);
if(!defined('PP_CONSOLE_ENTRY')){http_response_code(404);exit;}
const PP_ANALYTICS_LAYOUT='pp-landing-13.4.1';
const PP_ANALYTICS_POLICY='analytics-v1';
const PP_ANALYTICS_SECTIONS=['site-header'=>'Header','hero-intro'=>'Hero','work-section'=>'Selected Work','beyond-design'=>'Beyond the design','why-partner'=>'Our capabilities','white-label-partnership'=>'White-label partnership','how-we-work'=>'How we work','testimonials'=>'Testimonials','faq'=>'FAQ','project-handoff'=>'Project inquiry','site-footer'=>'Footer'];
const PP_ANALYTICS_LEGACY_SECTION='hero-experience';
const PP_ANALYTICS_LEGACY_LABEL='Legacy shared-stage activity';
function pp_analytics_section_label(string $id):string{return $id===PP_ANALYTICS_LEGACY_SECTION?PP_ANALYTICS_LEGACY_LABEL:(PP_ANALYTICS_SECTIONS[$id]??$id);}
function pp_analytics_control_label(string $id):string{static $labels=['section'=>'Section','header-menu'=>'Menu toggle','header-theme'=>'Theme toggle','header-brand'=>'Brand logo','header-contact'=>'Let’s Talk','header-home'=>'Home','header-work'=>'Our Work','header-capabilities'=>'Capabilities','header-partnership'=>'Partnership','header-process'=>'How We Work','header-reviews'=>'Google Reviews','header-website'=>'Main Website','hero-project-cta'=>'Discuss Your Project','hero-explore-work'=>'Explore Our Work','hero-scroll-explore'=>'Scroll to explore','hero-video-toggle'=>'Background video control','work-card-1'=>'Project card 1','work-card-2'=>'Project card 2','work-card-3'=>'Project card 3','work-card-4'=>'Project card 4','work-card-5'=>'Project card 5','service-tab'=>'Service tab','stage-nav'=>'Process stage','review-nav'=>'Review navigation','faq-nav'=>'FAQ category','faq-question'=>'FAQ question','inquiry-service'=>'Service selection','inquiry-continue'=>'Continue inquiry','inquiry-back'=>'Back','inquiry-edit'=>'Edit inquiry','inquiry-send'=>'Send inquiry','inquiry-review'=>'Review inquiry','inquiry-received'=>'View confirmation'];return $labels[$id]??ucfirst(str_replace('-',' ',$id));}
const PP_ANALYTICS_TYPES=['reach','scroll','engagement','click','pointer','state','page_view'];
function pp_analytics_enabled():bool{return getenv('PP_ANALYTICS_ENABLED')==='1'&&(pp_local()||pp_https());}
function pp_analytics_scope():string{return pp_local()?'local':'production';}
function pp_analytics_local_auto():bool{
    if(!pp_analytics_enabled()||!pp_local())return false;
    foreach(['HTTP_FORWARDED','HTTP_X_FORWARDED_FOR','HTTP_X_FORWARDED_HOST','HTTP_X_FORWARDED_PROTO','HTTP_X_REAL_IP','HTTP_VIA'] as $header)if(isset($_SERVER[$header]))return false;
    return true;
}
function pp_analytics_migrate(PDO $db):void{
    if(pp_query($db,'SELECT version FROM schema_migrations WHERE version=?',['13.4.001'])->fetch())return;
    foreach([
        "CREATE TABLE IF NOT EXISTS privacy_consents (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE, policy_version VARCHAR(32) NOT NULL, scope ENUM('local','production') NOT NULL, granted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, expires_at DATETIME NOT NULL, withdrawn_at DATETIME NULL, event_count INT UNSIGNED NOT NULL DEFAULT 0, INDEX(granted_at)) ENGINE=InnoDB",
        "CREATE TABLE IF NOT EXISTS visitor_sessions (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, public_id CHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE, consent_id BIGINT UNSIGNED NOT NULL, browser VARCHAR(32) NOT NULL, device VARCHAR(16) NOT NULL, viewport VARCHAR(12) NOT NULL, source_label VARCHAR(64) NOT NULL, source_medium VARCHAR(32) NULL, layout_version VARCHAR(32) NOT NULL, started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, event_count INT UNSIGNED NOT NULL DEFAULT 0, active_ms BIGINT UNSIGNED NOT NULL DEFAULT 0, click_count INT UNSIGNED NOT NULL DEFAULT 0, INDEX(consent_id,last_seen_at), INDEX(started_at,device), FOREIGN KEY(consent_id) REFERENCES privacy_consents(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        "CREATE TABLE IF NOT EXISTS analytics_events (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, event_key CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE, session_id BIGINT UNSIGNED NOT NULL, page_key CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, sequence_no INT UNSIGNED NOT NULL, event_type VARCHAR(16) NOT NULL, section_id VARCHAR(32) NOT NULL, component_state VARCHAR(32) NOT NULL, element_id VARCHAR(32) NOT NULL, viewport VARCHAR(12) NOT NULL, theme ENUM('light','dark') NOT NULL, layout_version VARCHAR(32) NOT NULL, x TINYINT UNSIGNED NULL, y TINYINT UNSIGNED NULL, metric INT UNSIGNED NULL, offset_ms INT UNSIGNED NOT NULL, received_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX(session_id,id), INDEX(layout_version,viewport,section_id,component_state,event_type,received_at), FOREIGN KEY(session_id) REFERENCES visitor_sessions(id) ON DELETE CASCADE) ENGINE=InnoDB",
        "CREATE TABLE IF NOT EXISTS analytics_rate_limits (bucket_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, window_started DATETIME NOT NULL, attempts INT UNSIGNED NOT NULL, INDEX(window_started)) ENGINE=InnoDB"
    ] as $sql)$db->exec($sql);
    pp_query($db,'INSERT INTO schema_migrations(version) VALUES (?)',['13.4.001']);
}
function pp_analytics_metrics_migrate(PDO $db):void{
    if(pp_query($db,'SELECT version FROM schema_migrations WHERE version=?',['13.4.002'])->fetch())return;
    $db->exec("ALTER TABLE privacy_consents ADD COLUMN IF NOT EXISTS visitor_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL, ADD INDEX IF NOT EXISTS analytics_visitor_scope(scope,visitor_hash)");
    $db->exec("ALTER TABLE visitor_sessions ADD COLUMN IF NOT EXISTS page_views INT UNSIGNED NOT NULL DEFAULT 0");
    pp_query($db,'INSERT INTO schema_migrations(version) VALUES (?)',['13.4.002']);
}
function pp_analytics_geo_migrate(PDO $db):void{
    if(pp_query($db,'SELECT version FROM schema_migrations WHERE version=?',['13.4.003'])->fetch())return;
    $db->exec("ALTER TABLE visitor_sessions ADD COLUMN IF NOT EXISTS country_code CHAR(2) CHARACTER SET ascii COLLATE ascii_bin NULL, ADD INDEX IF NOT EXISTS analytics_country(country_code)");
    pp_query($db,'INSERT INTO schema_migrations(version) VALUES (?)',['13.4.003']);
}
function pp_analytics_country_code(mixed $value):?string{
    if(!is_string($value))return null;
    $code=strtoupper(trim($value));
    $iso='AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW';
    return strlen($code)===2&&in_array($code,explode(' ',$iso),true)?$code:null;
}
function pp_analytics_request_country(array $server,string $scope):?string{
    // Only server-managed GeoIP variables; never HTTP headers or browser input.
    if($scope!=='production')return null;
    foreach(['PP_GEO_COUNTRY','GEOIP_COUNTRY_CODE','MM_COUNTRY_CODE'] as $key){
        $country=pp_analytics_country_code($server[$key]??null);
        if($country!==null)return $country;
    }
    return null;
}
function pp_analytics_country_label(?string $code,string $scope):string{
    if($scope==='local')return 'Local test';
    if($code===null)return 'Unknown';
    if(class_exists('Locale')){
        $name=Locale::getDisplayRegion('und_'.$code,'en');
        if(is_string($name)&&$name!==''&&$name!==$code)return $name;
    }
    return PP_ANALYTICS_COUNTRY_NAMES[$code]??$code;
}
const PP_ANALYTICS_COUNTRY_NAMES=['CA'=>'Canada','US'=>'United States','GB'=>'United Kingdom','AU'=>'Australia','NZ'=>'New Zealand','DE'=>'Germany','FR'=>'France','IR'=>'Iran','AE'=>'United Arab Emirates','TR'=>'Türkiye','IN'=>'India','CN'=>'China','JP'=>'Japan','KR'=>'South Korea','BR'=>'Brazil','MX'=>'Mexico','ES'=>'Spain','IT'=>'Italy','NL'=>'Netherlands','BE'=>'Belgium','CH'=>'Switzerland','AT'=>'Austria','SE'=>'Sweden','NO'=>'Norway','DK'=>'Denmark','FI'=>'Finland','IE'=>'Ireland','PL'=>'Poland','PT'=>'Portugal','SA'=>'Saudi Arabia','QA'=>'Qatar','SG'=>'Singapore','HK'=>'Hong Kong','TW'=>'Taiwan','ZA'=>'South Africa','PK'=>'Pakistan','BD'=>'Bangladesh','EG'=>'Egypt','RU'=>'Russia','UA'=>'Ukraine','ID'=>'Indonesia','MY'=>'Malaysia','TH'=>'Thailand','VN'=>'Vietnam','PH'=>'Philippines','GR'=>'Greece','RO'=>'Romania','CZ'=>'Czechia','IL'=>'Israel','IQ'=>'Iraq','AF'=>'Afghanistan','AM'=>'Armenia','AZ'=>'Azerbaijan','GE'=>'Georgia','OM'=>'Oman','KW'=>'Kuwait','BH'=>'Bahrain','JO'=>'Jordan','LB'=>'Lebanon','PS'=>'Palestine','AR'=>'Argentina','CL'=>'Chile','CO'=>'Colombia','PE'=>'Peru','NG'=>'Nigeria','KE'=>'Kenya','MA'=>'Morocco','TN'=>'Tunisia','DZ'=>'Algeria'];
function pp_analytics_anchor_migrate(PDO $db):void{
    if(pp_query($db,'SELECT version FROM schema_migrations WHERE version=?',['13.5.002'])->fetch())return;
    $db->exec("ALTER TABLE analytics_events ADD COLUMN IF NOT EXISTS anchor_id VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NULL, ADD COLUMN IF NOT EXISTS anchor_x_bp SMALLINT UNSIGNED NULL, ADD COLUMN IF NOT EXISTS anchor_y_bp SMALLINT UNSIGNED NULL");
    pp_query($db,'INSERT INTO schema_migrations(version) VALUES (?)',['13.5.002']);
}
function pp_analytics_precision_migrate(PDO $db):void{
    if(pp_query($db,'SELECT version FROM schema_migrations WHERE version=?',['13.5.001'])->fetch())return;
    $db->exec("ALTER TABLE analytics_events ADD COLUMN IF NOT EXISTS x_bp SMALLINT UNSIGNED NULL, ADD COLUMN IF NOT EXISTS y_bp SMALLINT UNSIGNED NULL, ADD COLUMN IF NOT EXISTS geometry_key VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NULL");
    pp_query($db,'INSERT INTO schema_migrations(version) VALUES (?)',['13.5.001']);
}
function pp_analytics_geometry(mixed $value):string{
    if(!is_string($value)||strlen($value)>255||!preg_match('/\Av1:[0-9]{1,5}(?::[0-9]{1,5}){3,27}\z/',$value))throw new InvalidArgumentException('Invalid geometry');
    $nums=array_map('intval',explode(':',substr($value,3)));
    if((count($nums)-4)%3!==0||min(array_slice($nums,0,4))<1||max($nums)>30000||'v1:'.implode(':',$nums)!==$value)throw new InvalidArgumentException('Invalid geometry');
    return $value;
}
function pp_analytics_visitor_hash(mixed $visitor):?string{
    if($visitor===null)return null;
    return hash_hmac('sha256','analytics-browser:'.pp_analytics_scope().':'.pp_analytics_token($visitor),pp_env('PP_CONSOLE_KEY'));
}
function pp_analytics_token(mixed $value,int $length=64):string{
    if(!is_string($value)||strlen($value)!==$length||!ctype_xdigit($value)||strtolower($value)!==$value)throw new InvalidArgumentException('Invalid identifier');
    return $value;
}
function pp_analytics_enum(mixed $value,array $allowed):string{
    if(!is_string($value)||!in_array($value,$allowed,true))throw new InvalidArgumentException('Invalid option');
    return $value;
}
function pp_analytics_int(mixed $value,int $min,int $max):int{
    if(!is_int($value)||$value<$min||$value>$max)throw new InvalidArgumentException('Invalid number');
    return $value;
}
function pp_analytics_state(string $section,mixed $state):string{
    if(!is_string($state)||strlen($state)>32)throw new InvalidArgumentException('Invalid state');
    $pattern=match($section){
        'site-header'=>'/\A(?:default|menu-open)\z/',
        'hero-experience'=>'/\A(?:default|p(?:[0-9]|10))\z/',
        'hero-intro'=>'/\A(?:default|p[0-7])\z/',
        'work-section'=>'/\A(?:default|p(?:8|9|10))\z/',
        'why-partner'=>'/\A(?:default|print|fabricate|install)\z/',
        'how-we-work'=>'/\A(?:default|a[1-4])\z/',
        'testimonials'=>'/\A(?:default|r[0-7]-s[124])\z/',
        'faq'=>'/\A(?:default|g[0-3]-q(?:[0-2]|none))\z/',
        'project-handoff'=>'/\A(?:default|step[1-4])\z/',
        default=>'/\Adefault\z/'
    };
    if(!preg_match($pattern,$state))throw new InvalidArgumentException('Invalid state');
    return $state;
}
function pp_analytics_event(mixed $raw):array{
    if(!is_array($raw)||array_is_list($raw)||array_diff(array_keys($raw),['id','page','seq','type','section','state','element','viewport','theme','layout','x','y','metric','offset','x_bp','y_bp','geometry','anchor','ax','ay']))throw new InvalidArgumentException('Invalid event fields');
    $type=pp_analytics_enum($raw['type']??null,PP_ANALYTICS_TYPES);
    $section=pp_analytics_enum($raw['section']??null,$type==='page_view'?['page']:array_merge(array_keys(PP_ANALYTICS_SECTIONS),[PP_ANALYTICS_LEGACY_SECTION]));
    $element=pp_analytics_enum($raw['element']??null,['section','header-menu','header-theme','header-brand','header-contact','header-home','header-work','header-capabilities','header-partnership','header-process','header-reviews','header-website','hero-project-cta','hero-explore-work','hero-scroll-explore','hero-video-toggle','work-card-1','work-card-2','work-card-3','work-card-4','work-card-5','service-tab','stage-nav','review-nav','faq-nav','faq-question','inquiry-service','inquiry-continue','inquiry-back','inquiry-edit','inquiry-send','inquiry-review','inquiry-received']);
    $allowedElements=match($section){
        'site-header'=>['section','header-menu','header-theme','header-brand','header-contact','header-home','header-work','header-capabilities','header-partnership','header-process','header-reviews','header-website'],
        'hero-intro'=>['section','hero-project-cta','hero-explore-work','hero-scroll-explore','hero-video-toggle'],
        'work-section'=>['section','work-card-1','work-card-2','work-card-3','work-card-4','work-card-5'],
        'why-partner'=>['section','service-tab'],'how-we-work'=>['section','stage-nav'],'testimonials'=>['section','review-nav'],'faq'=>['section','faq-nav','faq-question'],'project-handoff'=>['section','inquiry-service','inquiry-continue','inquiry-back','inquiry-edit','inquiry-send','inquiry-review','inquiry-received'],default=>['section']};
    if(!in_array($element,$allowedElements,true)||($type!=='click'&&$element!=='section'))throw new InvalidArgumentException('Invalid target');
    if($section==='project-handoff'&&$type==='click'&&$element==='section')throw new InvalidArgumentException('Form coordinates not allowed');
    $x=$raw['x']??null;$y=$raw['y']??null;$metric=$raw['metric']??null;
    $spatial=in_array($type,['click','pointer'],true)&&!in_array($section,['hero-experience','hero-intro','work-section','project-handoff'],true)&&!($section==='site-header'&&($raw['state']??null)==='menu-open');
    if($spatial){$x=pp_analytics_int($x,0,100);$y=pp_analytics_int($y,0,100);}
    elseif($x!==null||$y!==null||$type==='pointer')throw new InvalidArgumentException('Invalid coordinates');
    if($type==='scroll')$metric=pp_analytics_int($metric,0,10);
    elseif($type==='engagement')$metric=pp_analytics_int($metric,1,5000);
    elseif($metric!==null)throw new InvalidArgumentException('Invalid metric');
    if($type==='page_view'&&(($raw['id']??null)!==($raw['page']??null)||($raw['state']??null)!=='default'))throw new InvalidArgumentException('Invalid page view');
    $precision=[];
    if(array_key_exists('geometry',$raw)||array_key_exists('x_bp',$raw)||array_key_exists('y_bp',$raw)){
        if(!$spatial)throw new InvalidArgumentException('Unexpected spatial geometry');
        $precision=['x_bp'=>pp_analytics_int($raw['x_bp']??null,0,10000),'y_bp'=>pp_analytics_int($raw['y_bp']??null,0,10000),'geometry'=>pp_analytics_geometry($raw['geometry']??null)];
        if(abs($precision['x_bp']/100-$x)>.51||abs($precision['y_bp']/100-$y)>.51)throw new InvalidArgumentException('Coordinate mismatch');
    }
    if(array_key_exists('anchor',$raw)||array_key_exists('ax',$raw)||array_key_exists('ay',$raw)){
        if(!in_array($type,['click','pointer'],true))throw new InvalidArgumentException('Unexpected anchor');
        static $registry=null;$registry??=require __DIR__.'/heatmap-anchor-registry.php';
        $precision+=['anchor'=>pp_analytics_enum($raw['anchor']??null,$registry[$section]??[]),'ax'=>pp_analytics_int($raw['ax']??null,0,10000),'ay'=>pp_analytics_int($raw['ay']??null,0,10000)];
    }
    return ['id'=>pp_analytics_token($raw['id']??null,32),'page'=>pp_analytics_token($raw['page']??null,32),'seq'=>pp_analytics_int($raw['seq']??null,1,1000000),'type'=>$type,'section'=>$section,'state'=>pp_analytics_state($section,$raw['state']??null),'element'=>$element,'viewport'=>pp_analytics_enum($raw['viewport']??null,['mobile','tablet','desktop']),'theme'=>pp_analytics_enum($raw['theme']??null,['light','dark']),'layout'=>pp_analytics_enum($raw['layout']??null,[PP_ANALYTICS_LAYOUT]),'x'=>$x,'y'=>$y,'metric'=>$metric,'offset'=>pp_analytics_int($raw['offset']??null,0,86400000)]+$precision;
}
function pp_analytics_source(mixed $input):array{
    if($input===null)return ['label'=>'Direct / unknown','medium'=>null];
    if(!is_array($input)||array_is_list($input)||array_diff(array_keys($input),['label','medium']))throw new InvalidArgumentException('Invalid source');
    $label=pp_analytics_enum($input['label']??null,['Direct / unknown','Tagged campaign','Referral','Google','Bing','DuckDuckGo','Yahoo','Instagram','Facebook','LinkedIn','TikTok','YouTube','WhatsApp','Telegram','ChatGPT','Newsletter','Email','X']);
    $medium=$input['medium']??null;
    if($medium!==null)$medium=pp_analytics_enum($medium,['organic','cpc','ppc','paid','paid_social','social','email','referral','display','affiliate','sms','qr','video']);
    return ['label'=>$label,'medium'=>$medium];
}
function pp_analytics_batch(mixed $input):array{
    if(!is_array($input)||!array_is_list($input)||count($input)<1||count($input)>40)throw new InvalidArgumentException('Invalid batch');
    $out=[];foreach($input as $event){$v=pp_analytics_event($event);$out[$v['id']]=$v;}return array_values($out);
}
function pp_analytics_rate(PDO $db,string $ip):void{
    $key=hash_hmac('sha256','analytics:'.$ip,pp_env('PP_CONSOLE_KEY'));
    $db->beginTransaction();
    try{
        pp_query($db,'INSERT INTO analytics_rate_limits(bucket_key,window_started,attempts) VALUES (?,UTC_TIMESTAMP(),0) ON DUPLICATE KEY UPDATE bucket_key=bucket_key',[$key]);
        $row=pp_query($db,'SELECT attempts,window_started<=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 MINUTE) expired FROM analytics_rate_limits WHERE bucket_key=? FOR UPDATE',[$key])->fetch();
        if((int)$row['expired']){pp_query($db,'UPDATE analytics_rate_limits SET window_started=UTC_TIMESTAMP(),attempts=0 WHERE bucket_key=?',[$key]);$row['attempts']=0;}
        if((int)$row['attempts']>=120)throw new OverflowException('Rate limited');
        pp_query($db,'UPDATE analytics_rate_limits SET attempts=attempts+1 WHERE bucket_key=?',[$key]);$db->commit();
    }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function pp_analytics_production_auto():bool{return pp_analytics_enabled()&&!pp_local()&&pp_https()&&getenv('PP_ANALYTICS_AUTO_APPROVED')==='1';}
function pp_analytics_policy():string{return pp_analytics_local_auto()?'analytics-local-auto-v1':(pp_analytics_production_auto()?'analytics-auto-v1':PP_ANALYTICS_POLICY);}
function pp_analytics_grant(PDO $db,string $token,?string $visitor=null):void{
    $hash=hash('sha256',$token);$scope=pp_analytics_scope();$visitorHash=pp_analytics_visitor_hash($visitor);
    pp_query($db,'INSERT IGNORE INTO privacy_consents(token_hash,policy_version,scope,expires_at,visitor_hash) VALUES (?,?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 24 HOUR),?)',[$hash,pp_analytics_policy(),$scope,$visitorHash]);
    $row=pp_query($db,'SELECT id,visitor_hash FROM privacy_consents WHERE token_hash=? AND policy_version=? AND scope=? AND withdrawn_at IS NULL AND expires_at>UTC_TIMESTAMP()',[$hash,pp_analytics_policy(),$scope])->fetch();
    // Never relabel legacy grants or merge an existing grant into another browser.
    if(!$row||$row['visitor_hash']!==$visitorHash)throw new DomainException('Consent expired or withdrawn');
}
function pp_analytics_revoke(PDO $db,string $token,?string $visitor=null):void{
    $db->beginTransaction();
    try{
        $hash=pp_analytics_visitor_hash($visitor);
        $where='scope=? AND (token_hash=?'.($hash!==null?' OR visitor_hash=?':'').')';
        $params=[pp_analytics_scope(),hash('sha256',$token)];
        if($hash!==null)$params[]=$hash;
        $rows=pp_query($db,'SELECT id FROM privacy_consents WHERE '.$where.' ORDER BY id FOR UPDATE',$params)->fetchAll(PDO::FETCH_COLUMN);
        foreach($rows as $id){
            pp_query($db,'DELETE FROM visitor_sessions WHERE consent_id=?',[$id]);
            pp_query($db,'UPDATE privacy_consents SET withdrawn_at=COALESCE(withdrawn_at,UTC_TIMESTAMP()),event_count=0 WHERE id=?',[$id]);
        }
        $db->commit();
    }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function pp_analytics_store(PDO $db,string $token,array $events,array $source,string $ua,?string $country=null):int{
    $db->beginTransaction();
    try{
        $consent=pp_query($db,'SELECT id,event_count FROM privacy_consents WHERE token_hash=? AND scope=? AND policy_version=? AND withdrawn_at IS NULL AND expires_at>UTC_TIMESTAMP() FOR UPDATE',[hash('sha256',$token),pp_analytics_scope(),pp_analytics_policy()])->fetch();
        if(!$consent)throw new DomainException('Consent expired or withdrawn');
        $ids=array_column($events,'id');
        $exists=pp_query($db,'SELECT event_key FROM analytics_events WHERE event_key IN ('.implode(',',array_fill(0,count($ids),'?')).')',$ids)->fetchAll(PDO::FETCH_COLUMN);
        $events=array_values(array_filter($events,static fn($e)=>!in_array($e['id'],$exists,true)));
        if(!$events){$db->commit();return 0;}
        if((int)$consent['event_count']+count($events)>10000)throw new OverflowException('Session allowance reached');
        $session=pp_query($db,'SELECT id FROM visitor_sessions WHERE consent_id=? AND last_seen_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 30 MINUTE) AND started_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 12 HOUR) ORDER BY id DESC LIMIT 1',[$consent['id']])->fetch();
        if(!$session){
            pp_query($db,'INSERT INTO visitor_sessions(public_id,consent_id,browser,device,viewport,source_label,source_medium,layout_version,country_code) VALUES (?,?,?,?,?,?,?,?,?)',[bin2hex(random_bytes(8)),$consent['id'],pp_inquiry_browser($ua),pp_inquiry_device($ua),$events[0]['viewport'],$source['label']??'Direct / unknown',$source['medium'],PP_ANALYTICS_LAYOUT,$country]);
            $sid=$db->lastInsertId();
        }else $sid=$session['id'];
        $count=$active=$clicks=$views=0;
        foreach($events as $e){
            $s=pp_query($db,'INSERT INTO analytics_events(event_key,session_id,page_key,sequence_no,event_type,section_id,component_state,element_id,viewport,theme,layout_version,x,y,metric,offset_ms,x_bp,y_bp,geometry_key,anchor_id,anchor_x_bp,anchor_y_bp) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[$e['id'],$sid,$e['page'],$e['seq'],$e['type'],$e['section'],$e['state'],$e['element'],$e['viewport'],$e['theme'],$e['layout'],$e['x'],$e['y'],$e['metric'],$e['offset'],$e['x_bp']??null,$e['y_bp']??null,$e['geometry']??null,$e['anchor']??null,$e['ax']??null,$e['ay']??null]);
            $count+=$s->rowCount();if($e['type']==='engagement')$active+=$e['metric'];if($e['type']==='click')$clicks++;if($e['type']==='page_view')$views++;
        }
        pp_query($db,'UPDATE visitor_sessions SET last_seen_at=UTC_TIMESTAMP(),event_count=event_count+?,active_ms=active_ms+?,click_count=click_count+?,page_views=page_views+? WHERE id=?',[$count,$active,$clicks,$views,$sid]);
        pp_query($db,'UPDATE privacy_consents SET event_count=event_count+? WHERE id=?',[$count,$consent['id']]);
        $db->commit();return $count;
    }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function pp_analytics_prune(PDO $db):void{
    $db->exec('DELETE FROM privacy_consents WHERE granted_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 90 DAY)');
    $db->exec('DELETE FROM analytics_rate_limits WHERE window_started<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 DAY)');
}
function pp_analytics_filters(array $get):array{
    $days=in_array($get['days']??null,['7','30','90'],true)?(int)$get['days']:7;
    $device=in_array($get['device']??null,['Desktop','Mobile','Tablet','Unknown'],true)?$get['device']:'';
    $p=is_string($get['p']??null)&&ctype_digit($get['p'])?max(1,min(10000,(int)$get['p'])):1;
    return ['days'=>$days,'device'=>$device,'p'=>$p];
}
function pp_analytics_report(PDO $db,array $filters):array{
    $days=$filters['days'];$where=" WHERE c.scope=? AND c.withdrawn_at IS NULL AND c.granted_at>=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 90 DAY) AND s.started_at>=DATE_SUB(UTC_TIMESTAMP(),INTERVAL $days DAY)";
    $params=[pp_analytics_scope()];if($filters['device']!==''){$where.=' AND s.device=?';$params[]=$filters['device'];}
    $from=' FROM visitor_sessions s JOIN privacy_consents c ON c.id=s.consent_id';
    $totals=pp_query($db,'SELECT COUNT(*) sessions,COUNT(DISTINCT c.visitor_hash) unique_visitors,COUNT(c.visitor_hash) identified_sessions,COALESCE(SUM(s.page_views),0) page_views,COALESCE(SUM(s.event_count),0) events,COALESCE(SUM(s.active_ms),0) active_ms,COALESCE(SUM(s.click_count),0) clicks'.$from.$where,$params)->fetch();
    $p=min($filters['p'],max(1,(int)ceil((int)$totals['sessions']/20)));$offset=($p-1)*20;
    $rows=pp_query($db,'SELECT s.public_id,s.browser,s.device,s.viewport,s.source_label,s.source_medium,s.started_at,s.last_seen_at,s.event_count,s.active_ms,s.click_count,s.page_views,s.layout_version,s.country_code'.$from.$where." ORDER BY s.started_at DESC,s.id DESC LIMIT 20 OFFSET $offset",$params)->fetchAll();
    $devices=pp_query($db,'SELECT s.device,COUNT(*) n'.$from.$where.' GROUP BY s.device ORDER BY n DESC',$params)->fetchAll();
    $sources=pp_query($db,'SELECT s.source_label,COUNT(*) n'.$from.$where.' GROUP BY s.source_label ORDER BY n DESC LIMIT 6',$params)->fetchAll();
    $reach=pp_query($db,"SELECT e.section_id,COUNT(DISTINCT s.id) n".$from." JOIN analytics_events e ON e.session_id=s.id AND e.event_type='reach'".$where.' GROUP BY e.section_id',$params)->fetchAll(PDO::FETCH_KEY_PAIR);
    $splitSessions=(int)pp_query($db,"SELECT COUNT(DISTINCT s.id)".$from." JOIN analytics_events e ON e.session_id=s.id AND e.event_type='reach' AND e.section_id IN ('hero-intro','work-section')".$where,$params)->fetchColumn();
    $headerSessions=(int)pp_query($db,"SELECT COUNT(DISTINCT s.id)".$from." JOIN analytics_events e ON e.session_id=s.id AND e.section_id='site-header' AND e.event_type='reach'".$where,$params)->fetchColumn();
    $countries=pp_query($db,'SELECT s.country_code,COUNT(*) n'.$from.$where.' GROUP BY s.country_code ORDER BY n DESC,s.country_code',$params)->fetchAll();
    return ['totals'=>$totals,'rows'=>$rows,'devices'=>$devices,'sources'=>$sources,'reach'=>$reach,'split_sessions'=>$splitSessions,'header_sessions'=>$headerSessions,'countries'=>$countries,'p'=>$p,'pages'=>max(1,(int)ceil((int)$totals['sessions']/20))];
}
function pp_analytics_detail(PDO $db,mixed $id):?array{
    if(!is_string($id)||!preg_match('/\A[a-f0-9]{16}\z/',$id))return null;
    $s=pp_query($db,'SELECT s.* FROM visitor_sessions s JOIN privacy_consents c ON c.id=s.consent_id WHERE s.public_id=? AND c.scope=? AND c.withdrawn_at IS NULL AND c.granted_at>=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 90 DAY)',[$id,pp_analytics_scope()])->fetch();
    if(!$s)return null;
    $s['sections']=pp_query($db,"SELECT section_id,COUNT(*) events,SUM(CASE WHEN event_type='engagement' THEN metric ELSE 0 END) active_ms,MAX(CASE WHEN event_type='scroll' THEN metric ELSE NULL END) progress FROM analytics_events WHERE session_id=? AND section_id<>'page' GROUP BY section_id",[$s['id']])->fetchAll();
    $s['timeline']=pp_query($db,'SELECT event_type,section_id,component_state,element_id,received_at FROM analytics_events WHERE session_id=? AND event_type IN (\'reach\',\'state\',\'click\') ORDER BY id DESC LIMIT 40',[$s['id']])->fetchAll();
    return $s;
}
function pp_analytics_duration(int $ms):string{
    $s=(int)round($ms/1000);return $s>=60?intdiv($s,60).'m '.($s%60).'s':$s.'s';
}
