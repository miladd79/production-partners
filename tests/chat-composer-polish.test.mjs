import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const js=read('assets/js/chat-media.js'),css=read('assets/css/chat-media.css'),widget=read('assets/js/live-chat.js'),admin=read('partner-console/chat.js'),landing=read('components/live-chat.php'),view=read('partner-console/chat-view.php');
const win={};new Function('window',js)(win);
const api=win.PPChatMedia;
function pcm(samples){return {length:samples.length,numberOfChannels:1,getChannelData:()=>Float32Array.from(samples)};}
test('waveform amplitude reflects actual decoded audio and silence',()=>{
 const data=Array.from({length:2400},(_,i)=>i<600?0:i<1200?.2:i<1800?.7:1);
 const bars=api.waveform(pcm(data));assert.equal(bars.length,24);assert.equal(bars[0],5);assert.equal(bars[23],32);
 assert.ok(bars[6]>bars[0]&&bars[12]>bars[6]&&bars[23]>bars[12]);assert.ok(api.waveform(pcm(Array(2400).fill(0))).every(x=>x===5));
 assert.ok(api.waveform(pcm([.5])).every(x=>Number.isFinite(x)&&x>=5&&x<=32));
});
function fakeNode(){const events={};return {events,style:{},value:'',clientWidth:200,offsetHeight:48,clientHeight:46,scrollHeight:46,disabled:false,hidden:false,addEventListener(n,f){events[n]=f;},getClientRects(){return [1];},querySelectorAll(){return [];},replaceChildren(){},click(){}};}
function setup(){
 const elements=new Map(),textarea=fakeNode(),submit=fakeNode(),events={};let sends=0;
 const form={elements:{body:textarea},querySelector(s){if(s==='[type=submit]')return submit;if(!elements.has(s))elements.set(s,fakeNode());return elements.get(s);},addEventListener(n,f){events[n]=f;},requestSubmit(s){assert.equal(s,submit);sends++;}};
 const composer=api.composer(form);
 function key(options={}){let prevented=false;textarea.events.keydown({key:'Enter',preventDefault(){prevented=true;},...options});return prevented;}
 return {textarea,submit,form,composer,key,sends:()=>sends};
}
test('Enter submits once; Shift+Enter and IME preserve newline/composition; empty/locked requests blocked',()=>{
 const s=setup();assert.equal(s.key(),true);assert.equal(s.sends(),0);
 s.textarea.value='Hello';assert.equal(s.key(),true);assert.equal(s.sends(),1);
 assert.equal(s.key({shiftKey:true}),false);assert.equal(s.key({isComposing:true}),false);assert.equal(s.key({keyCode:229}),false);
 s.textarea.events.compositionstart();assert.equal(s.key(),false);s.textarea.events.compositionend();
 assert.equal(s.key({repeat:true}),true);s.composer.lock(true);assert.equal(s.key(),true);assert.equal(s.sends(),1);
 s.composer.lock(false);s.submit.disabled=true;s.key();assert.equal(s.sends(),1);s.submit.disabled=false;
 assert.equal(s.key(),true);assert.equal(s.sends(),2);
});
test('composer uses 48px baseline and grows to at most 120px',()=>{
 const s=setup();s.composer.resize();assert.equal(s.textarea.style.height,'48px');
 s.textarea.value='two lines';s.textarea.scrollHeight=68;s.textarea.events.input();assert.equal(s.textarea.style.height,'70px');
 s.textarea.value='many lines';s.textarea.scrollHeight=300;s.textarea.events.input();assert.equal(s.textarea.style.height,'120px');
 assert.ok(css.includes('--pcm-compose-height:48px'));assert.ok(css.includes('grid-template-columns:auto minmax(0,1fr) auto'));assert.ok(css.includes('min-height:var(--pcm-compose-height)'));
});
test('voice waveform playback uses real time, lazy bounded decoding and cleanup',()=>{
 assert.ok(js.includes('context.decodeAudioData(bytes)'));assert.ok(js.includes('running<2'));assert.ok(js.includes('IntersectionObserver'));assert.ok(js.includes("data-played"));
 assert.ok(js.includes('audio.currentTime=Number(seek.value)/1000*total'));assert.ok(js.includes('controller.abort()'));assert.ok(js.includes('context.close()'));
 assert.ok(js.includes('Voice message'));assert.ok(js.includes('Waveform unavailable in this browser'));
 for(const code of [widget,admin]){new Function(code);assert.ok(code.includes('media.disposeAudio(messages)'));assert.ok(code.includes('media.receipt(old,m'));assert.ok(code.includes('composer.resize()'));}
 for(const markup of [landing,view])assert.ok(markup.includes('rows="1" enterkeyhint="send"'));
});
