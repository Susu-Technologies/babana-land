// Babana Land – Mvog-Mbi : le vrai quartier (OpenStreetMap + relief SRTM), personnages 3D, passagers multiples, négociation.
(()=>{'use strict';
const {STEP,triangleHeight,gradient,pushSpeed,REVERSE_DELAY,brakeHeld,reverseSpeed,velocity,steering,suspension,freewheel,canMount,canDismount,debit}=window.BL.rules;
const {fuelNeed,BLOCK_LOSS,onBlock,crossesBlock,blocksOn,RISK,LURK,HOLE_SPEED,SCHOOL_SPEED,riskOn,lurk,night,stolen,risksOn}=window.BL.rules;
const T=window.THREE,BL=window.BL,D=window.MVOG,doc=document,$=id=>doc.getElementById(id);
const MOB=matchMedia('(pointer:coarse)').matches;
let tuto=null;// première course guidée (voir plus bas)
// Le bouton de l'accueil ne prend l'id « go » qu'une fois la ville prête.
const goButton=document.getElementById('goSoon');
let seed=20261211;const R=()=>(seed=(seed*16807)%2147483647)/2147483647,pick=a=>a[(R()*a.length)|0],clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,r50=v=>Math.round(v/50)*50;
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const add=(tag,attrs,html='')=>{const e=doc.createElement(tag);for(const k in attrs)e.setAttribute(k,attrs[k]);e.innerHTML=html;doc.body.appendChild(e);return e};
// ---------- interface (cartes crème de l'image 5)
add('div',{id:'hud',class:'card'},'<b id="gradeName"></b><time id="clock"></time><div id="money">1 000 FCFA</div><div class="fuel"><span aria-hidden="true">⛽</span><span class="bar" role="meter" aria-label="Essence"><i id="fuelbar"></i></span><span id="fuelPct"></span></div><div class="rep" id="rep"></div>');
// Même portrait que sur le maillage du visage. Chaque case mesure 512 pixels.
function portrait(index){
 const icon=doc.createElement('span');icon.className='portrait';
 icon.setAttribute('aria-hidden','true');
 icon.style.backgroundImage='url("'+(window.pack?.portraits||'sprites/portraits.png')+'")';
 icon.style.backgroundPosition=(index%3)*50+'% '+Math.floor(index/3)*100+'%';
 return icon;
}
const viewRider=doc.createElement('button');
viewRider.id='viewRider';viewRider.setAttribute('aria-label','Voir la moto de face');
viewRider.title='Voir la moto de face · glisser pour tourner';
viewRider.append(portrait(5));$('hud').prepend(viewRider);
add('canvas',{id:'map',width:300,height:300,'aria-label':'Mini-carte'});
add('div',{id:'mission',class:'card',role:'status'});
add('div',{id:'speed',class:'card'},'<span id="kmh">0</span> <small>km/h</small>');
add('div',{id:'joy','aria-label':'Direction'},'<i></i>');
add('div',{id:'gaz',class:'rb',role:'button','aria-label':'Gaz'},'GAZ');
add('div',{id:'frein',class:'rb',role:'button','aria-label':'Frein'},'FREIN');
add('div',{id:'pim',class:'rb',role:'button','aria-label':'Klaxon'},'📣');
add('div',{id:'dlg',class:'card',role:'dialog','aria-live':'polite'});
add('div',{id:'toast',class:'card',role:'status'});
const BUB=add('div',{id:'bubbles'});
// ---------- rendu
// Même simulation, fond cartographique précalculé pour les appareils sans WebGL.
function makeMapRenderer(){
 const canvas=doc.createElement('canvas'),ctx=canvas.getContext('2d');
 const atlas=doc.createElement('canvas');const E=D.elev,left=E.x0-90,top=E.z0-65;atlas.width=2*Math.ceil(E.x1+90-left);atlas.height=2*Math.ceil(E.z1+65-top);
 const a=atlas.getContext('2d');
 a.fillStyle='#ca8953';a.fillRect(0,0,atlas.width,atlas.height);
 a.setTransform(2,0,0,2,-2*left,-2*top);
 function path(f){
  a.beginPath();a.moveTo(f[0],f[1]);
  for(let i=2;i<f.length;i+=2)a.lineTo(f[i],f[i+1]);
 }
 for(const [type,f] of D.areas){path(f);a.fillStyle=type==='green'?'#759b44':'#daa167';a.fill()}
 for(const f of D.water){path(f);a.lineWidth=6;a.strokeStyle='#5294ac';a.stroke()}
 for(const [,f] of D.bld){
  path(f);a.closePath();a.fillStyle='#964835';a.strokeStyle='#6c4033';a.lineWidth=1;
  a.fill();a.stroke();a.save();a.translate(-1,-1);path(f);a.fillStyle='#f5c58c';a.fill();a.restore();
 }
 const pics=['vendeuse','benskin','etudiante','fonctionnaire','maman'].map(n=>{
  const i=new Image();i.src=window.pack?.[n]||'sprites/'+n+'.png';return i;
 });
 let ready=false;
 function render(){
  if(!ready){
   for(const r of ROADS){
    a.beginPath();for(const [x,z] of r.pts)a.lineTo(x,z);
    a.lineCap='round';a.strokeStyle=r.paved?'#585557':'#b56439';a.lineWidth=r.w;a.stroke();
    if(r.cls<=3){a.setLineDash([3,4]);a.strokeStyle='#ffe5ae';a.lineWidth=.24;a.stroke();a.setLineDash([])}
   }
   for(const zone of ZONES)for(const run of zone.runs){
    a.beginPath();for(const [x,z] of run.pts)a.lineTo(x,z);
    a.lineCap='butt';a.strokeStyle='#e0442e66';a.lineWidth=run.road.w;a.stroke();
   }
   ready=true;
  }
  const w=canvas.width,h=canvas.height,s=Math.max(6,Math.min(w,h)/75);
  ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#cb8953';ctx.fillRect(0,0,w,h);
  ctx.translate(w/2,h*.58);ctx.scale(s,s);ctx.rotate(Math.PI+P.h);ctx.translate(-P.x,-P.z);
  ctx.drawImage(atlas,left,top,atlas.width/2,atlas.height/2);
  function badge(x,z,text){
   ctx.save();ctx.translate(x,z);ctx.rotate(-Math.PI-P.h);ctx.scale(1/s,1/s);
   ctx.font='bold 17px system-ui';ctx.textAlign='center';ctx.fillStyle='#ffdb44';
   ctx.beginPath();ctx.arc(0,-9,12,0,7);ctx.fill();ctx.fillStyle='#302018';ctx.fillText(text,0,-3);ctx.restore();
  }
  for(const f of FUEL)badge(f.stop.x,f.stop.z,'⛽');
  for(const z of ZONES)badge(z.x,z.z,'🚫');
  for(const z of RISKS)if(riskOn(z,P.minutes))badge(z.x,z.z,RISK[z.kind].icon);
  for(const h of HEAPS)if(Math.hypot(h.x-P.x,h.z-P.z)<60)badge(h.x,h.z,'🗑');
  if(!tuto)for(const b of BLOCKS)badge(b.x,b.z,'🗑');
  for(const r of riders)badge(r.dest.stop.x,r.dest.stop.z,'⚑');
  for(const {g} of taxis)if(g.visible){
   ctx.save();ctx.translate(g.position.x,g.position.z);ctx.rotate(-g.rotation.y);if(g.userData.motorbike)ctx.scale(.39,.57);
   ctx.fillStyle='#ffbd15';ctx.beginPath();ctx.roundRect(-1,-2.15,2,4.3,.5);ctx.fill();
   ctx.fillStyle='#25424b';ctx.fillRect(-.88,-1.38,1.76,2.57);ctx.fillStyle='#ffcf24';ctx.fillRect(-.8,-.8,1.6,1.55);ctx.restore()
  }
  for(const {g,state} of [...peds,...clients])if(g?.visible){
   ctx.save();ctx.translate(g.position.x,g.position.z);ctx.rotate(-Math.PI-P.h);
   const pic=pics[g.userData.i];if(pic.naturalWidth)ctx.drawImage(pic,-.7,-3,1.4,3.3);ctx.restore();
   if(state==='wait')badge(g.position.x,g.position.z,'!');
  }
  ctx.setTransform(1,0,0,1,w/2,h*.58);ctx.fillStyle='#282020';ctx.fillRect(-4,-17,8,36);
  ctx.fillStyle='#e44c26';ctx.fillRect(-8,-11,16,24);ctx.fillStyle='#ffe23e';ctx.beginPath();ctx.arc(walking?-13:0,0,8,0,7);ctx.fill();
  ctx.fillStyle='white';ctx.fillText('▲',-5,-20);
 }
 $('bubbles').hidden=true;
 return {domElement:canvas,shadowMap:{},setSize(w,h){canvas.width=w;canvas.height=h},render};
}

let rd;
try{
 rd=new T.WebGLRenderer({antialias:!MOB});
 rd.setPixelRatio(Math.min(devicePixelRatio,MOB?1.25:1.5));
}catch(error){
 console.warn(error);rd=makeMapRenderer();
 $('lmode').textContent='Vue du dessus (sans 3D) · ';
}
rd.shadowMap.enabled=true;rd.shadowMap.type=T.PCFSoftShadowMap;rd.domElement.id='gl';doc.body.prepend(rd.domElement);
// Le navigateur peut reprendre la carte graphique : on met en pause et, s'il ne la rend pas, on propose de recharger.
rd.domElement.addEventListener('webglcontextlost',()=>{
 pause(true);
 const box=setTimeout(()=>{const b=add('button',{id:'reload',class:'card'},'L’image s’est arrêtée. Touche ici pour recharger, ta partie est gardée.');b.onclick=()=>location.reload()},3000);
 rd.domElement.addEventListener('webglcontextrestored',()=>{clearTimeout(box);$('reload')?.remove()},{once:true});
});
const sc=new T.Scene();sc.fog=new T.Fog(0xffd99a,150,MOB?420:620);
const cam=new T.PerspectiveCamera(60,1,.3,2600);
// Silhouette des collines extérieures, au-delà de la grille SRTM.
const ridge=new T.CylinderGeometry(1500,1500,1,180,1,true);
const heights=ridge.attributes.position;
for(let i=0;i<heights.count;i++){
 const a=Math.atan2(heights.getX(i),heights.getZ(i));
 heights.setY(i,heights.getY(i)<0?-400:176+53*Math.cos(8*a)+24*Math.sin(17*a)+12*Math.cos(37*a));
}
const hills=new T.Mesh(ridge,new T.MeshBasicMaterial({color:0xb5b47a,side:T.DoubleSide,fog:false}));
sc.add(hills);
const sky=new T.Mesh(new T.SphereGeometry(2000,24,12),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',uniforms:{day:{value:1},dusk:{value:0}},fragmentShader:'uniform float day;uniform float dusk;varying vec3 p;void main(){float h=normalize(p).y;vec3 c=mix(mix(vec3(1.,.85,.6),vec3(1.,.46,.23),dusk),vec3(.45,.7,.93),smoothstep(-.05,.35,h));gl_FragColor=vec4(mix(vec3(.055,.08,.18),c,day),1.);}'}));sc.add(sky);
const ambient=new T.HemisphereLight(0xffeccc,0x8a5030,.8),dayAmbient=ambient.color.clone(),sunset=new T.Color(0xff995a);sc.add(ambient);
const sun=new T.DirectionalLight(0xffd08c,.95);sun.castShadow=true;sun.shadow.mapSize.set(MOB?768:1536,MOB?768:1536);Object.assign(sun.shadow.camera,{left:-70,right:70,top:70,bottom:-70,near:1,far:600});sun.shadow.bias=-.0008;sc.add(sun,sun.target);
const SUN=new T.Vector3(-170,160,-80);
const grad=new T.DataTexture(new Uint8Array([105,105,105,255,185,185,185,255,255,255,255,255]),3,1);grad.minFilter=grad.magFilter=T.NearestFilter;grad.needsUpdate=true;
const toon=(c,o={})=>new T.MeshToonMaterial({color:c,gradientMap:grad,...o});
const INK=new T.MeshBasicMaterial({color:0x2a1a10,side:T.BackSide}),LINE=new T.LineBasicMaterial({color:0x2a1a10});
// ---------- relief réel (SRTM 24 m, lissé une fois ; 0 = 700 m d'altitude)
const E=D.elev,EN=E.n,X0=E.x0,X1=E.x1,Z0=E.z0,Z1=E.z1,DX=(X1-X0)/(EN-1),DZ=(Z1-Z0)/(EN-1),EH=E.h;
function H(x,z){const u=clamp((x-X0)/DX,0,EN-1.0001),v=clamp((z-Z0)/DZ,0,EN-1.0001),i=u|0,j=v|0,a=u-i,b=v-j,k=j*EN+i;return (EH[k]*(1-a)+EH[k+1]*a)*(1-b)+(EH[k+EN]*(1-a)+EH[k+EN+1]*a)*b}
function Hout(x,z){const o=Math.hypot(Math.max(0,X0-x,x-X1),Math.max(0,Z0-z,z-Z1));if(!o)return H(x,z);const n=Math.sin(x*.009+1.3)*Math.cos(z*.008)+.5*Math.sin(x*.023+z*.019);return H(x,z)+Math.min(1,o/450)**1.3*(75+40*n)}
// ---------- index spatial
const CELL=12,gk=(i,j)=>i*100003+j;
const gadd=(G,x,z,v)=>{const k=gk(Math.floor(x/CELL),Math.floor(z/CELL));let a=G.get(k);a||G.set(k,a=[]);a.push(v)};
function gnear(G,x,z,r,fn){const i0=Math.floor((x-r)/CELL),i1=Math.floor((x+r)/CELL),j0=Math.floor((z-r)/CELL),j1=Math.floor((z+r)/CELL);for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const a=G.get(gk(i,j));if(a)for(const v of a)fn(v)}}
function inPoly(x,z,p){let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])c=!c}return c}
function resample(f,step){const o=[];for(let i=0;i+3<f.length;i+=2){const ax=f[i],az=f[i+1],bx=f[i+2],bz=f[i+3],n=Math.max(1,Math.ceil(Math.hypot(bx-ax,bz-az)/step));for(let k=0;k<n;k++)o.push([ax+(bx-ax)*k/n,az+(bz-az)*k/n])}o.push([f[f.length-2],f[f.length-1]]);return o}
// ---------- routes réelles (revêtement OSM : goudron ou terre)
const RW=[14,12,10,8,6,4.5,3],ROADS=[],RG=new Map();
for(const[cls,name,f,pv,oneway]of D.roads){if(f.length<4)continue;const w=RW[cls],pts=resample(f,3),r={cls,name,w,pts,oneway,paved:pv===1||(pv===-1&&cls<=3)};
 let a=1e9,b=-1e9,c=1e9,d=-1e9;for(const p of pts){a=Math.min(a,p[0]);b=Math.max(b,p[0]);c=Math.min(c,p[1]);d=Math.max(d,p[1])}r.bb=[a,b,c,d];ROADS.push(r);pts.forEach((p,k)=>gadd(RG,p[0],p[1],[p[0],p[1],w/2,r,k]))}
function roadInfo(x,z,r=10){let s=null,d=1e9;gnear(RG,x,z,r,v=>{const q=Math.hypot(v[0]-x,v[1]-z)-v[2];if(q<d){d=q;s=v}});return{d,s}}
function tangent(r,k){const p=r.pts,a=p[Math.max(0,k-1)],b=p[Math.min(p.length-1,k+1)];let x=b[0]-a[0],z=b[1]-a[1];const l=Math.hypot(x,z)||1;return[x/l,z/l]}
// canal du Mfoundi et ruisseaux
const WG=new Map(),WATER=D.water.map(f=>resample(f,3));WATER.forEach(pts=>pts.forEach(p=>gadd(WG,p[0],p[1],p)));
function waterDist(x,z){let d=1e9;gnear(WG,x,z,8,p=>{d=Math.min(d,Math.hypot(p[0]-x,p[1]-z))});return d}
let terrain;
const roadStrips=new WeakMap();
// ---------- sol : latérite, verdure (texture peinte d'après OSM)
{const S=2048,cv=doc.createElement('canvas');cv.width=cv.height=S;const g=cv.getContext('2d'),tx=x=>(x-X0)/(X1-X0)*S,tz=z=>(z-Z0)/(Z1-Z0)*S,ms=S/(X1-X0);
 g.fillStyle='#c46a3d';g.fillRect(0,0,S,S);
 for(let i=0;i<3200;i++){g.fillStyle=pick(['rgba(176,82,44,.35)','rgba(214,132,82,.3)','rgba(116,150,66,.38)','rgba(92,140,58,.42)']);g.beginPath();g.ellipse(R()*S,R()*S,3+R()*24,3+R()*20,R()*3,0,7);g.fill()}
 const path=f=>{g.beginPath();for(let i=0;i<f.length;i+=2){const X=tx(f[i]),Y=tz(f[i+1]);i?g.lineTo(X,Y):g.moveTo(X,Y)}};
 const AC={green:'#5e9a3e',marketplace:'#bca88c',school:'#d9bf8f',parking:'#a9a39b',commercial:'#c7a589'};
 for(const[k,f]of D.areas){path(f);g.closePath();g.fillStyle=AC[k]||'#5e9a3e';g.fill()}
 g.lineCap=g.lineJoin='round';g.strokeStyle='#4f8f3c';g.lineWidth=20*ms;for(const f of D.water){path(f);g.stroke()}
 g.strokeStyle='#ad5733';for(const r of ROADS){g.lineWidth=(r.w+3)*ms;path(r.pts.flat());g.stroke()}
 g.strokeStyle='#5e9a3e';g.lineWidth=30;g.strokeRect(0,0,S,S);
 const tex=new T.CanvasTexture(cv);tex.anisotropy=8;
 const geo=new T.PlaneGeometry(3600,3800,MOB?200:300,MOB?210:316);terrain=geo;geo.rotateX(-Math.PI/2);const p=geo.attributes.position,uv=geo.attributes.uv,col=[];
 for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);p.setY(i,Hout(x,z)-.05);uv.setXY(i,(x-X0)/(X1-X0),1-(z-Z0)/(Z1-Z0));const out=Math.hypot(Math.max(0,X0-x,x-X1),Math.max(0,Z0-z,z-Z1))>0,k=out?.8+.25*Math.sin(x*.05)*Math.cos(z*.04):1;col.push(k,k,k)}
 geo.setAttribute('color',new T.Float32BufferAttribute(col,3));geo.computeVertexNormals();
 const m=new T.Mesh(geo,toon(0xffffff,{map:tex,vertexColors:true}));m.receiveShadow=true;sc.add(m)}
// Grain, traces de pneus et agrégats. Les coordonnées suivent chaque ruban de route.
function roadSkin(dirt){
 const canvas=doc.createElement('canvas');canvas.width=512;canvas.height=1024;
 const ctx=canvas.getContext('2d'),im=ctx.createImageData(512,1024);
 let state=613;
 const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
 for(let y=0;y<1024;y++)for(let x=0;x<512;x++){
  const i=(y*512+x)*4,f=y*Math.PI/512;
  const u=x/512+(dirt?.017:.003)*Math.sin(3*f);
  const d=Math.min(...[.16,.35,.65,.84].map(a=>Math.abs(a-u)));
  const track=Math.exp(-d*d*700);
  const shade=(rand()-.5)*(dirt?28:15)+Math.sin(u*35+Math.cos(f*6))*3+
   (dirt?track*15+Math.sin(u*110+Math.sin(2*f))*4+Math.cos(f*37+u*11)*3:-track*7);
  im.data[i]=(dirt?167:66)+shade;im.data[i+1]=(dirt?79:65)+shade*.84;
  im.data[i+2]=(dirt?42:67)+shade*.7;im.data[i+3]=255;
 }
 ctx.putImageData(im,0,0);
 if(dirt)for(let k=0;k<1050;k++){
  ctx.fillStyle=k%3?'#6d351b6b':'#ffd79370';ctx.beginPath();
  ctx.ellipse(rand()*512,rand()*1024,rand()*2+.5,rand()*3+.4,rand()*3,0,7);ctx.fill();
 }
 const t=new T.CanvasTexture(canvas);t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t;
}

// rubans posés sur le relief : goudron, latérite, trottoirs, pointillés, canal bétonné
{const G={};const B=k=>G[k]||(G[k]={pos:[],idx:[],uv:[]});
 function ribbon(b,pts,w,y){const n=pts.length;if(n<2)return;const base=b.pos.length/3;let run=0;
  for(let i=0;i<n;i++){const p=pts[i],a=pts[Math.max(0,i-1)],c=pts[Math.min(n-1,i+1)];let dx=c[0]-a[0],dz=c[1]-a[1];const l=Math.hypot(dx,dz)||1;dx/=l;dz/=l;
   if(i)run+=Math.hypot(p[0]-a[0],p[1]-a[1]);for(const s of[1,-1]){b.uv.push((s+1)/2,run/16);const x=p[0]-dz*w/2*s,z=p[1]+dx*w/2*s;b.pos.push(x,H(x,z)+y,z)}
   if(i<n-1){const k=base+i*2;b.idx.push(k,k+2,k+1,k+1,k+2,k+3)}}}
 for(const pts of WATER){ribbon(B('bank'),pts,9,.06);ribbon(B('water'),pts,5,.09)}
 for(const r of ROADS){
  const y=.16+(6-r.cls)*.012;
  const strips=[];roadStrips.set(r,strips);
  const strip=(b,width,h)=>{
   strips.push({b,offset:b.pos.length});
   ribbon(b,r.pts,width,h);
  };
  if(r.cls<=3)strip(B('curb'),r.w+2.6,.12);
  strip(B(r.paved?'asph':'dirt'),r.w,y);
  if(r.cls<=2)for(let k=0;k+1<r.pts.length;k+=2){const a=r.pts[k],c=r.pts[k+1];ribbon(B('dash'),[a,[lerp(a[0],c[0],.8),lerp(a[1],c[1],.8)]],.28,y+.03)}}
 const MC={curb:0xd9c8a8,asph:0x5b5a61,dirt:0xa94e2e,dash:0xfff6dc,bank:0x9b9488,water:0x3d8cbd};
 for(const k in G){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(G[k].pos,3));g.setIndex(G[k].idx);g.computeVertexNormals();
  const surface=k==='asph'||k==='dirt';
  // Les contacts relisent les sommets déjà envoyés à la carte graphique.
  G[k].pos=g.attributes.position.array;G[k].idx=null;G[k].uv=null;
  g.setAttribute('uv',new T.Float32BufferAttribute(G[k].uv,2));
  const m=new T.Mesh(g,toon(surface?0xffffff:MC[k],{map:surface?roadSkin(k==='dirt'):null,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}));m.receiveShadow=true;sc.add(m)}}
// Hauteur des triangles réellement affichés. La grille simplifiée du téléphone
// et les rubans de rue peuvent dépasser le relief interpolé aux ruptures de pente.
function surfaceHeight(x,z){
 const {width,height,widthSegments:n,heightSegments:m}=terrain.parameters;
 const i=clamp(Math.floor((x/width+.5)*n),0,n-1),j=clamp(Math.floor((z/height+.5)*m),0,m-1);
 const a=3*(i+j*(n+1)),b=a+3*(n+1),p=terrain.attributes.position.array;
 let h=Math.max(triangleHeight(p,a,b,a+3,x,z),triangleHeight(p,b,b+3,a+3,x,z),H(x,z)-.05);
 gnear(RG,x,z,12,([px,pz,w,r,k])=>{
  if(k===r.pts.length-1||Math.abs(px-x)>w+4.4||Math.abs(pz-z)>w+4.4)return;
  for(const strip of roadStrips.get(r)||[]){
   const q=strip.b.pos,u=strip.offset+k*6;
   h=Math.max(h,triangleHeight(q,u,u+6,u+3,x,z),triangleHeight(q,u+3,u+6,u+9,x,z));
  }
 });
 return h;
}
// ---------- bâtiments réels (empreintes et types OSM), murs pastel, toits de tôle
const BLD=[],BG=new Map();
{const WALLC=[0xf6e7c8,0xf2c6b4,0xbfe0e8,0xcfe8c0,0xf4d58d,0xe9b7c9,0xfaf6ee,0xe0c3a0,0xf7d9b0,0xd4e3f0],ROOFC=[0xa9552f,0x9d9d9d,0x7d4a2e,0xc06a3a,0x8fa3ab,0xb0afa8];
 const TY={church:[0xfbf6ec,0xb5402a,3],cathedral:[0xfbf6ec,0xb5402a,4],school:[0xf3e2b8,0x2f6fb5,0],public:[0xe8e1d0,0x9d9d9d,0],hangar:[0xc9ccce,0x8f9aa0,1.4],office:[0xdfe6ee,0xb9b2a6,0],hotel:[0xf4d58d,0xb9b2a6,0]};
 const wp=[],wu=[],wc=[],rp=[],rc=[],lp=[],c=new T.Color(),rcol=new T.Color();
 const tri=(a,b,d)=>{let[p,q,r]=[a,b,d];if((q[2]-p[2])*(r[0]-p[0])-(q[0]-p[0])*(r[2]-p[2])<0)[q,r]=[r,q];rp.push(...p,...q,...r);for(let i=0;i<3;i++)rc.push(rcol.r,rcol.g,rcol.b)};
 const ln=(a,b)=>lp.push(...a,...b);
 for(const [index,[lv,f,ty]] of D.bld.entries()){let pts=[];for(let i=0;i<f.length;i+=2)pts.push([f[i],f[i+1]]);
  // Les auvents de station sont rendus par le modèle de la pompe.
  if((ty==='roof'||ty==='service')&&D.pois.some(([kind,,x,z])=>kind==='fuel'&&inPoly(x,z,pts)))continue;
  if(pts.length>3&&Math.hypot(pts[0][0]-pts.at(-1)[0],pts[0][1]-pts.at(-1)[1])<.01)pts.pop();if(pts.length<3)continue;
  let A=0,cx=0,cz=0;for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length];A+=a[0]*b[1]-b[0]*a[1];cx+=a[0];cz+=a[1]}A/=2;cx/=pts.length;cz/=pts.length;
  if(Math.abs(A)<6)continue;if(A>0)pts.reverse();A=Math.abs(A);
  let lo=1e9,hi=-1e9;for(const p of pts){const h=H(p[0],p[1]);lo=Math.min(lo,h);hi=Math.max(hi,h)}
  const tt=TY[ty];let lev=lv||(tt&&tt[2])||(A<60?1:A<220?(R()<.25?2:1):A<700?1+((R()*2)|0):2+((R()*2)|0));const height=!lv&&window.HEIGHTS?.length===D.bld.length&&window.HEIGHTS[index];
  const top=hi+(height||lev*3.1+.3),base=lo-.6;
  if(height)lev=Math.max(1,Math.round(height/3.1));
  c.setHex(tt?tt[0]:pick(WALLC));rcol.setHex(tt?tt[1]:lev>2&&pts.length!==4?0xb9b2a6:pick(ROOFC));
  let cum=0;const vb=(top-base)/3.1;
  for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length],L=Math.hypot(b[0]-a[0],b[1]-a[1]),u0=cum/3.4,u1=(cum+L)/3.4;cum+=L;
   wp.push(a[0],base,a[1],b[0],base,b[1],b[0],top,b[1],a[0],base,a[1],b[0],top,b[1],a[0],top,a[1]);wu.push(u0,vb,u1,vb,u1,0,u0,vb,u1,0,u0,0);
   for(let k=0;k<6;k++)wc.push(c.r,c.g,c.b);ln([a[0],top,a[1]],[a[0],H(a[0],a[1]),a[1]])}
  const ov=pts.map(p=>{const dx=p[0]-cx,dz=p[1]-cz,l=Math.hypot(dx,dz)||1;return[p[0]+dx/l*.45,top-.12,p[1]+dz/l*.45]});
  if(pts.length===4){const L=(i,j)=>Math.hypot(ov[j][0]-ov[i][0],ov[j][2]-ov[i][2]),e0=L(0,1),e1=L(1,2),[sa,sb]=e0<e1?[[0,1],[2,3]]:[[1,2],[3,0]];
   const mid=(i,j)=>[(ov[i][0]+ov[j][0])/2,(ov[i][2]+ov[j][2])/2],m1=mid(...sa),m2=mid(...sb),W=Math.min(e0,e1),Lg=Math.max(e0,e1),t=clamp(W/2/Lg,0,.5),rh=top+Math.min(2.4,W*.3);
   const r1=[lerp(m1[0],m2[0],t),rh,lerp(m1[1],m2[1],t)],r2=[lerp(m2[0],m1[0],t),rh,lerp(m2[1],m1[1],t)],near=p=>Math.hypot(p[0]-r1[0],p[2]-r1[2])<Math.hypot(p[0]-r2[0],p[2]-r2[2])?r1:r2;
   for(let i=0;i<4;i++){const a=ov[i],b=ov[(i+1)%4],ra=near(a),rb=near(b);if(ra===rb)tri(a,b,ra);else{tri(a,b,rb);tri(a,rb,ra)}ln(a,b);ln(a,ra)}ln(r1,r2)}
  else{try{const ix=T.ShapeUtils.triangulateShape(pts.map(p=>new T.Vector2(p[0],p[1])),[]);const P3=pts.map(p=>[p[0],top+.02,p[1]]);for(const[a,b,d]of ix)tri(P3[a],P3[b],P3[d]);for(let i=0;i<pts.length;i++)ln(P3[i],P3[(i+1)%pts.length])}catch(e){}}
  let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const p of pts){x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);z0=Math.min(z0,p[1]);z1=Math.max(z1,p[1])}
  const bd={pts,x0,x1,z0,z1,top};BLD.push(bd);for(let i=Math.floor(x0/CELL);i<=Math.floor(x1/CELL);i++)for(let j=Math.floor(z0/CELL);j<=Math.floor(z1/CELL);j++){const k=gk(i,j);let a=BG.get(k);a||BG.set(k,a=[]);a.push(bd)}}
 const wt=doc.createElement('canvas');wt.width=wt.height=128;{const g=wt.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,128,128);g.fillStyle='#6b4a2e';g.fillRect(36,34,56,52);g.fillStyle='#34495e';g.fillRect(41,39,46,42);g.fillStyle='#5d7891';g.fillRect(41,39,46,8);g.fillStyle='#e8dccb';g.fillRect(0,0,128,5)}
 const wtx=new T.CanvasTexture(wt);wtx.wrapS=wtx.wrapT=T.RepeatWrapping;wtx.anisotropy=4;
 const wg=new T.BufferGeometry();wg.setAttribute('position',new T.Float32BufferAttribute(wp,3));wg.setAttribute('uv',new T.Float32BufferAttribute(wu,2));wg.setAttribute('color',new T.Float32BufferAttribute(wc,3));wg.computeVertexNormals();
 const wm=new T.Mesh(wg,toon(0xffffff,{map:wtx,vertexColors:true}));wm.castShadow=wm.receiveShadow=true;sc.add(wm);
 const rg=new T.BufferGeometry();rg.setAttribute('position',new T.Float32BufferAttribute(rp,3));rg.setAttribute('color',new T.Float32BufferAttribute(rc,3));rg.computeVertexNormals();
 const rm=new T.Mesh(rg,toon(0xffffff,{vertexColors:true,side:T.DoubleSide}));rm.castShadow=rm.receiveShadow=true;sc.add(rm);
 const lg=new T.BufferGeometry();lg.setAttribute('position',new T.Float32BufferAttribute(lp,3));sc.add(new T.LineSegments(lg,LINE))}
function inBuilding(x,z,m=0){let hit=null;gnear(BG,x,z,m+1,b=>{if(!hit&&x>b.x0-m&&x<b.x1+m&&z>b.z0-m&&z<b.z1+m&&inPoly(x,z,b.pts))hit=b});if(!hit&&m>0)for(const[dx,dz]of[[m,0],[-m,0],[0,m],[0,-m]])if(inBuilding(x+dx,z+dz))return true;return!!hit}
if(rd.isWebGLRenderer)BL.shopfronts(T,BLD,H,roadInfo,sc);
// ---------- géométries instanciées (arbres, étals) avec contour
function mergeGeos(list){const pos=[],nor=[];for(let g of list){g=g.index?g.toNonIndexed():g;g.computeVertexNormals();pos.push(...g.attributes.position.array);nor.push(...g.attributes.normal.array)}const o=new T.BufferGeometry();o.setAttribute('position',new T.Float32BufferAttribute(pos,3));o.setAttribute('normal',new T.Float32BufferAttribute(nor,3));return o}
const M4=(x,y,z,sx,sy,sz,ry=0,rx=0,rz=0)=>new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),new T.Vector3(sx,sy,sz));
function inst(geo,mat,list,{outline=1.06,colors,shadow=true,parent=sc}={}){if(!list.length)return;const a=new T.InstancedMesh(geo,mat,list.length);list.forEach((m,i)=>{a.setMatrixAt(i,m);colors&&a.setColorAt(i,new T.Color(colors[i]))});a.castShadow=shadow;a.receiveShadow=true;parent.add(a);
 if(outline){const o=new T.InstancedMesh(geo,INK,list.length),s=new T.Matrix4().makeScale(outline,outline,outline);list.forEach((m,i)=>o.setMatrixAt(i,m.clone().multiply(s)));parent.add(o)}}
{const trunk=[],crown=[],mt=[],mango=[],fruit=[],ban=[];
 const free=(x,z)=>x>X0+5&&x<X1-5&&z>Z0+5&&z<Z1-5&&roadInfo(x,z,8).d>1.5&&waterDist(x,z)>5&&!inBuilding(x,z,1.6);
 const plant=(x,z)=>{const y=H(x,z),t=R();if(t<.4){const h=8+R()*6,lean=(R()-.5)*.3,ry=R()*6;trunk.push(M4(x,y,z,1,h,1,ry,0,lean));crown.push(M4(x-Math.sin(lean)*h*Math.cos(ry),y+h,z+Math.sin(lean)*h*Math.sin(ry),1,1,1,R()*6))}
  else if(t<.75){const s=.8+R()*.5;mt.push(M4(x,y,z,s,s*4,s));mango.push(M4(x,y+5.4*s,z,4.6*s,3.9*s,4.6*s,R()*6));for(let k=0;k<5;k++){const a=R()*6.3,b=R()*.9;fruit.push(M4(x+Math.cos(a)*3.65*s*Math.cos(b-.4),y+5.4*s+Math.sin(b-.4)*3.8*s,z+Math.sin(a)*3.65*s*Math.cos(b-.4),.14,.19,.14))}}
  else ban.push(M4(x,y,z,.8+R()*.4,.8+R()*.4,.8+R()*.4,R()*6))};
 for(const[k,f]of D.areas){if(k!=='green')continue;const p=[];for(let i=0;i<f.length;i+=2)p.push([f[i],f[i+1]]);let a=1e9,b=-1e9,c=1e9,d=-1e9;for(const q of p){a=Math.min(a,q[0]);b=Math.max(b,q[0]);c=Math.min(c,q[1]);d=Math.max(d,q[1])}
  const n=Math.min(160,(b-a)*(d-c)/260);for(let i=0;i<n;i++){const x=lerp(a,b,R()),z=lerp(c,d,R());if(inPoly(x,z,p)&&free(x,z))plant(x,z)}}
 for(const pts of WATER)for(let i=0;i<pts.length;i+=5){const p=pts[i],s=R()<.5?1:-1,x=p[0]+s*(7+R()*4),z=p[1]+(R()-.5)*6;if(free(x,z))plant(x,z)}
 for(let i=0;i<(MOB?3500:5200);i++){const x=lerp(X0,X1,R()),z=lerp(Z0,Z1,R());if(free(x,z))plant(x,z)}
 const tg=new T.CylinderGeometry(.22,.38,1,6);tg.translate(0,.5,0);inst(tg,toon(0x8a6440),trunk,{outline:0});
 const lv=[];for(let k=0;k<8;k++){const l=new T.ConeGeometry(.9,6,4,1);l.scale(1,1,.25);l.translate(0,3,0);l.rotateZ(-1.95);l.rotateY(k/8*Math.PI*2);lv.push(l)}inst(mergeGeos(lv),toon(0x3f9b3a),crown,{outline:1.04});
 const mtg=new T.CylinderGeometry(.4,.6,1,6);mtg.translate(0,.5,0);inst(mtg,toon(0x6e4a2c),mt,{outline:0});
 const leaves=[];
 for(let i=0;i<7;i++){
  const a=i*Math.PI/3,part=new T.IcosahedronGeometry(1,0);
  part.scale(.67,.59+(i%3)*.07,.62);
  part.rotateY(a);
  part.translate(i===6?0:Math.cos(a)*.47,i===6 ? .54 :Math.sin(2*a)*.16,i===6?0:Math.sin(a)*.47);
  leaves.push(part);
 }
 inst(mergeGeos(leaves),new T.MeshLambertMaterial({color:0xffffff}),mango,{outline:0,colors:mango.map((_,i)=>[0x367934,0x539435,0x21693c,0x468d3b][i%4])});inst(new T.SphereGeometry(1,6,4),toon(0xffa21f),fruit,{outline:0,shadow:false});
 const bl=[];for(let k=0;k<6;k++){const l=new T.ConeGeometry(.9,4.5,4,1);l.scale(1,1,.2);l.translate(0,2.25,0);l.rotateZ(-.7);l.rotateY(k/6*Math.PI*2);l.translate(0,2,0);bl.push(l)}const bt=new T.CylinderGeometry(.3,.4,2.4,6);bt.translate(0,1.2,0);bl.push(bt);
 inst(mergeGeos(bl),toon(0x5cb33f),ban,{outline:1.04})}
