/* Notification-only service worker. Never intercept or cache requests. */
const admin=new URL(self.registration.scope).pathname==='/partner-console/';
const scope=admin?'admin':'visitor';
function validId(v){return typeof v==='string'&&/^[1-9]\d{0,19}$/.test(v);}
function urlFor(ref){return admin?'/partner-console/?page=chat'+(/^[a-f0-9]{24}$/.test(ref||'')?'&reference='+ref:''):'/?chat=open';}
self.addEventListener('push',event=>{
 event.waitUntil((async()=>{
  let data;try{data=event.data?.json();}catch{return;}
  if(data?.scope!==scope||!validId(data.id))return;
  const url=urlFor(data.reference);
  await self.registration.showNotification('I as Idea — '+(admin?'Partner Console':'Support'),{body:'You have a new chat message.',tag:'pp-chat-'+scope+'-'+data.id,data:{url},renotify:false});
  const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const client of clients){const isAdmin=new URL(client.url).pathname.startsWith('/partner-console/');if(isAdmin===admin)client.postMessage({type:'pp-chat-push',id:data.id,scope});}
 })());
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const raw=event.notification.data?.url;
  const url=new URL(typeof raw==='string'?raw:urlFor(null),self.location.origin);
  const target=url.origin===self.location.origin&&((admin&&url.pathname==='/partner-console/')||(!admin&&url.pathname==='/'))?url.href:new URL(urlFor(null),self.location.origin).href;
  const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const exact=clients.find(c=>c.url===target);
  if(exact){await exact.focus();if(!admin)exact.postMessage({type:'pp-chat-open'});return;}
  if(!admin){const landing=clients.find(c=>new URL(c.url).pathname==='/');if(landing){await landing.focus();landing.postMessage({type:'pp-chat-open'});return;}}
  await self.clients.openWindow(target);
 })());
});
