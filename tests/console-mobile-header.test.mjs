import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const php=read('partner-console/mobile-header.php'),css=read('partner-console/mobile-header.css'),js=read('partner-console/mobile-header.js'),live=read('partner-console/live.php'),ws=read('partner-console/workspace.js'),chat=read('partner-console/chat.js'),notify=read('assets/js/chat-notification.js');
test('mobile and tablet header has equal side columns, original logo, chat count, desktop fallback',()=>{
 assert.ok(css.includes('grid-template-columns:52px minmax(0,1fr) 52px'));
 assert.ok(css.includes('(max-width:1024px), (pointer:coarse) and (max-width:1366px)'));
 assert.ok(css.includes('position:sticky'));assert.ok(css.includes('width:44px;height:44px'));
 assert.ok(php.indexOf('data-pp-menu-toggle')<php.indexOf('pp-mobile-brand'));
 assert.ok(php.indexOf('pp-mobile-brand')<php.indexOf('data-pp-mobile-chat'));
 assert.ok(php.includes('mobile-brand-'));assert.ok(php.includes('brand.svg'));assert.ok(php.includes("$chatUnread>99?'99+'"));
 assert.ok(php.includes('$mobileUnlocked'));assert.ok(live.includes("require __DIR__.'/mobile-header.php'"));
 assert.ok(css.includes('.pp-mobile-header,.pp-mobile-close,.pp-mobile-account,.pp-mobile-backdrop{display:none}'));
 assert.ok(css.includes('.live-shell.pp-mobile-ready'));
});
test('single existing notification count feeds header on initial load, polling, read and workspace navigation',()=>{
 assert.ok(php.includes('data-pp-mobile-unread'));assert.ok(notify.includes('count.hidden=unread===0'));
 assert.ok(notify.includes("unread>99?'99+':String(unread)"));
 assert.ok(ws.includes('window.PPChatNotification?.setUnread(data.chatUnread)'));
 assert.ok(chat.includes('window.PPChatNotification.setUnread(Number(total))'));
 assert.ok(ws.includes("mobileChat.setAttribute('aria-current','page')"));
 assert.ok(live.includes('class="pp-mobile-account"'));assert.ok(live.includes('data-pn-audio'));
});
test('drawer opens, traps focus, closes on Escape/backdrop/navigation and desktop resize',()=>{
 const handlers={},winEvents={},mediaEvents={},classes=new Set(),doc={activeElement:null};
 function el(){return {attrs:{},handlers:{},hidden:false,inert:false,addEventListener(k,f){this.handlers[k]=f;},setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];},focus(){doc.activeElement=this;}};}
 const menu=el(),toggle=el(),close=el(),backdrop=el(),main=el(),nav=el();
 close.getClientRects=nav.getClientRects=()=>[{}];close.closest=nav.closest=()=>null;
 menu.querySelectorAll=()=>[close,nav];menu.contains=n=>n===close||n===nav;menu.querySelector=()=>nav;
 main.querySelector=()=>null;
 const shell={dataset:{},classList:{add:k=>classes.add(k)},querySelector:s=>({'#pp-console-navigation':menu,'[data-pp-menu-toggle]':toggle,'[data-pp-menu-close]':close,'[data-pp-menu-backdrop]':backdrop,'main.main':main})[s]};
 doc.querySelector=()=>shell;doc.documentElement={classList:{toggle:(k,v)=>v?classes.add(k):classes.delete(k)}};
 doc.addEventListener=(k,f)=>handlers[k]=f;const media={matches:true,addEventListener:(k,f)=>mediaEvents[k]=f};
 const window={matchMedia:()=>media,addEventListener:(k,f)=>winEvents[k]=f};
 new Function('document','window',js)(doc,window);
 assert.equal(menu.inert,true);assert.equal(main.inert,false);assert.equal(backdrop.hidden,true);
 toggle.handlers.click();assert.equal(shell.dataset.menuOpen,'true');assert.equal(main.inert,true);assert.equal(menu.inert,false);assert.equal(doc.activeElement,close);assert.ok(classes.has('pp-mobile-menu-lock'));
 let prevented=false;handlers.keydown({key:'Tab',shiftKey:true,preventDefault(){prevented=true;}});assert.equal(prevented,true);assert.equal(doc.activeElement,nav);
 handlers.keydown({key:'Escape',preventDefault(){}});assert.equal(main.inert,false);assert.equal(doc.activeElement,toggle);assert.ok(!classes.has('pp-mobile-menu-lock'));
 toggle.handlers.click();backdrop.handlers.click();assert.equal(backdrop.hidden,true);
 toggle.handlers.click();menu.handlers.click({button:0,target:{closest:()=>nav}});assert.equal(menu.inert,true);
 toggle.handlers.click();media.matches=false;mediaEvents.change();assert.equal(menu.inert,false);assert.equal(main.inert,false);assert.equal(backdrop.hidden,true);assert.equal(doc.activeElement,nav);
 media.matches=true;mediaEvents.change();assert.equal(menu.inert,true);assert.equal(doc.activeElement,toggle);
 toggle.handlers.click();winEvents.popstate();assert.equal(main.inert,false);
});