// ---------- lieux réels (POI OSM)
const KIND={marketplace:['🛒','Marché'],bus_station:['🚌','Gare routière'],fuel:['⛽','Station'],place_of_worship:['⛪','Église'],pharmacy:['✚','Pharmacie'],school:['🏫','École'],kindergarten:['🏫','École'],university:['🎓','Université'],hospital:['🏥','Hôpital'],clinic:['🏥','Clinique'],bank:['🏦','Banque'],police:['👮','Police'],restaurant:['🍽','Restaurant'],bakery:['🥖','Boulangerie'],bar:['🍺','Bar'],hotel:['🏨','Hôtel'],post_office:['📮','Poste'],government:['🏛','Ministère'],townhall:['🚧','Voirie municipale']};
const POIS=[];{const seen=new Set();for(const[k,name,x,z]of D.pois){if(!KIND[k]||x<X0+10||x>X1-10||z<Z0+10||z>Z1-10)continue;const key=k+name+Math.round(x/40)+Math.round(z/40);if(seen.has(key))continue;seen.add(key);
 const o=new T.Object3D();o.position.set(x,H(x,z)+9,z);sc.add(o);POIS.push({k,name:name.replace(/^March. de Mvog Mbi$/,'Marché Mvog-Mbi'),x,z,o,icon:KIND[k][0]})}}
const MARKET=POIS.find(p=>p.k==='marketplace'&&/Mvog/.test(p.name))||{x:37.5,z:102.6,name:'Marché Mvog-Mbi'};
const FUEL=POIS.filter(p=>p.k==='fuel');
// ---------- zones interdites : la chaussée devant la Poste centrale et les ministères
const ZONES=[],ZG=new Map();
for(const p of POIS){
 if(p.k!=='government'&&!(p.k==='post_office'&&/centrale/i.test(p.name)))continue;
 let s=null,d=70;
 gnear(RG,p.x,p.z,70,v=>{const q=Math.hypot(v[0]-p.x,v[1]-p.z);if(v[3].cls<=4&&q<d){d=q;s=v}});
 // Le point OSM est au centre du bâtiment : on dépose depuis la rue la plus proche.
 if(s)p.reach=Math.max(24,d+8);
 // Plusieurs ministères partagent souvent le même immeuble.
 if(!s||ZONES.some(z=>Math.hypot(z.x-s[0],z.z-s[1])<45))continue;
 const zone={name:p.name,x:s[0],z:s[1],road:s[3],k:s[4],runs:[]};
 for(const road of ROADS){
  if(road.cls>4)continue;let run=null;
  road.pts.forEach(([x,z],k)=>{
   if(Math.hypot(x-s[0],z-s[1])>28){run=null;return}
   if(!run)zone.runs.push(run={road,pts:[]});
   run.pts.push([x,z]);gadd(ZG,x,z,[x,z,road.w/2,zone]);
  });
 }
 ZONES.push(zone);
}
function inZone(x,z,margin=2){let hit=null;gnear(ZG,x,z,10+margin,v=>{if(!hit&&Math.hypot(v[0]-x,v[1]-z)<v[2]+margin)hit=v[3]});return hit}
// Bordures rouge et blanche, panneau d'arrêt interdit.
{const curbs=[],colors=[],posts=[];
 for(const zone of ZONES)for(const {road,pts} of zone.runs)for(let i=0;i+1<pts.length;i++){
  const [ax,az]=pts[i],[bx,bz]=pts[i+1],l=Math.hypot(bx-ax,bz-az)||1,tx=(bx-ax)/l,tz=(bz-az)/l;
  for(const side of [-1,1])for(const half of [.25,.75]){
   const x=lerp(ax,bx,half)-tz*side*(road.w/2+.15),z=lerp(az,bz,half)+tx*side*(road.w/2+.15);
   if(roadInfo(x,z).d<-.5||inBuilding(x,z))continue;
   curbs.push(M4(x,H(x,z)+.2,z,.34,.3,l/2,Math.atan2(tx,tz)));colors.push(half<.5?0xd8261c:0xffffff);
  }
 }
 inst(new T.BoxGeometry(1,1,1),toon(0xffffff),curbs,{outline:0,colors,shadow:false});
 const c=doc.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
 g.fillStyle='#fff';g.beginPath();g.arc(64,64,63,0,7);g.fill();g.fillStyle='#1d55a5';g.strokeStyle='#d8261c';g.lineWidth=13;g.beginPath();g.arc(64,64,52,0,7);g.fill();g.stroke();
 g.beginPath();g.moveTo(27,27);g.lineTo(101,101);g.moveTo(101,27);g.lineTo(27,101);g.stroke();
 const face=new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,alphaTest:.5,side:T.DoubleSide});
 for(const zone of ZONES){
  // Un poste d'agent sur le trottoir, du côté qui est libre.
  for(const [shift,side] of [0,3,-3,6,-6,9,-9].flatMap(n=>[[n,1],[n,-1]])){
   const [x,z,tx,tz]=sidePos(zone.road,zone.k+shift,side,zone.road.w/2+1.5);
   if(inBuilding(x,z,.6)||roadInfo(x,z).d<.4)continue;
   zone.post={x,z,h:Math.atan2(tz*side,-tx*side)};
   const u=x+tx*2.2,v=z+tz*2.2,y=H(u,v);posts.push(M4(u,y+1.4,v,.06,2.8,.06));
   const disc=new T.Mesh(new T.CircleGeometry(.55,24),face);disc.position.set(u-tx*.08,y+2.7,v-tz*.08);disc.rotation.y=Math.atan2(tx,tz);sc.add(disc);break;
  }
 }
 inst(new T.BoxGeometry(1,1,1),toon(0x6d6f73),posts,{outline:0});
}
function buildMvogVisuals(T, sc, H, stations, roads, free, mobile) {
  let seed = 7411;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const root = new T.Group();
  root.name = 'mvogVisuals';
  sc.add(root);
  const PAL = [
    { a: '#d8392b', b: '#fff3dc', c: '#f4b62c', d: '#7d1a17' },
    { a: '#12805c', b: '#fdf4d8', c: '#f7c531', d: '#0a4534' },
    { a: '#1d5fa8', b: '#f6f7f2', c: '#ff8a2a', d: '#12325c' },
    { a: '#ef7d1a', b: '#fff6e2', c: '#16808a', d: '#7a3409' },
    { a: '#7a2f7d', b: '#fdeef0', c: '#f2c230', d: '#3f1543' },
    { a: '#0f8f9c', b: '#fff7e0', c: '#e8463a', d: '#0a4b55' }
  ];
  // ---------- instanced batches ----------
  const geos = {
    box: new T.BoxGeometry(1, 1, 1),
    cyl: new T.CylinderGeometry(0.5, 0.5, 1, mobile ? 7 : 12),
    pole: new T.CylinderGeometry(0.3, 0.5, 1, mobile ? 6 : 9),
    tor: new T.TorusGeometry(0.5, 0.15, mobile ? 5 : 8, mobile ? 10 : 18),
    glow: new T.BoxGeometry(1, 1, 1)
  };
  const matte = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.04 });
  const glowMat = new T.MeshBasicMaterial({ color: 0xffffff });
  const batch = { box: [], cyl: [], pole: [], tor: [], glow: [] };
  const P = new T.Vector3(), Q = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler();
  const add = (kind, M, x, y, z, sx, sy, sz, color, rx = 0, ry = 0, rz = 0) => {
    const m = new T.Matrix4().compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz));
    batch[kind].push({ m: m.premultiply(M), color });
  };
  const wires = [], halos = [], signMats = [], placed = [];
  const at = (M, x, y, z) => new T.Vector3(x, y, z).applyMatrix4(M);
  const wire = (a, b, sag) => {
    const n = mobile ? 6 : 10;
    let px = a.x, py = a.y, pz = a.z;
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
      const y = a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t);
      wires.push(px, py, pz, x, y, z);
      px = x; py = y; pz = z;
    }
  };
  // ---------- painted canvases ----------
  const canvasTex = (w, h, k, draw) => {
    const c = document.createElement('canvas');
    c.width = w * k; c.height = h * k;
    const g = c.getContext('2d');
    g.scale(k, k);
    draw(g);
    const t = new T.CanvasTexture(c);
    t.encoding = T.LinearEncoding;
    t.anisotropy = mobile ? 2 : 6;
    return t;
  };
  // Letter-by-letter brush lettering, shrunk to fit its panel.
  const paint = (g, text, cx, cy, size, maxW, fill, shade, wob = 1) => {
    const font = s => { g.font = '900 ' + s + 'px "Arial Black", Impact, Arial, sans-serif'; };
    font(size);
    const full = g.measureText(text).width;
    if (full > maxW) { size = Math.max(10, size * maxW / full); font(size); }
    const ws = [...text].map(ch => g.measureText(ch).width);
    let x = cx - ws.reduce((s, v) => s + v, 0) / 2;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    [...text].forEach((ch, i) => {
      g.save();
      g.translate(x + ws[i] / 2, cy + (rnd() - 0.5) * size * 0.07 * wob);
      g.rotate((rnd() - 0.5) * 0.07 * wob);
      if (shade) { g.fillStyle = shade; g.fillText(ch, size * 0.06, size * 0.07); }
      g.fillStyle = fill; g.fillText(ch, 0, 0);
      g.restore();
      x += ws[i];
    });
  };
  const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const drop = (g, x, y, r, c) => {
    g.fillStyle = c; g.beginPath(); g.moveTo(x, y - r * 1.7);
    g.bezierCurveTo(x + r * 0.4, y - r * 0.8, x + r, y - r * 0.2, x + r, y + r * 0.3);
    g.arc(x, y + r * 0.3, r, 0, Math.PI);
    g.bezierCurveTo(x - r, y - r * 0.2, x - r * 0.4, y - r * 0.8, x, y - r * 1.7);
    g.fill();
  };
  const atlas = (name, p) => canvasTex(1024, 1024, mobile ? 0.5 : 1, g => {
    rect(g, p.b, 0, 0, 1024, 1024);
    // totem: 0,0 512x1024
    rect(g, p.a, 0, 0, 512, 430);
    g.fillStyle = p.c; g.beginPath(); g.arc(256, 135, 98, 0, 7); g.fill();
    drop(g, 256, 145, 48, p.d); drop(g, 244, 154, 17, p.b);
    paint(g, name, 256, 290, 84, 460, p.b, p.d);
    rect(g, p.c, 0, 350, 512, 88);
    paint(g, 'ESSENCE', 256, 396, 76, 450, p.d, null);
    [['10 %', '150'], ['20 %', '300'], ['40 %', '600']].forEach((r, i) => {
      const y = 515 + i * 138;
      rect(g, p.d, 24, y - 56, 464, 116);
      paint(g, r[0], 138, y, 42, 200, p.b, null);
      rect(g, '#16120f', 256, y - 44, 216, 92);
      paint(g, r[1], 364, y + 4, 78, 200, '#ffd65a', null, 0);
    });
    paint(g, 'FCFA', 256, 896, 38, 440, p.d, null);
    for (let i = 0; i < 12; i++) rect(g, i % 2 ? p.b : p.a, i * 43, 944, 43, 80);
    // canopy banner: 512,0 512x128
    rect(g, p.d, 512, 0, 512, 128); rect(g, p.a, 520, 8, 496, 112);
    drop(g, 562, 70, 22, p.c); drop(g, 974, 70, 22, p.c);
    paint(g, name, 768, 66, 74, 350, p.b, p.d);
    // mural: 512,128 512x256
    rect(g, p.c, 512, 128, 512, 256); rect(g, p.a, 512, 322, 512, 62);
    g.strokeStyle = p.d; g.lineWidth = 13;
    [610, 752].forEach(x => { g.beginPath(); g.arc(x, 304, 36, 0, 7); g.stroke(); });
    g.lineJoin = g.lineCap = 'round'; g.beginPath();
    g.moveTo(610, 304); g.lineTo(650, 250); g.lineTo(716, 250); g.lineTo(752, 304);
    g.moveTo(716, 250); g.lineTo(700, 206); g.lineTo(680, 202); g.moveTo(628, 238); g.lineTo(668, 238); g.stroke();
    paint(g, 'BON', 886, 190, 60, 200, p.d, p.b); paint(g, 'VOYAGE', 886, 256, 56, 220, p.a, p.b);
    paint(g, 'MOTO • TAXI • CLANDO', 768, 355, 32, 480, p.b, null);
    // service strip: 512,384 512x128
    rect(g, p.b, 512, 384, 512, 128); rect(g, p.a, 512, 384, 512, 12); rect(g, p.a, 512, 500, 512, 12);
    paint(g, 'BOUTIQUE', 768, 428, 50, 460, p.a, p.c);
    paint(g, 'VIDANGE • GONFLAGE • LAVAGE', 768, 476, 26, 480, p.d, null);
    // warning: 512,512 512x128
    rect(g, '#fff4e0', 512, 512, 512, 128); rect(g, '#c9211e', 520, 520, 496, 112);
    paint(g, 'DÉFENSE DE FUMER', 768, 578, 48, 460, '#fff4e0', null);
    // pump face: 512,640 256x384
    rect(g, p.b, 512, 640, 256, 384); rect(g, '#1c2420', 534, 662, 212, 130);
    paint(g, '300 F', 640, 700, 42, 190, '#b9f29a', null, 0);
    paint(g, '20 %', 640, 756, 36, 190, '#b9f29a', null, 0);
    rect(g, p.a, 512, 816, 256, 78); paint(g, 'SUPER', 640, 856, 52, 220, p.b, p.d);
    drop(g, 640, 960, 28, p.c);
  });
  // ---------- station placement ----------
  const nearbySites = st => {
    const out = [];
    for (const r of roads) {
      if (!r.pts || r.w < 3.5) continue;
      for (let i = 1; i < r.pts.length; i++) {
        const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], L = Math.hypot(bx - ax, bz - az);
        if (L < 1) continue;
        const tx = (bx - ax) / L, tz = (bz - az) / L;
        const u = (st.x - ax) * tx + (st.z - az) * tz, c = Math.max(0, Math.min(L, u));
        if (Math.hypot(ax + tx * c - st.x, az + tz * c - st.z) > 60) continue;
        {
          const d = c;
          if (d < 0 || d > L) continue;
          for (const side of [-1, 1]) for (const s of [1, 0.78, 0.59]) {
            const nx = -tz * side, nz = tx * side, off = r.w / 2 + 1.2 + 5.5 * s;
            const x = ax + tx * d - nx * off, z = az + tz * d - nz * off;
            const score = Math.hypot(x - st.x, z - st.z) + (r.paved ? 0 : 14) + ((1-s)*27);
            if (Math.hypot(x-st.x,z-st.z)<28) out.push({ x, z, s, score, a: Math.atan2(nx, nz) });
          }
        }
      }
    }
    return out.sort((p, q) => p.score - q.score);
  };
  const siteOk = c => {
    if (placed.some(p => Math.hypot(p.x - c.x, p.z - c.z) < 22)) return false;
    const ca = Math.cos(c.a), sa = Math.sin(c.a);
    let lo = Infinity, hi = -Infinity;
    for (const lx of [-6, -3, 0, 3, 6]) for (const lz of [3.8, 1.3, -1.3, -3.8]) {
      const x = c.x + (lx * ca + lz * sa) * c.s, z = c.z + (-lx * sa + lz * ca) * c.s;
      if (!free(x, z, 1.7 * c.s)) return false;
      const h = H(x, z);
      lo = Math.min(lo, h); hi = Math.max(hi, h);
      if (!(hi - lo < 2.6 * c.s)) return false;
    }
    c.y = hi;
    return true;
  };
  const padPos = [], padUv = [], padIdx = [];
  const buildStation = (st, c, p) => {
    const { s } = c;
    const M = new T.Matrix4().compose(new T.Vector3(c.x, c.y, c.z),
      new T.Quaternion().setFromEuler(new T.Euler(0, c.a, 0)), new T.Vector3(s, s, s));
    const gy = (x, z) => { const v = at(M, x, 0, z); return (H(v.x, v.z) - c.y) / s; };
    // forecourt draped on the terrain, so riders never float or clip
    const nx = mobile ? 9 : 14, nz = mobile ? 8 : 12, base = padPos.length / 3, depth = 11 + 1.05 / s;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const v = at(M, -7.5 + 15 * i / nx, 0, -5.5 + depth * j / nz);
      padPos.push(v.x, H(v.x, v.z) + 0.06, v.z);
      padUv.push(i / nx, 1 - j / nz);
      if (i < nx && j < nz) {
        const a = base + j * (nx + 1) + i, b = a + 1, d = a + nx + 1;
        padIdx.push(a, d, b, b, d, d + 1);
      }
    }
    const pos = [], uv = [], idx = [];
    const quad = (x, y, z, rx, rz, w, h, u) => {
      const o = pos.length / 3;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([i, j]) => {
        const v = at(M, x + rx * i * w / 2, y + j * h / 2, z + rz * i * w / 2);
        pos.push(v.x, v.y, v.z);
        uv.push((u[0] + (i > 0 ? u[2] : 0)) / 1024, 1 - (u[1] + (j < 0 ? u[3] : 0)) / 1024);
      });
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    };
    // striped canopy, level above the highest corner
    const top = Math.max(gy(-5, -2), gy(5, -2), gy(-5, 4), gy(5, 4)) + 4.6, N = 13, sw = 10.4 / N;
    for (let i = 0; i < N; i++) {
      const x = -5.2 + sw * (i + 0.5), col = i % 2 ? p.b : p.a;
      add('box', M, x, top + 0.2, 1, sw, 0.26, 6, col);
      for (const e of [-1, 1]) add('box', M, x, top - 0.02 - (i % 2) * 0.07, 1 + e * 3.04, sw, 0.72 + (i % 2) * 0.14, 0.1, col);
    }
    for (let i = 0; i < 7; i++) for (const e of [-1, 1])
      add('box', M, e * 5.24, top - 0.02, -2 + 6 * (i + 0.5) / 7, 0.1, 0.72, 6 / 7, i % 2 ? p.b : p.a);
    add('box', M, 0, top + 0.36, 1, 9.6, 0.08, 5.2, p.d);
    add('box', M, 0, top + 0.5, 4.16, 4.7, 1.24, 0.12, p.d);
    quad(0, top + 0.5, 4.24, 1, 0, 4.5, 1.12, [512, 0, 512, 128]);
    for (const x of [-4.3, 4.3]) for (const z of [-1.3, 3.3]) {
      const g = gy(x, z);
      add('cyl', M, x, (top + g) / 2, z, 0.26, top - g + 0.3, 0.26, p.b);
      add('cyl', M, x, g + 0.45, z, 0.32, 1, 0.32, p.a);
      add('cyl', M, x, g + 1.02, z, 0.34, 0.14, 0.34, p.c);
    }
    for (const x of [-2.6, 2.6]) {
      add('glow', M, x, top + 0.02, 1, 2.2, 0.08, 0.5, '#fff0c4');
      halos.push(at(M, x, top - 0.15, 1));
      // pump island
      const g = Math.max(gy(x - 1, 1), gy(x + 1, 1));
      add('box', M, x, g, 1, 2.5, 0.4, 1, '#c9c2b2');
      add('box', M, x, g + 0.12, 1, 2.56, 0.1, 1.06, p.c);
      add('box', M, x, g + 1.05, 1, 0.84, 1.7, 0.5, p.a);
      add('box', M, x, g + 1.96, 1, 0.96, 0.16, 0.6, p.d);
      add('glow', M, x, g + 2.16, 1, 0.8, 0.24, 0.34, p.c);
      quad(x, g + 1.22, 1.26, 1, 0, 0.72, 1.08, [512, 640, 256, 384]);
      quad(x, g + 1.22, 0.74, -1, 0, 0.72, 1.08, [512, 640, 256, 384]);
      for (const e of [-1, 1]) {
        add('tor', M, x + e * 0.5, g + 0.95, 1, 0.5, 0.95, 0.4, '#20201f', 0, Math.PI / 2, 0);
        add('box', M, x + e * 0.5, g + 1.48, 1.06, 0.12, 0.3, 0.16, p.c, 0.35);
        add('cyl', M, x + e * 1.1, g + 0.55, 1, 0.14, 0.8, 0.14, e > 0 ? '#f2c230' : '#f4efe2');
      }
    }
    // shop on a plinth that absorbs the slope
    const ks = [gy(-3.2, -5.2), gy(3.2, -5.2), gy(-3.2, -2.8), gy(3.2, -2.8)];
    const f = Math.max(...ks) + 0.15, low = Math.min(...ks) - 0.3;
    add('box', M, 0, (f + low) / 2, -3.95, 6.5, f - low, 2.6, '#a59b8a');
    add('box', M, 0, f + 1.4, -4.05, 6, 2.8, 2.2, p.b);
    add('box', M, 0, f + 0.3, -4.05, 6.05, 0.6, 2.25, p.a);
    add('box', M, 0, f + 2.9, -3.95, 6.5, 0.2, 2.7, p.d);
    add('box', M, 0, f + 3.3, -2.8, 3.7, 0.94, 0.12, p.d);
    quad(0, f + 3.3, -2.72, 1, 0, 3.5, 0.87, [512, 384, 512, 128]);
    quad(-1.55, f + 1.5, -2.9, 1, 0, 2.6, 1.3, [512, 128, 512, 256]);
    add('box', M, 0.45, f + 1.05, -2.93, 0.9, 2.1, 0.1, p.d);
    add('cyl', M, 0.75, f + 1.05, -2.85, 0.07, 0.07, 0.07, p.c);
    add('box', M, 1.95, f + 1.65, -2.95, 1.6, 1.1, 0.08, p.d);
    add('glow', M, 1.95, f + 1.65, -2.9, 1.4, 0.9, 0.06, '#ffd791');
    add('box', M, 1.95, f + 1.65, -2.86, 0.06, 0.9, 0.05, p.d);
    quad(1.95, f + 0.78, -2.88, 1, 0, 1.8, 0.45, [512, 512, 512, 128]);
    // painted tyre stack and oil drums
    const ty = gy(-4.4, -3.6);
    for (let i = 0; i < 4; i++)
      add('tor', M, -4.4 + (rnd() - 0.5) * 0.1, ty + 0.14 + i * 0.22, -3.6, 0.72, 0.72, 0.75, [p.a, '#252423', p.c, '#f4efe2'][i], Math.PI / 2);
    [[4.1, -4.2, p.a], [4.8, -3.8, p.c]].forEach(([x, z, col]) => {
      const g = gy(x, z);
      add('cyl', M, x, g + 0.48, z, 0.6, 0.96, 0.6, col);
      add('cyl', M, x, g + 0.62, z, 0.63, 0.07, 0.63, p.b);
    });
    // price totem, faces along the road in both directions
    const tx = 6.5, tz = 3.9, tg = gy(tx, tz);
    add('box', M, tx, tg + 0.1, tz, 0.9, 0.6, 2.3, '#b8b0a0');
    for (const e of [-0.75, 0.75]) add('box', M, tx, tg + 1.35, tz + e, 0.2, 2.3, 0.2, p.d);
    add('box', M, tx, tg + 4.35, tz, 0.3, 4.2, 2.2, p.d);
    add('box', M, tx, tg + 6.56, tz, 0.5, 0.22, 2.4, p.c);
    quad(tx + 0.17, tg + 4.35, tz, 0, -1, 2, 4, [0, 0, 512, 1024]);
    quad(tx - 0.17, tg + 4.35, tz, 0, 1, 2, 4, [0, 0, 512, 1024]);
    halos.push(at(M, tx, tg + 4.6, tz));
    // coloured bulbs strung from the totem to the canopy
    const A = [tx, tg + 6.6, tz], B = [5.1, top + 0.4, -1.8];
    wire(at(M, ...A), at(M, ...B), 0.5 * s);
    for (let i = 1; i < 8; i++) {
      const t = i / 8, q = A.map((v, k) => v + (B[k] - v) * t);
      add('glow', M, q[0], q[1] - 2 * t * (1 - t) - 0.08, q[2], 0.13, 0.17, 0.13, [p.c, '#ff7a5c', '#8fe3b0'][i % 3]);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    const map = atlas(String(st.name || 'STATION').toUpperCase(), p);
    const mat = new T.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.6 });
    signMats.push({ mat, phase: rnd() * 50 });
    root.add(new T.Mesh(geo, mat));
  };
  stations.forEach((st, i) => {
    const c = nearbySites(st).find(siteOk);
    if (c) {
      placed.push(c); buildStation(st,c,PAL[i % PAL.length]);
      st.site=c;
      st.x=c.x+Math.sin(c.a)*c.s*3.7;
      st.z=c.z+Math.cos(c.a)*c.s*3.7;
      st.o.position.set(st.x,H(st.x,st.z)+6,st.z);
    }
  });
  // ---------- concrete poles and overhead lines ----------
  const poles = [], gap = mobile ? 38 : 31, maxPoles = mobile ? 110 : 260;
  const placePole = (x0, z0, nx, nz, w) => {
    for (const off of [0.9, 1.5, 2.3]) {
      const x = x0 - nx * (w / 2 + off), z = z0 - nz * (w / 2 + off);
      if (!free(x, z, 0.35) || placed.some(p => Math.hypot(p.x - x, p.z - z) < 11)) continue;
      if (poles.some(p => Math.hypot(p.x - x, p.z - z) < 15)) return null;
      const M = new T.Matrix4().compose(new T.Vector3(x, H(x, z), z),
        new T.Quaternion().setFromEuler(new T.Euler((rnd() - 0.5) * 0.03, Math.atan2(nx, nz), (rnd() - 0.5) * 0.04)), new T.Vector3(1, 1, 1));
      const k = poles.length;
      add('pole', M, 0, 4.1, 0, 0.42, 9, 0.42, ['#b9b3a6', '#aaa598', '#c4bcab'][k % 3]);
      add('cyl', M, 0, 1.1, 0, 0.42, 0.5, 0.42, ['#e9e2cf', '#d9a52b', '#b8453a'][k % 3]);
      add('box', M, 0, 8.1, 0, 0.14, 0.14, 2.1, '#8d8678');
      for (const e of [-0.9, 0, 0.9]) add('cyl', M, 0, 8.3, e, 0.12, 0.28, 0.12, '#6b4a35');
      if (k % 2 === 0) {
        add('box', M, 0, 7.15, 0.85, 0.07, 0.07, 1.7, '#77736a', -0.12);
        add('box', M, 0, 7.28, 1.8, 0.26, 0.12, 0.62, '#5f5d57');
        add('glow', M, 0, 7.2, 1.8, 0.2, 0.06, 0.5, '#ffd08a');
        halos.push(at(M, 0, 7.1, 1.8));
      }
      if (k % 9 === 4) {
        add('cyl', M, 0, 6.2, -0.5, 0.7, 1.05, 0.7, '#7f8b86');
        add('cyl', M, 0, 6.78, -0.5, 0.76, 0.1, 0.76, '#59635f');
      }
      const pole = { x, z, ends: [[8.45, -0.9], [8.45, 0], [8.45, 0.9], [6.2, 0.16], [5.95, 0.16]].map(([y, e]) => at(M, 0, y, e)) };
      poles.push(pole);
      return pole;
    }
    return null;
  };
  const isMain = r => r.pts && r.paved && (r.w >= 6 || /trunk|primary|secondary|tertiary|main/i.test(String(r.cls)));
  roads.filter(isMain).sort((a, b) => b.w - a.w).forEach((r, ri) => {
    const side = ri % 2 ? 1 : -1;
    let prev = null, run = 0, next = 5;
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], L = Math.hypot(bx - ax, bz - az);
      if (L < 0.01) continue;
      const tx = (bx - ax) / L, tz = (bz - az) / L;
      while (next <= run + L && poles.length < maxPoles) {
        const d = next - run, p = placePole(ax + tx * d, az + tz * d, -tz * side, tx * side, r.w);
        next += p ? gap : 4;
        if (!p) continue;
        if (prev && Math.hypot(p.x - prev.x, p.z - prev.z) < gap * 1.6) {
          const a = prev.ends[4], b = p.ends[4];
          if ((a.y + b.y) / 2 - 0.9 > H((a.x + b.x) / 2, (a.z + b.z) / 2) + 4)
            p.ends.forEach((e, k) => wire(prev.ends[k], e, k < 3 ? 0.55 : 0.75 + (k - 3) * 0.15));
        }
        prev = p;
      }
      run += L;
    }
  });
  // ---------- upload batches ----------
  const tint = new T.Color();
  Object.keys(batch).forEach(kind => {
    const list = batch[kind];
    if (!list.length) return;
    const mesh = new T.InstancedMesh(geos[kind], kind === 'glow' ? glowMat : matte, list.length);
    list.forEach((o, i) => { mesh.setMatrixAt(i, o.m); mesh.setColorAt(i, tint.set(o.color)); });
    mesh.frustumCulled = false;
    mesh.castShadow = !mobile && kind !== 'glow';
    mesh.receiveShadow = kind !== 'glow';
    root.add(mesh);
  });
  const soft = canvasTex(128, 128, 1, g => {
    const r = g.createRadialGradient(64, 64, 2, 64, 64, 63);
    r.addColorStop(0, 'rgba(255,236,190,1)'); r.addColorStop(0.3, 'rgba(255,206,130,.45)'); r.addColorStop(1, 'rgba(255,180,90,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  });
  const lightOpts = { map: soft, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending };
  const poolMat = new T.MeshBasicMaterial({ ...lightOpts, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const haloMat = new T.PointsMaterial({ ...lightOpts, size: 4.5, sizeAttenuation: true });
  let pool = null, halo = null;
  if (padIdx.length) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(padPos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(padUv, 2));
    geo.setIndex(padIdx); geo.computeVertexNormals();
    const map = canvasTex(512, 416, mobile ? 0.5 : 1, g => {
      rect(g, '#a39b8c', 0, 0, 512, 416);
      for (let i = 0; i < 900; i++) rect(g, rnd() > 0.5 ? 'rgba(255,245,220,.13)' : 'rgba(60,45,35,.13)', rnd() * 512, rnd() * 416, 1 + rnd() * 5, 1 + rnd() * 4);
      for (let i = 0; i < 18; i++) {
        g.fillStyle = 'rgba(38,30,28,' + (0.08 + rnd() * 0.15) + ')'; g.beginPath();
        g.ellipse(70 + rnd() * 370, 170 + rnd() * 170, 5 + rnd() * 22, 4 + rnd() * 12, rnd() * 3, 0, 7); g.fill();
      }
      g.strokeStyle = 'rgba(70,60,50,.4)'; g.lineWidth = 2;
      for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(i * 102, 0); g.lineTo(i * 102 + 3, 416); g.stroke(); }
      g.strokeStyle = 'rgba(244,190,52,.85)'; g.lineWidth = 7; g.strokeRect(10, 10, 492, 396);
      g.fillStyle = 'rgba(250,244,226,.8)';
      [110, 402].forEach(x => { g.beginPath(); g.moveTo(x, 316); g.lineTo(x + 20, 346); g.lineTo(x + 7, 346); g.lineTo(x + 7, 388); g.lineTo(x - 7, 388); g.lineTo(x - 7, 346); g.lineTo(x - 20, 346); g.fill(); });
      rect(g, 'rgba(165,94,52,.28)', 0, 392, 512, 24);
    });
    const pad = new T.Mesh(geo, new T.MeshStandardMaterial({ map, roughness: 0.94, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    pad.receiveShadow = true;
    pool = new T.Mesh(geo, poolMat);
    pool.position.y = 0.03; pool.visible = false;
    root.add(pad, pool);
  }
  if (halos.length) {
    halo = new T.Points(new T.BufferGeometry().setFromPoints(halos), haloMat);
    halo.visible = false;
    root.add(halo);
  }
  if (wires.length) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(wires, 3));
    root.add(new T.LineSegments(geo, new T.LineBasicMaterial({ color: 0x24211f })));
  }
  root.traverse(o => { o.updateMatrix(); o.matrixAutoUpdate = false; });
  // ---------- day / night ----------
  let time = 0;
  return {
    placed,poles,update(dt, night) {
      time += Math.min(Number(dt) || 0, 0.1);
      const n = Math.max(0, Math.min(1, Number(night) || 0));
      glowMat.color.setScalar(0.62 + 0.38 * n);
      poolMat.opacity = 0.5 * n;
      haloMat.opacity = 0.75 * n;
      if (pool) pool.visible = n > 0.02;
      if (halo) halo.visible = n > 0.02;
      for (const s of signMats) {
        const buzz = 1;
        s.mat.emissiveIntensity = 0.12 + 0.85 * n * buzz;
      }
    }
  };
}

const streetArt=buildMvogVisuals(T,sc,H,FUEL,ROADS,(x,z,r)=>
 x>X0+3&&z>Z0+3&&x<X1-3&&z<Z1-3&&waterDist(x,z)>4&&roadInfo(x,z).d>r*.72&&!inBuilding(x,z,r),MOB);
for(const site of streetArt.placed){
 // Enregistrer la boutique et les deux îlots dans la même grille que les immeubles.
 for(const [x,z,w,d] of [[0,-4,6.5,2.6],[-2.6,1,2.5,1],[2.6,1,2.5,1]]){
  const pts=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([i,j])=>{
   const u=(x+i*w/2)*site.s,v=(z+j*d/2)*site.s;
   return [site.x+u*Math.cos(site.a)+v*Math.sin(site.a),site.z-u*Math.sin(site.a)+v*Math.cos(site.a)];
  });
  const xs=pts.map(p=>p[0]),zs=pts.map(p=>p[1]);
  const b={pts,x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)};
  for(let i=Math.floor(b.x0/CELL);i<=Math.floor(b.x1/CELL);i++)for(let j=Math.floor(b.z0/CELL);j<=Math.floor(b.z1/CELL);j++)gadd(BG,i*CELL,j*CELL,b);
 }
}
// Vendeurs du marché : une place sur deux étals ; ils sont créés en 3D plus bas, une fois person() prêt.
const vendorSpots=[];
const marketMesh=name=>BL.fleet.marche.getObjectByName(name).geometry;
{
 const tab=[],covers=[[],[],[],[]],names=['Safran','Lagune','Bissap','Indigo'];
 for(let t=0;t<900&&tab.length<60;t++){
  const a=R()*6.283,d=4+R()*46,x=MARKET.x+Math.cos(a)*d,z=MARKET.z+Math.sin(a)*d;
  const near=roadInfo(x,z,12);
  if(inBuilding(x,z,1.4)||near.d<1.55||tab.some(m=>Math.hypot(m.elements[12]-x,m.elements[14]-z)<3.65))continue;
  const r=near.s?Math.atan2(near.s[0]-x,near.s[1]-z):a;
  const vx=x-1.22*Math.sin(r),vz=z-1.22*Math.cos(r);
  if(tab.length%2===0&&!inBuilding(vx,vz,.5))vendorSpots.push({x:vx,z:vz,sx:x,sz:z,k:tab.length/2});
  const m=M4(x,H(x,z)+.1,z,1,1,1,r);
  covers[tab.length%4].push(m);tab.push(m);
  // Le plateau est solide, y compris pour les passants qui longent le marché.
  const pts=[[-1.12,-.65],[-1.12,.65],[1.12,.65],[1.12,-.65]].map(([i,j])=>
   [x+i*Math.cos(r)+j*Math.sin(r),z-i*Math.sin(r)+j*Math.cos(r)]);
  const bounds={pts,x0:x-1.32,x1:x+1.32,z0:z-1.32,z1:z+1.32};
  for(let i=Math.floor(bounds.x0/CELL);i<=Math.floor(bounds.x1/CELL);i++)
   for(let j=Math.floor(bounds.z0/CELL);j<=Math.floor(bounds.z1/CELL);j++)gadd(BG,i*CELL,j*CELL,bounds);
 }
 const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 inst(marketMesh('Etal'),mat,tab,{outline:0});
 covers.forEach((list,i)=>inst(marketMesh(names[i]),mat,list,{outline:0}));
 const bx=new T.BoxGeometry(1,1,1);bx.translate(0,.5,0);
 const sign=[],band=[],bc=[];for(const f of FUEL){if(f.site)continue;const y=H(f.x,f.z);sign.push(M4(f.x,y,f.z,.5,7,.5));band.push(M4(f.x,y+6,f.z,3.2,2.2,.6));bc.push(/MRS/.test(f.name)?0x1f6fbf:/Neptune/.test(f.name)?0x1e8a5a:0xd92b2b)}inst(bx,toon(0xeeeeee),sign,{outline:1.05});inst(bx,toon(0xffffff),band,{colors:bc,outline:1.05})}
// ---------- la rue : poubelles qui débordent, odeurs, zones à risque
// Tirage à part : ajouter un tas ne déplace ni les arbres ni les clients.
let grit=20261219;const G=()=>(grit=(grit*16807)%2147483647)/2147483647;
const HEAPS=[],RISKS=[],SMELLS=[],BLOCKS=[];
{
 const near=(list,x,z,d)=>list.some(o=>Math.hypot(o.x-x,o.z-z)<d),roads=ROADS.filter(r=>r.cls<=5&&r.pts.length>3);
 const spot=(minD,maxD,test)=>{for(let t=0;t<400;t++){
  const road=roads[G()*roads.length|0],k=1+G()*(road.pts.length-2)|0,[x,z]=road.pts[k],d=Math.hypot(x-MARKET.x,z-MARKET.z);
  if(d<minD||d>maxD||x<X0+40||x>X1-40||z<Z0+40||z>Z1-40||inZone(x,z,20)||!test(x,z,road,k))continue;
  return {x,z,road,k};
 }return null};
 // Zones à risque, hors du départ. Les sorties d'école sont devant les vraies écoles ; les autres n'accusent aucun lieu réel.
 const risk=(kind,s,r)=>s&&RISKS.push({kind,...s,r,id:kind+RISKS.length});
 for(const p of POIS.filter(p=>p.k==='school').sort((a,b)=>Math.hypot(a.x-MARKET.x,a.z-MARKET.z)-Math.hypot(b.x-MARKET.x,b.z-MARKET.z))){
  if(RISKS.length===3)break;
  const s=roadInfo(p.x,p.z,45).s;if(!s||s[3].cls>5||Math.hypot(s[0]-MARKET.x,s[1]-MARKET.z)<90||near(RISKS,s[0],s[1],220))continue;
  risk('school',{x:s[0],z:s[1],road:s[3],k:s[4]},26);
 }
 for(const [kind,n,r] of [['holes',4,22],['dark',3,24]])for(let i=0;i<n;i++)
  risk(kind,spot(110,i<2?420:800,(x,z,road)=>!near(RISKS,x,z,130)&&(kind==='dark'?!near(FUEL,x,z,90):road.cls>=2)),r);
 // Trous à éviter : ils laissent toujours un passage d'un côté.
 const holes=[],rims=[];
 for(const z of RISKS.filter(z=>z.kind==='holes')){
  z.holes=[];
  z.road.pts.forEach((p,k)=>{
   if(Math.hypot(p[0]-z.x,p[1]-z.z)>z.r||k%3||z.holes.length>7)return;
   const [x,v]=sidePos(z.road,k,z.holes.length%2?1:-1,z.road.w*(.12+G()*.14)),r=.5+G()*.35;
   z.holes.push({x,z:v,r});const y=H(x,v),turn=G()*6;
   rims.push(M4(x,y+.16,v,r*1.35,.1,r*1.15,turn));holes.push(M4(x,y+.2,v,r,.1,r*.85,turn));
  });
 }
 const disc=new T.CylinderGeometry(1,1,1,9);
 inst(disc,toon(0x8f5a34),rims,{outline:0,shadow:false});inst(disc,toon(0x2c2320),holes,{outline:0,shadow:false});
 // Panneau triangulaire au bord de la route.
 const posts=[],plate=new T.PlaneGeometry(1.25,1.15);
 for(const zone of RISKS)for(const side of [1,-1]){
  const [x,z,tx,tz]=sidePos(zone.road,zone.k,side,zone.road.w/2+1.3);
  if(inBuilding(x,z,.4)||roadInfo(x,z).d<.3)continue;
  const y=H(x,z),c=doc.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
  g.beginPath();g.moveTo(64,6);g.lineTo(122,116);g.lineTo(6,116);g.closePath();g.lineJoin='round';g.fillStyle='#fff8e0';g.strokeStyle='#d8261c';g.lineWidth=12;g.fill();g.stroke();
  g.font='46px system-ui';g.textAlign='center';g.fillStyle='#14301f';g.fillText(RISK[zone.kind].icon,64,104);
  const sign=new T.Mesh(plate,new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,alphaTest:.4,side:T.DoubleSide}));
  sign.position.set(x-tx*.06,y+2.5,z-tz*.06);sign.rotation.y=Math.atan2(tx,tz);sc.add(sign);posts.push(M4(x,y+1.2,z,.06,2.4,.06));break;
 }
 const box=new T.BoxGeometry(1,1,1);
 inst(box,toon(0x6d6f73),posts,{outline:0});
 // Bacs sur le bas-côté ; le tas mord d'un mètre sur la chaussée. On peut rouler dessus, mais ça secoue.
 const bins=[],lids=[],bags=[],tints=[],dirt=[];
 let bagSeed=3717;const extraBag=()=>(bagSeed=bagSeed*16807%2147483647)/2147483647;
 for(let n=0;n<44;n++){
  const s=spot(n<14?18:120,n<14?190:900,(x,z,road,k)=>{
   if(near(HEAPS,x,z,n<14?38:75)||near(FUEL,x,z,26)||near(RISKS,x,z,30))return false;
   return [1,-1].some(side=>{const [a,b]=sidePos(road,k,side,road.w/2+2.2);return !inBuilding(a,b,1.3)&&roadInfo(a,b).d>1.2&&waterDist(a,b)>5});
  });
  if(!s)continue;
  const side=[1,-1].find(side=>{const [a,b]=sidePos(s.road,s.k,side,s.road.w/2+2.2);return !inBuilding(a,b,1.3)&&roadInfo(a,b).d>1.2&&waterDist(a,b)>5});
  const [x,z,tx,tz]=sidePos(s.road,s.k,side,s.road.w/2+2.2),[hx,hz]=sidePos(s.road,s.k,side,s.road.w/2+.2),a=Math.atan2(tx,tz),y=H(x,z);
  bins.push(M4(x,y+.72,z,.85,1.15,1.25,a));lids.push(M4(x,y+1.4,z,.95,.12,1.35,a,0,.32*side));
  dirt.push(M4(hx,H(hx,hz)+.15,hz,1.7,.1,1.35,a));
  for(let i=0;i<26;i++){
   // Conserver les tirages des 13 premiers sacs pour ne décaler aucun bac.
   const rand=i<13?G:extraBag;
   const u=rand()*6.283,d=Math.sqrt(rand())*1.35,bx=hx+Math.cos(u)*d,bz=hz+Math.sin(u)*d,r=.085+rand()*.092;
   bags.push(M4(bx,H(bx,bz)+.13+r*.7,bz,r*1.16,r,r*1.08,rand()*6,rand(),rand()));
   tints.push([0x111319,0x1c1e25,0x20222a,0x12202c,0x302923,0x13251f][rand()*6|0]);
  }
  HEAPS.push({x:hx,z:hz,r:1.6});SMELLS.push({x:hx,z:hz,r:13,bad:true,text:'Ordures',tint:0x93a83a});
  // Le bac est solide, comme les étals.
  const pts=[[-.45,-.65],[-.45,.65],[.45,.65],[.45,-.65]].map(([i,j])=>[x+i*Math.cos(a)+j*Math.sin(a),z-i*Math.sin(a)+j*Math.cos(a)]),b={bin:true,pts,x0:x-.8,x1:x+.8,z0:z-.8,z1:z+.8};
  for(let i=Math.floor(b.x0/CELL);i<=Math.floor(b.x1/CELL);i++)for(let j=Math.floor(b.z0/CELL);j<=Math.floor(b.z1/CELL);j++)gadd(BG,i*CELL,j*CELL,b);
 }
 inst(disc,toon(0x6b5238),dirt,{outline:0,shadow:false});
 inst(box,toon(0x2f7d4a),bins,{outline:1.05});inst(box,toon(0x225c37),lids,{outline:0});
 inst(new T.IcosahedronGeometry(1,0),toon(0xffffff),bags,{outline:0,colors:tints,shadow:false});
 // Ce que sent le quartier, là où on le prépare vraiment.
 const FOOD=[['Plantain braisé',0xffa640],['Poisson braisé',0xff8a5c],['Beignets chauds',0xffc861],['Prunes grillées',0xb58be0]];
 vendorSpots.filter((_,i)=>i%5===0).forEach((v,i)=>SMELLS.push({x:v.x,z:v.z,r:15,text:FOOD[i%FOOD.length][0],tint:FOOD[i%FOOD.length][1]}));
 for(const p of POIS){
  const s={bakery:['Pain chaud',0xffcf7a],restaurant:['Ndolè qui mijote',0x9ccf6a],bar:['Poisson braisé',0xff8a5c],fuel:['Essence',0xb9c4d6]}[p.k];
  if(s)SMELLS.push({x:p.x,z:p.z,r:p.k==='fuel'?16:22,text:s[0],tint:s[1]});
 }
 for(const pts of WATER)for(let i=0;i<pts.length;i+=9)SMELLS.push({x:pts[i][0],z:pts[i][1],r:11,bad:true,text:'Canal',tint:0x7fa08a});
}
// ---------- personnages 3D (Blender, style Mboa / Ndokoti Run)
const MIX=[],shadowM=new T.MeshBasicMaterial({color:0,transparent:true,opacity:.28,depthWrite:false});
function person(i,anim='Idle_Loop',seated=false){const g=new T.Group(),src=BL.models[i],m=BL.clone(src.scene);m.scale.setScalar(1.08);m.traverse(n=>{if(n.isMesh){n.frustumCulled=false;n.castShadow=!seated&&!/_ink$/.test(n.name)}});g.add(m);
 if(!seated){const sh=new T.Mesh(new T.CircleGeometry(.42,16),shadowM);sh.rotation.x=-Math.PI/2;sh.position.y=.05;g.add(sh)}
 const mx=new T.AnimationMixer(m),acts={};for(const c of src.animations)acts[c.name]=mx.clipAction(c);let cur=null;
 const play=(n,ts=1,once=false)=>{const a=acts[n];if(!a)return;a.timeScale=ts;if(cur===a)return;a.reset();a.setLoop(once?T.LoopOnce:T.LoopRepeat);a.clampWhenFinished=once;a.play();if(cur)cur.crossFadeTo(a,.25,false);cur=a};
 const feet=['foot_l','foot_r','ball_l','ball_r'].map(n=>m.getObjectByName(n));
 g.userData={mx,play,model:m,i,seated,feet,pose:BL.pose(m,i,MIX.length,anim)};play(anim);mx.update(R()*3);MIX.push(g);return g}
