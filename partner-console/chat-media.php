<?php
declare(strict_types=1);
if(!defined('PP_CONSOLE_ENTRY')){http_response_code(404);exit;}

function pp_chat_media_migrate(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS chat_media (
        message_id BIGINT UNSIGNED PRIMARY KEY,
        kind ENUM('image','voice') NOT NULL, mime VARCHAR(40) NOT NULL,
        bytes INT UNSIGNED NOT NULL, sha256 CHAR(64) CHARACTER SET ascii NOT NULL,
        width INT UNSIGNED NULL,height INT UNSIGNED NULL,
        content MEDIUMBLOB NOT NULL,
        FOREIGN KEY(message_id) REFERENCES chat_messages(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    pp_query($db,'INSERT IGNORE INTO schema_migrations(version) VALUES (?)',['14.2.001']);
}
function pp_chat_media_input(): array {
    if(strtolower(trim(explode(';',$_SERVER['CONTENT_TYPE']??'')[0]))!=='multipart/form-data')return pp_chat_input();
    if((int)($_SERVER['CONTENT_LENGTH']??0)>11*1024*1024)pp_chat_json(413,['error'=>'Attachment is too large.']);
    if(($_POST['action']??'')!=='send_media')throw new InvalidArgumentException('Invalid upload action.');
    return $_POST;
}
function pp_chat_media_validate(array $file,string $kind): array {
    $limit=$kind==='image'?10*1024*1024:($kind==='voice'?5*1024*1024:0);
    if(!$limit||($file['error']??null)!==UPLOAD_ERR_OK||!is_string($file['tmp_name']??null)||!is_uploaded_file($file['tmp_name']))throw new DomainException('Attachment upload failed. Check file size and try again.');
    $size=filesize($file['tmp_name']);if(!$size||$size>$limit)throw new DomainException('Attachment exceeds the size limit.');
    $content=file_get_contents($file['tmp_name'],false,null,0,$limit+1);
    if($content===false||strlen($content)!==$size)throw new DomainException('Attachment could not be read.');
    return pp_chat_media_inspect($content,$kind);
}
function pp_chat_media_inspect(string $content,string $kind): array {
    $size=strlen($content);
    if(!$size||$size>($kind==='image'?10485760:5242880))throw new DomainException('Attachment exceeds the size limit.');
    $mime=(new finfo(FILEINFO_MIME_TYPE))->buffer($content);$w=null;$h=null;
    if($kind==='image'){
        $info=@getimagesizefromstring($content);
        if(!$info||!in_array($mime,['image/jpeg','image/png','image/webp'],true)||($info['mime']??null)!==$mime)throw new DomainException('Choose a JPEG, PNG or WebP image.');
        [$w,$h]=$info;if($w<1||$h<1||$w>10000||$h>10000||$w*$h>30000000)throw new DomainException('Image dimensions are too large.');
    }elseif($kind==='voice'){
        // Browser MediaRecorder containers. Inspect actual container signature, not filename/client MIME.
        // Container inspection is not a full codec/duration decoder. Playback remains browser-sandboxed.
        if(in_array($mime,['audio/webm','video/webm'],true)&&str_starts_with($content,"\x1a\x45\xdf\xa3"))$mime='audio/webm';
        elseif(in_array($mime,['audio/ogg','application/ogg'],true)&&str_starts_with($content,'OggS'))$mime='audio/ogg';
        elseif(in_array($mime,['audio/mp4','video/mp4','application/mp4','audio/x-m4a'],true)&&substr($content,4,4)==='ftyp')$mime='audio/mp4';
        else throw new DomainException('Unsupported voice recording format.');
    }else throw new InvalidArgumentException('Invalid attachment kind.');
    return ['kind'=>$kind,'mime'=>$mime,'bytes'=>$size,'sha256'=>hash('sha256',$content),'width'=>$w,'height'=>$h,'content'=>$content];
}
function pp_chat_media_send(PDO $db,int $conversation,string $sender,array $in,?int $admin=null): void {
    $kind=$in['kind']??null;if(!is_string($kind))throw new InvalidArgumentException('Invalid attachment kind.');
    $file=$_FILES['attachment']??null;if(!is_array($file))throw new DomainException('Select an attachment first.');
    $media=pp_chat_media_validate($file,$kind);
    $caption=$in['body']??'';if(!is_string($caption))throw new InvalidArgumentException('Invalid caption.');
    $caption=trim($caption);if($caption!=='')$caption=pp_chat_text($caption,6000);
    pp_chat_append($db,$conversation,$sender,$caption,pp_chat_request_id($in['request_id']??null),$admin,$media);
}
function pp_chat_media_range(string $header,int $size): ?array {
    if($header==='')return null;
    if(!preg_match('/\Abytes=(\d*)-(\d*)\z/',$header,$m)||($m[1]===''&&$m[2]===''))throw new InvalidArgumentException('Invalid range.');
    if($m[1]===''){$suffix=(int)$m[2];if($suffix<=0)throw new InvalidArgumentException('Invalid range.');$start=max(0,$size-$suffix);$end=$size-1;}
    else{$start=(int)$m[1];$end=$m[2]===''?$size-1:min($size-1,(int)$m[2]);}
    if($start>=$size||$end<$start)throw new InvalidArgumentException('Invalid range.');
    return [$start,$end];
}
function pp_chat_media_output(PDO $db,mixed $id,?int $visitorConversation): never {
    if(!is_string($id)||!preg_match('/\A[1-9][0-9]{0,19}\z/',$id))pp_chat_json(404,['error'=>'Attachment unavailable.']);
    $sql="SELECT a.mime,a.bytes,a.content FROM chat_media a JOIN chat_messages m ON m.id=a.message_id JOIN chat_conversations c ON c.id=m.conversation_id WHERE a.message_id=? AND c.status<>'resolved' AND c.updated_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY)";
    $params=[$id];if($visitorConversation!==null){$sql.=' AND c.id=?';$params[]=$visitorConversation;}
    $row=pp_query($db,$sql,$params)->fetch();if(!$row)pp_chat_json(404,['error'=>'Attachment unavailable.']);
    $extensions=['image/jpeg'=>'jpg','image/png'=>'png','image/webp'=>'webp','audio/webm'=>'webm','audio/ogg'=>'ogg','audio/mp4'=>'m4a'];
    $mime=$row['mime'];if(!isset($extensions[$mime]))pp_chat_json(404,['error'=>'Attachment unavailable.']);
    $data=$row['content'];$size=strlen($data);
    header('Cross-Origin-Resource-Policy: same-origin');header("Content-Security-Policy: default-src 'none'; sandbox");header('Accept-Ranges: bytes');
    try{$range=pp_chat_media_range($_SERVER['HTTP_RANGE']??'',$size);}
    catch(InvalidArgumentException){header('Content-Range: bytes */'.$size);pp_chat_json(416,['error'=>'Invalid byte range.']);}
    header('Content-Type: '.$mime);header('Content-Disposition: inline; filename="chat-'.$id.'.'.$extensions[$mime].'"');
    if($range){[$start,$end]=$range;http_response_code(206);header("Content-Range: bytes $start-$end/$size");$data=substr($data,$start,$end-$start+1);}
    header('Content-Length: '.strlen($data));echo $data;exit;
}
