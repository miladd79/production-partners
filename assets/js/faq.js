import { initKineticText } from './kinetic-text.js';
export function faqNextIndex(index, key, count) {
  if(key==='Home')return 0;if(key==='End')return count-1;
  if(key==='ArrowLeft'||key==='ArrowRight')return (index+(key==='ArrowLeft'?-1:1)+count)%count;
  return index;
}
export function initFaq(root){
  if(!root||root.hasAttribute('data-faq-ready'))return;
  const groups=[...root.querySelectorAll('.pp-faq-category')],sets=[...root.querySelectorAll('.pp-faq-question-set')],board=root.querySelector('.pp-faq-question-board'),rail=root.querySelector('.pp-faq-category-grid');
  if(!board||!rail||!groups.length||sets.length!==groups.length)return;
  const active=groups.map(()=>0),reduce=matchMedia('(prefers-reduced-motion: reduce)');let current=0,questionsSeen=false,categoriesSeen=false,questionTimer,categoryTimer,visible=false;
  const motion=()=>!reduce.matches&&document.documentElement.dataset.motion!=='off'&&!document.hidden;
  const compact=()=>root.clientWidth-parseFloat(getComputedStyle(root).paddingLeft)-parseFloat(getComputedStyle(root).paddingRight)<=900;
  function entrance(attr){if(!motion())return;root.removeAttribute(attr);void root.offsetWidth;root.setAttribute(attr,'');if(attr==='data-faq-questions-enter'){clearTimeout(questionTimer);questionTimer=setTimeout(()=>root.removeAttribute(attr),750);}else{clearTimeout(categoryTimer);categoryTimer=setTimeout(()=>root.removeAttribute(attr),800);}}
  function sync(){groups.forEach((g,i)=>{g.disabled=false;g.setAttribute('aria-pressed',String(i===current));g.style.setProperty('--faq-index',i);});sets.forEach((s,i)=>{s.hidden=i!==current;s.inert=i!==current;s.setAttribute('aria-hidden',String(i!==current));s.querySelectorAll('.pp-faq-question').forEach((q,j)=>{q.disabled=false;const on=j===active[i];q.setAttribute('aria-expanded',String(on));const a=root.querySelector('#'+q.getAttribute('aria-controls'));a.classList.toggle('pp-faq-is-active',on);a.setAttribute('aria-hidden',String(!on));a.inert=!on;});});}
  function revealCategory(g){const a=rail.getBoundingClientRect(),b=g.getBoundingClientRect();const dx=b.left<a.left?b.left-a.left-4:b.right>a.right?b.right-a.right+4:0;if(dx)rail.scrollBy({left:dx,behavior:motion()?'smooth':'instant'});}
  groups.forEach((g,i)=>{g.addEventListener('click',()=>{if(current!==i){current=i;active[i]=0;sync();if(questionsSeen)entrance('data-faq-questions-enter');}revealCategory(g);});g.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const n=faqNextIndex(i,e.key,groups.length);groups[n].focus({preventScroll:true});groups[n].click();});});
  sets.forEach((s,i)=>s.querySelectorAll('.pp-faq-question').forEach((q,j)=>q.addEventListener('click',()=>{active[i]=compact()&&active[i]===j?-1:j;sync();})));
  if(typeof ResizeObserver==='function')new ResizeObserver(()=>{if(!compact()&&active[current]===-1){active[current]=0;sync();}}).observe(root);
  function syncMotion(){root.toggleAttribute('data-in-view',visible&&motion());if(!motion()){root.removeAttribute('data-faq-questions-enter');root.removeAttribute('data-faq-categories-enter');clearTimeout(questionTimer);clearTimeout(categoryTimer);}}
  root.setAttribute('data-faq-ready','');sync();initKineticText(root);
  if(typeof IntersectionObserver==='function'){
    const once=new IntersectionObserver(entries=>{for(const e of entries){if(!e.isIntersecting)continue;if(e.target===board&&!questionsSeen){questionsSeen=true;entrance('data-faq-questions-enter');}if(e.target===rail&&!categoriesSeen){categoriesSeen=true;entrance('data-faq-categories-enter');}once.unobserve(e.target);}},{threshold:0.02});once.observe(board);once.observe(rail);
    new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;syncMotion();},{threshold:0}).observe(root);
  }else{questionsSeen=true;}
  document.addEventListener('pp-motion-change',syncMotion);document.addEventListener('visibilitychange',syncMotion);reduce.addEventListener?.('change',syncMotion);
  new MutationObserver(syncMotion).observe(document.documentElement,{attributes:true,attributeFilter:['data-motion']});
}
if(typeof document!=='undefined')document.querySelectorAll('.pp-faq-faq').forEach(initFaq);