function seatAt(g,y,z){g.position.set(0,0,0);g.userData.mx.update(0);g.updateMatrixWorld(true);const w=new T.Vector3();g.userData.model.getObjectByName('pelvis').getWorldPosition(w);g.worldToLocal(w).multiply(g.scale);g.position.set(-w.x,y-w.y,z-w.z)}
// ---------- la moto (selle longue : jusqu'à trois passagers… à tes risques)
const bike=new T.Group(),bodyG=new T.Group();bike.add(bodyG);sc.add(bike);const patches=[],vests=[];let rider,walker;
const makeBike=BL.classicBikes(T,grad),{moto,fork,wheels,seats:adjustSeat}=makeBike();
{
 bodyG.add(moto);
 const tyreShade=new T.MeshBasicMaterial({color:0x311600,transparent:true,opacity:.45,depthWrite:false});
 for(const z of [-.86,.81]){
  const patch=new T.Mesh(new T.CircleGeometry(1,16),tyreShade);
  patch.rotation.x=-Math.PI/2;patch.position.set(0,.018,z);patch.scale.set(.115,.24,1);bike.add(patch);patches.push(patch);
 }
 rider=person(1,'Driving_Loop',true);
 walker=person(1,'Idle_Loop');walker.userData.always=true;walker.visible=false;sc.add(walker);
 // Même tenue que le benskineur de l'accueil (outfit.js) : casquette à l'envers, gilet à bandes, maillot à étoile, short, claquettes.
 for(const model of [rider,walker])vests.push(...BL.dress(model.userData.model));
rider.userData.always=true;bodyG.add(rider);seatAt(rider,1.12,-.32);
 rider.userData.fit=BL.fitToBike(T,rider,bodyG,fork);
}
const SEATS=[[1.097,-.89],[1.097,-1.4],[1.097,-1.91]],seatCache={};
function sitPassenger(g,frame,slot){
 g.scale.setScalar(.81);frame.add(g);seatAt(g,...SEATS[slot]);
 g.userData.fit=BL.fitToBike(T,g,frame,null,SEATS[slot][1]);
}
function seatPerson(slot,i){const k=slot+'_'+i;if(!seatCache[k]){const p=person(i,'Sitting_Idle_Loop',true);p.userData.always=true;p.visible=false;sitPassenger(p,bodyG,slot);seatCache[k]=p}return seatCache[k]}
// ---------- vendeurs du marché en 3D, tournés vers leur étal (remplacent les anciennes images plates)
const vendors=[],VENDOR_TOPS=[0xffffff,0xffd9a0,0xb8e0ff,0xffb8c8,0xc8f0b0,0xffe58a],VENDOR_RANGE=MOB?45:60,topCache={};
for(const v of vendorSpots){
 const i=v.k%5,g=person(i,'Idle_Loop');
 const c=(v.k*7+i)%VENDOR_TOPS.length,key=i+'_'+c;
 g.userData.model.traverse(o=>{if(!o.isMesh||/_ink$/.test(o.name))return;o.castShadow=false;
  const re=m=>{if(!/Tee|Wrap/.test(m.name)||!c)return m;const k=key+m.name;return topCache[k]||=Object.assign(m.clone(),{color:m.color.clone().multiply(new T.Color(VENDOR_TOPS[c]))})};
  o.material=Array.isArray(o.material)?o.material.map(re):re(o.material)});
 g.position.set(v.x,H(v.x,v.z)+.1,v.z);g.rotation.y=Math.atan2(v.sx-v.x,v.sz-v.z);g.visible=false;sc.add(g);vendors.push(g);
}
function updVendors(){for(const g of vendors)g.visible=Math.hypot(g.position.x-P.x,g.position.z-P.z)<VENDOR_RANGE}
// ---------- bulles de dialogue (HTML posé sur la 3D)
const bubs=[],V=new T.Vector3();
function say(obj,txt,cls='',dur=2.8,y=2.5){let b=bubs.find(b=>b.obj===obj&&b.cls===cls);if(!b){const e=doc.createElement('div');e.className='bub '+cls;BUB.appendChild(e);b={el:e,obj,cls,y};bubs.push(b)}b.el.textContent=txt;b.t=dur;b.y=y;return b}
function unsay(obj,cls){const k=bubs.findIndex(b=>b.obj===obj&&b.cls===cls);if(k>=0){bubs[k].el.remove();bubs.splice(k,1)}}
function drawBubbles(dt){const W=innerWidth,Hh=innerHeight;for(let k=bubs.length-1;k>=0;k--){const b=bubs[k];b.t-=dt;if(b.t<=0){b.el.remove();bubs.splice(k,1);continue}
 b.obj.getWorldPosition(V);V.y+=b.y;const d=V.distanceTo(cam.position);V.project(cam);let vis=V.z<1&&Math.abs(V.x)<1.1&&Math.abs(V.y)<1.1&&d<(b.cls==='lbl'?140:70);for(let o=b.obj;o&&vis;o=o.parent)if(o.visible===false)vis=false;
 b.el.style.display=vis?'':'none';if(vis){b.el.style.left=((V.x+1)/2*W)+'px';b.el.style.top=((1-V.y)/2*Hh)+'px';b.el.style.zIndex=String(1000-Math.round(d))}}}
// ---------- état du joueur
let settling=false,ended=false;
const P={dueDay:1,arrears:0,receipts:0,expenses:0,loss:"",debt:0,ownerDebt:0,impound:null,errand:null,minutes:360,x:0,z:0,y:0,h:0,v:0,steer:0,fuel:100,money:1000,rep:3,shake:0,started:false,coasting:false,rides:0};
{let best=null,bd=1e9;for(const r of ROADS)if(r.cls<=3)r.pts.forEach((p,k)=>{const d=Math.hypot(p[0]-MARKET.x,p[1]-MARKET.z);if(d<bd&&d>25){bd=d;best=[r,k]}});
 if(best){const[r,k]=best,[tx,tz]=tangent(r,k);P.x=r.pts[k][0]+tz*r.w*.25;P.z=r.pts[k][1]-tx*r.w*.25;P.h=Math.atan2(tx,tz)}}
const fwd=()=>[Math.sin(P.h),Math.cos(P.h)];
const K={};let joyX=0,joyY=0,joyId=null;
addEventListener('keydown',e=>{if(ended)return;K[e.code]=1;if(e.code==='Space'){e.preventDefault();if(!e.repeat)horn()}if(!paused&&!e.repeat&&dlgOpen&&/^Digit[1-5]$/.test(e.code))doc.querySelectorAll('#dlg button')[+e.code[5]-1]?.click()});
addEventListener('keyup',e=>{K[e.code]=0});addEventListener('blur',()=>{for(const k in K)K[k]=0});
const hold=(id,k)=>{
 const b=$(id);
 const off=()=>{K[k]=0;b.classList.remove('on')};
 b.addEventListener('pointerdown',e=>{
  e.preventDefault();b.setPointerCapture(e.pointerId);K[k]=1;b.classList.add('on');
 });
 // Éviter le clic synthétique sur le dialogue qui remplace GAZ sous le doigt.
 b.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,off);
};
hold('gaz','Gaz');hold('frein','Frein');$('pim').addEventListener('pointerdown',e=>{e.preventDefault();horn();$('pim').classList.add('on');setTimeout(()=>$('pim').classList.remove('on'),150)});
{const joy=$('joy'),knob=joy.firstChild,mv=e=>{const r=joy.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),m=r.width/2-12,l=Math.min(1,Math.hypot(dx,dy)/m),a=Math.atan2(dy,dx);joyX=Math.cos(a)*l;joyY=Math.sin(a)*l;knob.style.transform=`translate(${joyX*m}px,${joyY*m}px)`};
 joy.addEventListener('pointerdown',e=>{joyId=e.pointerId;joy.setPointerCapture(e.pointerId);mv(e)});joy.addEventListener('pointermove',e=>{if(e.pointerId===joyId)mv(e)});
 const end=e=>{if(e.pointerId!==joyId)return;joyId=null;joyX=joyY=0;knob.style.transform=''};joy.addEventListener('pointerup',end);joy.addEventListener('pointercancel',end)}
// ---------- sons (synthétisés)
let AC=null;
let muted=false,paused=false,expanded=false,lastSave=0;
const key='banana-town-1';
const {GRADES,newCareer,record,goal,roseLine,decode,encode,inspect,bargain,manned,FINE,GRACE,DAY,POCKET,onDuty,watchStop,fund,raised,bill,split,burn,budget,fare,best}=BL.rules;
const destId=p=>p.k+':'+p.name+':'+Math.round(p.x)+':'+Math.round(p.z);
// ---------- carrière : lue avant de placer les clients
let saved=null,career=newCareer(),promoDue=false;
const notices=[];
try{
 const text=localStorage.getItem(key),{save,bad}=decode(text,POIS.filter(p=>p.k!=='police').map(destId));
 if(bad)localStorage.setItem(key+'-illisible',text);
 if(save){saved=save;career=save.career;if(!save.revision)localStorage.setItem(key+'-v1',text)}
}catch{}
function showGrade(){
 const g=GRADES[career.grade];
 $('gradeName').textContent=g.name;for(const v of vests)v.color.setHex(g.vest);
}
showGrade();
function careerEvent(e){
 const {done,promoted}=record(career,e);
 if(promoted){promoDue=true;showGrade()}
 else if(done.length&&!tuto)notices.push('<b>Objectif réussi</b>'+(goal(career)?'Suivant : '+esc(goal(career).label):''));
 saveTown();
}
function showPromo(){
 promoDue=false;pause(true);
 const g=GRADES[career.grade],next=goal(career);
 const box=add('section',{id:'promo',role:'dialog','aria-label':'Promotion'},
  '<article class="card"><small>Promotion</small><h1>'+esc(g.name)+'</h1><i style="background:#'+g.vest.toString(16).padStart(6,'0')+'"></i><p>'+esc(g.perk)+'</p>'+(next?'<p><b>Prochain objectif</b><br>'+esc(next.label)+'</p>':'')+'<button class="t" id="promoGo">Continuer</button></article>');
 $('promoGo').onclick=()=>{box.remove();pause(false)};
 $('promoGo').focus();
}
function careerScene(){
 if(dlgOpen||settling||adviser||P.errand||toastT>0)return;
 if(promoDue&&Math.abs(P.v)<1.6)showPromo();
 else if(notices.length)toast(notices.shift(),3);
}
const sound=add('button',{id:'sound',class:'card'});
let aerial=false;
const view=add('button',{id:'camera',class:'card','aria-label':'Vue aérienne',title:'Vue aérienne'},'🎥');
view.hidden=!rd.isWebGLRenderer;
view.onclick=()=>{
 aerial=!aerial;camInit=false;view.textContent=aerial?'🏍 Vue moto':'🎥';view.title=aerial?'Vue moto':'Vue aérienne';view.setAttribute('aria-label',view.title);doc.body.classList.toggle('aerial',aerial);if(paused)pause(false);
 sc.fog.near=aerial?350:150;sc.fog.far=aerial?1100:MOB?420:620;
};
const stop=add('button',{id:'pause',class:'card','aria-label':'Pause'},'❚❚');
try{muted=localStorage.getItem('bl-muted')==='1'}catch{}
function syncAudio(){
 sound.textContent=muted?'Son OFF':'Son ON';
 sound.setAttribute('aria-label',muted?'Activer le son':'Couper le son');
 sound.setAttribute('aria-pressed',String(muted));
 try{
  if(!P.started||ended||muted||paused){AC?.suspend();return}
  AC=AC||new AudioContext();AC.resume();engineSound();
 }catch{}
}
syncAudio();
sound.onclick=()=>{
 muted=!muted;
 try{localStorage.setItem('bl-muted',muted?'1':'0')}catch{}
 syncAudio();
};
function saveTown(){
 if(!P.started)return;
 const trips=riders.map(({c,seat,mateSeat,dest,...r})=>({...r,dest:destId(dest)}));
 writeSave({district:'mvog-mbi',mapVersion:2,player:P,trips});
}
function writeSave(run){
 try{
  saved=encode(saved,{career,run},Date.now(),()=>crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2));
  localStorage.setItem(key,JSON.stringify(saved));
 }catch{}
}
function restoreTown(){
 try{
  const data=saved?.run;
  if(!data)return;
  Object.assign(P,data.player,{v:0,steer:0,started:false});
  if(data.player.dueDay==null)P.dueDay=1+Math.floor(P.minutes/1440);
  for(const trip of data.trips){
   const c=clients[riders.length],dest=DEST.find(d=>destId(d)===trip.dest);
   if(!c||!dest)continue;
   if(c.g){c.g.visible=false;unsay(c.g,'ex')}
   Object.assign(c,{state:'riding',g:c.pool[trip.i],dest,ty:trip.ty,name:trip.name,rose:trip.regular==='rose',seats:trip.seats||1,mate:trip.mate});
   riders.push({...trip,c,dest});
  }
  layoutSeats();if(P.rides)clients.slice(riders.length).some(c=>placeClient(c)&&c.seats===2);
  goButton.textContent='Continuer';$('newGame').hidden=false;
 }catch{}
}
function pause(value){
 if(!P.started||ended)return;
 dlg.inert=value;
 paused=value;last=performance.now();saveTown();syncAudio();
 Object.keys(K).forEach(k=>K[k]=0);joyX=joyY=0;
 stop.textContent=value?'▶':'❚❚';stop.setAttribute('aria-label',value?'Reprendre':'Pause');
 doc.body.classList.toggle('paused',value);
}
function mapView(){
 if($('promo')||P.impound||ended||!P.started||adviser||dlgOpen===support)return;
 expanded=!expanded;mapZoom=1;$('map').width=$('map').height=expanded?800:300;$('map').classList.toggle('large',expanded);doc.body.classList.toggle('bigmap',expanded);
 if(expanded){fillPlaces();tip('map','Trait turquoise : ton trajet. Pointillés violets : un autre chemin possible.',8)}pause(expanded);drawMap();
}
$('map').onclick=mapView;
stop.onclick=()=>expanded?mapView():pause(!paused);
addEventListener('keydown',e=>{
 if(e.repeat)return;
 if(e.code==='KeyM')mapView();
 if(e.code==='Escape'){if(settling||P.impound)return;if($('promo'))return $('promoGo').click();if(dlgOpen===support&&!P.errand)exitFuel();else if(adviser)finishAdvice();else stop.click()}
 if(e.code==='KeyV')sound.click();
});
addEventListener('pagehide',saveTown);
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(P.impound)saveTown();else pause(true)}});
const beep=(f,d,type='square',vol=.12)=>{if(muted||paused)return;try{AC=AC||new AudioContext();const o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.value=f;g.gain.setValueAtTime(vol,AC.currentTime);g.gain.exponentialRampToValueAtTime(.001,AC.currentTime+d);o.connect(g).connect(AC.destination);o.start();o.stop(AC.currentTime+d)}catch(e){}};
let engine=null;function engineSound(){if(engine||!AC)return;const o=AC.createOscillator(),f=AC.createBiquadFilter(),g=AC.createGain();o.type='sawtooth';f.type='lowpass';f.frequency.value=420;g.gain.value=P.fuel>0?.035:0;o.connect(f).connect(g).connect(AC.destination);o.start();engine={o,g}}
// ---------- argent, toasts, réputation
const fmt=n=>Math.round(n).toLocaleString('fr-FR').replace(/ | /g,' ')+' FCFA';
let toastT=0;function toast(html,d=2.6){const t=$('toast');t.innerHTML=html;t.classList.add('on');toastT=d}
// Ce que paie un client : les dettes sont servies avant la poche.
function collect(due){const s=split(due,P.debt,P.ownerDebt);P.debt=s.debt;P.ownerDebt=s.ownerDebt;pay(s.net);return s}
function pay(n){if(n>0)P.receipts+=n;else P.expenses-=n;P.money+=n;$('money').textContent=fmt(P.money)}
const showRep=()=>{$('rep').textContent='⭐ '+P.rep.toFixed(1)+' · '+P.rides+' course'+(P.rides>1?'s':'')};
// ---------- boîte de dialogue générique
const dlg=$('dlg');let dlgOpen=null;
function dialog(owner,who,line,buttons,info=''){doc.body.classList.add('dialogue');dlg.classList.remove('comparison');dlgOpen=owner;compareButton.hidden=riskAlert.hidden=saddle.hidden=reverseButton.hidden=true;dlg.style.display='block';dlg.innerHTML=`<p><b>${esc(who)}</b> ${line}</p>${info?`<div class="info">${info}</div>`:''}<div class="row">${buttons.map((b,i)=>`<button class="t ${b.c||''}" data-i="${i}">${esc(b.t)}</button>`).join('')}</div>`;
 if(owner?.g?.userData?.i!=null)dlg.querySelector('p').prepend(portrait(owner.g.userData.i));
 dlg.querySelectorAll('button').forEach(e=>e.onclick=()=>buttons[+e.dataset.i].f())}
function closeDlg(){doc.body.classList.remove('dialogue');resetOrbit();dlgOpen=null;dlg.style.display='none';dlg.innerHTML=''}
// ---------- piétons : marchent, traversent, s'écartent, râlent
const INSULTS={cross:['Tu traverses comme une chèvre !','Tes yeux sont dans ta poche ?','La route, c’est pas ton salon !','Tu cherches l’hôpital ou quoi ?','Même les poules regardent avant !'],run:['Tu fais la course avec ma moto ?','Va courir au stade, champion !','Quitte à côté, tu n’es pas un rétroviseur !','Tu cours comme un canard !','Prends un benskin, au lieu de courir !']};
const PED_LINES={reply:['Toi-même !','C’est ta route ?','Va là-bas, benskineur !','Pardon, chauffeur !','Ta moto tousse, répare-la !'],horn:['Eh benskin !','On a entendu hein !','Tu klaxonnes pour qui ?','Mbom, doucement !','Ça va, ça va…'],dodge:['Eh ! Attention !','Tu veux me tuer ?','Ralentis mon frère !','Regarde devant !'],hit:['Tu es fou ?!','Tu vas payer le docteur !','Aïe ! Benskineur sans permis !','On va régler ça !'],cross:['Attends, je traverse !','Laisse-moi passer !','Doucement, je traverse !']};
function roadSpot(minD,maxD,maxCls=5,tries=80){for(let t=0;t<tries;t++){const a=R()*6.283,d=minD+R()*(maxD-minD),x=P.x+Math.cos(a)*d,z=P.z+Math.sin(a)*d;const ri=roadInfo(x,z,14);if(!ri.s||ri.d>5||ri.s[3].cls>maxCls)continue;return ri.s}return null}
// Distance entre un point et un segment, y compris ses extrémités.
function segmentGap(x,z,a,b,c,d){
 const u=c-a,v=d-b,k=clamp(((x-a)*u+(z-b)*v)/(u*u+v*v||1),0,1);
 return (x-a-k*u)**2+(z-b-k*v)**2;
}
// Balayer tout le déplacement avec une marge pour les épaules ou la moto.
function clearPath(x,z,u,v,r=.42,ignoreBins=false){
 if(Math.min(x,u)<X0+4||Math.max(x,u)>X1-4||Math.min(z,v)<Z0+4||Math.max(z,v)>Z1-4)return false;
 let free=true;
 const radius=Math.max(Math.abs(x-u),Math.abs(z-v))/2+r;
 gnear(BG,(x+u)/2,(z+v)/2,radius,b=>{
  if(ignoreBins&&b.bin)return;
  if(!free||b.x0>Math.max(x,u)+r||b.x1<Math.min(x,u)-r||b.z0>Math.max(z,v)+r||b.z1<Math.min(z,v)-r)return;
  if(inPoly(x,z,b.pts)||inPoly(u,v,b.pts)){free=false;return}
  let [a,h]=b.pts.at(-1);
  for(const [c,d] of b.pts){
   const left=(i,j)=>(u-x)*(j-z)-(v-z)*(i-x);
   const side=(i,j)=>(c-a)*(j-h)-(d-h)*(i-a);
   if((left(a,h)*left(c,d)<0&&side(x,z)*side(u,v)<0)||
     Math.min(segmentGap(x,z,a,h,c,d),segmentGap(u,v,a,h,c,d),
      segmentGap(a,h,x,z,u,v),segmentGap(c,d,x,z,u,v))<=r*r){free=false;return}
   a=c;h=d;
  }
 });
 return free;
}
function walkable(x,z,u,v){
 return clearPath(x,z,u,v)&&!(waterDist(u,v)<3.6&&roadInfo(u,v).d>0);
}
function besideBike(g){
 for(const a of [Math.PI/2,-Math.PI/2,Math.PI,0]){
  const x=P.x+Math.sin(P.h+a)*1.4,z=P.z+Math.cos(P.h+a)*1.4;
  if(walkable(P.x,P.z,x,z)&&spaceFree(x,z,g)){g.position.set(x,H(x,z)+.12,z);return true}
 }
 g.position.set(P.x,H(P.x,P.z)+.12,P.z);return false;
}
// Graphe orienté. Les rues se rejoignent uniquement aux sommets OSM communs.
function streetNetwork(ignoreBins=false){
 const nodes=[],index=new Map(),grid=new Map();
 function vertex(x,z){
  const key=x+','+z;
  if(index.has(key))return index.get(key);
  const n={x,z,id:nodes.length,edges:[]};
  nodes.push(n);index.set(key,n);gadd(grid,x,z,n);return n;
 }
 for(const road of ROADS){
  let prev;
  for(const [x,z] of road.pts){
   const n=vertex(x,z);
   if(prev&&prev!==n&&clearPath(prev.x,prev.z,x,z,.56,ignoreBins)){
    const length=Math.hypot(x-prev.x,z-prev.z);
    const speed=road.paved?16.7:12.5;
    const time=length/speed*(1+Math.max(0,road.cls-3)*.23);
    prev.edges.push({to:n,length,time,road});
    if(!road.oneway)n.edges.push({to:prev,length,time,road});
   }
   prev=n;
  }
 }
 function nearest(x,z,limit,visible){
  let best=null;
  gnear(grid,x,z,limit,n=>{
   const d=Math.hypot(n.x-x,n.z-z);
   if(d<limit&&n.edges.length&&(!visible||clearPath(x,z,n.x,n.z,.38,ignoreBins))){limit=d;best=n}
  });
  return best;
 }
 // Un parcours depuis le départ suffit pour choisir le côté et le tronçon
 // desservi, même quand une rue voisine appartient à un îlot isolé.
 function reachable(x,z){
  const first=nearest(x,z,32,true),seen=new Set(first?[first]:[]);
  for(const n of seen)for(const e of n.edges)seen.add(e.to);
  return (x,z)=>seen.has(index.get(x+','+z));
 }
 // Un seul péage par entrée, même quand plusieurs sommets sont dans les sacs.
 let entries;
 function prepareCosts(){
  entries=new Set();
  for(const b of BLOCKS)gnear(grid,b.x,b.z,13,n=>{
   if(onBlock(b,n.x,n.z))return;
   for(const e of n.edges)if(crossesBlock(b,n,e.to.x,e.to.z))entries.add(e);
  });
 }
 function search(start,ends,cost,load){
  let end;
  const dist=new Float64Array(nodes.length).fill(Infinity),via=[],heap=[];
  function push(n,score){
   let i=heap.length;
   while(i&&heap[(i-1)>>1].score>score){heap[i]=heap[(i-1)>>1];i=(i-1)>>1}
   heap[i]={n,score};
  }
  function pop(){
   const first=heap[0],last=heap.pop();
   if(heap.length){
    let i=0;
    while(i*2+1<heap.length){
     let c=i*2+1;
     if(c+1<heap.length&&heap[c+1].score<heap[c].score)c++;
     if(last.score<=heap[c].score)break;
     heap[i]=heap[c];i=c;
    }
    heap[i]=last;
   }
   return first;
  }
  dist[start.id]=0;push(start,0);
  while(heap.length){
   const {n,score}=pop();
   if(ends.has(n)){end=n;break}
   if(score>dist[n.id])continue;
   for(const e of n.edges){
    const next=score+(cost==='fuel'?
     burn(e.length,load,Number(!e.road.paved),(H(e.to.x,e.to.z)-H(n.x,n.z))/e.length)+(entries.has(e)?BLOCK_LOSS:0):e[cost]);
    if(next>=dist[e.to.id])continue;
    via[e.to.id]={n,e};dist[e.to.id]=next;push(e.to,next);
   }
  }
  if(!end)return null;
  let length=0,dirt=0,climb=0;
  const path=[end];
  for(let n=end;n!==start;){
   const step=via[n.id];length+=step.e.length;
   if(!step.e.road.paved)dirt+=step.e.length;
   climb+=Math.max(0,H(n.x,n.z)-H(step.n.x,step.n.z));
   n=step.n;path.push(n);
  }
  return {path:path.reverse(),length,dirt:dirt/(length||1),climb};
 }
 function plan(x,z,target,load=riders.reduce((n,r)=>n+(r.seats||1),0)){
  const a=nearest(x,z,32,true),ends=new Set();
  if(!a)return null;
  const stop=target.stop,curb=curbs.get(stop);
  const paid=x===P.x&&z===P.z?BLOCKS[P.block]:null;
  if(stop&&Math.hypot(x-stop.x,z-stop.z)<13&&clearPath(x,z,stop.x,stop.z,.56,ignoreBins)){
   const length=Math.hypot(x-stop.x,z-stop.z);
   const direct={path:[{x,z,edges:[]},stop],length,dirt:Number(!curb?.road.paved),climb:Math.max(0,H(stop.x,stop.z)-H(x,z))};
   direct.blocks=tuto?0:blocksOn(direct.path,BLOCKS,paid);
   return {short:direct,fast:direct,gain:0,access:0};
  }
  if(curb){
   // Conserver la desserte du lieu sur le réseau OSM, y compris ses îlots
   // isolés. Un arrêt éloigné ne doit pas rendre un lieu artificiellement proche.
   if(!curb.covered)return null;
   const [u,v]=curb.road.pts[curb.k];
   ends.add(index.get(u+','+v));
  }else{
   const radius=target.stopRadius||23;
   gnear(grid,target.x,target.z,radius,n=>{
    if(Math.hypot(n.x-target.x,n.z-target.z)>=radius)return;
    if(target.stopRadius&&!walkable(n.x,n.z,target.x,target.z))return;
    ends.add(n);
   });
  }
  if(!ends.size)return null;
  const short=search(a,ends,'length');
  if(!short)return null;
  const fast=search(a,ends,'time');
  // Rejoindre le bord en biais sur les derniers mètres, sans couper un virage.
  function finish(route){
   if(curb){
    const path=route.path;
    let dirt=route.length*route.dirt;
    while(path.length>1){
     const p=path.at(-2),q=path.at(-1),edge=p.edges.find(e=>e.to===q);
     if(edge.road!==curb.road||Math.hypot(p.x-stop.x,p.z-stop.z)>12||
        !clearPath(p.x,p.z,stop.x,stop.z,.56,ignoreBins))break;
     route.length-=edge.length;
     if(!edge.road.paved)dirt-=edge.length;
     route.climb-=Math.max(0,H(q.x,q.z)-H(p.x,p.z));
     path.pop();
    }
    const last=path.at(-1),extra=Math.hypot(last.x-stop.x,last.z-stop.z);
    route.length+=extra;route.climb+=Math.max(0,H(stop.x,stop.z)-H(last.x,last.z));
    route.dirt=(dirt+(curb.road.paved?0:extra))/(route.length||1);
    path.push(stop);
   }
   route.blocks=tuto?0:blocksOn([{x,z},...route.path],BLOCKS,paid);
  }
  finish(short);finish(fast);
  const access=Math.hypot(x-a.x,z-a.z);
  let eco=null;
  if(short.blocks&&P.fuel>0){
   if(!entries)prepareCosts();
   const alt=search(a,ends,'fuel',load);finish(alt);
   const need=r=>fuelNeed({...r,length:r.length+access},load);
   if(alt.blocks<short.blocks&&need(alt)<need(short))eco=alt;
  }
  return {short,fast,eco,gain:Math.round(fast.length-short.length),access};
 }
 return {plan,nearest,reachable};
}
const streets=streetNetwork(),curbs=new WeakMap();
const destinationPoint=d=>d.stop||d;
const rubbish=new T.Group();rubbish.name='Barrages d’ordures';sc.add(rubbish);
const DEST=POIS.filter(p=>p.k!=='police');
{
 const served=streets.reachable(P.x,P.z);
 // Tirage indépendant de ceux des décors, des bacs et des personnages.
 let seedBlocks=61923;
 const random=()=>(seedBlocks=seedBlocks*16807%2147483647)/2147483647;
 const candidates=[];
 for(const road of ROADS)if(road.cls<=4)for(let k=3;k<road.pts.length-3;k++){
  const [x,z]=road.pts[k],d=Math.hypot(x-P.x,z-P.z);
  if(d<120||d>1200||!served(x,z)||inZone(x,z,30))continue;
  if(FUEL.some(p=>Math.hypot(x-p.x,z-p.z)<30+road.w/2)||
     RISKS.some(p=>Math.hypot(x-p.x,z-p.z)<40+p.r+road.w/2)||
     HEAPS.some(p=>Math.hypot(x-p.x,z-p.z)<10))continue;
  const [tx,tz]=tangent(road,k),w=road.w/2;
  if(!clearPath(x-w*tz,z+w*tx,x+w*tz,z-w*tx,1))continue;
  let crossing=false;
  gnear(RG,x,z,16,([u,v,r,other])=>{
   if(other!==road&&Math.hypot(x-u,z-v)<r+w+3)crossing=true;
  });
  if(!crossing)candidates.push({x,z,r:1.15,road,k,h:Math.atan2(tx,tz),d,rank:random()+road.cls*.09});
 }
 candidates.sort((a,b)=>a.rank-b.rank);
 for(const [min,max,count] of [[120,350,3],[350,1200,12]]){
  for(const b of candidates){
   if(BLOCKS.length>=count)break;
   if(b.d<min||b.d>max||BLOCKS.some(p=>Math.hypot(p.x-b.x,p.z-b.z)<125))continue;
   const {x,z,r,road,k,h}=b;BLOCKS.push({x,z,r,road,k,h});
  }
 }
 // Deux rangées de sacs noués et des cartons cerclés, posés sur le ruban de rue.
 const bags=[],ties=[],boxes=[],tape=[],colors=[];
 for(const b of BLOCKS){
  const count=Math.ceil(b.road.w/.62),s=Math.sin(b.h),c=Math.cos(b.h);
  for(let i=0;i<count;i++)for(const row of [-1,1]){
   const u=((i+.5)/count-.5)*b.road.w,v=row*(.22+random()*.39);
   const x=b.x+u*c+v*s,z=b.z-u*s+v*c,y=surfaceHeight(x,z),a=b.h+random()*.6-.3;
   const size=.31+random()*.14;
   if(random()<.23){
    boxes.push(M4(x,y+size,z,.69,size*2,.59,a));
    tape.push(M4(x,y+size,z,.12,size*2+.014,.604,a));
   }else{
    bags.push(M4(x,y+size*.82,z,.41,size,.43,a,.12,random()*.35));
    colors.push([0x141b29,0x232335,0x273128,0x483533][random()*4|0]);
    ties.push(M4(x,y+size*1.84,z,.115,.17,.115,a,random()*.55));
   }
  }
 }
 const batch={parent:rubbish,shadow:false,outline:0};
 inst(new T.IcosahedronGeometry(1,1),toon(0xffffff),bags,{...batch,colors});
 inst(new T.CylinderGeometry(1,.32,1,5),toon(0x20242a),ties,batch);
 inst(new T.BoxGeometry(),toon(0xb66a33),boxes,{...batch,outline:1.04});
 inst(new T.BoxGeometry(),toon(0xf1bd73),tape,batch);
 // La normale du trottoir est conservée à part du lieu et de son identifiant.
 for(const d of DEST){
  const radius=d.reach-1||(d.k==='fuel'?17:d.k==='bus_station'?30:23);
  let covered=false,connected=false,best=null;
  gnear(RG,d.x,d.z,radius,([x,z])=>{
   if(Math.hypot(d.x-x,d.z-z)<radius){covered=true;if(served(x,z))connected=true}
  });
  gnear(RG,d.x,d.z,90,([u,v,w,road,k])=>{
   const dist=Math.hypot(d.x-u,d.z-v);
   if(covered&&connected!==served(u,v)||dist>90||!k||k===road.pts.length-1)return;
   const [tx,tz]=tangent(road,k),side=(d.x-u)*tz-(d.z-v)*tx>=0?1:-1;
   const nx=tz*side,nz=-tx*side,offset=Math.max(.76,w-1);
   const x=u+nx*offset,z=v+nz*offset;
   const gap=Math.hypot(d.x-x,d.z-z);
   if(best&&gap>=best.score||BLOCKS.some(b=>Math.hypot(x-b.x,z-b.z)<b.road.w/2+8))return;
   if(!clearPath(u,v,x,z,.6)||!clearPath(x-tx,z-tz,x+tx,z+tz,.56)||
      !walkable(x,z,x+nx*1.65,z+nz*1.65)||HEAPS.some(b=>Math.hypot(x-b.x,z-b.z)<3))return;
   const depth=-roadInfo(x,z).d;
   let junction=false;
   gnear(RG,u,v,w+7,([a,b,r,other])=>{
    if(other!==road&&Math.hypot(a-u,b-v)<r+3)junction=true;
   });
   let score=gap+(junction?12:0)+Math.max(0,depth-1.1)*20+(road.cls===6?5:0);
   if((d.x-x)*nx+(d.z-z)*nz<1.6)score+=18;
   if(roadInfo(x+nx*2,z+nz*2).d<.2)score+=15;
   if(!best||score<best.score)best={x,z,h:Math.atan2(tx,tz),road,k,nx,nz,score,covered};
  });
  if(!best)continue;
  const {x,z,h}=best;
  d.stop={x,z,h};curbs.set(d.stop,best);
 }
}

