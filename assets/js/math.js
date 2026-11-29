export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a,b,t) => a + (b-a)*t;
export const smooth = (a,b,v) => { const t=clamp((v-a)/(b-a)); return t*t*(3-2*t); };
export const mixRect = (a,b,t) => a.map((v,i)=>lerp(v,b[i],t));
export function cover(iw,ih,w,h,fx=.5,fy=.5) {
  const s=Math.max(w/iw,h/ih), sw=w/s, sh=h/s;
  return { x:(iw-sw)*fx, y:(ih-sh)*fy, sw, sh };
}
