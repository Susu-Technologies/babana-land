// Zones à risque : toujours aux mêmes endroits, annoncées avant d'y entrer. Aucun accès à l'écran ni à la scène.
// Bande perpendiculaire à la rue. La marge de sortie évite de recompter
// un arrêt ou une oscillation au bord des sacs.
export function onBlock(b,x,z,margin=0){
 const dx=x-b.x,dz=z-b.z,s=Math.sin(b.h),c=Math.cos(b.h);
 return Math.abs(dx*s+dz*c)<=b.r+margin&&Math.abs(dx*c-dz*s)<=b.road.w/2+.25+margin;
}
// Un segment peut traverser toute la bande sans sommet à l'intérieur.
export function crossesBlock(b,a,x,z){
 // Écarter les rues lointaines avant les projections sur la bande.
 const reach=b.road.w/2+.25+b.r;
 if(Math.min(a.x,x)>b.x+reach||Math.max(a.x,x)<b.x-reach||
    Math.min(a.z,z)>b.z+reach||Math.max(a.z,z)<b.z-reach)return false;
 const s=Math.sin(b.h),c=Math.cos(b.h);
 const along=(a.x-b.x)*s+(a.z-b.z)*c,across=(a.x-b.x)*c-(a.z-b.z)*s;
 const dx=x-a.x,dz=z-a.z;
 let lo=0,hi=1;
 for(const [p,v,r] of [[along,dx*s+dz*c,b.r],[across,dx*c-dz*s,b.road.w/2+.25]]){
  if(Math.abs(v)<1e-9){if(Math.abs(p)>r)return false;continue}
  const u=(-r-p)/v,w=(r-p)/v;
  lo=Math.max(lo,Math.min(u,w));hi=Math.min(hi,Math.max(u,w));
  if(lo>hi)return false;
 }
 return true;
}
export function blocksOn(path,blocks,paid=null){
 let count=0;
 for(const b of blocks){
  let inside=b===paid;
  for(let i=1;i<path.length;i++){
   const a=path[i-1],p=path[i];
   if(!inside&&crossesBlock(b,a,p.x,p.z)){inside=true;count++}
   if(inside&&!onBlock(b,p.x,p.z,.65))inside=false;
  }
 }
 return count;
}
export const LURK=8,HOLE_SPEED=25/3.6,SCHOOL_SPEED=30/3.6;
const hour=minutes=>minutes%1440/60;
export const RISK={
 holes:{icon:'🕳',name:'Nids-de-poule',advice:'ralentis sous 25 km/h',on:()=>true},
 dark:{icon:'🌙',name:'Coin sombre',advice:'ne t’arrête pas',on:m=>hour(m)>=20||hour(m)<5},
 school:{icon:'🚸',name:'Sortie d’école',advice:'moins de 30 km/h',on:m=>hour(m)>=7&&hour(m)<17}
};
export const riskOn=(zone,minutes)=>RISK[zone.kind].on(minutes);
// Le temps passé à traîner s'ajoute ; il ne s'efface qu'en sortant.
export const lurk=(left,{inside,slow},dt)=>!inside?LURK:slow?Math.max(0,left-dt):left;
// Une seule agression par nuit, jamais toute la poche.
export const night=minutes=>Math.floor((minutes-720)/1440);
export const stolen=money=>Math.min(2000,Math.floor(Math.max(0,money)*.3/50)*50);
export const risksOn=(path,zones,minutes)=>zones.filter(z=>riskOn(z,minutes)&&path.some(p=>Math.hypot(p.x-z.x,p.z-z.z)<z.r));