function sidePos(r,k,side,off){const kk=clamp(k,0,r.pts.length-1.001),i=kk|0,f=kk-i,a=r.pts[i],b=r.pts[Math.min(r.pts.length-1,i+1)],[ax,az]=tangent(r,i),[bx,bz]=tangent(r,i+1),tx=lerp(ax,bx,f),tz=lerp(az,bz,f),x=lerp(a[0],b[0],f),z=lerp(a[1],b[1],f);return[x-tz*off*side,z+tx*off*side,tx,tz]}
const peds=[],clients=[];
function spaceFree(x,z,except,margin=.94){
 const clear=o=>!o.g?.visible||o.g===except||Math.hypot(x-o.g.position.x,z-o.g.position.z)>=margin;
 return peds.every(clear)&&clients.every(clear);
}
function turnTo(g,heading,dt){
 const diff=heading-g.rotation.y;
 const arc=Math.atan2(Math.sin(diff),Math.cos(diff));
 g.rotation.y+=clamp(arc,-dt*4.2,dt*4.2);
 return Math.max(0,Math.cos(arc));
}
function placePed(p,minD=35,maxD=110){for(let t=0;t<12;t++){const s=roadSpot(minD,maxD,5);if(!s)continue;const r=s[3],side=R()<.5?1:-1,off=r.w/2+1.1,[x,z]=sidePos(r,s[4],side,off);if(!walkable(x,z,x,z)||!spaceFree(x,z,p.g,1.6))continue;
 p.g.position.set(x,H(x,z)+.12,z);Object.assign(p,{r,k:s[4],side,off,extra:0,ex:0,cx:0,dir:R()<.5?1:-1,sp:.9+R()*.6,state:'walk',t:0,cd:0});p.g.rotation.y=Math.atan2(...tangent(r,s[4]))+(p.dir<0?Math.PI:0);
 p.pass=0;p.greeted=false;p.g.visible=true;p.g.userData.play('Walk_Loop',p.sp/1.45);return true}p.g.visible=false;return false}
for(let n=0;n<(MOB?10:14);n++){const g=person(n%5,'Walk_Loop');sc.add(g);const p={g};peds.push(p);placePed(p,8,110);
 if(n===0){
  const s=roadInfo(P.x,P.z).s;
  if(s){
   const r=s[3],k=clamp(s[4]+1,0,r.pts.length-1.001),off=r.w/2+1.1;
   for(const side of [-1,1]){
    const [x,z]=sidePos(r,k,side,off);
    if(Math.hypot(P.x-x,P.z-z)>9||!walkable(P.x,P.z,x,z))continue;
    Object.assign(p,{r,k,off,side,dir:1,sp:1.15,state:'look',t:9,cd:5,ex:0,cx:0,extra:0});
    g.visible=true;g.position.set(x,H(x,z)+.12,z);g.rotation.y=Math.atan2(P.x-x,P.z-z);g.userData.play('Idle_Loop');break;
   }
  }
 }
}
function hitPed(p,dx,dz){const g=p.g;p.state='stun';p.t=2.2;g.userData.play('Hit_Chest',1,true);g.rotation.y=Math.atan2(-dx,-dz);say(g,pick(PED_LINES.hit),'',3);P.v*=.15;P.shake=.5;pay(-200);P.rep=Math.max(1,P.rep-.3);showRep();
 toast('<b style="color:#c0392b">-200 FCFA</b>Le piéton réclame le docteur !');beep(140,.25,'sawtooth',.15);for(const r of riders){r.comfort-=30}if(riders[0])say(riders[0].seat,'Eh ! Tu as cogné quelqu\'un !','pas',3,1.9)}
function clearCrossing(p){
 const a=p.g.position,[x,z]=sidePos(p.r,p.k,-p.side,p.off);
 if(!walkable(a.x,a.z,x,z))return false;
 function conflict(u,v,h,speed){
  const t=Math.min(4,2*p.off/1.4);
  for(let s=0;s<=t;s+=.4)
   if(segmentGap(u+Math.sin(h)*speed*s,v+Math.cos(h)*speed*s,a.x,a.z,x,z)<12)return true;
  return false;
 }
 return !conflict(P.x,P.z,P.h,P.v)&&!taxis.some(t=>t.g.visible&&conflict(t.g.position.x,t.g.position.z,t.g.rotation.y,t.cur));
}
function turnAround(p){
 p.dir=-p.dir;p.state='look';p.t=.6+R()*.9;p.ex=p.extra=p.cx=0;
 p.g.userData.play('Idle_Loop');
}
function updPeds(dt){
 const [fx,fz]=fwd();
 for(const p of peds){
  const g=p.g,a=g.position;if(p===adviser)continue;
  if(!g.visible){if(R()<.02)placePed(p);continue}
  const dx=a.x-P.x,dz=a.z-P.z,dist=Math.hypot(dx,dz);
  if(dist>140){placePed(p);continue}
  p.t-=dt;p.cd-=dt;p.fault=Math.max(0,(p.fault||0)-dt);if(dist>26)p.greeted=false;
  if(p.reply>0&&(p.reply-=dt)<=0)say(g,pick(PED_LINES.reply),'',2.4);
  if(career.grade===4&&p.state==='walk'&&!p.greeted&&p.cd<=0&&dist<8&&Math.abs(P.v)<2&&clearPath(P.x,P.z,a.x,a.z)){say(g,pick(['Eh, la Légende !','Chef, on te salue !','C’est lui, c’est la Légende !']));p.greeted=true;p.cd=12}
  if(dist<1.15&&Math.abs(P.v)>2.5&&p.state!=='stun')hitPed(p,dx,dz);
  if(p.state==='stun'){
   if(p.t<=0){p.state='look';p.t=2;g.userData.play('Idle_Talking_Loop')}
   continue;
  }
  if(p.state==='look'||p.state==='check'){
   if(p.state==='check'){
    const [u,v]=sidePos(p.r,p.k,-p.side,p.off);
    turnTo(g,Math.atan2(u-a.x,v-a.z),dt);
   }
   if(p.t>0)continue;
   if(p.state==='check'&&clearCrossing(p)){
    p.state='cross';p.cs=1.45;p.cx=0;
   }else p.state='walk';
   g.userData.play('Walk_Loop',p.state==='cross'?1:p.sp/1.45);
  }
  const along=dx*fx+dz*fz,lat=Math.abs(dx*fz-dz*fx);
  if(p.state==='walk'&&p.cd<=0&&!tuto&&!dlgOpen&&dist<28){
   const pace=Math.abs(P.v);
   // Toujours assez loin pour laisser deux secondes et demie au conducteur.
   if(along>Math.max(7,pace*2.5)&&p.r.cls<=4&&R()<dt*.14){
    const [u,v]=sidePos(p.r,p.k,-p.side,p.off);
    if(walkable(a.x,a.z,u,v)){p.state='cross';p.careless=true;p.cs=2.1;p.cx=0;p.cd=13}
   }else if(dist<12&&pace>1.2&&pace<8&&R()<dt*.16){
    const [,,tx,tz]=sidePos(p.r,p.k,p.side,p.off);
    p.state='run';p.t=5+R()*3;p.cd=14;p.dir=tx*fx+tz*fz>=0?1:-1;
   }
  }
  if(p.state==='run'&&p.t<=0)p.state='walk';
  if(p.state!=='cross')p.careless=false;
  if(p.careless||p.state==='run'){p.fault=2.5;p.kind=p.careless?'cross':'run'}
  if(p.state==='walk'&&along>0&&along<10&&lat<2.3&&P.v>3){
   p.state='dodge';p.t=.95;p.ex=1.4;g.userData.play('Jog_Fwd_Loop',1);
   if(p.cd<=0&&respond(g,pick(PED_LINES.dodge)))p.cd=5;
  }
  if(p.state==='dodge'&&p.t<=0){p.state='walk';g.userData.play('Walk_Loop',p.sp/1.45)}
  if(p.state==='walk'&&p.cd<=0&&p.r.cls<=4&&R()<dt*.04){
   p.state='check';p.t=.9;p.cd=13;
   g.userData.play('Idle_Loop');continue;
  }
  const cross=p.state==='cross',speed=cross?p.cs:p.state==='dodge'?2.8:p.state==='run'?clamp(Math.abs(P.v)*.9,2.6,4.2):p.sp;
  const k=p.k+p.dir*.42;
  if(!cross&&(k<0||k>p.r.pts.length-1)){turnAround(p);continue}
  // Deux marcheurs face à face se décalent chacun à leur droite avant le contact.
  const [gx,gz]=sidePos(p.r,cross?p.k:k,cross?-p.side:p.side,p.off);
  const yaw=Math.atan2(gx-a.x,gz-a.z),ux=Math.sin(yaw),uz=Math.cos(yaw);
  let avoid=false;
  for(const q of [...peds,...clients]){
   if(q===p||!q.g?.visible)continue;
   const dx=q.g.position.x-a.x,dz=q.g.position.z-a.z;
   const ahead=dx*ux+dz*uz;
   if(ahead>0&&ahead<2.6&&Math.abs(dx*uz-dz*ux)<1.18){avoid=true;break}
  }
  if(avoid&&p.pass<=0){
   p.sideStep=walkable(a.x,a.z,gx-uz*1.12,gz+ux*1.12)?1:-1;
   p.pass=1.5;
  }
  p.pass=Math.max(0,p.pass-dt);
  const extra=lerp(p.extra,p.ex,1-Math.exp(-dt*4));
  let [x,z]=sidePos(p.r,cross?p.k:k,cross?-p.side:p.side,p.off+(cross?0:extra));
  if(p.pass>0){
   const side=p.sideStep*Math.min(1,p.pass*2)*1.12;
   x-=uz*side;z+=ux*side;
  }
  const align=turnTo(g,Math.atan2(x-a.x,z-a.z),dt);
  const step=speed*dt*align;
  const gap=Math.hypot(x-a.x,z-a.z),w=Math.min(1,step/(gap||1));
  const u=lerp(a.x,x,w),v=lerp(a.z,z,w);
  if(!spaceFree(u,v,g)||(Math.hypot(P.x-u,P.z-v)<1.08&&Math.hypot(P.x-u,P.z-v)<dist)||
     taxis.some(t=>t.g.visible&&Math.hypot(t.g.position.x-u,t.g.position.z-v)<(t.g.userData.motorbike?1.1:2.3))){
   g.userData.play('Idle_Loop');continue;
  }
  if(!walkable(a.x,a.z,u,v)){
   if(p.pass>0){p.pass=0;p.ex=0;continue}
   if(cross){p.side=-p.side;p.cx=0}
   turnAround(p);continue;
  }

  if(align<.25)g.userData.play('Idle_Loop');
  else if(speed>2)g.userData.play('Jog_Fwd_Loop',speed*align/2.8);
  else g.userData.play('Walk_Loop',speed*align/1.45);
  a.set(u,H(u,v)+.12,v);p.extra=extra;p.ex=Math.max(0,p.ex-dt*.8);
  if(cross){
   if(!p.pass&&gap<step+.08){p.side=-p.side;p.extra=p.ex=0;p.state='walk';g.userData.play('Walk_Loop',p.sp/1.45)}
  }else p.k=lerp(p.k,k,w);
 }
}
// ---------- clients : profils, négociation en plusieurs tours, plusieurs passagers
const FEM=['Mama Odile','Aïcha','Mami Ngono','Prisca','Maman Thérèse','Nadège','Ma Clarisse','Sandrine','Christelle'],MAS=['Tonton Paul','Brice','Junior','Étienne','Kevin','Yannick','Arnold','Ulrich','Samuel'];
const TYPES=[
 {k:'étudiant',lbl:'étudiant·e',bud:[.85,1.02],pat:2,open:-100,care:1,hurry:0,why:['C\'est la fin du mois hein !','Je suis étudiant, aie pitié.','Mes parents n\'ont pas encore envoyé.']},
 {k:'maman',lbl:'maman du marché',bud:[1.0,1.2],pat:3,open:-50,care:2,hurry:0,why:['J\'ai mes paniers, roule doucement.','Mon fils, c\'est le prix normal ça.','Tu veux que je dorme dehors ?']},
 {k:'pressé',lbl:'fonctionnaire pressé',bud:[1.3,1.6],pat:1,open:0,care:.5,hurry:1,why:['Je suis en retard, on y va !','Le chef m\'attend, vite !','Pas le temps de discuter !']},
 {k:'commerçante',lbl:'commerçante',bud:[1.05,1.2],pat:4,open:-100,care:1,hurry:0,why:['Ah non, toi aussi tu exagères !','Même le taxi ne prend pas ça.','On se connaît, fais-moi un prix.']},
 {k:'tonton',lbl:'tonton tranquille',bud:[1.1,1.3],pat:2,open:-50,care:1.2,hurry:0,why:['Mon petit, sois raisonnable.','Je connais le prix, hein.','Toi tu es de quel village même ?']}];
const FRAGILE={k:'colis',lbl:'colis fragile',bud:[1.2,1.45],pat:2,open:0,care:2.4,hurry:0,why:['C’est fragile, je paie un peu plus.','Il y a des œufs là-dedans hein !','Si ça casse, qui rembourse ?']};
const clientTypes=()=>[...TYPES,...(career.grade>=1?[FRAGILE]:[]),...(career.grade>=3?[TYPES[2],TYPES[2]]:[])];
const longestTrip=()=>[650,900,900][career.grade]||1100;
let riders=[];
// « Deux places, 500 ! » : deux personnes, une destination, un prix. Elles comptent pour deux partout (poids, essence, police).
const DUO=500,load=()=>riders.reduce((n,r)=>n+(r.seats||1),0);
function mark(c,y=2.6){const b=say(c.g,c.seats===2?'2 places · '+DUO+' F':'!','ex',1e9,y);b.el.classList.toggle('duo',c.seats===2);return b}
function routeInfo(x0,z0,x1,z1){let dirt=0,climb=0,ph=H(x0,z0);for(let i=1;i<=12;i++){const x=lerp(x0,x1,i/12),z=lerp(z0,z1,i/12),ri=roadInfo(x,z,14),h=H(x,z);if(!(ri.s&&ri.d<3&&ri.s[3].paved))dirt++;climb+=Math.max(0,h-ph);ph=h}return{dirt:dirt/12,climb}}
function placeClient(c,minD=45,maxD=170){
 c.fuelLeft=undefined;c.exit=null;
 // Mama Rose : une seule à la fois, toujours le même visage.
 c.rose=career.grade>=2&&!riders.some(r=>r.regular)&&!clients.some(o=>o!==c&&o.rose&&o.state!=='gone')&&R()<.6;
 c.parcel=c.rose&&career.grade===3&&!career.stats.parcels;
 // Après la première course : un groupe de deux au plus à la fois, pour un trajet assez long.
 c.seats=P.rides>0&&!tuto&&!c.rose&&!clients.some(o=>o!==c&&o.seats===2&&o.state!=='gone'&&o.state!=='riding')&&R()<.7?2:1;
for(let t=0;t<15;t++){const s=roadSpot(minD,maxD,4);if(!s)continue;const r=s[3],side=R()<.5?1:-1,[x,z,tx,tz]=sidePos(r,s[4],side,r.w/2+1.2);if(!walkable(x,z,x,z)||!spaceFree(x,z,c.g,1.6)||inZone(x,z,7))continue;
 const far=DEST.filter(d=>{const q=Math.hypot(d.x-x,d.z-z);return c.parcel?d.k==='bus_station':tuto?q>150&&q<400&&d.k!=='bus_station'&&!d.reach:q>(c.seats===2?longestTrip()*.5:220)&&q<longestTrip()});if(!far.length)continue;
 const destination=pick(far);
 if(!streets.plan(x,z,destination)||!streets.plan(P.x,P.z,{x,z,stopRadius:5.5}))continue;
 const ty=c.rose?TYPES[1]:pick(c.seats===2?TYPES:clientTypes()),fem=c.rose||R()<.55||ty.k==='maman'||ty.k==='commerçante';if(c.g)c.g.visible=false;
 c.g=c.pool[c.rose?2:fem?pick([0,2,4]):(R()<.75?3:1)];
 Object.assign(c,{state:'wait',dest:destination,name:c.rose?'Mama Rose':pick(fem?FEM:MAS),ty,cool:0,t:0,hailed:false,declined:false});
 if(c.seats===2){c.mate=pick([0,1,2,3,4].filter(i=>c.pool[i]!==c.g));c.name+=' et '+pick(([0,2,4].includes(c.mate)?FEM:MAS).filter(n=>n!==c.name))}
 c.g.position.set(x,H(x,z)+.1,z);c.g.rotation.y=Math.atan2(tz*side,-tx*side);c.g.visible=true;c.g.userData.play('Idle_Loop');mark(c);return true}
 if(c.g)c.g.visible=false;c.state='gone';c.t=3;return false}
// chaque client a sa réserve de 5 corps (un par modèle) ; un seul visible
for(let n=0;n<5;n++){const c={pool:[0,1,2,3,4].map(i=>{const g=person(i,'Idle_Talking_Loop');g.visible=false;sc.add(g);return g})};clients.push(c);placeClient(c,n===0?25:45,n===0?60:170)}
function openTalk(c){resetOrbit();c.state='talk';c.talkAge=0;c.reaction='welcome';c.offerCare=false;c.askedCare=false;K.Gaz=K.Frein=0;$('gaz').classList.remove('on');$('frein').classList.remove('on');unsay(c.g,'ex');const duo=c.seats===2,n=load(),plan=streets.plan(P.x,P.z,c.dest,n+(duo?2:1));
 const route=plan&&(plan.eco||plan.short);
 const end=destinationPoint(c.dest),d=route?route.length+plan.access:dd2(end),ri=route||routeInfo(P.x,P.z,end.x,end.z);
 const trip={length:d,dirt:ri.dirt,climb:ri.climb,blocks:route?.blocks||0},fair=duo?DUO:fare(trip,n);
 c.fuel=budget({trip,price:fair,riders:n,seats:duo?2:1,fuel:P.fuel});
 if(c===chosenClient)chosenClient=null;
 c.risks=route?risksOn(route.path,RISKS,P.minutes):[];
 c.fair=fair;c.budget=r50(fair*lerp(c.ty.bud[0],c.ty.bud[1],R())*(1+(P.rep-3)*.06));c.offer=duo?DUO:Math.max(100,r50(fair+c.ty.open*.6));if(duo)c.budget=Math.max(DUO,c.budget);c.first=c.offer;c.pat=c.ty.pat;c.dist=d;c.route=ri;c.g.userData.play('Idle_Talking_Loop');
 // la moto est déjà chargée ?
 if(duo&&n){refuse(c,'Nous sommes deux, il n’y a plus assez de place.');return}
 if(n>=3){refuse(c,pick(['Vous êtes déjà quatre là-dessus ! Je ne monte pas.','Je ne suis pas un sac de manioc !']));return}
 if(n===2&&R()<.55){refuse(c,pick(['Vous êtes déjà deux derrière, je vais m\'asseoir où ?','Trois sur la moto ? La police va nous attraper !']));return}
 const same=riders.find(r=>{const a=bearing(P,r.dest.stop),b=bearing(P,c.dest.stop);return Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))<.6});
 const greet=P.minutes%1440<1080?'Bonjour chauffeur':'Bonsoir chauffeur';
 if(!tuto&&P.rides>=1)tip('haggle','Tu peux demander plus : +50, +100… Mais trop cher, le client part.',8);
 talkRound(c,`« ${c.rose?esc(roseLine(career.regulars.rose))+(c.parcel?' J’ai un colis pour ma sœur à Mokolo, il part par le car.':''):greet+' !'} ${esc(c.dest.name)}${duo?', deux places, ':'… '}${c.offer} francs ? »`+(n?` <small>(${n===1?'il y a déjà quelqu\'un derrière':'ça fera trois derrière'})</small>`:''),same)}
const blockLabel=n=>'🗑 '+n+' barrage'+(n>1?'s':'')+' · −'+n*BLOCK_LOSS+' % d\'essence';
function infoChips(c,same){const ri=c.route,ch=[`📍 ${Math.round(c.dist)} m`];if(same)ch.push('↗ même direction que '+same.c.name);if(!tuto&&c.fuel?.blocks)ch.push(blockLabel(c.fuel.blocks));if(!tuto&&c.risks?.length)ch.push(riskNames(c.risks));const fuel=tuto||!c.fuel?'':`<span class="${c.fuel.enough?'gas':'short'}">⛽ ${Math.ceil(c.fuel.need)} % · ${c.fuel.cost} F${c.fuel.enough?'':' · pas assez d’essence'}</span>`;return fuel+ch.map(s=>`<span>${esc(s)}</span>`).join('')}
function talkRound(c,line,same){
 c.lineTime=clamp(line.length*.048,2.1,4.8);c.g.userData.play('Idle_Talking_Loop');
 const o=c.offer;
 if(tuto){
  const options=[{t:'D’accord · '+o+' F',f:()=>accept(c,o)}];
  if(!c.askedCare)options.push({t:'Un trajet tranquille ?',c:'care',f:()=>{
   c.askedCare=true;c.reaction='yes';c.offerCare=true;
   talkRound(c,'« Oui, j’ai des œufs dans mon sac ! Reste sous 30 km/h et évite les chocs. Je te donne 50 F de plus. »');
  }});
  else options[0].t='Promis · '+o+' F + bonus';
  dialog(c,c.name,line,options,infoChips(c,same));return;
 }
 dialog(c,c.name,line,[{t:`D'accord : ${o} F`,f:()=>accept(c,o)},{t:`+50 → ${o+50}`,c:'alt',f:()=>counter(c,o+50)},{t:`+100 → ${o+100}`,c:'alt',f:()=>counter(c,o+100)},{t:`+200 → ${o+200}`,c:'alt',f:()=>counter(c,o+200)},{t:'Laisse',c:'no',f:()=>{closeDlg();say(c.g,'Tchuip…','',2);c.state='wait';c.cool=8;mark(c)}}],infoChips(c,same));
 if(!c.askedCare&&!c.ty.hurry&&!c.parcel){
  const care=doc.createElement('button');care.className='t care';care.textContent='Une préférence ?';
  care.onclick=()=>{
   c.askedCare=true;c.offerCare=true;c.reaction='yes';
   const reply=c.ty.k==='maman'||c.ty.k==='commerçante'?'Mes courses sont fragiles.':'Je préfère rouler doucement.';
   talkRound(c,'« '+reply+' Moins de 30 km/h, sans choc, et je rajoute 50 F. »',same);
  };
  dlg.querySelector('.row').appendChild(care);
 }
}
function counter(c,ask){const b=c.budget;c.reaction=ask>b?'no':'yes';
 if(ask<=b*.9||(ask<=b&&R()<.4)){say(c.g,pick(['Bon… on fait comme ça.','Tchié ! D\'accord, mais roule bien.','Toi aussi hein ! OK.','Ça va, monte-moi vite.']),'',2.5);accept(c,ask);return}
 if(ask<=b){let n=r50((c.offer+ask)/2);if(n<=c.offer)n=c.offer+50;c.offer=Math.min(n,ask);c.pat--;
  if(c.offer>=ask){say(c.g,'Bon, OK.','',2);accept(c,ask);return}talkRound(c,`« ${pick(c.ty.why)} On coupe la poire en deux : <b>${c.offer}</b>. »`);return}
 c.pat--;if(c.pat<0){refuse(c,pick(['Non, c\'est trop ! Je prends un autre.','Tu me prends pour un Blanc ?','Tchuip ! Laisse, je marche.','Tu veux me plumer ? Va !']));return}
 c.offer=Math.min(r50(b*.95),c.offer+50);talkRound(c,`« ${pick(c.ty.why)} ${pick(['Tu exagères !','Eh ! C\'est trop cher.','Non non non.'])} Je mets <b>${c.offer}</b>, c'est mon dernier prix. »`)}
function refuse(c,line){closeDlg();say(c.g,line,'',3);c.state='leave';c.t=4;c.g.userData.play('Walk_Loop');c.g.rotation.y+=Math.PI*.5}
function layoutSeats(){adjustSeat(load());Object.values(seatCache).forEach(p=>p.visible=false);let s=0;
 for(const r of riders){r.slot=s;r.seat=seatPerson(s++,r.c.g.userData.i);r.seat.visible=true;if(r.seats===2){r.mateSeat=seatPerson(s++,r.mate);r.mateSeat.visible=true}}}
// La deuxième personne suit la première sur le trottoir ; en selle, c'est « mateSeat » qui s'affiche.
function updMates(){for(const c of clients){
 const b=c.seats===2?c.pool[c.mate]:null;
 if(c.mateBody&&c.mateBody!==b&&c.mateBody!==c.g)c.mateBody.visible=false;
 c.mateBody=b;if(!b)continue;
 const moving=transfer?.c===c;
 b.visible=moving||c.g.visible&&c.state!=='riding'&&c.state!=='gone';if(!b.visible)continue;
 const from=moving?transfer.foot:c.g.position,h=moving?transfer.heading:c.g.rotation.y,x0=b.position.x,z0=b.position.z;
 let x=from.x,z=from.z;
 for(const s of [c.side||1,-(c.side||1)]){
  const u=from.x+Math.cos(h)*.85*s,v=from.z-Math.sin(h)*.85*s;
  if(walkable(from.x,from.z,u,v)&&Math.hypot(u-P.x,v-P.z)>.9){c.side=s;x=u;z=v;break}
 }
 if(x===from.x&&z===from.z){x-=Math.sin(h)*.7;z-=Math.cos(h)*.7}
 b.position.set(x,H(x,z)+.12,z);b.rotation.y=h;
 b.userData.play(Math.hypot(x-x0,z-z0)>.004?'Walk_Loop':'Idle_Loop');
}}
// Conserver le corps animé pendant le passage du trottoir à la selle.
let transfer=null;
function leaveAtStop(c,dest,slot){
 const g=c.g,{x,z}=dest.stop;
 const {nx,nz}=curbs.get(dest.stop)||{nx:Math.cos(P.h),nz:-Math.sin(P.h)};
 // Même à contresens, sortir côté trottoir. Rejoindre d'abord le bord,
 // puis marcher vers l'entrée sans revenir sur la chaussée.
 const seat=bodyG.localToWorld(new T.Vector3(0,0,SEATS[slot][1]));
 const outward=Math.max(1.65,(seat.x-x)*nx+(seat.z-z)*nz+.78);
 let u=x+nx*1.65,v=z+nz*1.65;
 for(const fraction of [1,.65,.3,0]){
  const shift=((P.x-x)*nz-(P.z-z)*nx)*fraction;
  const a=x+nx*outward+nz*shift,b=z+nz*outward-nx*shift;
  if(walkable(P.x,P.z,a,b)&&roadInfo(a,b).d>=.2){u=a;v=b;break}
 }
 g.position.set(u,H(u,v)+.12,v);
 const dx=dest.x-u,dz=dest.z-v,inward=Math.min(0,dx*nx+dz*nz);
 const ax=dx-inward*nx,az=dz-inward*nz;
 g.rotation.y=Math.atan2(ax||0,az||0);
 g.visible=true;g.userData.play('Walk_Loop');c.state='leave';c.t=5;
 c.exit={nx,nz,dest};
 transferSeat(c,slot,false);
}
function transferSeat(c,slot,boarding){
 const g=c.g;
 if(transfer||!rd.isWebGLRenderer||boarding&&dd2(g.position)>5||P.fuel<=0)return;
 const foot=g.position.clone(),local=bodyG.worldToLocal(foot.clone());
 const side=local.x>=0?1:-1,seat=SEATS[slot];
 const step=bodyG.localToWorld(new T.Vector3(boarding?side*.64:0,0,seat[1]));
 if(!boarding){step.x+=c.exit.nx*.72;step.z+=c.exit.nz*.72}
 step.y=H(step.x,step.z)+.12;
 if(!walkable(foot.x,foot.z,step.x,step.z))return;
 if(!boarding&&((foot.x-step.x)*c.exit.nx+(foot.z-step.z)*c.exit.nz<0))return;
 transfer={c,g,boarding,side,seat,foot,step,t:0,heading:g.rotation.y,
  pelvis:g.userData.model.getObjectByName('pelvis'),duration:boarding?1.85:Math.max(1.32,.6+foot.distanceTo(step)/2.6)};
 P.v=0;g.visible=true;g.userData.always=true;
 g.userData.play(boarding?'Walk_Loop':'Sitting_Idle_Loop');
 if(boarding){const r=riders.find(r=>r.c===c);r.seat.visible=false;if(r.mateSeat)r.mateSeat.visible=false}
 else c.state='dismount';
}
function transferFrame(dt){
 const a=transfer;
 if(!a)return;
 const {c,g,foot,step,side,seat,boarding,duration}=a;
 a.t+=dt;
 const t=clamp(a.t/duration,0,1),u=boarding?t:1-t;
 const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
 a.lift=smooth((u-.52)/.48);
 g.scale.setScalar(1-.19*a.lift);
 g.position.lerpVectors(foot,step,smooth(u/.59));
 const walk=Math.atan2(step.x-foot.x,step.z-foot.z)+(boarding?0:Math.PI);
 const mixAngle=(x,y,f)=>x+Math.atan2(Math.sin(y-x),Math.cos(y-x))*f;
 g.rotation.y=mixAngle(mixAngle(a.heading,walk,smooth(u/.22)),P.h,smooth((u-.27)/.5));
 g.userData.play(u>.61?'Sitting_Idle_Loop':'Walk_Loop',u>.61?1:clamp(foot.distanceTo(step)/(duration*.78),.7,2));
 if(t<1)return;
 g.scale.setScalar(1);g.userData.always=false;g.userData.model.position.y=0;transfer=null;
 if(boarding){g.visible=false;layoutSeats()}
 else{c.state='leave';c.t=5;g.rotation.y=a.heading;g.userData.play('Walk_Loop')}
}
// Le bassin rejoint la selle, la jambe extérieure passe par-dessus.
function transferPose(a){
 const {g,seat,lift,side,pelvis}=a;
 if(!lift||!pelvis)return;
 const arc=Math.sin(Math.PI*lift);
 const leg=g.userData.model.getObjectByName(side>0?'thigh_r':'thigh_l');
 if(leg){leg.rotateZ(-side*.86*arc);leg.rotateX(-.56*arc)}
 const target=bodyG.localToWorld(new T.Vector3(0,seat[0],seat[1]));
 const offset=target.sub(pelvis.getWorldPosition(new T.Vector3())).multiplyScalar(lift);
 g.position.add(offset);g.position.y+=arc*.21;
}
function accept(c,price){closeDlg();const seats=c.seats||1;if(load()+seats>3)return refuse(c,'Il n’y a plus de place.');
 preferShort=true;guidance=null;c.state='ride';const g=c.g;g.visible=false;unsay(g,'ex');
 const r={c,seats,mate:seats===2?c.mate:null,fuelLeft:c.fuel?.rolling,i:g.userData.i,name:c.name,ty:c.ty,dest:c.dest,careTrip:!!c.offerCare,careKept:true,price,haggled:price>(c.first??price),regular:c.rose?'rose':null,parcel:!!c.parcel,metres:0,initialDistance:c.dist,comfort:100,slowT:0,t:0,eta:c.dist/6+25};riders.push(r);layoutSeats();
 // le client a "quitté" son spot : on lui prépare un nouveau corps pour plus tard
 c.state='riding';c.reaction='yes';c.lineTime=1.1;transferSeat(c,r.slot,true);if(!tuto)say(r.seat,r.ty.hurry?'Je suis en retard, allons-y !':'Direction '+r.dest.name+' !','pas',2.6,1.9);beep(660,.08,'square',.06)}
