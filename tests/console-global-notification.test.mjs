import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const js=read('assets/js/chat-notification.js'),live=read('partner-console/live.php');
test('notification controller lives on persistent shell, not chat view; server baseline before poll',()=>{
 assert.ok(live.includes('data-pn-console data-pn-latest'));
 assert.ok(live.includes('data-pn-inbox-toast'));assert.ok(live.includes('data-pn-audio'));
 assert.ok(js.includes("document.querySelector('[data-pn-console]')"));
 assert.ok(js.indexOf('observe(boot.dataset.pnLatest)')<js.indexOf('poll();verifyPush(true)'));
 assert.ok(js.includes("'.live-side a[href=\"?page=chat\"]'"));
 assert.ok(js.includes('admin&&!inChat()'));assert.ok(js.includes('markKey+\':sound\''));
});
test('overview receives first new message, toast/title/badge, pending sound after gesture, duplicates silent',async()=>{
 const events={},storage=new Map(),toast={hidden:true},boot={dataset:{pnLatest:'100',pnUnread:'0'}},audio={dataset:{},setAttribute(){}};
 let badge=null,plays=0,requests=0;const pollDelays=[],mobileCount={hidden:true,textContent:''},mobile={label:'',querySelector:()=>mobileCount,setAttribute(k,v){if(k==='aria-label')this.label=v;}};
 const link={querySelector:()=>badge,append:n=>{badge=n}};
 const doc={title:'Partner Console',hidden:false,documentElement:{dataset:{}},addEventListener:(k,fn)=>{(events[k]??=[]).push(fn)},querySelector:s=>s==='[data-pn-console]'?boot:s==='[data-pn-inbox-toast]'?toast:s==='[data-pp-mobile-chat]'?mobile:s.includes('a[href=')?link:null,querySelectorAll:s=>s==='[data-pn-audio]'?[audio]:[],createElement:()=>({setAttribute(){},remove(){badge=null;}})};
 class AudioContext{constructor(){this.state='suspended';this.destination={};}resume(){this.state='running';return Promise.resolve();}decodeAudioData(){return Promise.resolve({});}createBufferSource(){return {connect(){},disconnect(){},start(){plays++}};}createGain(){return {gain:{},connect(){},disconnect(){}}}}
 const w={AudioContext,addEventListener(){}};w.top=w;w.self=w;
 const fetch=async url=>{if(url.includes('mp3'))return {ok:true,arrayBuffer:async()=>new ArrayBuffer(4)};requests++;return {ok:true,json:async()=>({latest_incoming:'101',unread:1})};};
 const settle=async()=>{for(let i=0;i<20;i++)await Promise.resolve()};
 new Function('window','document','location','navigator','localStorage','fetch','setTimeout','clearTimeout','performance','URLSearchParams','AbortController',js)(w,doc,{pathname:'/partner-console/',search:'?page=overview'},{},{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},fetch,(_,delay)=>pollDelays.push(delay),()=>{}, {now:()=>2000},URLSearchParams,AbortController);
 await settle();assert.equal(toast.hidden,false);assert.equal(doc.title,'(1) Partner Console');assert.equal(badge.textContent,'1');assert.equal(mobileCount.hidden,false);assert.equal(mobileCount.textContent,'1');assert.equal(plays,0);
 events.pointerdown.forEach(fn=>fn());await settle();assert.equal(plays,1);assert.equal(audio.dataset.ready,'true');
 w.PPChatNotification.observe('101');await settle();assert.equal(plays,1);
 const prior=requests;doc.hidden=true;events.visibilitychange.forEach(fn=>fn());
 assert.equal(requests,prior);assert.equal(pollDelays.at(-1),10000);
 doc.hidden=false;events.visibilitychange.forEach(fn=>fn());await settle();assert.equal(requests,prior+1);
 w.PPChatNotification.setUnread(0);assert.equal(doc.title,'Partner Console');assert.equal(badge,null);assert.equal(mobileCount.hidden,true);assert.equal(mobile.label,'Live Chat');w.PPChatNotification.setUnread(120);assert.equal(mobileCount.textContent,'99+');assert.equal(mobile.label,'Live Chat, 120 unread messages');
});
