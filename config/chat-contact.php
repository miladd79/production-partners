<?php
declare(strict_types=1);
// Existing footer WhatsApp destination is the default; explicit override takes precedence.
function pp_chat_contact_url(): ?string {
    $override=getenv('PP_CHAT_WHATSAPP_NUMBER');
    $site=require __DIR__.'/site.php';
    $number=$override!==false&&$override!==''?$override:preg_replace('/\D/','',(string)($site['phone']??''));
    return is_string($number)&&preg_match('/\A[1-9][0-9]{7,14}\z/',$number)?'https://wa.me/'.$number:null;
}