// Une seule voix spontanée à la fois, déclenchée par une situation observable.
let speechDelay=0;
function respond(g,text,passenger=false){
 if(speechDelay>0||dlgOpen||!g.visible)return false;
 say(g,text,passenger?'pas':'',2.6,passenger?1.9:2.5);speechDelay=4;return true;
}
function updClients(dt){speechDelay=Math.max(0,speechDelay-dt);for(const c of clients){c.t-=dt;c.cool-=dt;if(c.state==='riding')continue;const g=c.g;
 if(c.state==='gone'){if(c.t<=0)placeClient(c);continue}
 const dx=g.position.x-P.x,dz=g.position.z-P.z,dist=Math.hypot(dx,dz);
 if(c.state==='wait'){if(dist>230){placeClient(c);continue}
  if(dist>32)c.hailed=false;
  const [fx,fz]=fwd();
  if(!c.hailed&&c.cool<=0&&dist<18&&dist>6&&P.v>1&&P.v<11&&dx*fx+dz*fz>dist*.45&&load()+(c.seats||1)<=3&&!(c.seats===2&&load())&&clearPath(P.x,P.z,g.position.x,g.position.z)){
   c.hailed=respond(g,c.seats===2?c.dest.name+', deux places, '+DUO+' !':'Moto ! Ici, chauffeur !');
  }
  if(P.rep<2&&c.cool<=0&&dist<6&&Math.abs(P.v)<1.6&&!dlgOpen&&!c.declined){c.declined=true;c.cool=16;say(g,'Je vais attendre un autre chauffeur.');continue}
  if(!transfer&&!detour&&!(c.seats===2&&load())&&(!tuto||(!riders.length&&c===tuto.client))&&P.fuel>0&&!dlgOpen&&c.cool<=0&&dist<(tuto?9:6)&&Math.abs(P.v)<1.6&&walkable(g.position.x,g.position.z,P.x,P.z)){c.state='come';c.t=2.2;g.userData.play('Walk_Loop',.9)}}
 else if(c.state==='come'){
  if(dist>(tuto?10:7)||Math.abs(P.v)>2||!walkable(g.position.x,g.position.z,P.x,P.z)){
   c.state='wait';c.cool=2;g.userData.play('Idle_Talking_Loop');continue
  }
  const align=turnTo(g,Math.atan2(-dx,-dz),dt);
  if(dist<1.85){openTalk(c);continue}
  const w=Math.min(1.5*dt*align/dist,1);
  if(!spaceFree(g.position.x-dx*w,g.position.z-dz*w,g)){
   // Un passant barre le chemin : négocier d'où on est plutôt que d'attendre sans fin.
   if(dist<3.2||c.t<=0)openTalk(c);else g.userData.play('Idle_Loop');
   continue;
  }
  g.userData.play(align<.25?'Idle_Loop':'Walk_Loop',align<.25?1:align);
  g.position.x-=dx*w;g.position.z-=dz*w;
  g.position.y=H(g.position.x,g.position.z)+.12;
 }
 else if(c.state==='talk'){if(dist>9){closeDlg();say(g,'Il part comme ça ?!','',2.5);c.state='wait';c.cool=6;g.userData.play('Idle_Talking_Loop');mark(c)}}
 else if(c.state==='leave'){
  const x=g.position.x+Math.sin(g.rotation.y)*1.2*dt,z=g.position.z+Math.cos(g.rotation.y)*1.2*dt;
  const exit=c.exit;
  if(exit&&(roadInfo(x,z).d<0||Math.hypot(x-exit.dest.x,z-exit.dest.z)>=Math.hypot(g.position.x-exit.dest.x,g.position.z-exit.dest.z)))g.userData.play('Idle_Loop');
  else if(walkable(g.position.x,g.position.z,x,z)&&spaceFree(x,z,g))g.position.set(x,H(x,z)+.12,z);
  else g.userData.play('Idle_Loop');
  if(c.t<=0){g.visible=false;c.state='gone';c.t=5}}}}
// passagers pendant la course
const walkers=[];
function updRiders(dt){const n=load(),spd=Math.abs(P.v);
 for(const r of [...riders]){r.t+=dt;const lim=r.ty.hurry?15.3:11.5;
  if(r.careTrip&&r.careKept&&(spd>30/3.6||P.shake>.25)){
   r.careKept=false;say(r.seat,tuto?'Doucement, mes œufs !':'On avait dit doucement !','pas',2.2,1.9);
  }
  if(spd>lim){
   r.comfort-=5*r.ty.care*dt;
   if(!r.fastWarned&&respond(r.seat,'Doucement, chauffeur !',true))r.fastWarned=true;
  }else if(spd<lim-2)r.fastWarned=false;
  if(roadInfo(P.x,P.z,8).d>.5&&spd>3)r.comfort-=3*r.ty.care*dt;
  if(n>=3){
   r.comfort-=2.5*dt;
   if(r.slot===2&&!r.crowdWarned&&respond(r.seat,'On est trop serrés à trois !',true))r.crowdWarned=true;
  }
  if(r.ty.hurry&&r.t>r.eta){
   r.comfort-=2*dt;
   if(!r.lateWarned&&respond(r.seat,'Chauffeur, je suis déjà en retard !',true))r.lateWarned=true;
  }
  // arrivée
  const d=dd2(r.dest.stop);
  if(d<7&&spd<1.6&&clearPath(P.x,P.z,r.dest.stop.x,r.dest.stop.z,.42)){const cf=r.comfort;let gain=r.price,line='Merci chauffeur !',stars=cf>=85?5:cf>=65?4:cf>=45?3:cf>=25?2:1;
   if(r.careTrip&&r.careKept){gain+=50;line=tuto?'Mes œufs sont intacts, merci !':'Merci, tu as tenu parole !';if(tuto)tuto.thanks='Œufs intacts'}
   else if(cf>=85&&!r.careTrip){gain+=r.ty.hurry&&r.t<r.eta?100:50;line=r.ty.hurry&&r.t<r.eta?'Tu es rapide ! Prends 100 de plus.':'Tu roules bien, garde la monnaie !'}
   else if(cf<20){gain=r50(r.price/2);line='Tu m\'as tué ! Je paie la moitié.'}else if(cf<45){gain=Math.max(100,gain-100);line='Tu m\'as secoué ! Je retire 100.'}
   if(r.careTrip&&!r.careKept&&tuto)tuto.thanks='Bonus perdu';
   const prepaid=r.advance||0,earned=gain;
   gain=Math.max(0,gain-prepaid);
   const {net,repaid}=collect(gain);gain=net;
   P.rides++;P.rep=clamp(P.rep*.75+stars*.25,1,5);showRep();if(!tuto)toast(`<b>+${gain} FCFA</b>${prepaid?fmt(prepaid)+" déjà avancés<br>":""}${repaid?fmt(repaid)+" remboursés"+(P.ownerDebt?" · reste "+fmt(P.ownerDebt):"")+"<br>":""}${esc(r.name)} ${'⭐'.repeat(stars)}<br>« ${esc(line)} »`,3.4);beep(880,.1,'square',.07);setTimeout(()=>beep(1175,.12,'square',.07),110);
   riders.splice(riders.indexOf(r),1);layoutSeats();
   // il descend et marche vers le lieu (corps « libre » d'un client)
   const c=r.c,g=c.pool[r.i];c.g=g;leaveAtStop(c,r.dest,r.slot);if(!tuto)say(g,line,'',3);
   careerEvent({type:'ride',earned,comfort:cf,dest:r.dest.k,haggled:r.haggled,regular:r.regular,parcel:r.parcel,rep:P.rep,price:r.price})}}}
// ---------- police : contrôle devant les vrais postes (surcharge = amende)
const COPS=[];
function barrier(road,k,name){
 const r=road,[x,z,tx,tz]=sidePos(r,k,1,r.w/2+1.4);if(!walkable(x,z,x,z))return false;
 const set=new T.Group();sc.add(set);
 const g=person(3,'Idle_Loop');g.position.set(x,H(x,z)+.1,z);g.rotation.y=Math.atan2(tz,-tx);set.add(g);const hd=BL.models[3].scene.userData.head,hr=hd?hd.r[0]*1.08*1.12:.34,cap=new T.Mesh(new T.CylinderGeometry(hr*.94,hr,.22,14),toon(0x23395d));cap.position.y=hd?(hd.c[1]+hd.r[1]*.78)*1.08:2.12;g.add(cap);
 const cone=new T.Mesh(new T.ConeGeometry(.25,.7,10),toon(0xff6a1a));for(const s of[-1,1]){const k=cone.clone();k.position.set(x+tx*2.5*s-tz*.8,H(x,z)+.35,z+tz*2.5*s+tx*.8);set.add(k)}
 const index=COPS.length,on=manned(index,P.minutes);set.visible=on;
 // Pas de contrôle surprise quand la partie commence à côté d'un poste.
 COPS.push({g,set,x,z,name,on,zone:r.w/2+7,armed:Math.hypot(x-P.x,z-P.z)>60,next:0});return true;
}
for(const p of POIS.filter(p=>p.k==='police')){const ri=roadInfo(p.x,p.z,40);if(ri.s&&ri.d<=30&&ri.s[3].cls<=3)barrier(ri.s[3],ri.s[4],p.name)}
// Deux barrages de plus sur les grands axes, toujours aux mêmes endroits.
{let extra=0;for(const r of ROADS){
 if(extra===2)break;if(r.cls>2||r.pts.length<6)continue;
 const k=r.pts.length>>1,[x,z]=r.pts[k];
 if(Math.hypot(x-MARKET.x,z-MARKET.z)<220||Math.hypot(x-MARKET.x,z-MARKET.z)>520||COPS.some(c=>Math.hypot(c.x-x,c.z-z)<250))continue;
 if(barrier(r,k,'Barrage'))extra++;
}}
function nextBarrier(range=90){
 if(tuto)return null;
 const [fx,fz]=fwd();let best=null;
 for(const c of COPS){
  const dx=c.x-P.x,dz=c.z-P.z,d=Math.hypot(dx,dz);
  if(c.on&&c.armed&&P.minutes>=c.next&&d<range&&dx*fx+dz*fz>0&&(!best||d<best.d))best={c,d};
 }
 return best;
}
const dropThird=add('button',{id:'dropThird',class:'card'},'Faire descendre le 3ᵉ');
dropThird.hidden=true;
dropThird.onclick=()=>{
 const r=load()>2&&riders.at(-1);if(!r||dlgOpen)return;
 const due=Math.max(0,r50(r.price/2)-(r.advance||0));collect(due);
 riders.pop();layoutSeats();
 const c=r.c,g=c.pool[r.i];c.g=g;besideBike(g);g.visible=true;g.rotation.y=P.h+Math.PI/2;g.userData.play('Walk_Loop');c.state='leave';c.t=6;
 say(g,'Bon, je finis à pied. Je paie la moitié.','',3);saveTown();
};
function policeStop(c,verdict){
 P.v=0;settling=true;Object.keys(K).forEach(k=>K[k]=0);joyX=joyY=0;
 const leave=()=>{settling=false;closeDlg();saveTown()};
 const settle=cost=>{if(P.money<cost)return;pay(-cost);careerEvent({type:'control',ok:false});leave();toast('<b style="color:#c0392b">-'+cost+' FCFA</b>Circule, et respecte la règle.')};
 const refuse=()=>{
  P.rep=Math.max(1,P.rep-.5);showRep();takeTime(20);leave();
  toast('<b style="color:#c0392b">20 min perdues</b>L’agent te fait attendre au bord de la route.',3.4);
 };
 const ask=(line,cost,more)=>{
  const choices=[];
  if(P.money>=cost)choices.push({t:'Payer '+fmt(cost),f:()=>settle(cost)});
  if(more)choices.push({t:'Négocier',c:'alt',f:()=>ask('« Bon. Donne '+bargain(P.rep)+' et on n’en parle plus. »',bargain(P.rep),false)});
  choices.push({t:'Refuser et attendre',c:'no',f:refuse});
  dialog(support,c.name,line+(P.money<cost?' <small>Tu n’as pas '+fmt(cost)+'.</small>':''),choices);
 };
 ask('« '+verdict.reason+' Amende : '+verdict.fine+' francs. »',verdict.fine,true);
}
function checkBarriers(){
 if(tuto)return;
 for(const [i,c] of COPS.entries()){
  const d=Math.hypot(c.x-P.x,c.z-P.z);
  if(d>80){c.on=manned(i,P.minutes);c.set.visible=c.on}
  if(d>60)c.armed=true;
  if(!c.on||!c.armed||P.minutes<c.next||d>c.zone||Math.abs(P.v)<.5)continue;
  c.armed=false;c.next=P.minutes+120;
  const verdict=inspect({riders:load(),speed:Math.abs(P.v)});
  if(!verdict.ok)return policeStop(c,verdict);
  say(c.g,'Papiers en règle. Bonne route !','',3,2.6);toast('<b>Contrôle en règle</b>',2);
  careerEvent({type:'control',ok:true});return;
 }
}
// ---------- mairie : agents, enlèvement, fourrière et cagnotte
const AGENTS=Array.from({length:3},()=>{
 const g=person(3,'Idle_Loop');g.visible=false;sc.add(g);
 g.traverse(o=>{
  if(!o.isMesh||o.name.endsWith('_ink'))return;
  const tint=m=>{if(!/Tee/i.test(m.name))return m;const v=m.clone();v.map=null;v.color.setHex(0x1f8a4c);return v};
  o.material=Array.isArray(o.material)?o.material.map(tint):tint(o.material);
 });
 const cap=new T.Mesh(new T.CylinderGeometry(.32,.36,.22,12),toon(0x145c33));cap.position.y=2.12;g.add(cap);
 return {g,zone:null};
});
const zoneAlert=add('div',{id:'zoneAlert',class:'card',role:'status'});zoneAlert.hidden=true;
let zoneLeft=GRACE,whistled=false,patrol=0;
function placeAgents(){
 const near=onDuty(P.minutes)?ZONES.filter(z=>z.post).map(z=>({z,d:Math.hypot(z.x-P.x,z.z-P.z)})).filter(o=>o.d<130).sort((a,b)=>a.d-b.d).slice(0,AGENTS.length).map(o=>o.z):[];
 for(const a of AGENTS)if(!near.includes(a.zone)){a.zone=null;a.g.visible=false}
 for(const zone of near){
  if(AGENTS.some(a=>a.zone===zone))continue;
  const a=AGENTS.find(a=>!a.zone),{x,z,h}=zone.post;
  a.zone=zone;a.g.position.set(x,H(x,z)+.1,z);a.g.rotation.y=h;a.g.visible=true;
 }
}
function watchZones(dt){
 if((patrol-=dt)<=0){patrol=.5;placeAgents()}
 if(dlgOpen===support||adviser||settling||P.impound)return;
 const zone=!tuto&&onDuty(P.minutes)?inZone(P.x,P.z):null,stopped=Math.abs(P.v)<.3;
 zoneLeft=watchStop(zoneLeft,{inside:!!zone,stopped},dt);
 zoneAlert.hidden=!zone;
 if(!zone){whistled=false;return}
 const html='🚫 Arrêt interdit · '+esc(zone.name)+(zoneLeft<GRACE?'<b>'+Math.ceil(zoneLeft)+' s avant la fourrière</b>':'<small>Dépose et repars</small>');
 if(zoneAlert.innerHTML!==html)zoneAlert.innerHTML=html;
 zoneAlert.classList.toggle('hot',stopped);
 if(!stopped)whistled=false;
 else if(!whistled){
  whistled=true;beep(2350,.18,'square',.07);setTimeout(()=>beep(2350,.35,'square',.07),230);
  const agent=AGENTS.find(a=>a.zone===zone);
  if(agent){const g=agent.g;g.rotation.y=Math.atan2(P.x-g.position.x,P.z-g.position.z);say(g,pick(['Eh benskin ! On ne stationne pas ici !','Circule, ou je prends la moto !','Tu as vu le panneau ?']),'',3,2.6)}
 }
 if(zoneLeft<=0)impound(zone);
}
function impound(zone){
 P.v=0;settling=true;zoneAlert.hidden=true;zoneLeft=GRACE;
 Object.keys(K).forEach(k=>K[k]=0);joyX=joyY=0;
 if(dlgOpen){if(clients.includes(dlgOpen))Object.assign(dlgOpen,{state:'wait',cool:8});closeDlg()}
 let half=0;const left=load();
 for(const r of riders){
  const due=Math.max(0,r50(r.price/2)-(r.advance||0));half+=due;collect(due);
  Object.assign(r.c,{state:'gone',t:3});
 }
 riders.splice(0);layoutSeats();chosenRider=null;detour=null;guidance=null;
 P.impound={zone:zone.name,left,half,since:0,gifts:null};
 saveTown();showImpound();
}
function showImpound(){
 settling=true;toastT=0;$('toast').classList.remove('on');
 if(engine)engine.g.gain.value=0;if(gravelSound)gravelSound.gain.gain.value=0;
 $('impound')?.remove();
 add('section',{id:'impound',role:'dialog','aria-label':'Moto à la fourrière'},'<article class="card"><h1>🚫 Moto à la fourrière</h1><p id="towWhy"></p><div id="fund" hidden><b>La cagnotte du quartier</b><div class="sum"><i id="fundBar"></i></div><p id="fundSum"></p><ul id="gifts" aria-live="polite"></ul></div><p id="towBill"></p><div class="row" id="towDo"></div></article>');
 renderImpound();$('towDo').querySelector('button')?.focus();
}
function renderImpound(){
 const t=P.impound,got=t.gifts?raised(t.gifts,t.since):0,{own,debt}=bill(got,P.money);
 const done=t.gifts&&(got>=FINE||t.since>=DAY);
 $('towWhy').innerHTML='La mairie l’a prise en zone interdite : <b>'+esc(t.zone)+'</b>. Il faut <b>'+fmt(FINE)+'</b> pour la reprendre.'+(t.left&&!t.gifts?'<br>'+(t.left>1?'Tes clients descendent et paient':'Ton client descend et paie')+' la moitié : '+fmt(t.half)+'.':'');
 $('fund').hidden=!t.gifts;
 if(t.gifts){
  $('fundBar').style.width=100*got/FINE+'%';
  $('fundSum').textContent=fmt(got)+' sur '+fmt(FINE)+' · '+P.rep.toFixed(1)+' ★ · '+(done?(got>=FINE?'Le compte est bon !':'Le quartier a donné ce qu’il pouvait.'):$('clock').textContent);
  $('gifts').innerHTML=t.gifts.filter(g=>g.at<=t.since).slice(-4).reverse().map(g=>'<li><b>'+esc(g.name)+' · '+fmt(g.amount)+'</b> « '+esc(g.text)+' »</li>').join('')||'<li>Le message passe dans le quartier…</li>';
 }
 $('towBill').textContent=!t.gifts?'Tu as '+fmt(P.money)+' en poche.':got>=FINE?'':[own&&'De ta poche : '+fmt(own),debt&&'Avance du propriétaire : '+fmt(debt)+', remboursée avec la moitié de chaque course'].filter(Boolean).join(' · ')+'.';
 const choices=[];
 if(!t.gifts)choices.push({t:'Lancer la cagnotte du quartier',f:()=>{t.gifts=fund(P.rep,career.regulars.rose);t.since=1;saveTown();renderImpound()}});
 else if(!done)choices.push({t:'Attendre 1 h',c:'alt',f:()=>passImpound(60)});
 if(t.gifts||debt<=POCKET)choices.push({t:got>=FINE?'Reprendre la moto':debt?'Reprendre avec '+fmt(debt)+' de dette':'Payer '+fmt(own)+' et reprendre',c:t.gifts&&done?'':'alt',f:releaseBike});
 // Ne pas recréer les boutons à chaque image : un appui en cours serait perdu.
 const row=$('towDo'),key=choices.map(c=>c.t).join('|');
 if(row.dataset.key!==key){
  row.dataset.key=key;row.innerHTML=choices.map(c=>'<button class="t '+(c.c||'')+'">'+esc(c.t)+'</button>').join('');
 }
 row.querySelectorAll('button').forEach((b,i)=>b.onclick=choices[i].f);
}
function passImpound(minutes){
 const t=P.impound,before=raised(t.gifts,t.since);
 if(before>=FINE||t.since>=DAY)return;
 const step=Math.min(minutes,DAY-t.since);t.since+=step;updateDay(step);
 if(raised(t.gifts,t.since)>before){beep(990,.08,'square',.05);saveTown()}
 renderImpound();
}
// La moto est rendue à la Voirie municipale, sur la rue la plus proche d'où l'on peut repartir.
function poundSpot(){
 const yard=POIS.find(p=>p.k==='townhall')||MARKET,spots=[];
 gnear(RG,yard.x,yard.z,160,v=>{if(v[3].cls<=4)spots.push(v)});
 spots.sort((a,b)=>Math.hypot(a[0]-yard.x,a[1]-yard.z)-Math.hypot(b[0]-yard.x,b[1]-yard.z));
 return spots.find(([x,z])=>!inZone(x,z,6)&&clearPath(x,z,x,z,.9)&&streets.plan(x,z,MARKET));
}
function releaseBike(){
 const t=P.impound,got=t.gifts?raised(t.gifts,t.since):0,{own,debt}=bill(got,P.money);
 if(own)pay(-own);
 P.ownerDebt+=debt;P.impound=null;
 const spot=poundSpot();
 if(spot){const [x,z,,road,k]=spot,[tx,tz]=tangent(road,k);Object.assign(P,{x,z,h:Math.atan2(tx,tz),v:0,steer:0})}
 updateDay(30);
 // Pas de versement au propriétaire pour les jours passés à la fourrière.
 P.dueDay=Math.max(P.dueDay,Math.floor(P.minutes/DAY)+1);
 $('impound').remove();settling=false;camInit=false;stationCheck=null;pumpLock=null;last=performance.now();
 toast('<b>Moto récupérée</b>'+(debt?'Le propriétaire a avancé '+fmt(debt)+'.':got?'Merci le quartier !':'Attention aux panneaux.'),3.6);
 saveTown();
}
const taxis=[];
// Raccorder les tronçons au carrefour et privilégier la continuité de la voie.
function followStreet(t,hx,hz){
 const [x,z]=t.r.pts[t.dir===1?t.r.pts.length-1:0];
 let best=null,score=-2;
 gnear(RG,x,z,.2,s=>{
  const r=s[3],k=s[4];
  if(r===t.r||r.cls>4||Math.hypot(s[0]-x,s[1]-z)>.15)return;
  for(const dir of [1,-1]){
   if(dir<0&&r.oneway||!r.pts[k+dir])continue;
   const [tx,tz]=tangent(r,k);
   const rating=dir*(hx*tx+hz*tz)-r.cls*.04+R()*.16;
   if(rating>score){best={r,k,dir};score=rating}
  }
 });
 if(best)Object.assign(t,best);
 else if(!t.r.oneway){t.dir*=-1;t.k=clamp(t.k,0,t.r.pts.length-1.001)}
 else return false;
 t.cur=Math.min(t.cur,4);
 return true;
}

function motoTaxi(index){
 const g=new T.Group(),{moto,wheels,fork}=makeBike(index);
 g.add(moto);g.userData.motorbike=true;g.userData.wheels=wheels;
 const driver=person(index%2?1:3,'Driving_Loop',true);
 driver.traverse(o=>{
  if(!o.isMesh||o.name.endsWith('_ink'))return;
  const vest=mat=>{
   if(!/tee/i.test(mat.name))return mat;
   const v=mat.clone();v.map=null;v.color.setHex(index%2?0xffd234:0xe68528);return v;
  };
  o.material=Array.isArray(o.material)?o.material.map(vest):vest(o.material);
 });
 g.add(driver);seatAt(driver,1.12,-.32);driver.userData.fit=BL.fitToBike(T,driver,g,fork);
 if(!MOB&&index%2===0){
  const client=person(index%5,'Sitting_Idle_Loop',true);sitPassenger(client,g,0);
 }
 sc.add(g);return g;
}

function car(){
 const g=new T.Group();
 const type=['taxi','sedan','taxi','van','suv','hatchback-sports'][taxis.length%6];
 const car=BL.fleet[type].clone();
 const bounds=new T.Box3().setFromObject(car);
 const scale=4.3/(bounds.max.z-bounds.min.z);
 car.scale.setScalar(scale);car.position.y=-bounds.min.y*scale;
 g.userData.wheels=[];
 car.traverse(o=>{if(/^wheel-(front|back)-/.test(o.name))g.userData.wheels.push(o)});
 g.add(car);sc.add(g);return g
}
function placeTaxi(t){const s=roadSpot(24,145,3);if(!s){t.g.visible=false;return}Object.assign(t,{r:s[3],k:s[4],dir:s[3].oneway?1:R()<.5?1:-1,sp:7+R()*3,cur:0,cd:0,fresh:true,stuck:0});t.g.visible=true}
for(let n=0;n<(MOB?8:12);n++){
 const t={g:n%3===1?motoTaxi(n):car()};
 taxis.push(t);placeTaxi(t)
}
function updTaxis(dt){for(const t of taxis){if(!t.g.visible){placeTaxi(t);continue}const g=t.g,dx=P.x-g.position.x,dz=P.z-g.position.z,dist=Math.hypot(dx,dz);if(dist>280){placeTaxi(t);continue}t.cd-=dt;
 const hx=Math.sin(g.rotation.y),hz=Math.cos(g.rotation.y),ahead=dx*hx+dz*hz,lat=Math.abs(dx*hz-dz*hx),block=ahead>0&&ahead<9&&lat<2.6;
 const coming=(o,margin,range)=>{
  if(!o?.visible||o===g)return false;
  const x=o.position.x-g.position.x,z=o.position.z-g.position.z,d=x*hx+z*hz;
  return d>0&&d<range&&Math.abs(x*hz-z*hx)<margin;
 };
 const yieldWay=peds.some(p=>coming(p.g,1.65,5+t.cur*1.1))||
  clients.some(c=>coming(c.g,1.65,5+t.cur*1.1))||
  taxis.some(other=>coming(other.g,2,7+t.cur*1.3));
 t.cur=lerp(t.cur,block||yieldWay?0:t.sp,Math.min(1,dt*(block||yieldWay?5:1)));if(block&&t.cd<=0&&dist<12){say(g,pick(['Pim pim ! Pousse-toi !','Benskin, la route n\'est pas à toi !','Tchuip !']),'',2.4,2.6);beep(330,.25,'square',.08);t.cd=5}
 const advance=t.cur*dt;
 if(t.k+t.dir*.35<=0||t.k+t.dir*.35>=t.r.pts.length-1){
  if(!followStreet(t,hx,hz)){t.cur=0;if(dist>50)placeTaxi(t);continue}
 }
 const k=clamp(t.k+t.dir*.35,0,t.r.pts.length-1.001);
 const[aimX,aimZ,tx,tz]=sidePos(t.r,k,-t.dir,t.r.w*.25);
 const w=t.fresh?1:Math.min(1,advance/(Math.hypot(aimX-g.position.x,aimZ-g.position.z)||1));
 const x=lerp(g.position.x,aimX,w),z=lerp(g.position.z,aimZ,w);
 const yaw=Math.atan2(tx*t.dir,tz*t.dir),diff=Math.atan2(Math.sin(yaw-g.rotation.y),Math.cos(yaw-g.rotation.y));
 const h=t.fresh?yaw:g.rotation.y+clamp(diff,-dt*1.9,dt*1.9);
 const ux=Math.sin(h),uz=Math.cos(h),two=g.userData.motorbike;
 if(!clearPath(x-ux*(two?.85:1.65),z-uz*(two?.85:1.65),x+ux*(two?.85:1.65),z+uz*(two?.85:1.65),two?.42:.95)){
  t.cur=0;t.stuck+=dt;
  if(t.fresh||dist>48&&t.stuck>2){t.g.visible=false;placeTaxi(t)}
  continue;
 }
 t.fresh=false;t.stuck=0;t.k=lerp(t.k,k,w);
 g.position.set(x,two?surfaceHeight(x,z)+.044:H(x,z)+.15,z);
 g.rotation.set(-Math.atan2(H(x+ux,z+uz)-H(x-ux,z-uz),2),h,two?lerp(g.rotation.z,clamp(-diff*t.cur*.08,-.24,.24),1-Math.exp(-8*dt)):0,'YXZ');
 for(const wheel of g.userData.wheels)wheel.rotateX(advance/.38);
 if(!adviser&&!transfer&&!dlgOpen&&dist<(two?1.45:2.6)&&Math.abs(P.v)+t.cur>2){const l=dist||1;if(!blocked(P.x+dx/l*.8,P.z+dz/l*.8)){P.x+=dx/l*.8;P.z+=dz/l*.8;}P.v=-1.5;P.shake=.5;beep(120,.2,'sawtooth',.15);for(const r of riders)r.comfort-=20;if(riders[0])say(riders[0].seat,'Aïe ! Mon dos !','pas',2.6,1.9)}}}
// vendeuses du marché
for(let n=0;n<3;n++){const g=person((n*2)%5,n===1?'Dance_Loop':'Idle_Talking_Loop');g.visible=false;for(let t=0;t<40;t++){const a=R()*6.283,d=6+R()*30,x=MARKET.x+Math.cos(a)*d,z=MARKET.z+Math.sin(a)*d;if(!inBuilding(x,z,.6)&&roadInfo(x,z,8).d>.5){g.position.set(x,H(x,z)+.1,z);g.rotation.y=R()*6;g.visible=true;break}}sc.add(g)}
// Zone peinte plaquée sur le relief et panneau sur le bas-côté.
const beacon=new T.Group();beacon.visible=false;sc.add(beacon);
const paint=doc.createElement('canvas');paint.width=128;paint.height=384;
{
 const g=paint.getContext('2d');
 g.fillStyle='#12473c';g.fillRect(0,0,128,384);
 g.strokeStyle='#ffdb38';g.lineWidth=10;g.strokeRect(6,6,116,372);
 g.fillStyle='#fff9d9';
 for(const y of [26,54,312,340])g.fillRect(23,y,82,16);
 g.translate(64,192);g.rotate(-Math.PI/2);g.font='900 53px sans-serif';
 g.textAlign='center';g.textBaseline='middle';g.fillText('ARRÊT',0,2);
}
const bay=new T.Mesh(new T.PlaneGeometry(1.55,4.8,3,12).rotateX(-Math.PI/2),
 new T.MeshBasicMaterial({map:new T.CanvasTexture(paint),polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}));
const pole=new T.Mesh(new T.CylinderGeometry(.066,.086,2.9,10),toon(0xffcb27));
const panel=doc.createElement('canvas');panel.width=256;panel.height=128;
{
 const g=panel.getContext('2d');
 g.fillStyle='#133e31';g.fillRect(0,0,256,128);
 g.lineWidth=9;g.strokeStyle='#ffcf26';g.strokeRect(6,6,244,116);
 g.font='900 60px sans-serif';g.textAlign='center';g.fillStyle='#fff8dc';g.fillText('ARRÊT',128,85);
}
const sign=new T.Mesh(new T.PlaneGeometry(2,1),new T.MeshBasicMaterial({map:new T.CanvasTexture(panel)}));
beacon.add(bay,pole,sign);
function showStop(stop){
 beacon.visible=!!stop;
 if(!stop)return;
 if(beacon.userData.stop!==stop){
  beacon.userData.stop=stop;
  const {x,z,h}=stop,{nx,nz}=curbs.get(stop)||{nx:Math.cos(h),nz:-Math.sin(h)};
  const y=surfaceHeight(x,z);
  beacon.position.set(x,y,z);bay.rotation.y=h;
  const p=bay.geometry.attributes.position;
  for(let i=0;i<p.count;i++){
   const u=p.getX(i),v=p.getZ(i),s=Math.sin(h),c=Math.cos(h);
   p.setY(i,surfaceHeight(x+c*u+s*v,z-s*u+c*v)-y+.055);
  }
  p.needsUpdate=true;bay.geometry.computeBoundingSphere();
  pole.position.set(nx*1.5,1.45,nz*1.5);
  sign.position.set(nx*1.5,2.95,nz*1.5);
 }
 sign.quaternion.copy(cam.quaternion);
}
// ---------- klaxon
// Réponse du conducteur à un passant imprudent : 😤 ou I. Pour rire, sans effet sur l'argent ni la note.
const insult=add('button',{id:'insult',class:'card',title:'Insulter le passant (I)','aria-label':'Insulter le passant'},'😤');insult.hidden=true;
function rudeWalker(){
 if(!P.started||paused||ended||settling||tuto||dlgOpen||adviser||expanded)return null;
 let found=null,best=14;
 for(const p of peds){
  if(!(p.fault>0)||!p.g.visible||p.state==='stun')continue;
  const a=p.g.position,d=Math.hypot(a.x-P.x,a.z-P.z);
  if(d<best&&clearPath(P.x,P.z,a.x,a.z)){best=d;found=p}
 }
 return found;
}
function scold(){
 const p=rudeWalker();if(!p)return null;
 for(const r of riders)unsay(r.seat,'pas');speechDelay=3;
 say(walking?walker:rider,pick(INSULTS[p.kind]),'moi',2.6,2.1);beep(190,.09,'square',.07);
 if(p.kind==='cross')p.cs=3;else{p.state='look';p.t=1.4;p.g.userData.play('Idle_Talking_Loop')}
 p.fault=0;p.careless=false;p.reply=1.2;insult.hidden=true;
 return p;
}
insult.onclick=scold;
addEventListener('keydown',e=>{if(!e.repeat&&e.code==='KeyI')scold()});
function horn(){if(ended||adviser||dlgOpen===support)return;beep(520,.16,'square',.1);setTimeout(()=>beep(440,.2,'square',.1),170);if(!P.started)return;const[fx,fz]=fwd();
 let nearest=null,best=16;
 for(const o of [...peds,...clients]){
  if(!o.g?.visible||!['walk','cross','look','wait'].includes(o.state))continue;
  const dx=o.g.position.x-P.x,dz=o.g.position.z-P.z,d=Math.hypot(dx,dz);
  if(dx*fx+dz*fz<0||d>best||!clearPath(P.x,P.z,o.g.position.x,o.g.position.z))continue;
  if(o.state!=='wait'&&Math.abs(dx*fz-dz*fx)>2.8)continue;
  best=d;nearest=o;
 }
 if(!nearest)return;
 if(nearest.state==='wait'){nearest.hailed=respond(nearest.g,'Ici, chauffeur !')||nearest.hailed;return}
 if(nearest.state==='cross')nearest.cs=3;
 else nearest.ex=1.1;
 respond(nearest.g,nearest.state==='cross'?'Je traverse !':'J’ai entendu !');
}
// ---------- conduite (le poids des passagers compte)
function blocked(x,z){
 const [fx,fz]=fwd(),s=Math.sign(P.v)||1,qx=x+fx*.9*s,qz=z+fz*.9*s;
 // Balayage du centre, puis de toute la moto, même en virage ou en l'air.
 if(!clearPath(P.x,P.z,x,z,.49)||!clearPath(x-fx*.9,z-fz*.9,x+fx*.9,z+fz*.9,.49))return true;
 return waterDist(qx,qz)<3.2&&roadInfo(qx,qz,8).d>0;
}
// Une seconde active vaut une minute locale. Le temps de pause ne se rattrape pas.
const headlight=new T.SpotLight(0xffe7b3,0,32,.51,.48,1);
headlight.position.set(0,1.25,1.15);headlight.target.position.set(0,0,11);
bike.add(headlight,headlight.target);
const nightFog=new T.Color(0x253550),nightHills=new T.Color(0x253246);
let displayedMinute=-1;
function updateDay(elapsed){
 P.minutes+=elapsed;
 const minute=Math.floor(P.minutes);
 if(displayedMinute===minute)return;
 displayedMinute=minute;
 const h=Math.floor(minute/60)%24,m=minute%60;
 $('clock').textContent='J'+(1+Math.floor(minute/1440))+' · '+String(h).padStart(2,'0')+' h '+String(m).padStart(2,'0');
 const phase=(minute%1440-360)*Math.PI/720;
 const light=clamp(.62+Math.sin(phase)*2.5,0,1);
 const dusk=clamp(1-Math.abs(Math.sin(phase))*3,0,1);
 sun.intensity=.12+.83*light;
 ambient.intensity=.38+.42*light;
 ambient.color.setHex(0x8698db).lerp(dayAmbient,light);
 sun.color.setHex(0xffe5bd).lerp(sunset,dusk);
 SUN.set(-170*Math.cos(phase),65+135*Math.max(0,Math.sin(phase)),-85);
 sky.material.uniforms.day.value=light;
 sky.material.uniforms.dusk.value=dusk;
 hills.material.color.setHex(0xb5b47a).lerp(nightHills,1-light);
 sc.fog.color.setHex(0xffd99a).lerp(nightFog,1-light);
 if(!rd.isWebGLRenderer)rd.domElement.style.filter='brightness('+(.58+.42*light)+')';
}
let walking=false,stationGoal=null,stationCheck=null,pushSide=1;
const arm={};
for(const side of ['l','r'])arm[side]=['upperarm','lowerarm','hand'].map(id=>walker.userData.model.getObjectByName(id+'_'+side));
const handTarget=new T.Vector3(),elbowPos=new T.Vector3(),handPos=new T.Vector3(),axis=new T.Vector3(),aim=new T.Vector3(),change=new T.Quaternion(),parentQ=new T.Quaternion();
function grip(){
 bodyG.updateWorldMatrix(true,false);
 // Une main sur le guidon, l’autre sur la poignée de selle du même côté.
 for(const side of ['r','l']){
  const [upper,lower,hand]=arm[side];
  if(!upper||!lower||!hand)continue;
  const front=(side==='l')===(pushSide===1);
  if(front)fork.localToWorld(handTarget.set(pushSide*.32,1.432,-.37));
  else handTarget.set(pushSide*.228,.98,-.38).applyMatrix4(bodyG.matrixWorld);
  for(let i=0;i<10;i++)for(const joint of [lower,upper]){
   joint.getWorldPosition(elbowPos);hand.getWorldPosition(handPos);
   axis.subVectors(handPos,elbowPos).normalize();aim.subVectors(handTarget,elbowPos).normalize();
   change.setFromUnitVectors(axis,aim);
   joint.parent.getWorldQuaternion(parentQ);
   joint.quaternion.premultiply(parentQ.clone().invert().multiply(change).multiply(parentQ));
  }
 }
}
function reachableStation(){
 let best=null;
 for(const f of FUEL){
  const plan=streets.plan(P.x,P.z,f);
  if(plan&&(!best||plan.short.length<best.plan.short.length))best={f,plan};
 }
 return best;
}
function stationTarget(){
 if(!stationCheck||Math.hypot(P.x-stationCheck.x,P.z-stationCheck.z)>35){
  stationGoal=reachableStation()?.f||null;stationCheck={x:P.x,z:P.z};
 }
 return stationGoal;
}
// La pente signée est mesurée dans la direction de la moto sur huit mètres.
const uphillLimit=.03;
function grade(){
 const [fx,fz]=fwd();
 return gradient(H(P.x-4*fx,P.z-4*fz),H(P.x+4*fx,P.z+4*fz),8);
}

