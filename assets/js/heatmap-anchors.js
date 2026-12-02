/* Fixed semantic IDs; never serialize DOM paths, text, or field values. */
(()=>{
 const registry={
  "site-header": {
    "header-logo": ".brand",
    "header-toggle": ".theme-toggle",
    "header-menu-button": ".menu-toggle",
    "header-home-link": "#site-nav a[href=\"#main\"]",
    "header-work-link": "#site-nav a[href=\"#selected-work\"]",
    "header-capabilities-link": "#site-nav a[href=\"#why-partner\"]",
    "header-partnership-link": "#site-nav a[href=\"#white-label-partnership\"]",
    "header-process-link": "#site-nav a[href=\"#how-we-work\"]",
    "header-reviews-link": "#site-nav a[href=\"#testimonials\"]",
    "header-main-site": ".nav-external",
    "header-contact-desktop": ".header-cta--desktop",
    "header-contact-menu": ".header-cta--menu"
  },
  "hero-intro": {
    "hero-cta": ".button-cta-primary",
    "hero-explore": ".text-link",
    "hero-scroll": ".scroll-link",
    "hero-video": "#hero-video-toggle",
    "hero-title": "#hero-title"
  },
  "work-section": {
    "work-project-1": ".project-card[data-index=\"0\"]",
    "work-project-2": ".project-card[data-index=\"1\"]",
    "work-project-3": ".project-card[data-index=\"2\"]",
    "work-project-4": ".project-card[data-index=\"3\"]",
    "work-project-5": ".project-card[data-index=\"4\"]"
  },
  "beyond-design": {
    "bd-cta": ".bd-story-link",
    "bd-partner-link": ".bd-partner a.bd-link",
    "bd-title": "#bd-title",
    "bd-story": ".bd-story",
    "bd-partner": ".bd-partner",
    "bd-composition": ".bd-composition"
  },
  "why-partner": {
    "wp-print": "[data-wp-tab=\"print\"]",
    "wp-fabricate": "[data-wp-tab=\"fabricate\"]",
    "wp-install": "[data-wp-tab=\"install\"]",
    "wp-title": "#wp-title",
    "wp-print-media": "[data-wp-panel=\"print\"]",
    "wp-fabricate-media": "[data-wp-panel=\"fabricate\"]",
    "wp-install-media": "[data-wp-panel=\"install\"]",
    "wp-menu": ".wp-menu"
  },
  "white-label-partnership": {
    "partnership-cta": ".pp-partnership-cta",
    "partnership-title": "#pp-partnership-title",
    "partnership-diagram": ".pp-partnership-diagram",
    "partnership-copy": ".pp-partnership-copy"
  },
  "how-we-work": {
    "hww-prev": "[data-hww-prev]",
    "hww-next": "[data-hww-next]",
    "hww-go-0": "[data-hww-go=\"0\"]",
    "hww-go-1": "[data-hww-go=\"1\"]",
    "hww-go-2": "[data-hww-go=\"2\"]",
    "hww-go-3": "[data-hww-go=\"3\"]",
    "hww-title": "#hww-title"
  },
  "testimonials": {
    "ts-prev": "[data-ts-prev]",
    "ts-next": "[data-ts-next]",
    "ts-source": ".pp-ts-source-link",
    "ts-title": "#pp-ts-title",
    "ts-rating": ".pp-ts-rating"
  },
  "faq": {
    "faq-group-0": "[data-group=\"0\"]",
    "faq-group-1": "[data-group=\"1\"]",
    "faq-group-2": "[data-group=\"2\"]",
    "faq-group-3": "[data-group=\"3\"]",
    "faq-0-0": "[data-set=\"0\"] [data-question=\"0\"]",
    "faq-0-1": "[data-set=\"0\"] [data-question=\"1\"]",
    "faq-0-2": "[data-set=\"0\"] [data-question=\"2\"]",
    "faq-1-0": "[data-set=\"1\"] [data-question=\"0\"]",
    "faq-1-1": "[data-set=\"1\"] [data-question=\"1\"]",
    "faq-1-2": "[data-set=\"1\"] [data-question=\"2\"]",
    "faq-2-0": "[data-set=\"2\"] [data-question=\"0\"]",
    "faq-2-1": "[data-set=\"2\"] [data-question=\"1\"]",
    "faq-2-2": "[data-set=\"2\"] [data-question=\"2\"]",
    "faq-3-0": "[data-set=\"3\"] [data-question=\"0\"]",
    "faq-3-1": "[data-set=\"3\"] [data-question=\"1\"]",
    "faq-3-2": "[data-set=\"3\"] [data-question=\"2\"]",
    "faq-title": "#pp-faq-title"
  },
  "project-handoff": {
    "ph-print": "[data-service=\"Print\"]",
    "ph-fabrication": "[data-service=\"Fabrication\"]",
    "ph-installation": "[data-service=\"Installation\"]",
    "ph-unsure": "[data-service=\"Not sure yet\"]",
    "ph-next": "#pp-ph-continue",
    "ph-back": "#pp-ph-back",
    "ph-edit": "#pp-ph-edit",
    "ph-send": "#pp-ph-send",
    "ph-receipt": "#pp-ph-view-receipt",
    "ph-review": "[data-step=\"2\"] button[type=\"submit\"]"
  },
  "site-footer": {
    "footer-phone": ".pp-ft-phone",
    "footer-logo": ".pp-ft-logo",
    "footer-work": "a[href=\"#selected-work\"]",
    "footer-partnership": "a[href=\"#white-label-partnership\"]",
    "footer-brand": ".pp-ft-brand"
  }
};
 function locate(root,id){const selector=registry[root.id]?.[id];if(!selector)return null;const nodes=root.querySelectorAll(selector);if(nodes.length!==1)return null;const node=nodes[0],r=node.getBoundingClientRect(),s=getComputedStyle(node);if(!r.width||!r.height||s.visibility!=='visible'||s.display==='none'||node.closest('[hidden],[inert]'))return null;for(let n=node;n&&n!==root;n=n.parentElement){if(Number(getComputedStyle(n).opacity)<.02)return null;}return node;}
 function sample(root,target,x,y){if(!target?.closest||target.closest('input,textarea,select,label,[contenteditable],dialog'))return {};for(const id of Object.keys(registry[root.id]||{})){const node=locate(root,id);if(!node||!node.contains(target))continue;const r=node.getBoundingClientRect();if(x<r.left||x>r.right||y<r.top||y>r.bottom)continue;return {anchor:id,ax:Math.round((x-r.left)/r.width*10000),ay:Math.round((y-r.top)/r.height*10000)};}return {};}
 function geometry(root,r){
  const values=[innerWidth,innerHeight,r.width,r.height];
  const nodes=[...root.querySelectorAll('.hww-board,.pp-faq-category-grid,.wp-tabs')];
  if(nodes.length>8)return null;
  for(const n of nodes)values.push(n.scrollLeft,n.clientWidth,n.scrollWidth);
  const a=values.map(Math.round);return a.some(v=>!Number.isInteger(v)||v<0||v>30000)||a.slice(0,4).some(v=>v<1)?null:'v1:'+a.join(':');
 }
 window.PPHeatmapAnchors=Object.freeze({locate,sample,geometry});
})();