function broke(){return !P.errand&&!P.impound&&P.money<=0&&P.fuel<=0}
function gameOver(reason=""){
 if(reason)P.loss=reason;
 if(ended)return;
 ended=true;P.v=0;
 $('money').textContent=fmt(P.money);$('fuelPct').textContent=Math.ceil(P.fuel)+'%';$('fuelbar').style.width=P.fuel+'%';$('kmh').textContent='0';
 if(engine)engine.g.gain.value=0;
 AC?.suspend();saveTown();
 document.body.classList.add('finished');
 const result=add('section',{id:'result',role:'dialog','aria-label':'Partie terminée'},
  '<article><small>MVOG-MBI · JOUR '+(1+Math.floor(P.minutes/1440))+'</small><h1>Partie terminée</h1><p>'+esc(P.loss||'Plus d’essence et plus d’argent pour repartir.')+'</p><strong>'+P.rides+' course'+(P.rides===1?'':'s')+' · '+P.rep.toFixed(1)+' ★</strong><p>Tu gardes ton grade : '+esc(GRADES[career.grade].name)+'.</p><button id="restart">Recommencer</button></article>');
 $('restart').onclick=()=>{
  writeSave(null);
  P.started=false;location.reload();
 };
 $('restart').focus();
}
// Un accord porte sur la distance réellement parcourue, jamais sur le trajet restant.
function hillFare(){
 P.v=0;settling=true;
 const r=riders[0],advance=r.advance||0;
 const fraction=clamp((r.metres||0)/Math.max(1,r.initialDistance||r.eta*6-150),0,1);
 const fair=Math.min(r.price,r50(r.price*fraction));
 const offer=Math.max(0,fair-(r.comfort<55||r.ty.hurry?50:0));
 const counter=Math.min(r.price,offer+50);
 function settle(price){
  const due=price-advance;
  collect(due);riders.shift();layoutSeats();
  const c=r.c,g=c.pool[r.i];c.g=g;besideBike(g);
  g.visible=true;g.rotation.y=P.h+Math.PI/2;g.userData.play('Walk_Loop');
  c.state='leave';c.t=7;
  say(g,price?'Merci, je vais continuer à pied.':'Je vais prendre une autre moto.','',3);
  if(chosenRider===r)chosenRider=null;
  saveTown();
  if(P.loss||broke()){gameOver();return}
  if(riders.length){hillFare();return}
  settling=false;exitFuel();fuelOptions();
 }
 const info='Montée de '+Math.round(grade()*100)+' % · '+Math.round(r.metres||0)+' m parcourus sur '+Math.round(r.initialDistance||r.eta*6-150)+' m.'+(advance?' Avance à déduire : '+fmt(advance)+'.':'');
 const choices=[{t:offer?'Accepter '+fmt(offer):'Le laisser partir',f:()=>settle(offer)}];
 if(counter>offer)choices.push({t:'Demander '+fmt(counter),f:()=>{
  const agree=counter<=fair||(fraction>.25&&P.rep>=4&&r.comfort>=75);
  const final=agree?counter:offer;
  fuelPrompt(r.name,agree?'Bon, prends '+fmt(final)+'. Je vais continuer à pied.':'Chauffeur, on n’est même pas arrivé ! '+(final?'Je laisse '+fmt(final)+', pas plus.':'Je ne paie pas pour ça.'),[
   {t:'Conclure · '+fmt(final),f:()=>settle(final)},
   {t:'Laisser partir sans payer',c:'alt',f:()=>settle(0)}
  ]);
 }});
 if(offer>0)choices.push({t:'Laisser partir sans payer',c:'alt',f:()=>settle(0)});
 fuelPrompt(r.name,'« On ne va pas pousser à deux dans la côte ! Je descends ici. '+(offer?'Je te laisse '+fmt(offer)+'.':'On vient à peine de partir.')+' »<br>'+info,choices);
}

let wasDry=false,parked=true;
function updatePushing(){
 const empty=P.fuel<=0,changed=empty!==wasDry,first=empty&&changed;
 wasDry=empty;
 if(!empty){P.coasting=false;delete P.blockDry}
 if(first&&!P.coasting){P.v=0;stationCheck=null;detour=null}
 const foot=empty&&!P.coasting;
 if(foot!==walking||changed){
  walking=foot;
  rider.visible=!foot;walker.visible=foot;
  const gaz=$('gaz');
  gaz.textContent=foot?'POUSSER':empty?'LIBRE':'GAZ';
  gaz.setAttribute('aria-label',foot?'Pousser la moto':empty?'Roue libre, moteur coupé':'Gaz');
  gaz.classList.toggle('pushing',empty);
  saveTown();
 }
 headlight.intensity=empty?0:2.8*(1-sky.material.uniforms.day.value);
 const slope=grade();
 if(foot&&!P.errand&&!dlgOpen&&!settling&&!adviser&&!transfer&&riders.length&&slope>=uphillLimit)hillFare();
 else if(first&&!P.coasting&&!dlgOpen)fuelOptions();
 saddle.hidden=!empty||!!dlgOpen||!!transfer||!!adviser||settling||expanded||
  (foot?!canMount(slope):!canDismount(P.v));
 if(!saddle.hidden){
  const label=(foot?'Monter en selle':'Descendre')+(MOB?'':' (B)');
  if(saddle.textContent!==label)saddle.textContent=label;
  if(foot)tip('coast',MOB?'Touche <b>Monter en selle</b> et laisse la pente te porter.':'Appuie sur '+keyCap('B')+' pour rouler en descente, moteur coupé.');
 }
 reverseButton.hidden=empty||!!dlgOpen||!!adviser||!!transfer||expanded||reverseTime<=0;
 if(!foot)return;
 const [fx,fz]=fwd();
 const clear=s=>clearPath(P.x,P.z,P.x+fz*s*.72,P.z-fx*s*.72,.35);
 if(!clear(pushSide)&&clear(-pushSide))pushSide*=-1;
 const x=P.x+fz*pushSide*.56-fx*.035,z=P.z-fx*pushSide*.56-fz*.035;
 walker.position.set(x,H(x,z)+.12,z);walker.rotation.y=P.h-pushSide*1.19;
 walker.userData.play(Math.abs(P.v)>.06?'Walk_Loop':'Idle_Loop',Math.abs(P.v)>.06?P.v/1.45:1);
}
// Dépannage : tous les tarifs sont des paramètres de jeu en FCFA.
const reverseButton=add('button',{id:'reverse',class:'card'},MOB?'Reculer':'Reculer (R)');
reverseButton.hidden=true;hold('reverse','Reverse');
let reverseTime=0,brakeTime=0,wasBraking=false;
const saddle=add('button',{id:'saddle',class:'card'});saddle.hidden=true;
saddle.onclick=()=>{
 if(saddle.hidden||!P.started||paused||ended||dlgOpen||adviser||transfer||P.fuel>0||P.impound)return;
 P.coasting=freewheel(P.coasting,grade(),P.v,true);
 if(P.coasting&&tipOpen==='dry')hideTip();
 P.v=Math.max(0,P.v);updatePushing();mission();
};
addEventListener('keydown',e=>{if(!e.repeat&&e.code==='KeyB')saddle.click()});
const fuelAction=add('button',{id:'fuelAction',class:'card',title:'Essence et dépannage (F)'},'⛽ Essence');
const support={};
let pumpLock=null;
// Pompiste au bord de l'îlot, en coordonnées locales de la station.
const pumpStaff=(()=>{
 const old=seed,g=person(1,'Idle_Loop');seed=old;
 g.visible=false;sc.add(g);return g;
})();
let serviceSite=null;
function forecourt(f,x,z){
 const {a,s}=f.site;
 return new T.Vector3(f.site.x+s*(x*Math.cos(a)+z*Math.sin(a)),0,
                      f.site.z+s*(z*Math.cos(a)-x*Math.sin(a)));
}
function staffUpdate(dt){
 const f=FUEL.find(v=>v.site&&dd2(v)<54);
 pumpStaff.visible=!!f;
 if(!f){serviceSite=null;return}
 const p=forecourt(f,1.42,2.35);
 pumpStaff.position.set(p.x,H(p.x,p.z)+.12,p.z);
 if(serviceSite!==f)pumpStaff.rotation.y=f.site.a;
 serviceSite=f;
 const talk=doc.body.classList.contains('atPump');
 pumpStaff.userData.play(talk?'Idle_Talking_Loop':'Idle_Loop');
 turnTo(pumpStaff,talk?f.site.a:dd2(f)<14?Math.atan2(P.x-p.x,P.z-p.z):f.site.a,dt*.48);
}
function pumpHere(){
 return FUEL.find(f=>Math.hypot(f.x-P.x,f.z-P.z)<18);
}
function fuelPrompt(title,text,actions){
 P.v=0;toastT=0;$('toast').classList.remove('on');
 document.body.classList.add('fuelMenu');
 document.body.classList.toggle('atPump',rd.isWebGLRenderer&&!!pumpHere()?.site&&!P.errand);
 dialog(support,title,text,actions);
 dlg.scrollTop=0;
}
function exitFuel(){
 if(paused)pause(false);
 document.body.classList.remove('fuelMenu','atPump');closeDlg();
 Object.keys(K).forEach(k=>K[k]=0);joyX=joyY=0;
 pumpLock=pumpHere();saveTown();
}
function takeTime(minutes){
 updateDay(minutes);
 for(const r of riders){
  r.t+=minutes;
  r.comfort=Math.max(0,r.comfort-minutes*(r.ty.hurry?2:1));
 }
}
function supply(amount,cost,minutes,note,paid=cost){
 const load=Math.min(100-P.fuel,amount);
 if(cost>0&&cost>P.money)return;
 pay(-cost);parked=true;P.v=0;P.fuel=Math.min(100,P.fuel+load);takeTime(minutes);
 if(detour?.k==='fuel')detour=null;
 exitFuel();updatePushing();
 if(load>0)careerEvent({type:'refuel'});
 const hurry=riders.find(r=>r.ty.hurry);
 if(hurry&&minutes>=4)say(hurry.seat,'Chauffeur, je suis en retard hein !','pas',4,1.9);
 toast(note+'<br>'+Math.round(P.fuel)+' % au réservoir · '+fmt(paid)+' · '+minutes+' min',4);
}
function serviceConditions(){
 const h=Math.floor(P.minutes/60)%24;
 const rush=(h>=7&&h<9)||(h>=16&&h<19);
 const night=h<6||h>=21;
 // La file et la disponibilité ne changent pas en rouvrant le dialogue.
 const slot=Math.floor(P.minutes/30)%7;
 const queue=rush?6:slot===2?4:1;
 return {night,rush,queue,scarce:slot===4,traffic:rush?5:0};
}
function roundTrip(){
 let best=null;
 for(const station of FUEL){
  const out=streets.plan(P.x,P.z,station)?.short;
  if(!out)continue;
  const end=out.path.at(-1);
  const back=streets.plan(end.x,end.z,{x:P.x,z:P.z,stopRadius:8})?.short;
  if(!back)continue;
  const length=out.length+back.length;
  if(!best||length<best.length)best={station,out,back,length};
 }
 return best;
}
function offerRide(discount=false){
 const route=roundTrip();
 if(!route)return fuelPrompt('Le collègue','Mbom, par ici je ne peux pas faire l’aller-retour. Tu peux faire venir du carburant.',[
  {t:'Faire livrer',f:()=>buyFuel('delivery')},{t:'Retour',f:fuelOptions}]);
 const {station,out,back,length}=route;
 const {queue,night,rush,traffic}=serviceConditions();
 const fare=100+50*Math.ceil(length/700)+(night?100:0);
 const reduction=discount&&!rush&&(P.rep>=3||!night)?50:0;
 const fee=fare-reduction;
 const duration=Math.ceil(length/330)+2+traffic+queue+(discount?1:0);
 const line=discount?(reduction?'Bon, enlève 50 F, on part !':'À cette heure-ci, je ne baisse pas, chef.'):'Je te prends derrière, on va à la pompe et je te ramène ici.';
 const bid={station:station.name,fee,duration,queue,
  out:out.path.map(n=>[n.x,n.z]),back:back.path.map(n=>[n.x,n.z])};
 const actions=[{t:'Choisir l’essence',f:()=>buyFuel('ride',bid)}];
 if(!discount)actions.push({t:'Négocier −50 F',f:()=>offerRide(true)});
 actions.push({t:'Retour',c:'alt',f:fuelOptions});
 fuelPrompt('Le collègue',line+'<br><strong>'+esc(station.name)+' · '+Math.round(length)+' m aller-retour</strong><br>'+fmt(fee)+' de transport, essence en plus. '+duration+' min dont '+queue+' min à la pompe.'+(night?' Tarif de nuit.':'')+(rush?' Ça bloque au carrefour.':'')+(riders.length?' Tes passagers attendent ici.':''),actions);
}
function buyFuel(mode,bid){
 const ride=mode==='ride',delivery=mode==='delivery';
 const {night,queue,scarce,traffic}=serviceConditions();
 const fee=ride?bid.fee:delivery?(night?150:100):0;
 const minutes=ride?bid.duration:delivery?6+traffic+queue:queue;
 const capacity=Math.max(0,Math.ceil((100-P.fuel)*15-1e-6));
 const limit=delivery?(scarce?150:450):capacity;
 const budget=Math.min(capacity,limit,Math.floor(P.money-fee));
 const title=ride?'Aller-retour à '+bid.station:delivery?'Livraison sur place':'À la pompe';
 const choices=[];
 const prices=[150,300,600].filter(n=>n<budget);
 if(budget>=Math.min(capacity,15))prices.push(budget);
 for(const cost of prices){
  const amount=Math.min(cost/15,100-P.fuel);
  const total=cost+fee;
  const label=cost===capacity?'Plein':'+'+(Math.floor(amount*10)/10).toLocaleString('fr-FR')+' %';
  choices.push({t:label+' · '+fmt(total),f:()=>{
   if(total>P.money||P.errand)return;
   if(!ride)return supply(amount,total,minutes,delivery?'Livraison reçue':'Essence achetée');
   // Le tarif et le carburant sont réservés une seule fois, même après rechargement.
   pay(-total);
   P.errand={...bid,total,amount,stage:0,elapsed:0};
   showTrip();saveTown();
  }});
 }
 choices.push({t:'Retour',c:'alt',f:fuelOptions});
 const text='Solde '+fmt(P.money)+' · '+minutes+' min<br>'+
  (fee?'Total affiché avec '+fmt(fee)+(ride?' de transport.':' de livraison.'):'10 % pour 150 FCFA.')+
  (delivery&&scarce?' Peu de stock, 10 % maximum.':'')+
  (queue>1?' Il y a la queue à la station.':'')+
  (!prices.length?'<br>Ton solde ne suffit pas. Essaie une autre solution.':'');
 fuelPrompt(title,text,choices);
}
function mutualAid(){
 const passenger=riders.find(r=>!r.advance&&r.price>=150&&r.comfort>=45);
 const ways=[];
 if(passenger){
  ways.push({t:'Avance du client',f:()=>{
   if(P.rep<2||passenger.ty.hurry&&passenger.comfort<70){
    fuelPrompt(passenger.name,'Chef, je suis déjà en retard. Je paie à l’arrivée.',[{t:'Autre solution',f:mutualAid}]);
    return;
   }
   fuelPrompt(passenger.name,'Je te donne 150 F maintenant pour le carburant. À l’arrivée, il reste '+fmt(passenger.price-150)+' sur les '+fmt(passenger.price)+' convenus, avant le pourboire.',[
    {t:'Accepter · 10 %',f:()=>{
     passenger.advance=150;
     supply(10,0,4,'150 FCFA avancés par '+esc(passenger.name));
    }},
    {t:'Retour',c:'alt',f:mutualAid}
   ]);
  }});
 }
 ways.push({t:'Crédit du collègue',f:()=>fuelPrompt('Le collègue','Je te dépanne avec 10 %. Tu me rembourses 150 F sur tes prochaines courses. Dette actuelle : '+fmt(P.debt)+'.',[
  {t:'Accepter · 5 min',f:()=>{P.debt+=150;supply(10,0,5,'Avance de 150 FCFA')}},
  {t:'Retour',c:'alt',f:mutualAid}
 ])});
 ways.push({t:'Retour',c:'alt',f:fuelOptions});
 fuelPrompt('Entraide','Qui peut te dépanner pour 10 % de carburant ?',ways);
}
function goPump(goal){
 if(tuto?.phase==='paid')tutoEnd();
 if(dlgOpen===support)exitFuel();
 if(expanded)mapView();
 detour=goal;guidance=null;mission();
 toast('Direction '+esc(goal.name)+(P.fuel>0||P.coasting?'':' · maintiens ↑ ou POUSSER'));
}
function fuelOptions(){
 if(transfer||ended||settling||paused||!P.started||P.errand||dlgOpen&&dlgOpen!==support)return;
 if(P.loss||broke()){gameOver();return}
 if(Math.abs(P.v)>.45)return toast('Arrête la moto avant de demander du carburant.');
 if(P.fuel>=99.99){
  const goal=stationTarget();
  if(!goal||pumpHere())return toast('Le réservoir est plein.');
  return fuelPrompt('Station la plus proche','Réservoir plein · '+esc(goal.name)+' à '+Math.round(dd2(goal.stop))+' m',[
   {t:'Aller à la station',f:()=>goPump(goal)},{t:'Fermer',c:'alt',f:exitFuel}]);
 }
 const at=pumpHere();
 const choices=[];
 if(at)choices.push({t:'Acheter à la pompe',f:()=>buyFuel('pump')});
 else{
  choices.push({t:'Faire livrer',f:()=>buyFuel('delivery')},
   {t:'Prendre un benskin',f:()=>offerRide()});
  const goal=stationTarget();
  if(goal)choices.push({t:P.coasting?'Guider vers la pompe':P.fuel<=0?'Pousser · gratuit':'Aller à la station',f:()=>goPump(goal)});
 }
 if(P.fuel<=0&&P.money>0&&P.money<(at?150:300))choices.push({t:'Entraide · 10 %',f:mutualAid});
 choices.push({t:'Fermer',c:'alt',f:exitFuel});
 fuelPrompt(at?at.name:P.fuel<=0?'Panne sèche':'Essence et dépannage',
  (P.fuel<=0&&P.blockDry?"🗑 Ordures sur la route · −4 % d'essence<br>":'')+
  (at?'« Je mets combien, chef ? »':'« On fait comment, chauffeur ? »')+
  '<br>'+Math.ceil(P.fuel)+' % · '+fmt(P.money)+(P.debt?' · Dette '+fmt(P.debt):'')+
  (riders.length?'<br>Plus tu tardes, moins tes clients sont contents.':''),choices);
}
fuelAction.onclick=()=>{
 if(!pumpHere()&&stationTarget()&&(P.fuel>=99.99||Math.abs(P.v)>.45))goPump(stationTarget());
 else fuelOptions();
};
addEventListener('keydown',e=>{if(!e.repeat&&e.code==='KeyF')fuelOptions()});
function fillTank(){
 const pump=pumpHere();
 // Valider la dépose avant de proposer le plein devant la station.
 if(pump&&riders.some(r=>dd2(r.dest.stop)<7))return;
 if(!pump)pumpLock=null;
 if(pump&&pump!==pumpLock&&P.fuel<99.99&&Math.abs(P.v)<.25&&!dlgOpen)fuelOptions();
}
function showTrip(){
 const trip=P.errand;
 fuelPrompt('Avec le collègue','<span id="leg"></span><canvas id="tripMap" width="640" height="340"></canvas><small id="tripInfo"></small>',[]);
 $('tripInfo').textContent=fmt(trip.total)+' tout compris · '+trip.duration+' min';
 renderTrip(trip);
}
function renderTrip(t){
 const canvas=$('tripMap'),c=canvas.getContext('2d'),path=t.stage===2?t.back:t.out;
 const extent=[...t.out,...t.back],xs=extent.map(n=>n[0]),zs=extent.map(n=>n[1]);
 const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...zs),bottom=Math.max(...zs);
 const scale=Math.min(540/Math.max(40,right-left),232/Math.max(40,bottom-top));
 const xy=([x,z])=>[320+(x-(left+right)/2)*scale,170+(z-(top+bottom)/2)*scale];
 const k=Math.min(1,t.elapsed/(t.stage===1?1.4:3.2));
 $('leg').textContent=['En route vers '+t.station,'À la pompe · '+t.queue+' min','Retour à ta moto'][t.stage]+' · '+Math.floor(100*k)+' %';
 c.fillStyle='#ecce95';c.fillRect(0,0,640,340);c.lineCap=c.lineJoin='round';
 function line(points,color,w){
  c.beginPath();for(const pt of points)c.lineTo(...xy(pt));c.lineWidth=w;c.strokeStyle=color;c.stroke();
 }
 for(const r of ROADS){
  const [a,b,d,e]=r.bb;
  if(a>right+320/scale||b<left-320/scale||d>bottom+170/scale||e<top-170/scale)continue;
  line(r.pts,r.paved?'#9b8467':'#c99961',r.paved?5:3);
 }
 line(path,'#263d34',15);line(path,'#44eebe',8);
 const q=(path.length-1)*(t.stage===1?1:k),a=path[Math.floor(q)],b=path[Math.ceil(q)];
 const pos=[lerp(a[0],b[0],q%1),lerp(a[1],b[1],q%1)];
 c.textAlign='center';c.textBaseline='middle';c.font='32px system-ui';
 for(const [p,icon] of [[t.out[0],'📍'],[t.out.at(-1),'⛽'],[pos,'🛵']]){
  const [x,z]=xy(p);c.fillText(icon,x,z-12);
 }
}
function advanceTrip(dt){
 const t=P.errand;
 t.elapsed+=dt;
 if(t.elapsed>=(t.stage===1?1.4:3.2)){
  if(t.stage===2){
   P.errand=null;
   supply(t.amount,0,t.duration,'Retour à ta moto',t.total);
   return;
  }
  t.stage++;t.elapsed=0;saveTown();
 }
 renderTrip(t);
}
// Poussière au contact de la roue arrière, roulis et grondement de la piste.
let rough=0,bounce=0,travel=0,gravelSound=null;
const roadBadge=add('div',{id:'roadBadge'});
const dust=(()=>{
 const cloud=new T.IcosahedronGeometry(.38,0);
 return Array.from({length:MOB?12:22},()=>{
  const puff=new T.Mesh(cloud,new T.MeshLambertMaterial({color:0xdf8344,transparent:true,depthWrite:false}));
  puff.visible=false;sc.add(puff);return {puff,life:0};
 });
})();
function roadFeedback(dt){
 const here=roadInfo(P.x,P.z,8),on=here.d<.4&&here.s,r=on&&on[3],speed=Math.abs(P.v);
 const surface=r?(r.paved?'Goudron':'Latérite'):'Hors piste';
 const rise=Math.round(grade()*100);
 const label=surface+' · '+(rise>=3?'Montée +'+rise+' %':rise<=-3?'Descente '+rise+' %':'Plat');
 if(roadBadge.textContent!==label)roadBadge.textContent=label;
 roadBadge.classList.toggle('laterite',!!r&&!r.paved);
 travel+=speed*dt;
 rough=lerp(rough,r&&!r.paved&&!walking?clamp(speed/9,0,1):0,Math.min(1,dt*6));
 bounce=rough*(.024*Math.sin(8.2*travel)+.017*Math.sin(13.8*travel)+.038*Math.sin(3.2*travel));
 if(AC&&rough>.02&&!gravelSound){
  const buffer=AC.createBuffer(1,AC.sampleRate*2,AC.sampleRate);
  const data=buffer.getChannelData(0);
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
  const noise=AC.createBufferSource(),filter=AC.createBiquadFilter(),gain=AC.createGain();
  noise.buffer=buffer;noise.loop=true;filter.type='lowpass';filter.frequency.value=680;gain.gain.value=0;
  noise.connect(filter).connect(gain).connect(AC.destination);noise.start();gravelSound={noise,gain};
 }
 if(gravelSound){
  gravelSound.noise.playbackRate.value=.55+speed*.065;
  gravelSound.gain.gain.setTargetAtTime(walking||dlgOpen||speed<.2?0:rough*(.12+bounce*.6),AC.currentTime,.035);
 }
 const [fx,fz]=fwd();
 let spawn=rough>.14&&speed>2&&r&&!r.paved&&!walking;
 for(const p of dust){
  if(p.life<=0&&spawn){
   spawn=false;p.life=.65+Math.random()*.45;p.dx=(Math.random()-.5)*1.8;p.dz=(Math.random()-.5)*1.8;
   p.puff.visible=true;p.puff.position.set(P.x-fx*1.05,P.y+.16,P.z-fz*1.05);
  }
  if(p.life<=0)continue;
  p.life=Math.max(0,p.life-dt);p.puff.visible=p.life>0;
  p.puff.position.x+=p.dx*dt;p.puff.position.z+=p.dz*dt;p.puff.position.y+=.68*dt;
  p.puff.scale.setScalar(2.4-1.7*p.life);p.puff.material.opacity=p.life*.22;
 }
}

// L'indice du barrage est enregistré avec P si la partie est interrompue
// au milieu des sacs. Même à sec, sortir de la bande réarme la traversée.
function crossRubbish(x,z,motor){
 const last=BLOCKS[P.block];
 if(last&&onBlock(last,x,z,.65))return;
 if(last){delete P.block;delete P.blockDry;return}
 for(let i=0;i<BLOCKS.length;i++){
  const b=BLOCKS[i];
  if(Math.abs(b.x-x)>10||Math.abs(b.z-z)>10||!crossesBlock(b,P,x,z))continue;
  P.block=i;
  if(!motor)return;
  // Hors devis, même quand debit offre les derniers mètres de la course.
  P.fuel=Math.max(0,P.fuel-BLOCK_LOSS);
  if(!P.fuel)P.blockDry=true;
  P.v*=.28;P.shake=.65;
  for(const r of riders)r.comfort-=16;
  beep(90,.2,'sawtooth',.14);
  warn(["−4 % d'essence",'Tu as roulé sur les ordures'],3);
  return;
 }
}
function drive(dt){if(transfer){P.v=0;return}const gas=K.ArrowUp||K.KeyW||K.KeyZ||K.Gaz||joyY<-.35,brk=K.ArrowDown||K.KeyS||K.Frein||joyY>.45;
 let st=((K.ArrowLeft||K.KeyA||K.KeyQ)?1:0)-((K.ArrowRight||K.KeyD)?1:0);if(Math.abs(joyX)>.08)st=-joyX;
 const n=load(),ri=roadInfo(P.x,P.z,8),offRoad=ri.d>=.4,dirt=offRoad||!ri.s[3].paved;
 const motor=P.fuel>0,foot=!motor&&!P.coasting,slope=grade(),before=P.v;
 // Sur la première course, une correction progressive suit la voie.
 // Une action du joueur reprend immédiatement la main.
 if(tuto&&!detour&&n===1&&P.v>0&&!dlgOpen){
  tuto.manual=st ? .8 : Math.max(0,(tuto.manual||0)-dt);
  const path=selectedRoute()?.path;
  const aim=path?.find(q=>dd2(q)>10)||path?.at(-1);
  if(aim&&!tuto.manual&&gas){
   const delta=bearing(P,aim)-P.h;
   const angle=Math.atan2(Math.sin(delta),Math.cos(delta));
   if(Math.abs(angle)<1.55)st=clamp(angle*1.35,-.78,.78);
  }
 }
 brakeTime=brakeHeld(brakeTime,{brake:motor&&brk&&!dlgOpen,gas,v:P.v,pressed:!wasBraking},dt);wasBraking=brk;
 const reverse=motor&&P.v<.25&&(!brk&&(K.KeyR||K.Reverse)||brakeTime>REVERSE_DELAY);
 reverseTime=reverse?2:Math.max(0,reverseTime-dt);
 if(gas||brk||reverse||P.v!==0||!motor)parked=false;
 if(dlgOpen||parked)P.v=0;
 else if(reverse)P.v=reverseSpeed(P.v,dt);
 else if(foot)P.v=pushSpeed(P.v,slope,n,gas,brk,dt);
 // À l'arrêt, moteur allumé, la moto tient seule en pente jusqu'au prochain coup de gaz.
 else P.v=velocity(P.v,{slope,riders:n,dirt,offRoad,gas,brake:brk||motor&&!gas&&P.v<=0,motor,air:chassis?.air},dt);
 // Aide au premier arrêt. Le frein garde la priorité sur l'accélérateur.
 if(tuto&&tuto.phase!=='paid'&&!detour&&P.fuel>0&&!dlgOpen){
  const target=riders[0]?.dest.stop||tuto.client?.g.position;
  if(target){
   const distance=dd2(target)-(riders.length?1.5:4.7);
   const cap=Math.min(riders.length?(riders[0].careTrip?7.8:9):7,Math.sqrt(9*Math.max(0,distance)));
   if(P.v>cap)P.v=Math.max(cap,P.v-10*dt);
   if(!reverse&&distance<1&&P.v<1.6&&P.v>-.1)P.v=0;
  }
 }
 const heading=P.h,turn=steering(P.steer,dlgOpen?0:st,P.v,dirt,foot,dt);
 P.steer=turn.steer;
 if(!dlgOpen&&!chassis?.air)P.h+=turn.yaw*dt;
 const [fx,fz]=fwd(),nx=P.x+fx*P.v*dt,nz=P.z+fz*P.v*dt;
 if((P.v!==0||P.h!==heading)&&blocked(nx,nz)){
  P.h=heading;
  if(motor&&P.v>0){reverseTime=4;if(!tuto)tip('reverse','Bloqué ? Garde <b>'+(MOB?'FREIN':'↓')+'</b> appuyé à l’arrêt pour reculer.',7)}
  if(Math.abs(P.v)>2.2){P.shake=.4;beep(100,.18,'sawtooth',.14);for(const r of riders)r.comfort-=25;if(riders[0])say(riders[0].seat,pick(['Bam ! Tu vois le mur ?','Aïe mon dos !']),'pas',2.6,1.9)}P.v=-P.v*.25}
 else{
  const distance=Math.hypot(nx-P.x,nz-P.z);
  if(distance>0){
   for(const r of riders)r.metres=(r.metres||0)+distance;
   if(motor&&!reverse){
    const rise=gradient(H(P.x,P.z),H(nx,nz),distance);
    const accounts=chosenClient?[...riders,chosenClient]:riders;
    const used=debit(burn(distance,n,Number(dirt),rise),accounts);
    P.fuel=Math.max(0,P.fuel-used);
   }
   if(!tuto)crossRubbish(nx,nz,motor&&!P.coasting);
   P.x=nx;P.z=nz;
  }
 }
 if(P.coasting&&!dlgOpen&&!freewheel(true,slope,P.v,false,dirt,offRoad)){P.coasting=false;P.v=0}
 rideHeight(dt,turn.yaw,(P.v-before)/dt);
 fillTank();
}
let chassis=null,remainder=0;
function rideHeight(dt,yaw,accel){
 const [fx,fz]=fwd();
 const ground=d=>H(P.x+fx*d,P.z+fz*d);
 chassis=suspension(chassis,{front:ground(.82),rear:ground(-.86),center:ground(0),
  v:P.v,yaw,accel,walking:P.fuel<=0&&!P.coasting},dt);
}
// ---------- mini-carte (orientée dans le sens de la moto)
// ---------- odeurs et zones à risque pendant la conduite
const smellBadge=add('div',{id:'smell',role:'status'}),riskAlert=add('div',{id:'riskAlert',class:'card',role:'status'});
smellBadge.hidden=riskAlert.hidden=true;
// Volutes colorées au-dessus des odeurs proches.
const wisps=(()=>{
 if(!rd.isWebGLRenderer)return [];
 const c=doc.createElement('canvas');c.width=64;c.height=128;const g=c.getContext('2d');
 g.strokeStyle='#fff';g.lineCap='round';
 for(const [x,w] of [[18,7],[33,9],[48,6]]){g.lineWidth=w;g.beginPath();for(let y=116;y>=12;y-=4)g.lineTo(x+7*Math.sin(y/15+x),y);g.stroke()}
 const map=new T.CanvasTexture(c);
 return Array.from({length:MOB?4:6},(_,i)=>{const s=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,opacity:0}));s.visible=false;s.scale.set(1.1,2.2,1);sc.add(s);return {s,age:i/3%1,from:null}});
})();
let smellT=0,smell=null,nearSmells=[],inHeap=null,bumpT=0,lurkLeft=LURK,riskHere=null,riskSeen=null,riskLine='';
const warn=(line,d=2.6)=>toast('<b style="color:#c0392b">'+line[0]+'</b>'+line[1],d);
function streetLife(dt){
 if((smellT-=dt)<=0){
  smellT=.4;
  nearSmells=SMELLS.map(s=>({s,d:dd2(s)})).filter(o=>o.d<45).sort((a,b)=>a.d-b.d);
  const now=nearSmells.filter(o=>o.d<o.s.r).sort((a,b)=>a.d/a.s.r-b.d/b.s.r)[0]?.s||null;
  if(now!==smell&&now&&!tuto){
   // Un passager remarque l'odeur ; les mauvaises le gênent un peu, une fois par endroit.
   for(const r of riders)if(now.bad&&!(r.smelt||=[]).includes(now.x+':'+now.z)){r.smelt.push(now.x+':'+now.z);r.comfort-=2*r.ty.care}
   if(riders[0])respond(riders[0].seat,now.bad?pick(['Tchié, ça sent !','Avance, avance, l’odeur là !']):now.text==='Essence'?'Ferme bien le réservoir hein !':pick(['Hmm, ça sent bon !','Ça me donne faim, chauffeur.']),true);
   if(now.bad)tip('smell','👃 Les odeurs : celles des ordures et du canal gênent tes clients. Ne traîne pas.',8);
  }
  smell=now;
 }
 const hide=!smell||!!tuto||!!dlgOpen||!zoneAlert.hidden||!riskAlert.hidden;
 if(smellBadge.hidden!==hide)smellBadge.hidden=hide;
 if(smell){const t='👃 '+smell.text;if(smellBadge.textContent!==t)smellBadge.textContent=t;smellBadge.classList.toggle('bad',!!smell.bad)}
 wisps.forEach((w,i)=>{
  w.age+=dt/2.6;
  if(w.age>=1||!w.from){w.age%=1;w.from=nearSmells[i%3]?.s||null;w.dx=(Math.random()-.5)*1.4;w.dz=(Math.random()-.5)*1.4}
  w.s.visible=!!w.from&&!aerial;if(!w.s.visible)return;
  w.s.material.color.setHex(w.from.tint);w.s.material.opacity=.55*Math.sin(Math.PI*w.age);
  w.s.position.set(w.from.x+w.dx,H(w.from.x,w.from.z)+1.5+2*w.age,w.from.z+w.dz);
 });
 bumpT-=dt;
 const speed=Math.abs(P.v),free=!tuto&&!dlgOpen&&!walking;
 // Rouler dans un tas : ça glisse et ça secoue.
 const heap=HEAPS.find(h=>dd2(h)<h.r);
 if(heap&&free&&speed>2.5){
  P.v-=Math.sign(P.v)*Math.min(speed-2.5,7*dt);
  if(heap!==inHeap){P.shake=.25;beep(130,.14,'triangle',.12);for(const r of riders)r.comfort-=8;if(riders[0])say(riders[0].seat,'Tu passes dans les ordures !','pas',2.4,1.9);tip('heap','🗑 Les tas d’ordures débordent sur la route : contourne-les, ils secouent tes clients.',8)}
 }
 inHeap=heap;
 // Zone à risque : annoncée avant, expliquée en une ligne.
 let zone=null,gap=1e9;
 if(!tuto)for(const z of RISKS){const d=dd2(z)-z.r;if(d<gap&&d<45&&riskOn(z,P.minutes)){zone=z;gap=d}}
 const inside=zone&&gap<=0?zone:null,info=zone&&RISK[zone.kind];
 const slow=inside?.kind==='dark'&&speed<1.5&&!walking;
 lurkLeft=lurk(lurkLeft,{inside:inside?.kind==='dark',slow:slow&&P.robbed!==night(P.minutes)},dlgOpen||adviser?0:dt);
 const [fx,fz]=fwd();
 let ahead=Infinity;
 if(!tuto&&P.fuel>0&&!P.coasting)for(const b of BLOCKS){
  const dx=b.x-P.x,dz=b.z-P.z,d=Math.hypot(dx,dz);
  if(d>36||d>=ahead||dx*fx+dz*fz<0||onBlock(b,P.x,P.z,.65))continue;
  if(Math.abs(dx*fz-dz*fx)<b.road.w/2+4)ahead=d;
 }
 const warning=ahead<Infinity&&!inside;
 const off=(!zone&&!warning)||!!dlgOpen||!zoneAlert.hidden;
 if(riskAlert.hidden!==off)riskAlert.hidden=off;
 // La consigne passe au-dessus de la bulle d'aide, jamais dessous.
 const bubble=$('coach'),box=bubble&&!bubble.hidden?bubble.getBoundingClientRect():null;
 riskAlert.style.bottom=!off&&box?.height&&box.top>innerHeight/2?Math.round(innerHeight-box.top+10)+'px':'';
 if(warning){
  const html="🗑 Ordures sur la route à "+Math.max(5,Math.round(ahead/5)*5)+" m · −4 % d'essence";
  if(html!==riskLine)riskAlert.innerHTML=riskLine=html;
  riskAlert.classList.add('hot');
  tip('block',"🗑 Barrage d’ordures : passer dessus coûte 4 % d’essence. Gratuit à pied ou en roue libre.",8);
 }else if(zone){
  const html=info.icon+' '+info.name+(inside?slow&&lurkLeft<LURK?'<b>Repars vite · '+Math.ceil(lurkLeft)+' s</b>':'<small>'+info.advice[0].toUpperCase()+info.advice.slice(1)+'</small>':' à '+Math.max(5,Math.round(gap/5)*5)+' m<small>'+info.advice[0].toUpperCase()+info.advice.slice(1)+'</small>');
  if(html!==riskLine)riskAlert.innerHTML=riskLine=html;
  riskAlert.classList.toggle('hot',!!slow||inside?.kind==='school'&&speed>SCHOOL_SPEED||inside?.kind==='holes'&&speed>HOLE_SPEED);
  tip('risk','⚠ Zone à risque : elle est sur ta carte et tu es prévenu avant. Suis la consigne affichée.',8);
 }
 if(inside!==riskHere){riskHere=inside;riskSeen=null}
 if(!inside||!free)return;
 if(inside.kind==='holes'&&bumpT<=0&&speed>HOLE_SPEED&&inside.holes.some(h=>dd2(h)<h.r+.35)){
  bumpT=1;P.shake=.4;P.v*=.6;beep(90,.2,'sawtooth',.14);for(const r of riders)r.comfort-=12;
  if(riders[0])say(riders[0].seat,pick(['Aïe ! Le trou là !','Mon dos, chauffeur !']),'pas',2.4,1.9);
 }
 if(inside.kind==='school'&&speed>SCHOOL_SPEED+1&&!riskSeen){
  riskSeen=inside;P.rep=Math.max(1,P.rep-.15);showRep();warn(['Trop vite !','Des enfants traversent. Le quartier t’a vu.']);
 }
 if(inside.kind==='dark'&&lurkLeft<=0){
  const loss=stolen(P.money);P.robbed=night(P.minutes);lurkLeft=LURK;
  if(loss){pay(-loss);warn(['-'+fmt(loss),'On t’a arraché ta sacoche. La nuit, ne t’arrête pas dans un coin sombre.'],4);for(const r of riders)r.comfort-=20;saveTown()}
 }
}
// ---------- choisir son client : prix probable, essence, gain
let chosenClient=null,fareT=0;
const compareButton=add('button',{id:'compareClients',class:'card'});compareButton.hidden=true;
const likely=c=>c.seats===2?DUO:Math.max(100,r50(fare(c.trip,load())+c.ty.open*.6));
function tripFrom(plan){
 if(!plan)return null;
 const route=plan.eco||plan.short;
 return {...route,length:route.length+plan.access};
}
function estimate(c,full){
 const g=c.g.position;
 if(c.tripFor!==c.dest||c.tripX!==g.x||c.tripZ!==g.z||c.tripTuto!==!!tuto||c.tripLoad!==load()){c.trip=tripFrom(streets.plan(g.x,g.z,c.dest,load()+(c.seats||1)));c.tripLoad=load();c.tripFor=c.dest;c.tripX=g.x;c.tripZ=g.z;c.tripTuto=!!tuto}
 if(!c.trip)return null;
 const approach=full?streets.plan(P.x,P.z,{x:g.x,z:g.z,stopRadius:5.5}):null;
 if(full&&!approach)return null;
 const price=likely(c);
 return {c,price,approach,...budget({approach:tripFrom(approach),trip:c.trip,price,riders:load(),seats:c.seats||1,fuel:P.fuel}),risks:risksOn(c.trip.path,RISKS,P.minutes)};
}
const waiting=()=>clients.filter(c=>c.state==='wait'&&c.g?.visible&&c.cool<=0&&!(c.seats===2&&load()));
const riskNames=list=>[...new Set(list.map(z=>RISK[z.kind].icon+' '+RISK[z.kind].name))].join(', ');
function updFares(dt){
 if(dlgOpen||adviser||transfer||P.fuel<=0)compareButton.hidden=true;
 if((fareT-=dt)>0)return;fareT=.5;
 if(chosenClient&&chosenClient.state!=='wait'&&chosenClient.state!=='come')chosenClient=null;
 const list=tuto||P.fuel<=0||load()>=2?[]:waiting();
 compareButton.hidden=list.length<2||!!dlgOpen||!!adviser||!!transfer;
 const count=Math.min(list.length,3),label='👥 '+count;if(compareButton.textContent!==label){compareButton.textContent=label;compareButton.setAttribute('aria-label',compareButton.title='Comparer '+count+' clients')}
 for(const c of clients){
  const e=list.includes(c)&&dd2(c.g.position)<60?estimate(c):null;
  if(e)say(c.g,'≈ '+e.price+' F · ⛽ '+Math.ceil(e.need)+' %','fare',1.2,3.35);
  else if(c.g)unsay(c.g,'fare');
 }
}
function compareClients(){
 if(P.fuel<=0||load()>=2||transfer||ended||settling||paused||!P.started||dlgOpen||adviser||tuto)return;
 const list=waiting().map(c=>estimate(c,true)).filter(Boolean).sort((a,b)=>Number(b.enough)-Number(a.enough)||b.net-a.net).slice(0,3);
 if(!list.length)return toast('Aucun client joignable par la route.');
 const top=best(list),done=e=>{preferShort=true;chosenClient=e.c;chosenClient.fuelLeft=e.rolling;detour=null;guidance=null;spokenTarget=null;exitFuel()};
 fuelPrompt('Quel client ?','Réservoir '+Math.ceil(P.fuel)+' %. L’essence compte le trajet jusqu’au client.',[
  ...list.map(e=>({t:e.c.name,c:e===top?'pick top':'pick',f:()=>done(e)})),{t:'Fermer',c:'alt',f:exitFuel}]);
 dlg.classList.add('comparison');
 dlg.querySelectorAll('.pick').forEach((b,i)=>{
  const e=list[i],metres=Math.round((tripFrom(e.approach).length+e.c.trip.length)/10)*10;
  b.innerHTML='<span><b>'+esc(e.c.name)+'</b> → '+esc(e.c.dest.name)+(e===top?' <em>Le plus rentable</em>':'')+'</span><span class="sums"><i>≈ '+e.price+' F</i><i>⛽ '+Math.ceil(e.need)+' % · '+e.cost+' F</i><i class="'+(e.net>0?'gain':'loss')+'">'+(e.net>0?'+':'−')+Math.abs(e.net)+' F</i></span><small>'+metres+' m'+(e.enough?'':' · <strong>essence insuffisante</strong>')+(e.blocks?' · '+blockLabel(e.blocks):'')+(e.risks.length?' · '+riskNames(e.risks):'')+'</small>';
 });
}
compareButton.onclick=compareClients;
addEventListener('keydown',e=>{if(!e.repeat&&e.code==='KeyC')compareClients()});
let guidance=null,preferShort=true,shortcutTarget=null;
const guidePanel=add('div',{id:'guidePanel',class:'card'},'<select id="choosePlace" aria-label="Choisir un lieu"></select><div id="guideText"></div><small id="altRoute"></small><button class="t" id="compare"></button><button class="t" id="closeMap">Fermer</button>');
guidePanel.hidden=true;
$('closeMap').onclick=mapView;
$('compare').onclick=()=>{preferShort=!preferShort;mission();drawMap()};
function selectedRoute(plan=guidance?.plan){return preferShort?plan?.eco||plan?.short:plan?.fast}
function navigate(tgt){
 if(!tgt){guidance=null;return null}
 if(shortcutTarget!==tgt)shortcutTarget=null;
 const end=destinationPoint(tgt);
 if(!guidance||guidance.tx!==end.x||guidance.tz!==end.z||Math.hypot(P.x-guidance.x,P.z-guidance.z)>4){
  guidance={tx:end.x,tz:end.z,x:P.x,z:P.z,plan:streets.plan(P.x,P.z,tgt)};
  if(shortcutTarget&&guidance.plan)guidance.plan.eco=null;
 }
 return selectedRoute();
}
// Chevrons en relief, alignés sur les segments et la pente de la chaussée.
const trail=(()=>{
 const shape=new T.Shape();
 shape.moveTo(-.83,-.56);shape.lineTo(0,.14);shape.lineTo(.83,-.56);
 shape.lineTo(.83,-.1);shape.lineTo(0,.65);shape.lineTo(-.83,-.1);shape.closePath();
 const geo=new T.ExtrudeGeometry(shape,{depth:.055,bevelEnabled:false});
 geo.rotateX(Math.PI/2);
 const marks=new T.InstancedMesh(geo,new T.MeshBasicMaterial({color:0x42ffcf}),9);
 marks.frustumCulled=false;marks.count=0;marks.name='Guidage';sc.add(marks);
 const stop=new T.Mesh(new T.TorusGeometry(1.4,.07,6,36),new T.MeshBasicMaterial({color:0xffce29}));
 stop.rotation.x=Math.PI/2;stop.visible=false;sc.add(stop);
 const pose=new T.Object3D();
 return (route,target)=>{
  const path=route?.path;
  marks.count=0;stop.visible=false;
  if(transfer||!path?.length||!target||dlgOpen||adviser||aerial||tuto?.phase==='paid')return;
  const end=path.at(-1);
  const pickup=tuto&&!detour&&!riders.length&&tuto.phase!=='paid';
  const shift=pickup?1.15:0;
  const lateralX=Math.cos(tuto?.heading||0)*shift,lateralZ=-Math.sin(tuto?.heading||0)*shift;
  if(!target.stop&&dd2(end)<70){
   stop.position.set(end.x+lateralX,H(end.x+lateralX,end.z+lateralZ)+.43,end.z+lateralZ);
   stop.visible=true;
  }
  let left=5;
  for(let j=1;j<path.length&&marks.count<9;j++){
   const a=path[j-1],b=path[j],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
   if(!len)continue;
   if(left<=len){
    const x=a.x+dx*left/len+lateralX,z=a.z+dz*left/len+lateralZ;
    if(Math.hypot(x-P.x,z-P.z)>3&&Math.hypot(x-end.x,z-end.z)>2){
     pose.position.set(x,H(x,z)+.39,z);
     pose.rotation.set(-Math.atan2(H(b.x,b.z)-H(a.x,a.z),len),Math.atan2(dx,dz),0,'YXZ');
     pose.updateMatrix();marks.setMatrixAt(marks.count++,pose.matrix);
    }
    left+=6;
   }
   left-=len;
  }
  marks.instanceMatrix.needsUpdate=true;
 };
})();
function paintRoute(mp){
 const plan=guidance?.plan,choice=selectedRoute();
 guidePanel.hidden=!expanded;
 if(expanded){
  $('compare').hidden=!plan||!plan.eco&&plan.gain<1;
  $('altRoute').hidden=$('compare').hidden;
  const label=plan?.eco?'Trajet économe':'Trajet court';
  $('altRoute').textContent=(preferShort?'Grands axes':label)+' en pointillés';
  $('compare').textContent=preferShort?'Grands axes':plan?.eco?'Économiser':'Raccourci';
  $('guideText').textContent=choice?
    (preferShort?label:'Grands axes')+' • '+Math.round(choice.length+plan.access)+' m'+
    (choice.blocks?' • '+blockLabel(choice.blocks):'')+
    (plan.eco?' • détour de '+Math.round(plan.eco.length-plan.short.length)+' m pour éviter les sacs':
    (plan.gain>0?' • '+plan.gain+' m de moins par le trajet court':'')):
    guidance?'Aucun itinéraire continu • direction indicative':'Aucune destination active';
 }
 if(!choice)return;
 function stroke(route,color,width){
  mc.beginPath();
  for(const p of route.path)mc.lineTo(...mp(p.x,p.z));
  mc.lineWidth=width;mc.strokeStyle=color;mc.stroke();
 }
 if((plan.eco||plan.gain>0)&&!tuto){
  mc.setLineDash([11,8]);stroke(preferShort?plan.fast:plan.eco||plan.short,'#fff6df',8);
  stroke(preferShort?plan.fast:plan.eco||plan.short,'#7546a4',5);mc.setLineDash([]);
 }
 stroke(choice,'#073538',expanded?14:11);stroke(choice,'#40ffd0',expanded?9:6);
}

const mc=$('map').getContext('2d');
let satellite=false;
const sat=new Image();
sat.onload=()=>{if(expanded)drawMap()};
sat.src=window.pack?.yaounde||'yaounde.jpeg';
let mapZoom=1;
for(const [label,factor,title] of [['−',.7,'Éloigner'],['+',1/.7,'Rapprocher']]){
 const control=doc.createElement('button');
 control.className='t';control.textContent=label;control.setAttribute('aria-label',title);
 control.onclick=()=>{mapZoom=clamp(mapZoom*factor,.15,4);drawMap()};
 $('closeMap').before(control);
}
const toPump=doc.createElement('button');
toPump.className='t';toPump.textContent='⛽ Pompe';toPump.id='toPump';
toPump.onclick=()=>{const f=stationTarget();if(f)goPump(f)};
$('closeMap').before(toPump);
const toggleSat=doc.createElement('button');
toggleSat.className='t';toggleSat.textContent='Satellite';
$('closeMap').before(toggleSat);
toggleSat.onclick=()=>{satellite=!satellite;toggleSat.textContent=satellite?'Plan':'Satellite';drawMap()};
function district(mp,S,scale){
 if(expanded&&satellite&&sat.naturalWidth){
  const [x,z]=mp(-10240,-10240);
  mc.drawImage(sat,x,z,20480*scale,20480*scale);
  return;
 }
 mc.fillStyle='#f3ead9';mc.fillRect(0,0,S,S);
 const r=S/2/scale;
 mc.fillStyle='#d8cbbb';
 for(const b of BLD){
  if(b.x1<P.x-r||b.x0>P.x+r||b.z1<P.z-r||b.z0>P.z+r)continue;
  mc.beginPath();for(const p of b.pts)mc.lineTo(...mp(...p));mc.closePath();mc.fill();
 }
}
function drawMap(){const S=expanded?800:300,sc2=expanded?mapZoom*Math.min(2.3,350/Math.max(150,...([...(guidance?.plan?.eco?.path||guidance?.plan?.short.path||[]),...(guidance?.plan?.fast.path||[])]).map(n=>Math.hypot(n.x-P.x,n.z-P.z)))):tuto&&!riders.length?3.3:1.65,[fx,fz]=fwd(),mp=(x,z)=>{const dx=x-P.x,dz=z-P.z;if(expanded)return[S/2+dx*sc2,S/2+dz*sc2];return[S/2+(-dx*fz+dz*fx)*sc2,S/2-(dx*fx+dz*fz)*sc2]};
 mc.clearRect(0,0,S,S);mc.save();mc.beginPath();mc.arc(S/2,S/2,S/2,0,7);mc.clip();mc.fillStyle='#f4e8d0';mc.fillRect(0,0,S,S);mc.lineCap=mc.lineJoin='round';const R2=S/2/sc2+20;district(mp,S,sc2);
 mc.strokeStyle='#3d8cbd';mc.lineWidth=4;for(const pts of WATER){mc.beginPath();pts.forEach((p,k)=>{const[a,b]=mp(p[0],p[1]);k?mc.lineTo(a,b):mc.moveTo(a,b)});mc.stroke()}
 for(const r of ROADS){const[a,b,c,d]=r.bb;if(b<P.x-R2||a>P.x+R2||d<P.z-R2||c>P.z+R2)continue;mc.strokeStyle=expanded?(satellite?'#fff5d792':r.cls<3?'#dba357':r.paved?'#ffffff':'#cd9476'):r.paved?'#5b5a61':'#a94e2e';mc.lineWidth=Math.max(1.5,r.w*sc2*(expanded&&satellite?.28:.78));mc.beginPath();r.pts.forEach((p,k)=>{const[x,y]=mp(p[0],p[1]);k?mc.lineTo(x,y):mc.moveTo(x,y)});mc.stroke()}
 mc.lineCap='butt';mc.strokeStyle='#e0442e';for(const zone of ZONES)if(Math.hypot(zone.x-P.x,zone.z-P.z)<R2+40)for(const run of zone.runs){mc.lineWidth=Math.max(5,run.road.w*sc2);mc.beginPath();for(const p of run.pts)mc.lineTo(...mp(p[0],p[1]));mc.stroke()}
 mc.lineCap='round';paintRoute(mp);
 if(expanded){
  mapNames(mp,S);
  mc.fillStyle='#163e37';mc.fillRect(333,7,134,37);
  mc.fillStyle='white';mc.textAlign='center';mc.fillText('▲ NORD',400,26);
 }
 const dot=(x,z,c,r=7,lbl)=>{let[a,b]=mp(x,z);const dd=Math.hypot(a-S/2,b-S/2);if(dd>S/2-12){a=S/2+(a-S/2)*(S/2-12)/dd;b=S/2+(b-S/2)*(S/2-12)/dd}mc.fillStyle=c;mc.strokeStyle='#2a1a10';mc.lineWidth=3;mc.beginPath();mc.arc(a,b,r,0,7);mc.fill();mc.stroke();if(lbl){mc.fillStyle='#2a1a10';mc.font='bold '+(r>13?24:15)+'px system-ui';mc.textAlign='center';mc.textBaseline='middle';mc.fillText(lbl,a,b+1)}};
 for(const f of FUEL)if(Math.hypot(f.x-P.x,f.z-P.z)<R2&&f!==stationTarget())dot(f.x,f.z,'#fff',12,'⛽');
 for(const z of ZONES)if(Math.hypot(z.x-P.x,z.z-P.z)<R2)dot(z.x,z.z,'#fff',9,'🚫');
 for(const z of RISKS)if(!tuto&&riskOn(z,P.minutes)&&Math.hypot(z.x-P.x,z.z-P.z)<R2){const [a,b]=mp(z.x,z.z);mc.fillStyle='#ff9d1f66';mc.strokeStyle='#c65a00';mc.lineWidth=3;mc.beginPath();mc.arc(a,b,Math.max(12,z.r*sc2),0,7);mc.fill();mc.stroke();dot(z.x,z.z,'#fff3d6',9,RISK[z.kind].icon)}
 if(!tuto)for(const h of HEAPS)if(Math.hypot(h.x-P.x,h.z-P.z)<(expanded?R2:80))dot(h.x,h.z,'#8a6a3c',expanded?5:4);
 for(const c of COPS)if(c.on&&Math.hypot(c.x-P.x,c.z-P.z)<R2)dot(c.x,c.z,'#23395d',9,'👮');
 for(const c of clients)if(c.state==='wait'&&c.g.visible&&(!tuto||(c===tuto.client&&!riders.length)))dot(c.g.position.x,c.g.position.z,'#ffcf33',tuto?16:9,c.seats===2?'2':'!');
 const station=stationTarget();
 if(station){
  const d=dd2(station.stop);
  if(d*sc2>21)dot(station.stop.x,station.stop.z,'#fff1a2',expanded?20:15,'⛽');
 }
 if(!tuto)for(const b of BLOCKS)if(dd2(b)<R2)dot(b.x,b.z,'#ff9f34',12,'🗑');
 if(detour?.stop)dot(detour.stop.x,detour.stop.z,'#ffce29',10,'⚑');
 riders.forEach((r,k)=>dot(r.dest.stop.x,r.dest.stop.z,'#e0442e',11,String(k+1)));
 if(expanded){
  const meters=[5,10,20,50,100,200,500,1000].find(v=>v*sc2>=58)||1000;
  const len=meters*sc2;
  mc.fillStyle='#143b33';mc.fillRect(400-len/2-8,716,len+16,42);
  mc.fillStyle='white';mc.fillRect(400-len/2,750,len,3);
  mc.textAlign='center';mc.font='bold 19px system-ui';mc.textBaseline='middle';mc.fillText(meters+' m',400,734);
  mc.translate(S/2,S/2);mc.rotate(Math.PI-P.h);mc.scale(1.6,1.6);mc.translate(-S/2,-S/2)}
 mc.fillStyle='#fff3d6';mc.strokeStyle='#2a1a10';mc.lineWidth=3;mc.beginPath();mc.moveTo(S/2,S/2-13);mc.lineTo(S/2+9,S/2+10);mc.lineTo(S/2,S/2+5);mc.lineTo(S/2-9,S/2+10);mc.closePath();mc.fill();mc.stroke();mc.restore()}
// ---------- mission + flèche GPS
// Demander son chemin à un passant à portée de voix.
const ask=add('button',{id:'ask',class:'card',title:'Demander son chemin (E)','aria-label':'Demander son chemin'},'💬');
const cancelStop=add('button',{id:'cancelStop',class:'card'},'Fin du détour');
let adviser=null,detour=null,focusTarget=null;
cancelStop.hidden=true;
cancelStop.onclick=()=>{detour=null;mission()};
function nearestWalker(){
 let nearest=null,best=Infinity;
 for(const p of peds){
  if(!p.g.visible||!['walk','look','check'].includes(p.state))continue;
  const {x,z}=p.g.position,d=Math.hypot(x-P.x,z-P.z);
  if(d<best&&walkable(P.x,P.z,x,z)){nearest=p;best=d}
 }
 return {nearest,best};
}
function finishAdvice(){
 if(!adviser)return;
 unsay(adviser.g,'help');
 adviser.state='walk';adviser.cd=5;adviser.g.userData.play('Walk_Loop',adviser.sp/1.45);
 adviser=null;doc.body.classList.remove('talking');closeDlg();mission();
}
let chosenRider=null,spokenTarget=null;
function bearing(a,b){return Math.atan2(b.x-a.x,b.z-a.z)}
function relativeTurn(angle){
 const a=Math.atan2(Math.sin(angle),Math.cos(angle));
 return Math.abs(a)>2.5?'Fais demi-tour':Math.abs(a)<.53?'Continue tout droit':a>0?'Tourne à gauche':'Tourne à droite';
}
function landmark(point,target){
 let best=null,limit=32;
 for(const poi of POIS){
  if(poi===target||!poi.name)continue;
  const d=Math.hypot(poi.x-point.x,poi.z-point.z);
  if(d<limit){limit=d;best=poi}
 }
 return best?.name;
}
// Les instructions suivent les changements de rue et les embranchements du trajet.
function directions(route,access,target){
 const path=route.path,steps=[];
 const street=i=>path[i]?.edges?.find(e=>e.to===path[i+1])?.road;
 const first=path.find(q=>Math.hypot(q.x-P.x,q.z-P.z)>9)||path.at(-1);
 let length=access;
 const road=street(0);
 const heading=relativeTurn(bearing(P,first)-P.h);
 const start=heading+(road?.name?' sur '+streetName(road.name):'');
 for(let i=1;i<path.length-1;i++){
  const q=path[i],prev=street(i-1),next=street(i);
  length+=Math.hypot(q.x-path[i-1].x,q.z-path[i-1].z);
  if(length<6||(next===prev&&q.edges.length<=2))continue;
  const before=path[Math.max(0,i-3)],after=path[Math.min(i+3,path.length-1)];
  const turn=relativeTurn(bearing(q,after)-bearing(before,q));
  if(turn==='Continue tout droit'||length-(steps.at(-1)?.distance??-50)<12)continue;
  const place=landmark(q,target);
  const road=next?.name?' sur '+streetName(next.name):next&&!next.paved?' sur la piste':'';
  const text=turn+road+(place?', '+nearPlace(place):'');
  steps.push({distance:Math.round(length),text,turn,road,place});
  if(steps.length===2)break;
 }
 return {start,steps};
}
// Une voix par passant. Les mesures et les repères viennent du trajet calculé.
const voices=[
 {name:'Mama Rose',hello:'Oui, mon fils ? Tu pars de quel côté ?',lead:'Mon fils, écoute bien.',cut:'Ah, tu peux couper par ici !',straight:'Va seulement tout droit',turn:'tu prends',again:'Avance encore de',near:'C’est ici même, mon fils. Ralentis un peu.',none:'Mon fils, reste sur cette route. Plus court que ça, je ne connais pas.'},
 {name:'Junior',hello:'Oui, mbom ! Tu cherches quel coin ?',lead:'Mbom, c’est simple.',cut:'Mbom, je te montre le raccourci.',straight:'File tout droit',turn:'tu branches',again:'Encore',near:'Mbom, tu es déjà là !',none:'Mbom, tu es déjà sur le chemin le plus court.'},
 {name:'Aïcha',hello:'Bonjour, chauffeur ! Tu vas où comme ça ?',lead:'Regarde bien par ici.',cut:'Tu peux éviter le grand détour.',straight:'Continue tout droit',turn:'tu tournes',again:'Tu avances encore de',near:'C’est juste là, chauffeur. Ne dépasse pas !',none:'Garde ce chemin, chauffeur. Je ne connais pas plus court.'},
 {name:'Tonton Paul',hello:'Oui, jeune homme ? Tu veux aller où ?',lead:'Bon, jeune homme, suis bien.',cut:'Par ici, tu vas gagner un peu.',straight:'Garde la route tout droit',turn:'tu prends',again:'Tu parcours encore',near:'Doucement, jeune homme. C’est ici que tu t’arrêtes.',none:'Reste sur cet axe, jeune homme. Le détour ne va rien te donner.'},
 {name:'Nadège',hello:'Oui, benskin ! Tu veux déposer quelqu’un où ?',lead:'Chauffeur, regarde là-bas.',cut:'Ah oui, tu peux couper par là.',straight:'Va tout droit',turn:'tu bifurques',again:'Tu fais encore',near:'C’est là même, chauffeur !',none:'Chauffeur, garde cette route. Tu ne vas pas trouver plus court.'}
];
function streetName(name){
 return name.replace(/^(rue|route|place|piste|voie)\b/i,m=>'la '+m.toLowerCase())
  .replace(/^(boulevard|chemin|carrefour)\b/i,m=>'le '+m.toLowerCase())
  .replace(/^avenue\b/i,'l’avenue');
}
function nearPlace(name){
 if(/^(marché|poste|lycée|carrefour|centre|garage|collège|commissariat|bar|restaurant)(?=\s|$)/i.test(name))return 'près du '+name;
 if(/^(station|pharmacie|gare|banque|boulangerie|clinique)(?=\s|$)/i.test(name))return 'près de la '+name;
 if(/^(école|église|hôpital|université)(?=\s|$)/i.test(name))return 'près de l’'+name;
 return 'près de '+name;
}
function adviceText(plan,target,shortcut,voice){
 if(!plan){
  const near=streets.nearest(P.x,P.z,75,true);
  if(!near)return 'Chauffeur, par ici je ne maîtrise pas. Retourne un peu sur tes pas, jusqu’à la dernière rue.';
  const road=near.edges.find(e=>e.road.name)?.road.name;
  const d=Math.round(Math.hypot(near.x-P.x,near.z-P.z));
  const place=landmark(near,target);
  if(d<6)return 'Chauffeur, je ne connais pas bien la suite.'+(place?' Tu es '+esc(nearPlace(place))+'.':road?' Tu es sur '+esc(streetName(road))+'.':'');
  return esc('Je ne maîtrise pas tout le trajet, hein. '+relativeTurn(bearing(P,near)-P.h)+' pour rejoindre '+(road?streetName(road):'la rue')+' à '+d+' m'+(!road&&place?', '+nearPlace(place):'')+'.');
 }
 const route=shortcut?plan.short:selectedRoute(plan);
 const length=Math.round(route.length+plan.access);
 if(length<7)return voice.near;
 const {start,steps}=directions(route,plan.access,target);
 const intro=shortcut?(plan.gain>0?voice.cut:voice.none):voice.lead;
 const sentences=[intro,start.replace('Continue tout droit',voice.straight)+'.'];
 let last=0;
 for(const step of steps){
  const where=step.place?', '+nearPlace(step.place):'';
  const turn=step.turn==='Fais demi-tour'?'tu fais demi-tour':step.turn.replace('Tourne',voice.turn);
  sentences.push((last?voice.again+' ':'Dans ')+(step.distance-last)+' m'+where+(last?', puis ':', ')+turn+step.road+'.');
  last=step.distance;
 }
 sentences.push('D’ici à l’arrivée, ça fait environ '+length+' m.');
 if(shortcut&&plan.gain>0)sentences.push('Tu gagnes '+plan.gain+' m en passant par là.');
 return esc(sentences.join(' '));
}
function roadReminder(route,target){
 if(!spokenTarget||!target||spokenTarget.x!==target.x||spokenTarget.z!==target.z||!route)return '';
 if(!guidance.instructions||guidance.instructions.route!==route){
  guidance.instructions={route,...directions(route,guidance.plan.access,target)};
 }
 const step=guidance.instructions.steps[0];
 if(route.length<7)return 'Ralentis, tu es tout près.';
 if(!step||step.distance>70)return guidance.instructions.start;
 return step.text+' dans '+step.distance+' m';
}
function askWalker(){
 if(ended||!P.started||paused||dlgOpen)return;
 if(Math.abs(P.v)>1)return toast('Arrête-toi près d’un passant pour lui parler.');
 const {nearest,best}=nearestWalker();
 if(!nearest||best>10){
  if(nearest)say(nearest.g,'Ici !','help',5);
  return toast(nearest?'Approche-toi du passant à '+Math.ceil(best)+' m.':'Cherche un passant sur le bord de la route.');
 }
 P.v=0;adviser=nearest;doc.body.classList.add('talking');
 const pos=nearest.g.position;
 nearest.g.rotation.y=Math.atan2(P.x-pos.x,P.z-pos.z);
 nearest.g.userData.play('Idle_Talking_Loop');
 unsay(nearest.g,'help');
 const current=focusTarget;
 const voice=voices[nearest.g.userData.i]||voices[0],name=voice.name;
 function reply(target,plan,stop,shortcut=false,passenger=null){
  const buttons=[{t:'Autre question',f:questions},{t:'Merci !',f:finishAdvice}];
  function follow(showMap){
   if(shortcut){preferShort=true;shortcutTarget=target;guidance=null}
   if(passenger){chosenRider=passenger;detour=null}
   if(stop&&plan.short.length+plan.access>=7)detour=target;
   spokenTarget=target;
   finishAdvice();
   if(showMap)mapView();
  }
  if(plan)buttons.unshift({t:'Suivre sans carte',f:()=>follow(false)},{t:'Voir le chemin',f:()=>follow(true)});
  const answer=adviceText(plan,target,shortcut,voice);
  const title=passenger?passenger.name+' → '+passenger.dest.name:target?.name||'';
  dialog(nearest,name,(title?'<span class="tripName">'+esc(title)+'</span>':'')+answer,buttons);
 }
 function destination(shortcut){
  const advise=r=>reply(r.dest,streets.plan(P.x,P.z,r.dest),false,shortcut,r);
  if(riders.length>1){
   const buttons=riders.map(r=>({t:r.name+' → '+r.dest.name,f:()=>advise(r)}));
   buttons.push({t:'Retour',c:'alt',f:questions});
   dialog(nearest,name,'Tu déposes qui d’abord, chauffeur ?',buttons);
  }else if(riders.length)advise(riders[0]);
  else if(current)reply(current,streets.plan(P.x,P.z,current),false,shortcut);
 }
 function station(){
  const best=reachableStation();
  reply(best?.f,best?.plan,true);
 }
 function questions(){
  const choices=[
   {t:riders.length?'Je suis perdu. Ma destination ?':current?.name?'Comment rejoindre ma destination ?':'Où est mon client ?',f:()=>destination(false)},
   {t:'Un raccourci ?',f:()=>destination(true)},
   {t:'Où est la station ?',f:station},
   {t:'Le marché de Mvog-Mbi ?',f:()=>reply(MARKET,streets.plan(P.x,P.z,MARKET),true)},
   {t:'Merci, bonne journée !',c:'alt',f:finishAdvice}
  ];
  if(!current&&!riders.length)choices.splice(0,2);
  dialog(nearest,name,voice.hello,choices);
 }
 questions();
}
ask.onclick=askWalker;
addEventListener('keydown',e=>{
 if(e.repeat)return;
 if(e.code==='KeyE')askWalker();
});

let lastMission='';
function mission(){const[fx,fz]=fwd();let tgt=null,txt;const dd=o=>dd2(destinationPoint(o));
 if(chosenRider&&!riders.includes(chosenRider)){chosenRider=null;spokenTarget=null}
 const active=chosenRider||(riders.length?riders.reduce((a,b)=>dd(a.dest)<dd(b.dest)?a:b):null);
 if(detour&&dd(detour)<(detour.stop?7:23)){toast('Arrivée • '+esc(detour.name));detour=null}
 cancelStop.hidden=!detour||!!dlgOpen;
 ask.hidden=!!dlgOpen;
 fuelAction.hidden=!!dlgOpen||!!transfer&&transfer.boarding;
 const station=detour?.k==='fuel'?detour:stationTarget(),atStation=pumpHere();
 const away=station?' · '+Math.round(dd(station))+' m':'',fuelLabel=atStation?'⛽ Faire le plein':P.fuel<35&&away?'⛽'+away:'⛽';
 if(fuelAction.textContent!==fuelLabel)fuelAction.textContent=fuelLabel;
 doc.body.classList.toggle('toPump',detour?.k==='fuel');
 fuelAction.setAttribute('aria-label',atStation?'Faire le plein':'Pompe'+away);
 fuelAction.title='Essence et dépannage (F)'+(P.debt?' · Dette '+fmt(P.debt):'');
 $('mission').hidden=!!adviser;
 if(dlgOpen)txt='Discussion en cours…';
 else if(P.fuel<=0){
  tgt=detour?.k==='fuel'?detour:stationTarget();
  txt=tgt?(P.coasting?'Roue libre → ':'À pied → ')+esc(tgt.name)+' · '+Math.round(dd(tgt))+' m':'Panne sèche • Rejoins une rue pour retrouver la station';
 }
 else if(detour){tgt=detour;txt=esc(detour.name)+' · '+Math.round(dd(detour))+' m'}
 else if(chosenClient?.state==='wait'&&chosenClient.g.visible){const c=chosenClient,g=c.g.position;tgt={x:g.x,z:g.z,stopRadius:5.5,name:'Client choisi • '+c.name};txt='Client choisi : '+esc(c.name)+' · '+Math.round(dd(g))+' m'}
 else if(riders.length){const r=active;tgt=r.dest;txt=`${r.dest.icon} ${esc(r.dest.name)} · ${Math.round(dd(tgt))} m`+(riders.length>1?` <small>(+${riders.length-1})</small>`:'')}
 else if(P.fuel<22){tgt=stationTarget()||FUEL.reduce((a,f)=>!a||dd(f)<dd(a)?f:a,null);txt=`⛽ Presque vide : ${esc(tgt?.name||'station')} · ${tgt?Math.round(dd(tgt)):0} m`}
 else{let b=null,bd=1e9;for(const c of clients)if(c.state==='wait'&&c.g.visible&&(!tuto?.client||c===tuto.client)){const d=Math.hypot(c.g.position.x-P.x,c.g.position.z-P.z);if(d<bd){bd=d;b=c}}tgt=b&&{x:b.g.position.x,z:b.g.position.z,stopRadius:tuto?7:5.5,name:'Client à prendre • '+b.name};txt=b?`${b.seats===2?'Deux clients · '+DUO+' F':'Client « ! »'} · ${Math.round(bd)} m`:'Roule : un client « ! » va apparaître'}
 showStop(tgt?.stop);
 focusTarget=tgt;
 const route=navigate(tgt);
 trail(tuto?route:null,tgt);
 let arrow='';if(tgt){
  const end=destinationPoint(tgt);
  const next=tuto&&!detour&&!riders.length||dd(end)<12?end:route?.path.find(p=>dd(p)>9)||route?.path.find(p=>dd(p)>4)||end;
  if(route&&route.length>0&&dd(end)>=12)txt=txt.replace(/\d+ m\b/,Math.round(route.length+guidance.plan.access)+' m');
  else if(!route)txt+=' · cap direct';
  const dx=next.x-P.x,dz=next.z-P.z,a=Math.atan2(-dx*fz+dz*fx,dx*fx+dz*fz);arrow=`<span class="arrow" style="transform:rotate(${a.toFixed(2)}rad)">⬆</span> `}
 if(tuto&&!detour&&!['paid','deal'].includes(tuto.phase)){
  const distance=tgt?Math.round(dd(tgt)):0;
  const hint=transfer?.boarding?'Installation en selle…':tuto.phase==='stop'&&Math.abs(P.v)<1.6?'Attends le client':instructions[tuto.phase]();
  const html=(tgt&&distance>8?arrow:'')+hint+(tgt&&distance>8?' <span class="meters">'+distance+' m</span>':'');
  if($('coachText').innerHTML!==html)$('coachText').innerHTML=html;
 }
 const reminder=roadReminder(route,tgt);
 const aim=goal(career),post=dlgOpen?null:nextBarrier();
 dropThird.hidden=!post||load()<3||Math.abs(P.v)>1;
 const head=tuto?'':aim?'<small class="goal">🎯 '+esc(aim.label)+(aim.target>1?' · '+(Math.floor(aim.now*10)/10).toLocaleString('fr-FR')+' / '+aim.target.toLocaleString('fr-FR'):'')+'</small>':career.grade<4?'<small class="goal">🎯 Encore une course pour ta promotion</small>':'';
 const alert=post?'<small class="police">👮 Contrôle à '+Math.round(post.d/5)*5+' m · 40 km/h et 2 passagers maximum</small>':'';
 if(P.fuel>0)txt=txt.replace(' · cap direct','').replace(/ · \d+ m(?= <small>|$)/,'');
 // Rien d'utile à dire : le bandeau disparaît (l'objectif reste lisible en pause).
 $('mission').classList.toggle('calm',!alert&&!reminder&&!detour&&!riders.length&&P.fuel>=22&&chosenClient?.state!=='wait');
 const html=head+alert+txt+(reminder?'<small class="turnHint">'+esc(reminder)+'</small>':'');if(html!==lastMission){$('mission').innerHTML=html;lastMission=html}}
const placeLayer=add('div',{id:'places'});
const placeBadges=Array.from({length:6},()=>{
 const badge=doc.createElement('div');badge.hidden=true;placeLayer.appendChild(badge);return badge;
});
const landmarks=new Set(['fuel','marketplace','bus_station','hospital','school','bank','pharmacy','place_of_worship','post_office','government','townhall']);
function orderedPlaces(){
 return POIS.map(p=>{
  const d=Math.hypot(p.x-P.x,p.z-P.z);
  const priority=p===focusTarget?-900:p.k==='fuel'?-130:p.k==='marketplace'?-80:landmarks.has(p.k)?-20:0;
  return {p,d,score:d+priority};
 }).sort((a,b)=>a.score-b.score);
}
function labels(){
 if(!rd.isWebGLRenderer)return;
 const w=innerWidth,h=innerHeight,small=w<600;
 const slots=[],wide=small?148:184;
 const limit=aerial?6:small?1:2;
 const top=small?h*.36:h<480?76:100;
 for(const {p,d} of orderedPlaces()){
  if(tuto&&p!==stationTarget()&&(p!==focusTarget||d>80))continue;
  if(d>(aerial?310:p.k==='fuel'||p===focusTarget?240:125))continue;
  V.set(p.x,H(p.x,p.z)+(aerial?5:clamp(d*.12,3.5,9)),p.z).project(cam);
  if(V.z>1||V.z< -1||Math.abs(V.x)>1.02)continue;
  const x=clamp((V.x+1)*w/2,wide/2+6,w-wide/2-6);
  let y=clamp((1-V.y)*h/2-32,top,h*.54);
  if(!small&&x>w-218&&y<280)y=280;
  if(!small&&x<330&&y<238)y=238;
  while(slots.some(q=>Math.abs(q.x-x)<wide+5&&Math.abs(q.y-y)<42))y+=44;
  if(y>h*(aerial?.76:.57))continue;
  const el=placeBadges[slots.length],name=p.name||KIND[p.k][1];
  const text=p.icon+' '+name+' · '+Math.round(d)+'\u00a0m';
  if(el.textContent!==text)el.textContent=text;
  el.className=p.k==='fuel'?'petrol':p===focusTarget?'destination':'';
  el.style.transform='translate('+Math.round(x-wide/2)+'px,'+Math.round(y)+'px)';
  el.hidden=false;slots.push({x,y});
  if(slots.length===limit)break;
 }
 for(let i=slots.length;i<placeBadges.length;i++)placeBadges[i].hidden=true;
}
function fillPlaces(){
 const select=$('choosePlace');
 select.replaceChildren(new Option('Choisir un lieu…',''));
 for(const {p,d} of orderedPlaces().sort((a,b)=>Number(b.p.k==='fuel')-Number(a.p.k==='fuel')||a.d-b.d)){
  select.add(new Option(p.icon+' '+p.name+' · '+Math.round(dd2(destinationPoint(p)))+' m',String(POIS.indexOf(p))));
 }
}
$('choosePlace').onchange=e=>{
 if(!e.target.value)return;
 const place=POIS[Number(e.target.value)];
 if(P.fuel<=0&&place.k!=='fuel'){toast('À sec, choisis une station.');return}
 detour=place;spokenTarget=place;guidance=null;mission();drawMap();
};
function mapNames(mp,S){
 const boxes=[{left:325,w:150,z:25},{left:364,w:72,z:400}];
 mc.font='bold 21px system-ui';mc.textBaseline='middle';
 const main=new Set(['marketplace','post_office','townhall','bus_station']);
 for(const {p} of orderedPlaces().sort((a,b)=>Number(main.has(b.p.k))-Number(main.has(a.p.k))||a.score-b.score)){
  if(p!==focusTarget&&!landmarks.has(p.k))continue;
  const point=p===focusTarget?destinationPoint(p):p;
  const [x,z]=mp(point.x,point.z),str=p.name.length>19?p.name.slice(0,18)+'…':p.name;
  const w=mc.measureText(str).width+16,left=x<S/2?x+13:x-w-13;
  if(Math.hypot(Math.max(Math.abs(left-S/2),Math.abs(left+w-S/2)),Math.abs(z-S/2)+15)>S/2-5)continue;
  if(boxes.some(b=>b.left<left+w+4&&b.left+b.w+4>left&&Math.abs(b.z-z)<34))continue;
  boxes.push({left,w,z});mc.fillStyle=p.k==='fuel'?'#a33222':'#163e37';mc.fillRect(left,z-15,w,30);
  mc.fillStyle='#fff7d9';mc.textAlign='left';mc.fillText(str,left+8,z);
  mc.beginPath();mc.arc(x,z,5,0,7);mc.fill();
  if(boxes.length>=8)break;
 }
 mc.font='bold 20px system-ui';mc.textAlign='center';
 const names=new Set();
 for(const r of ROADS){
  if(!r.name||r.cls>3||names.has(r.name))continue;
  const w=mc.measureText(r.name).width+12;
  for(let k=0;k<r.pts.length;k+=6){
   const [x,z]=mp(...r.pts[k]),left=x-w/2;
   if(Math.hypot(Math.abs(x-S/2)+w/2,Math.abs(z-S/2)+15)>S/2-12)continue;
   if(boxes.some(b=>b.left<left+w+12&&b.left+b.w+12>left&&Math.abs(b.z-z)<53))continue;
   boxes.push({left,w,z});names.add(r.name);
   mc.lineWidth=5;mc.strokeStyle='#fff9e8';mc.strokeText(r.name,x,z);
   mc.fillStyle='#4c4437';mc.fillText(r.name,x,z);break;
  }
  if(names.size===5)break;
 }
}
// ---------- caméra
const camT=new T.Vector3(),look=new T.Vector3();let camInit=false,camOffset=0,camReach=0,roll=0,pitch=0;
// Orbite libre autour du pilote ou du client à l'arrêt. Le départ rend la caméra à la route.
const orbit={id:null,yaw:0,pitch:0,x:0,y:0};
function resetOrbit(){orbit.id=null;orbit.yaw=orbit.pitch=0}
function canOrbit(){return rd.isWebGLRenderer&&P.started&&!paused&&!expanded&&!adviser&&!transfer&&
 !aerial&&!ended&&!P.impound&&!P.errand&&(!dlgOpen||dlgOpen.state==='talk')&&Math.abs(P.v)<.5}
viewRider.hidden=!rd.isWebGLRenderer;
viewRider.onclick=()=>{
 if(!canOrbit())return toast('Arrête-toi pour regarder autour de la moto.');
 orbit.yaw=orbit.yaw?0:Math.PI-.59;orbit.pitch=0;
};
rd.domElement.addEventListener('pointerdown',e=>{
 if(!canOrbit()||e.button!==0)return;
 orbit.id=e.pointerId;orbit.x=e.clientX;orbit.y=e.clientY;rd.domElement.setPointerCapture(e.pointerId);
});
rd.domElement.addEventListener('pointermove',e=>{
 if(orbit.id!==e.pointerId)return;
 orbit.yaw+=(e.clientX-orbit.x)*Math.PI*2/Math.max(360,innerWidth);
 orbit.pitch=clamp(orbit.pitch+(e.clientY-orbit.y)*.004,-.19,.68);
 orbit.x=e.clientX;orbit.y=e.clientY;
});
rd.domElement.addEventListener('lostpointercapture',e=>{if(orbit.id===e.pointerId)orbit.id=null});
function updCam(dt){
 if(!canOrbit())resetOrbit();
 if(orbit.yaw||orbit.pitch){
  const person=dlgOpen?.g?.position;
  const pivot=person||bike.position;
  const base=person?Math.atan2(P.x-pivot.x,P.z-pivot.z):P.h+Math.PI;
  const a=base+orbit.yaw,dx=Math.sin(a),dz=Math.cos(a);
  let distance=(person?2.65:innerHeight>innerWidth?4:3.8)*Math.cos(orbit.pitch);
  while(distance>1&&!clearPath(pivot.x,pivot.z,pivot.x+dx*distance,pivot.z+dz*distance,.16))distance-=.25;
  cam.position.set(pivot.x+dx*distance,pivot.y+1.45+distance*Math.tan(orbit.pitch),pivot.z+dz*distance);
  cam.lookAt(pivot.x,pivot.y+(person?1.15:1.08),pivot.z);
  camInit=false;return;
 }
 if(serviceSite&&doc.body.classList.contains('atPump')){
  const f=serviceSite,view=forecourt(f,2.9,innerHeight>innerWidth?7.8:6.9),focus=forecourt(f,2,1.8);
  const floor=pumpStaff.position.y;
  cam.position.set(view.x,floor+1.45,view.z);cam.lookAt(focus.x,floor+.84,focus.z);
  camInit=false;return;
 }
 if(transfer){
  const {side,t,duration}=transfer;
  const a=side*(1.19+.32*t/duration),d=innerWidth<innerHeight?4.25:3.45;
  const pos=bodyG.localToWorld(new T.Vector3(Math.sin(a)*d,1.62,-.64-Math.cos(a)*d));
  if(clearPath(P.x,P.z,pos.x,pos.z,.2)){
   cam.position.copy(pos);
   cam.lookAt(bodyG.localToWorld(new T.Vector3(.36*side,1.15,-.53)));
   camInit=false;return;
  }
 }
 if(dlgOpen&&clients.includes(dlgOpen)){
  // Champ / contrechamp à hauteur de visage, en deçà de la moto.
  const pos=dlgOpen.g.position,angle=Math.atan2(P.x-pos.x,P.z-pos.z);
  const offset=Math.sin(P.h-angle)>0?-.74:.74;
  const reach=(innerWidth<innerHeight?2.85:2.63)+.22*Math.max(0,1-(dlgOpen.talkAge||0));
  dlgOpen.talkAge=(dlgOpen.talkAge||0)+dt;
  // Décaler la caméra pour ne pas filmer à travers le pilote.
  cam.position.set(pos.x+Math.sin(angle),pos.y+1.4,pos.z+Math.cos(angle));
  for(const side of [offset+.12*Math.sin(dlgOpen.talkAge*.83),-offset,1.14,-1.14]){
   const x=pos.x+reach*Math.sin(angle+side),z=pos.z+reach*Math.cos(angle+side);
   if(!clearPath(pos.x,pos.z,x,z,.14)||taxis.some(t=>t.g.visible&&segmentGap(t.g.position.x,t.g.position.z,x,z,pos.x,pos.z)<1.3**2))continue;
   cam.position.set(x,pos.y+1.42,z);break;
  }
  cam.lookAt(pos.x,pos.y+1.2,pos.z);
  camInit=false;return;
 }
 if(adviser){
  // Placer la caméra du côté du joueur, en gardant le visage au-dessus du dialogue.
  const pos=adviser.g.position,dx=P.x-pos.x,dz=P.z-pos.z;
  const size=Math.hypot(dx,dz)||1;
  const factor=Math.min(size*.78,innerWidth<innerHeight?2.3:3.3)/size;
  cam.position.set(pos.x+dx*factor,pos.y+1.43,pos.z+dz*factor);
  cam.lookAt(pos.x,pos.y+(innerWidth<innerHeight?1.03:.75),pos.z);
  camInit=false;return;
 }

 if(aerial){
  cam.position.set(P.x+72,P.y+128,P.z+99);cam.lookAt(P.x,P.y,P.z);return;
 }
 const [fx,fz]=fwd(),back=walking?4.8:6.4+load()*.4;
 // Choisir une vue de trois quarts quand une façade coupe le recul normal.
 let best=-Infinity,behind=back,angle=0;
 for(const offset of [0,.4,-.4,.85,-.85,1.22,-1.22]){
  const ux=Math.sin(P.h+offset),uz=Math.cos(P.h+offset);
  let reach=back;
  while(reach>1&&!clearPath(P.x,P.z,P.x-ux*reach,P.z-uz*reach,.16))reach-=.65;
  const score=reach-Math.abs(offset)*2;
  if(score>best){best=score;behind=reach;angle=offset}
  if(score>=back-.01)break;
 }
 if(camInit){
  const next=lerp(camOffset,angle,1-Math.exp(-dt*6));
  const reach=Math.min(behind,camReach+dt*4);
  if(clearPath(P.x,P.z,P.x-Math.sin(P.h+next)*reach,P.z-Math.cos(P.h+next)*reach,.16)){
   angle=next;behind=reach;
  }
 }
 camOffset=angle;camReach=behind;
 const tx=P.x-Math.sin(P.h+angle)*behind,tz=P.z-Math.cos(P.h+angle)*behind;
 camT.set(tx,Math.max(P.y+(walking?2.25:2.85),H(tx,tz)+1.65),tz);
 if(!camInit||cam.position.distanceTo(camT)>10||!clearPath(P.x,P.z,cam.position.x,cam.position.z,.12)){
  cam.position.copy(camT);camInit=true;
 }else cam.position.lerp(camT,1-Math.exp(-dt*6));
 const lead=(walking?1.4:4.8)*Math.pow(behind/back,2)*Math.max(.12,Math.cos(angle)**3);
 look.set(P.x+fx*lead,P.y+1.2,P.z+fz*lead);
 if(P.shake>0){look.x+=(R()-.5)*P.shake;look.y+=(R()-.5)*P.shake;P.shake=Math.max(0,P.shake-dt)}cam.lookAt(look);cam.rotateX(bounce*.014);cam.rotateZ(roll*.075)}
// ---------- boucle
function resize(){rd.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.fov=innerWidth<innerHeight?72:60;cam.updateProjectionMatrix()}addEventListener('resize',resize);resize();
// ---------- première course guidée et découverte progressive
// Une consigne à la fois ; l'étape avance quand le joueur a réussi l'action. Sauvegardé dans career.tutorial.
// career.seen garde les bulles « première fois » déjà montrées (police, essence, carte…).
const coach=add('div',{id:'coach',class:'card',role:'status','aria-live':'polite'},'<span id="coachStep"></span><p id="coachText"></p><div class="coachRow"><button class="t" id="coachOk">Compris</button><button id="coachSkip" title="Passer le tutoriel" aria-label="Passer le tutoriel">Passer</button></div>');
coach.hidden=true;
const tipQueue=[];let tipT=0,tipOpen=null;
const keyCap=k=>'<kbd>'+k+'</kbd>';
function coachShow(html,{step='',ok=false,skip=false}={}){
 coach.hidden=false;$('coachStep').textContent=step;$('coachStep').hidden=!step;
 if($('coachText').innerHTML!==html)$('coachText').innerHTML=html;
 $('coachOk').hidden=!ok;$('coachSkip').hidden=!skip;
}
function highlight(id){for(const e of doc.querySelectorAll('.coachHL'))if(e.id!==id)e.classList.remove('coachHL');if(id)$(id)?.classList.add('coachHL')}
const tutoWanted=()=>{
 let forced=null;try{forced=localStorage.getItem('bl-tuto')}catch{}
 if(forced==='0')return false;
 // Les tests automatisés existants jouent sans tutoriel, sauf demande explicite (bl-tuto = 1).
 if(navigator.webdriver&&forced!=='1')return false;
 return !career.tutorial&&!career.stats.rides&&!P.rides&&!riders.length;
};
const dd2=o=>Math.hypot(o.x-P.x,o.z-P.z);
// La première course commence dans la voie actuelle. Favoriser un trajet court
// qui continue dans le même sens, sans demi-tour au départ.
function firstFare(){
 const [fx,fz]=fwd(),c=clients[0];
 for(const ahead of [24,21,27,18,30,33]){
  const u=P.x+fx*ahead,v=P.z+fz*ahead;
  if(!clearPath(P.x,P.z,u,v,.7)||roadInfo(u,v).d>0)continue;
  for(const offset of [3.45,2.85,2.25,-3]){
   const x=u+fz*offset,z=v-fx*offset;
   if(!walkable(u,v,x,z)||!spaceFree(x,z,c.g,1.25)||inZone(x,z,3)||!streets.plan(P.x,P.z,{x,z,stopRadius:7}))continue;
   const candidates=DEST.filter(d=>{
    const dist=Math.hypot(d.x-x,d.z-z);
    return dist>85&&dist<360&&!d.reach&&d.k!=='bus_station'&&(d.x-x)*fx+(d.z-z)*fz>35;
   }).sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z));
   let dest=null,best=Infinity;
   for(const d of candidates){
    const r=streets.plan(u,v,d)?.short;
    if(!r||r.length>400)continue;
    const next=r.path.find(p=>Math.hypot(p.x-u,p.z-v)>10);
    const score=r.length+(d.name.length<9?85:0)+(next&&(next.x-u)*fx+(next.z-v)*fz>5?0:500);
    if(score<best){dest=d;best=score}
   }
   if(!dest)continue;
   if(c.g){unsay(c.g,'ex');c.g.visible=false}
   Object.assign(c,{g:c.pool[2],name:'Aïcha',state:'wait',cool:0,ty:TYPES[1],t:0,seats:1,rose:false,parcel:false,declined:false,hailed:false,dest});
   c.g.position.set(x,H(x,z)+.1,z);c.g.rotation.y=Math.atan2(P.x-x,P.z-z);
   c.g.visible=true;c.g.userData.play('Idle_Loop');say(c.g,'!','ex',1e9,2.35);
   return c;
  }
 }
 return clients.filter(c=>c.state==='wait').sort((a,b)=>dd2(a.g.position)-dd2(b.g.position))[0];
}
const instructions={
 gas:()=>MOB?'Maintiens <b>GAZ</b>':'Maintiens '+keyCap('↑')+' ou '+keyCap('Z'),
 find:()=> 'Rejoins <b>'+esc(tuto.client?.name||'le client')+'</b>',
 stop:()=>'Arrêt assisté',
 deal:()=>'Accepte la course',
 ride:()=>riders[0]?.careTrip?(MOB?'GAZ':'↑')+' · <b>30 km/h max</b>':MOB?'Maintiens <b>GAZ</b> · guidage':'Maintiens '+keyCap('↑')+' · guidage',
 drop:()=>'Arrêt assisté',
 paid:()=>'<b>+'+fmt(tuto.gain)+'</b> · '+(tuto.thanks||'Bravo !')
};
function tutoStart(){
 if(!tutoWanted())return;
 rubbish.visible=false;
 tuto={phase:'gas',heading:P.h,client:null,x:P.x,z:P.z,rides0:P.rides,money0:P.money,gain:0};
 tuto.client=firstFare();
 doc.body.classList.add('tuto');tutoShow();
}
function tutoShow(){
 const phase=tuto.phase,done=phase==='paid';
 highlight(phase==='gas'?'gaz':phase==='drop'?'frein':null);
 doc.body.classList.toggle('tutoDeal',phase==='deal');
 coachShow(instructions[phase](),{ok:done,skip:!done});
 coach.classList.toggle('done',done);doc.body.classList.toggle('tutoPaid',done);
 $('coachOk').textContent=done?'Continuer':'Compris';
}
function tutoEnd(){
 rubbish.visible=true;guidance=null;
 tuto=null;career.tutorial=true;highlight(null);
 doc.body.classList.remove('tuto','tutoDeal','tutoPaid');$('coachOk').textContent='Compris';coach.hidden=true;coach.classList.remove('done');saveTown();
}
function tutoUpdate(){
 const s=tuto;
 if(s.phase==='paid'){
  if(performance.now()-s.paidAt>3700||Math.abs(P.v)>.5||dlgOpen||detour)tutoEnd();
  return;
 }
 let phase;
 if(P.rides>s.rides0){phase='paid';career.tutorial=true;s.paidAt=performance.now();s.gain=Math.max(0,P.money-s.money0)}
 else if(riders.length)phase=dd2(riders[0].dest.stop)<40?'drop':'ride';
 else if(dlgOpen&&clients.includes(dlgOpen)){s.client=dlgOpen;phase='deal'}
 else{
  if(!s.client||!['wait','come'].includes(s.client.state))s.client=clients.find(c=>c.state==='wait'&&c.g.visible);
  const d=s.client?dd2(s.client.g.position):Infinity;
  phase=d<12?'stop':dd2(s)<3?'gas':'find';
 }
 if(phase!==s.phase){s.phase=phase;tutoShow()}
}
$('coachSkip').onclick=()=>{tutoEnd()};
$('coachOk').onclick=()=>{if(tuto)tutoEnd();else hideTip()};
// Bulle d'une ligne la première fois qu'un système apparaît.
function tip(id,html,seconds=7){
 if(tuto||(career.seen||{})[id]||tipQueue.some(t=>t.id===id)||tipOpen===id)return;
 career.seen={...career.seen,[id]:1};saveTown();tipQueue.push({id,html,seconds});
}
function hideTip(){tipOpen=null;tipT=0;coach.hidden=true;coach.classList.remove('tip')}
function tipsUpdate(dt){
 if(tuto)return;
 if(dlgOpen||transfer)return;
 if(tipOpen){tipT-=dt;if(tipT<=0)hideTip();return}
 const t=tipQueue.shift();if(!t)return;
 tipOpen=t.id;tipT=t.seconds;coach.classList.add('tip');coachShow(t.html,{ok:true});
}
function discover(){
 if(tuto||!P.started)return;
 if(onDuty(P.minutes)&&ZONES.some(z=>Math.hypot(z.x-P.x,z.z-P.z)<110))tip('zone','🚫 Zone interdite devant toi : dépose vite et repars. Après 10 s d’arrêt, la mairie prend ta moto.',9);
 if(P.fuel<=0&&!P.coasting&&!canMount(grade()))tip('dry',MOB?'Panne sèche ! Maintiens <b>POUSSER</b> pour pousser, ou touche <b>Essence</b> pour de l’aide.':'Panne sèche ! Maintiens '+keyCap('↑')+' pour pousser, ou '+keyCap('F')+' pour de l’aide.',9);
 else if(P.fuel>0&&P.fuel<22)tip('lowfuel','⛽ Essence basse : la carte montre la station. Arrêté, touche ⛽'+(MOB?'':' ou '+keyCap('F'))+'.',9);
 if(load()===1&&P.rides>=1&&Math.abs(P.v)>2)tip('two','Tu peux prendre un 2ᵉ client en route. À trois, la police verbalise.',8);
 if(P.rides>=2&&!riders.length&&Math.abs(P.v)<.5)tip('talk','Perdu ? Arrête-toi près d’un passant et touche 💬'+(MOB?'':' ou '+keyCap('E'))+'.',8);
}
goButton.onclick=()=>{
 goButton.disabled=true;goButton.textContent='En route…';
 $('ltxt').textContent='Préparation de la première vue du quartier';
 $('newGame').hidden=true;
 P.started=true;syncAudio();
 // Laisser le navigateur afficher la réponse au toucher avant la compilation
 // des matériaux WebGL. L'horloge reste immobile pendant cette préparation.
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  $('intro').remove();doc.body.classList.remove('intro');
  if(P.impound)showImpound();else if(P.errand)showTrip();else tutoStart();
  last=performance.now();
  requestAnimationFrame(frame);
 }));
};
$('newGame').onclick=()=>{if(window.confirm('Nouvelle partie à 6 h avec 1 000 FCFA ? Tu gardes ton grade.')){writeSave(null);location.reload()}};
const updateScenery=rd.isWebGLRenderer?BL.prepareScenery(sc):null;
const visibleArea=new T.Frustum(),viewMatrix=new T.Matrix4(),personBounds=new T.Sphere(new T.Vector3(),2.5);
restoreTown();
let last=performance.now(),fr=0;
const restartNow=add('button',{id:'restartNow',class:'card'},'Recommencer');
restartNow.onclick=()=>{
 if(!P.started||ended)return;
 const old=paused;pause(true);
 if(window.confirm('Recommencer à 6 h avec 1 000 FCFA et effacer cette partie ? Tu gardes ton grade.')){
  P.started=false;writeSave(null);location.reload();
 }else pause(old);
};
let lowWarned=false;
function streetEvents(){
 if(dlgOpen||settling||P.errand||ended)return;
 if(P.minutes>=P.dueDay*1440){
  const day=P.dueDay++,income=P.receipts,out=P.expenses;
  const paid=Math.min(Math.max(0,P.money),500+P.arrears);
  pay(-paid);P.arrears+=500-paid;
  P.receipts=P.expenses=0;careerEvent({type:'day',paid:P.arrears===0});
  if(P.arrears>=1500)return gameOver('Le propriétaire reprend sa moto après 1 500 FCFA de versements impayés.');
  dialog(support,'Bilan du jour '+day,'Recettes '+fmt(income)+' · Dépenses '+fmt(out)+'<br>Versement au propriétaire '+fmt(paid)+' · Reste dû '+fmt(P.arrears)+(P.ownerDebt?'<br>Avance pour la fourrière à rembourser '+fmt(P.ownerDebt):'')+(P.arrears>=1000?'<br><b>Encore un versement manqué et il reprend sa moto.</b>':''),[{t:'Continuer',f:closeDlg}]);return;
 }
 if(P.fuel>0&&P.fuel<12&&P.money<150&&!lowWarned){lowWarned=true;notices.push('<b style="color:#c0392b">Attention</b>Réservoir et poche presque vides. Sans essence ni argent, la partie se termine.')}
 if(P.fuel>25)lowWarned=false;
 checkBarriers();
}
function frame(now){requestAnimationFrame(frame);const elapsed=clamp((now-last)/1000,0,1),dt=Math.min(.1,elapsed);last=now;fr++;
 if(ended||paused||!P.started)return;
 if(P.impound){if(P.impound.gifts)passImpound(elapsed*10);return}
 if(P.loss||broke()){gameOver();return}
 if(P.errand){
  if(gravelSound)gravelSound.gain.gain.value=0;
  if(engine)engine.g.gain.value=0;
  advanceTrip(elapsed);return;
 }
 if(now-lastSave>4000){saveTown();lastSave=now}
 if(fr%10===0)updVendors();streetEvents();if(ended)return;careerScene();if(paused)return;updateDay(dlgOpen?0:elapsed);streetArt.update(dt,1-sky.material.uniforms.day.value);
 if(!adviser&&dlgOpen!==support){
  remainder+=dt;
  while(remainder+1e-10>=STEP){
   remainder-=STEP;drive(STEP);
   if(dlgOpen===support||P.fuel<=0&&!wasDry){remainder=0;break}
  }
 }
 if(P.loss||broke()){gameOver();return}
 updatePushing();roadFeedback(dt);watchZones(dt);if(P.impound)return;
 if(!chassis||dlgOpen||transfer||adviser)rideHeight(STEP,0,0);
 const speed=Math.abs(P.v);
 roll=chassis.roll;pitch=chassis.pitch;
 // Les butées limitent la course de la suspension. Les pneus gardent leur
 // contact avec le sol pendant que le cadre plonge et se redresse.
 const [fx,fz]=fwd(),ground=d=>surfaceHeight(P.x+fx*d,P.z+fz*d);
 const front=ground(.814),rear=ground(-.861);
 const lift=chassis.height-chassis.floor;
 const floor=Math.max(ground(0),(front+rear)/2);
 P.y=floor+.044+lift;
 bike.position.set(P.x,P.y,P.z);bike.rotation.y=P.h;
 bodyG.position.y=Math.max(-.034,chassis.travel+bounce*.3);
 bodyG.rotation.x=pitch;bodyG.rotation.z=roll;
 for(const w of wheels){
  const pivot=w.parent,d=pivot.position.z,contact=d>0?front:rear;
  pivot.rotation.y=d>0?P.steer*.35/(1+speed*.1):0;
  // Rayon vertical du tore incliné, direction de la roue comprise.
  const axisY=Math.sin(roll)*Math.cos(pitch)*Math.cos(pivot.rotation.y)+Math.sin(pitch)*Math.sin(pivot.rotation.y);
  const radius=.078+.305*Math.sqrt(Math.max(0,1-axisY*axisY));
  const dy=contact-floor-.044+Math.sin(pitch)*d-bodyG.position.y;
  pivot.position.y=(radius+dy)/(Math.cos(roll)*Math.cos(pitch));
 }
 for(const patch of patches){
  patch.visible=!chassis.air;
  patch.position.y=(patch.position.z>0?front:rear)-P.y+.012;
  patch.rotation.x=-Math.PI/2-Math.atan2(front-rear,1.675);
 }
 fork.rotation.y=P.steer*.35/(1+speed*.1);
 for(const w of wheels)w.rotation.x+=P.v*dt/.383;
 if(engine){engine.o.frequency.value=55+Math.abs(P.v)*9;engine.g.gain.value=P.fuel<=0||dlgOpen===support?0:.025+Math.min(.04,Math.abs(P.v)*.003)}
 if(dlgOpen!==support){updPeds(dt);insult.hidden=!rudeWalker();updClients(dt);updMates();updTaxis(dt);streetLife(dt);if(!adviser&&!transfer)updRiders(walking?0:dt);}
 staffUpdate(dt);transferFrame(dt);updCam(dt);cam.updateMatrixWorld();
 updateScenery?.(cam,bike.position,sc.fog.far);
 visibleArea.setFromProjectionMatrix(viewMatrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
 for(const g of MIX){
  if(!g.visible)continue;
  if(!g.userData.always){
   // Garder le champ de la conversation libre sans déplacer les passants.
   if(dlgOpen?.state==='talk'&&dlgOpen.g!==g&&!g.userData.seated){
    const a=cam.position,b=dlgOpen.g.position,c=g.position;
    if(segmentGap(c.x,c.z,a.x,a.z,b.x,b.z)<1.32**2){g.userData.model.visible=false;continue}
   }
   // Le groupe reste actif pour les collisions et les dialogues hors champ.
   g.getWorldPosition(personBounds.center);personBounds.center.y+=1;
   const distance=personBounds.center.distanceTo(bike.position);
   g.userData.model.visible=distance<22||visibleArea.intersectsSphere(personBounds);
   if(!g.userData.model.visible||distance>(MOB?75:105))continue;
  }
  g.userData.mx.update(dt);
  const client=clients.find(c=>c.g===g);
  const interaction=client?.state;
  const dist=g===rider?0:g.position.distanceTo(bike.position);
  const greet=g===pumpStaff&&dist<14&&!doc.body.classList.contains('atPump')||interaction==='wait'&&dist<23&&client.cool<=0&&(!tuto||client===tuto.client);
  const atPump=g===pumpStaff&&doc.body.classList.contains('atPump');
  const speaking=(interaction==='talk'&&client.lineTime>0)||g===adviser?.g||atPump;
  if(client&&client.lineTime>0)client.lineTime-=dt;
  const look=g===rider&&dlgOpen?.state==='talk'?Math.atan2(dlgOpen.g.position.x-P.x,dlgOpen.g.position.z-P.z)-P.h:
    g===rider?P.steer*.4:interaction==='talk'||atPump?
    Math.atan2(cam.position.x-g.position.x,cam.position.z-g.position.z)-g.rotation.y:
    !g.userData.seated&&dist<12?
    Math.atan2(P.x-g.position.x,P.z-g.position.z)-g.rotation.y:0;
  g.userData.fit?.();
  g.userData.pose(dt,look,greet,speaking,g===rider?roll:0,client?.reaction,client?.lineTime||0);
  if(client?.lineTime<=0&&interaction==='talk')g.userData.play('Idle_Loop');
  if(interaction==='talk'){
   const toward=Math.atan2(P.x-g.position.x,P.z-g.position.z);
   turnTo(g,toward+(Math.sin(P.h-toward)>0?-.42:.42),dt*.65);
  }
  else if(greet)turnTo(g,Math.atan2(P.x-g.position.x,P.z-g.position.z),dt*.45);
 if(!g.userData.seated){
   const {model,feet}=g.userData;
   model.position.y=0;g.updateMatrixWorld(true);
   let correction=-Infinity;
   for(const foot of feet){
     const a=foot.matrixWorld.elements;
     correction=Math.max(correction,H(a[12],a[14])+.12+(foot.name.startsWith('ball')?.045:.095)-a[13]);
   }
   model.position.y=correction;
   if(transfer?.g===g)transferPose(transfer);
 }}
 if(walking)grip();
 sun.position.copy(bike.position).add(SUN);sun.target.position.copy(bike.position);sky.position.copy(cam.position);hills.position.copy(cam.position);

 if(tuto)tutoUpdate();else{discover();tipsUpdate(dt)}

 updFares(dt);mission();labels();if(fr%3===0)drawMap();drawBubbles(dt);
 $('fuelPct').textContent=Math.ceil(P.fuel)+'%';$('kmh').textContent=Math.round(Math.abs(P.v)*3.6);$('fuelbar').style.width=P.fuel+'%';$('fuelbar').style.background=P.fuel<22?'#e0442e':'#4cbf4a';
 if(toastT>0){toastT-=dt;if(toastT<=0)$('toast').classList.remove('on')}
 if(window.__camHook)window.__camHook(cam,{P,peds,clients,taxis,bike});
 if(window.__camOverride)window.__camOverride(cam,T);rd.render(sc,cam)}
$('money').textContent=fmt(P.money);showRep();
goButton.style.setProperty('--p','100%');goButton.disabled=false;goButton.id='go';$('ltxt').textContent=saved?.run?'Ta partie t’attend.':'Prêt !';
window.__bl={BLOCKS,beacon,surfaceHeight,streetNetwork,HEAPS,RISKS,SMELLS,compareClients,estimate,get smell(){return smell},get lurkLeft(){return lurkLeft},get chosenClient(){return chosenClient},ZONES,inZone,AGENTS,poundSpot,get zoneLeft(){return zoneLeft},COPS,vendors,barrier:nextBarrier,careerEvent,placeClient,saveTown,get career(){return career},streetArt,FUEL,bike,bodyG,get rough(){return rough},dust,arm,grade,roadInfo,H,get ended(){return ended},fuelOptions,roundTrip,walker,rider,sky,engineState:()=>engine,pumpStaff,get transfer(){return transfer},get walking(){return walking},get adviser(){return adviser},get detour(){return detour},streets,clearPath,walkable,DEST,get guidance(){return guidance},P,peds,clients,taxis,POIS,openTalk,accept,counter,horn,scold,rudeWalker,get riders(){return riders},get dlg(){return dlgOpen},get tuto(){return tuto?.phase??null},tutoStart,tutoEnd};
})();
