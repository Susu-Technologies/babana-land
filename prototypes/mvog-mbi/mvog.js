// Banana Land – Mvog-Mbi : le vrai quartier (OpenStreetMap + relief SRTM), personnages 3D, passagers multiples, négociation.
(()=>{'use strict';
const T=window.THREE,BL=window.BL,D=window.MVOG,doc=document,$=id=>doc.getElementById(id);
const MOB=matchMedia('(pointer:coarse)').matches;
let seed=20261211;const R=()=>(seed=(seed*16807)%2147483647)/2147483647,pick=a=>a[(R()*a.length)|0],clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,r50=v=>Math.round(v/50)*50;
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const add=(tag,attrs,html='')=>{const e=doc.createElement(tag);for(const k in attrs)e.setAttribute(k,attrs[k]);e.innerHTML=html;doc.body.appendChild(e);return e};
// ---------- interface (cartes crème de l'image 5)
add('div',{id:'hud',class:'card'},'<b>BANANA LAND</b><div id="money">1 000 FCFA</div><div class="fuel"><span aria-hidden="true">⛽</span><span class="bar" role="meter" aria-label="Essence"><i id="fuelbar"></i></span></div><div class="rep" id="rep"></div>');
add('canvas',{id:'map',width:300,height:300,'aria-label':'Mini-carte'});
add('div',{id:'mission',class:'card',role:'status'});
add('div',{id:'speed',class:'card'},'<span id="kmh">0</span> <small>km/h</small>');
add('div',{id:'joy','aria-label':'Direction'},'<i></i>');
add('div',{id:'gaz',class:'rb',role:'button','aria-label':'Gaz'},'GAZ');
add('div',{id:'frein',class:'rb',role:'button','aria-label':'Frein'},'FREIN');
add('div',{id:'pim',class:'rb',role:'button','aria-label':'Klaxon'},'PIM');
add('div',{id:'dlg',class:'card',role:'dialog','aria-live':'polite'});
add('div',{id:'toast',class:'card',role:'status'});
const BUB=add('div',{id:'bubbles'});
add('div',{id:'intro'},`<div class="card"><h2>Mvog-Mbi, Yaoundé</h2><p>Le vrai quartier : rues, maisons et revêtements d'OpenStreetMap, relief réel du terrain. Tu es benskineur.</p><ul>
<li><b>Rouler</b> : flèches ou ZQSD / WASD, ou joystick + GAZ / FREIN</li>
<li><b>Klaxon</b> : Espace ou PIM. Les piétons se poussent… ou râlent.</li>
<li><b>Clients</b> : arrête-toi près d'une bulle jaune <b>!</b> et négocie. Tu peux en prendre plusieurs : à deux derrière ça passe, à trois ils râlent… et la police veille.</li>
<li><b>Courses</b> : la flèche montre la destination la plus proche. Roule doux, ta réputation ⭐ fait monter les prix.</li>
<li><b>Essence</b> : arrête-toi dans une station ⛽ (Total, MRS…).</li></ul>
<button class="t" id="go">On y va !</button><small>Carte : © contributeurs OpenStreetMap (ODbL). Relief : SRTM 30 m (OpenTopoData).</small></div>`);
// ---------- rendu
const rd=new T.WebGLRenderer({antialias:!MOB});rd.setPixelRatio(Math.min(devicePixelRatio,MOB?1.25:1.5));rd.shadowMap.enabled=true;rd.shadowMap.type=T.PCFSoftShadowMap;rd.domElement.id='gl';doc.body.prepend(rd.domElement);
const sc=new T.Scene();sc.fog=new T.Fog(0xffd99a,150,MOB?420:620);
const cam=new T.PerspectiveCamera(60,1,.3,2600);
const sky=new T.Mesh(new T.SphereGeometry(2000,24,12),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 p;void main(){float h=normalize(p).y;gl_FragColor=vec4(mix(vec3(1.,.85,.6),vec3(.45,.7,.93),smoothstep(-.05,.35,h)),1.);}'}));sc.add(sky);
sc.add(new T.HemisphereLight(0xffeccc,0x8a5030,.8));
const sun=new T.DirectionalLight(0xffd08c,.95);sun.castShadow=true;sun.shadow.mapSize.set(MOB?1024:2048,MOB?1024:2048);Object.assign(sun.shadow.camera,{left:-70,right:70,top:70,bottom:-70,near:1,far:600});sun.shadow.bias=-.0008;sc.add(sun,sun.target);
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
for(const[cls,name,f,pv]of D.roads){if(f.length<4)continue;const w=RW[cls],pts=resample(f,3),r={cls,name,w,pts,paved:pv===1||(pv===-1&&cls<=3)};
 let a=1e9,b=-1e9,c=1e9,d=-1e9;for(const p of pts){a=Math.min(a,p[0]);b=Math.max(b,p[0]);c=Math.min(c,p[1]);d=Math.max(d,p[1])}r.bb=[a,b,c,d];ROADS.push(r);pts.forEach((p,k)=>gadd(RG,p[0],p[1],[p[0],p[1],w/2,r,k]))}
function roadInfo(x,z,r=10){let s=null,d=1e9;gnear(RG,x,z,r,v=>{const q=Math.hypot(v[0]-x,v[1]-z)-v[2];if(q<d){d=q;s=v}});return{d,s}}
function tangent(r,k){const p=r.pts,a=p[Math.max(0,k-1)],b=p[Math.min(p.length-1,k+1)];let x=b[0]-a[0],z=b[1]-a[1];const l=Math.hypot(x,z)||1;return[x/l,z/l]}
// canal du Mfoundi et ruisseaux
const WG=new Map(),WATER=D.water.map(f=>resample(f,3));WATER.forEach(pts=>pts.forEach(p=>gadd(WG,p[0],p[1],p)));
function waterDist(x,z){let d=1e9;gnear(WG,x,z,8,p=>{d=Math.min(d,Math.hypot(p[0]-x,p[1]-z))});return d}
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
 const geo=new T.PlaneGeometry(3600,3800,MOB?200:300,MOB?210:316);geo.rotateX(-Math.PI/2);const p=geo.attributes.position,uv=geo.attributes.uv,col=[];
 for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);p.setY(i,Hout(x,z)-.05);uv.setXY(i,(x-X0)/(X1-X0),1-(z-Z0)/(Z1-Z0));const out=Math.hypot(Math.max(0,X0-x,x-X1),Math.max(0,Z0-z,z-Z1))>0,k=out?.8+.25*Math.sin(x*.05)*Math.cos(z*.04):1;col.push(k,k,k)}
 geo.setAttribute('color',new T.Float32BufferAttribute(col,3));geo.computeVertexNormals();
 const m=new T.Mesh(geo,toon(0xffffff,{map:tex,vertexColors:true}));m.receiveShadow=true;sc.add(m)}
// rubans posés sur le relief : goudron, latérite, trottoirs, pointillés, canal bétonné
{const G={};const B=k=>G[k]||(G[k]={pos:[],idx:[]});
 function ribbon(b,pts,w,y){const n=pts.length;if(n<2)return;const base=b.pos.length/3;
  for(let i=0;i<n;i++){const p=pts[i],a=pts[Math.max(0,i-1)],c=pts[Math.min(n-1,i+1)];let dx=c[0]-a[0],dz=c[1]-a[1];const l=Math.hypot(dx,dz)||1;dx/=l;dz/=l;
   for(const s of[1,-1]){const x=p[0]-dz*w/2*s,z=p[1]+dx*w/2*s;b.pos.push(x,H(x,z)+y,z)}
   if(i<n-1){const k=base+i*2;b.idx.push(k,k+2,k+1,k+1,k+2,k+3)}}}
 for(const pts of WATER){ribbon(B('bank'),pts,9,.06);ribbon(B('water'),pts,5,.09)}
 for(const r of ROADS){const y=.16+(6-r.cls)*.012;if(r.cls<=3)ribbon(B('curb'),r.pts,r.w+2.6,.12);ribbon(B(r.paved?'asph':'dirt'),r.pts,r.w,y);
  if(r.cls<=2)for(let k=0;k+1<r.pts.length;k+=2){const a=r.pts[k],c=r.pts[k+1];ribbon(B('dash'),[a,[lerp(a[0],c[0],.8),lerp(a[1],c[1],.8)]],.28,y+.03)}}
 const MC={curb:0xd9c8a8,asph:0x5b5a61,dirt:0xa94e2e,dash:0xfff6dc,bank:0x9b9488,water:0x3d8cbd};
 for(const k in G){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(G[k].pos,3));g.setIndex(G[k].idx);g.computeVertexNormals();
  const m=new T.Mesh(g,toon(MC[k],{polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}));m.receiveShadow=true;sc.add(m)}}
// ---------- bâtiments réels (empreintes et types OSM), murs pastel, toits de tôle
const BLD=[],BG=new Map();
{const WALLC=[0xf6e7c8,0xf2c6b4,0xbfe0e8,0xcfe8c0,0xf4d58d,0xe9b7c9,0xfaf6ee,0xe0c3a0,0xf7d9b0,0xd4e3f0],ROOFC=[0xa9552f,0x9d9d9d,0x7d4a2e,0xc06a3a,0x8fa3ab,0xb0afa8];
 const TY={church:[0xfbf6ec,0xb5402a,3],cathedral:[0xfbf6ec,0xb5402a,4],school:[0xf3e2b8,0x2f6fb5,0],public:[0xe8e1d0,0x9d9d9d,0],hangar:[0xc9ccce,0x8f9aa0,1.4],office:[0xdfe6ee,0xb9b2a6,0],hotel:[0xf4d58d,0xb9b2a6,0]};
 const wp=[],wu=[],wc=[],rp=[],rc=[],lp=[],c=new T.Color(),rcol=new T.Color();
 const tri=(a,b,d)=>{let[p,q,r]=[a,b,d];if((q[2]-p[2])*(r[0]-p[0])-(q[0]-p[0])*(r[2]-p[2])<0)[q,r]=[r,q];rp.push(...p,...q,...r);for(let i=0;i<3;i++)rc.push(rcol.r,rcol.g,rcol.b)};
 const ln=(a,b)=>lp.push(...a,...b);
 for(const[lv,f,ty]of D.bld){let pts=[];for(let i=0;i<f.length;i+=2)pts.push([f[i],f[i+1]]);
  if(pts.length>3&&Math.hypot(pts[0][0]-pts.at(-1)[0],pts[0][1]-pts.at(-1)[1])<.01)pts.pop();if(pts.length<3)continue;
  let A=0,cx=0,cz=0;for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length];A+=a[0]*b[1]-b[0]*a[1];cx+=a[0];cz+=a[1]}A/=2;cx/=pts.length;cz/=pts.length;
  if(Math.abs(A)<6)continue;if(A>0)pts.reverse();A=Math.abs(A);
  let lo=1e9,hi=-1e9;for(const p of pts){const h=H(p[0],p[1]);lo=Math.min(lo,h);hi=Math.max(hi,h)}
  const tt=TY[ty];let lev=lv||(tt&&tt[2])||(A<60?1:A<220?(R()<.25?2:1):A<700?1+((R()*2)|0):2+((R()*2)|0));const top=hi+lev*3.1+.3,base=lo-.6;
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
// ---------- géométries instanciées (arbres, étals) avec contour
function mergeGeos(list){const pos=[],nor=[];for(let g of list){g=g.index?g.toNonIndexed():g;g.computeVertexNormals();pos.push(...g.attributes.position.array);nor.push(...g.attributes.normal.array)}const o=new T.BufferGeometry();o.setAttribute('position',new T.Float32BufferAttribute(pos,3));o.setAttribute('normal',new T.Float32BufferAttribute(nor,3));return o}
const M4=(x,y,z,sx,sy,sz,ry=0,rx=0,rz=0)=>new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),new T.Vector3(sx,sy,sz));
function inst(geo,mat,list,{outline=1.06,colors,shadow=true}={}){if(!list.length)return;const a=new T.InstancedMesh(geo,mat,list.length);list.forEach((m,i)=>{a.setMatrixAt(i,m);colors&&a.setColorAt(i,new T.Color(colors[i]))});a.castShadow=shadow;a.receiveShadow=true;sc.add(a);
 if(outline){const o=new T.InstancedMesh(geo,INK,list.length),s=new T.Matrix4().makeScale(outline,outline,outline);list.forEach((m,i)=>o.setMatrixAt(i,m.clone().multiply(s)));sc.add(o)}}
{const trunk=[],crown=[],mt=[],mango=[],fruit=[],ban=[];
 const free=(x,z)=>x>X0+5&&x<X1-5&&z>Z0+5&&z<Z1-5&&roadInfo(x,z,8).d>1.5&&waterDist(x,z)>5&&!inBuilding(x,z,1.6);
 const plant=(x,z)=>{const y=H(x,z),t=R();if(t<.4){const h=8+R()*6,lean=(R()-.5)*.3,ry=R()*6;trunk.push(M4(x,y,z,1,h,1,ry,0,lean));crown.push(M4(x-Math.sin(lean)*h*Math.cos(ry),y+h,z+Math.sin(lean)*h*Math.sin(ry),1,1,1,R()*6))}
  else if(t<.75){const s=.8+R()*.5;mt.push(M4(x,y,z,s,s*4,s));mango.push(M4(x,y+5.4*s,z,4.6*s,3.9*s,4.6*s,R()*6));for(let k=0;k<5;k++){const a=R()*6.3,b=R()*.9;fruit.push(M4(x+Math.cos(a)*4.4*s*Math.cos(b-.4),y+5.4*s+Math.sin(b-.4)*3.8*s,z+Math.sin(a)*4.4*s*Math.cos(b-.4),.45,.6,.45))}}
  else ban.push(M4(x,y,z,.8+R()*.4,.8+R()*.4,.8+R()*.4,R()*6))};
 for(const[k,f]of D.areas){if(k!=='green')continue;const p=[];for(let i=0;i<f.length;i+=2)p.push([f[i],f[i+1]]);let a=1e9,b=-1e9,c=1e9,d=-1e9;for(const q of p){a=Math.min(a,q[0]);b=Math.max(b,q[0]);c=Math.min(c,q[1]);d=Math.max(d,q[1])}
  const n=Math.min(160,(b-a)*(d-c)/260);for(let i=0;i<n;i++){const x=lerp(a,b,R()),z=lerp(c,d,R());if(inPoly(x,z,p)&&free(x,z))plant(x,z)}}
 for(const pts of WATER)for(let i=0;i<pts.length;i+=5){const p=pts[i],s=R()<.5?1:-1,x=p[0]+s*(7+R()*4),z=p[1]+(R()-.5)*6;if(free(x,z))plant(x,z)}
 for(let i=0;i<(MOB?3500:5200);i++){const x=lerp(X0,X1,R()),z=lerp(Z0,Z1,R());if(free(x,z))plant(x,z)}
 const tg=new T.CylinderGeometry(.22,.38,1,6);tg.translate(0,.5,0);inst(tg,toon(0x8a6440),trunk,{outline:0});
 const lv=[];for(let k=0;k<8;k++){const l=new T.ConeGeometry(.9,6,4,1);l.scale(1,1,.25);l.translate(0,3,0);l.rotateZ(-1.95);l.rotateY(k/8*Math.PI*2);lv.push(l)}inst(mergeGeos(lv),toon(0x3f9b3a),crown,{outline:1.04});
 const mtg=new T.CylinderGeometry(.4,.6,1,6);mtg.translate(0,.5,0);inst(mtg,toon(0x6e4a2c),mt,{outline:0});
 inst(new T.IcosahedronGeometry(1,1),toon(0x2f8a3a),mango,{outline:1.05});inst(new T.SphereGeometry(1,6,4),toon(0xffa21f),fruit,{outline:0,shadow:false});
 const bl=[];for(let k=0;k<6;k++){const l=new T.ConeGeometry(.9,4.5,4,1);l.scale(1,1,.2);l.translate(0,2.25,0);l.rotateZ(-.7);l.rotateY(k/6*Math.PI*2);l.translate(0,2,0);bl.push(l)}const bt=new T.CylinderGeometry(.3,.4,2.4,6);bt.translate(0,1.2,0);bl.push(bt);
 inst(mergeGeos(bl),toon(0x5cb33f),ban,{outline:1.04})}
// ---------- lieux réels (POI OSM)
const KIND={marketplace:['🛒','Marché'],bus_station:['🚌','Gare routière'],fuel:['⛽','Station'],place_of_worship:['⛪','Église'],pharmacy:['✚','Pharmacie'],school:['🏫','École'],kindergarten:['🏫','École'],university:['🎓','Université'],hospital:['🏥','Hôpital'],clinic:['🏥','Clinique'],bank:['🏦','Banque'],police:['👮','Police'],restaurant:['🍽','Restaurant'],bakery:['🥖','Boulangerie'],bar:['🍺','Bar'],hotel:['🏨','Hôtel']};
const POIS=[];{const seen=new Set();for(const[k,name,x,z]of D.pois){if(!KIND[k]||x<X0+10||x>X1-10||z<Z0+10||z>Z1-10)continue;const key=k+name+Math.round(x/40)+Math.round(z/40);if(seen.has(key))continue;seen.add(key);
 const o=new T.Object3D();o.position.set(x,H(x,z)+9,z);sc.add(o);POIS.push({k,name:name.replace(/^March. de Mvog Mbi$/,'Marché Mvog-Mbi'),x,z,o,icon:KIND[k][0]})}}
const MARKET=POIS.find(p=>p.k==='marketplace'&&/Mvog/.test(p.name))||{x:37.5,z:102.6,name:'Marché Mvog-Mbi'};
const FUEL=POIS.filter(p=>p.k==='fuel');
{const tab=[],um=[],uc=[],pole=[],goods=[],gc=[],P=[0xe8432e,0x2fa6e0,0xf3c614,0xe05aa8,0x4cbf4a,0xff8a1f,0x7a4fd1,0xffffff];
 for(let t=0,n=0;t<900&&n<60;t++){const a=R()*6.283,d=4+R()*46,x=MARKET.x+Math.cos(a)*d,z=MARKET.z+Math.sin(a)*d;if(inBuilding(x,z,1.2)||roadInfo(x,z,10).d<-.2)continue;
  if(tab.some(m=>Math.hypot(m.elements[12]-x,m.elements[14]-z)<3.4))continue;const y=H(x,z),r=R()*3;tab.push(M4(x,y,z,2.2,1,1.5,r));pole.push(M4(x,y,z,1,1,1));um.push(M4(x,y+3,z,1,1,1,r));uc.push(pick(P));
  for(let k=0;k<3;k++){goods.push(M4(x+(k-1)*.65*Math.cos(r),y+1.25,z-(k-1)*.65*Math.sin(r),.32,.32,.32));gc.push(pick([0xff8a1f,0xf3c614,0x4cbf4a,0xe8432e,0x8bc34a]))}n++}
 const bx=new T.BoxGeometry(1,1,1);bx.translate(0,.5,0);inst(bx,toon(0x8b5a32),tab,{outline:1.04});const pg=new T.CylinderGeometry(.06,.06,3,5);pg.translate(0,1.5,0);inst(pg,toon(0x555555),pole,{outline:0});
 inst(new T.ConeGeometry(1.7,.9,8),toon(0xffffff),um,{colors:uc,outline:1.06});inst(new T.SphereGeometry(1,7,5),toon(0xffffff),goods,{colors:gc,outline:0,shadow:false});
 const sign=[],band=[],bc=[];for(const f of FUEL){const y=H(f.x,f.z);sign.push(M4(f.x,y,f.z,.5,7,.5));band.push(M4(f.x,y+6,f.z,3.2,2.2,.6));bc.push(/MRS/.test(f.name)?0x1f6fbf:/Neptune/.test(f.name)?0x1e8a5a:0xd92b2b)}inst(bx,toon(0xeeeeee),sign,{outline:1.05});inst(bx,toon(0xffffff),band,{colors:bc,outline:1.05})}
// ---------- personnages 3D (Blender, style Mboa / Ndokoti Run)
const MIX=[],shadowM=new T.MeshBasicMaterial({color:0,transparent:true,opacity:.28,depthWrite:false});
function person(i,anim='Idle_Loop',seated=false){const g=new T.Group(),src=BL.models[i],m=BL.clone(src.scene);m.scale.setScalar(1.3);m.traverse(n=>{if(n.isMesh){n.frustumCulled=false;n.castShadow=!seated&&!/_ink$/.test(n.name)}});g.add(m);
 if(!seated){const sh=new T.Mesh(new T.CircleGeometry(.42,16),shadowM);sh.rotation.x=-Math.PI/2;sh.position.y=.05;g.add(sh)}
 const mx=new T.AnimationMixer(m),acts={};for(const c of src.animations)acts[c.name]=mx.clipAction(c);let cur=null;
 const play=(n,ts=1,once=false)=>{const a=acts[n];if(!a)return;a.timeScale=ts;if(cur===a)return;a.reset();a.setLoop(once?T.LoopOnce:T.LoopRepeat);a.clampWhenFinished=once;a.play();if(cur)cur.crossFadeTo(a,.25,false);cur=a};
 g.userData={mx,play,model:m,i,seated};play(anim);mx.update(R()*3);MIX.push(g);return g}
function seatAt(g,y,z){g.position.set(0,0,0);g.userData.mx.update(0);g.updateMatrixWorld(true);const w=new T.Vector3();g.userData.model.getObjectByName('pelvis').getWorldPosition(w);g.worldToLocal(w);g.position.set(-w.x,y-w.y,z-w.z)}
// ---------- la moto (selle longue : jusqu'à trois passagers… à tes risques)
const bike=new T.Group(),bodyG=new T.Group();bike.add(bodyG);sc.add(bike);const wheels=[];let fork;
{const box=(w,h,d,c)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),toon(c));m.castShadow=true;return m},B=(w,h,d,c,x,y,z)=>{const m=box(w,h,d,c);m.position.set(x,y,z);bodyG.add(m);return m};
 const tyre=()=>{const g=new T.Group(),w=new T.Mesh(new T.TorusGeometry(.36,.12,8,16),toon(0x151515));w.rotation.y=Math.PI/2;w.castShadow=true;g.add(w);const hub=new T.Mesh(new T.CylinderGeometry(.14,.14,.16,10),toon(0xbbbbbb));hub.rotation.z=Math.PI/2;g.add(hub);for(let k=0;k<4;k++){const s=box(.04,.62,.04,0x999999);s.rotation.x=k*Math.PI/4;g.add(s)}return g};
 const rw=tyre();rw.position.set(0,.48,-.68);bodyG.add(rw);wheels.push(rw);fork=new T.Group();fork.position.set(0,.48,.72);bodyG.add(fork);const fw=tyre();fork.add(fw);wheels.push(fw);
 const fl=box(.06,.9,.06,0x888888);fl.rotation.x=-.35;fl.position.set(-.13,.42,-.1);fork.add(fl);const fr=fl.clone();fr.position.x=.13;fork.add(fr);
 const bar=box(.9,.06,.06,0x222222);bar.position.set(0,.98,-.28);fork.add(bar);const hl=new T.Mesh(new T.CylinderGeometry(.14,.12,.12,10),new T.MeshBasicMaterial({color:0xfff6c0}));hl.rotation.x=Math.PI/2;hl.position.set(0,.8,-.1);fork.add(hl);
 B(.22,.22,1.3,0x222222,0,.68,0);B(.42,.32,.62,0xd62828,0,1.0,.28);B(.36,.14,1.25,0x1b1b1b,0,1.02,-.52);B(.4,.3,.38,0x555555,0,.62,.08);
 const ex=new T.Mesh(new T.CylinderGeometry(.07,.08,.9,8),toon(0x9a9a9a));ex.rotation.x=Math.PI/2;ex.position.set(.24,.48,-.45);bodyG.add(ex);B(.34,.07,.75,0x3a3a3a,0,.98,-1.45);
 const rider=person(1,'Driving_Loop',true);rider.userData.always=true;bodyG.add(rider);seatAt(rider,1.12,-.32)}
const SEATS=[[1.02,-.9],[1.05,-1.3],[1.07,-1.7]],seatCache={};
function seatPerson(slot,i){const k=slot+'_'+i;if(!seatCache[k]){const p=person(i,'Sitting_Idle_Loop',true);p.userData.always=true;p.visible=false;bodyG.add(p);seatAt(p,...SEATS[slot]);seatCache[k]=p}return seatCache[k]}
// ---------- bulles de dialogue (HTML posé sur la 3D)
const bubs=[],V=new T.Vector3();
function say(obj,txt,cls='',dur=2.8,y=2.5){let b=bubs.find(b=>b.obj===obj&&b.cls===cls);if(!b){const e=doc.createElement('div');e.className='bub '+cls;BUB.appendChild(e);b={el:e,obj,cls,y};bubs.push(b)}b.el.textContent=txt;b.t=dur;b.y=y;return b}
function unsay(obj,cls){const k=bubs.findIndex(b=>b.obj===obj&&b.cls===cls);if(k>=0){bubs[k].el.remove();bubs.splice(k,1)}}
function drawBubbles(dt){const W=innerWidth,Hh=innerHeight;for(let k=bubs.length-1;k>=0;k--){const b=bubs[k];b.t-=dt;if(b.t<=0){b.el.remove();bubs.splice(k,1);continue}
 b.obj.getWorldPosition(V);V.y+=b.y;const d=V.distanceTo(cam.position);V.project(cam);let vis=V.z<1&&Math.abs(V.x)<1.1&&Math.abs(V.y)<1.1&&d<(b.cls==='lbl'?140:70);for(let o=b.obj;o&&vis;o=o.parent)if(o.visible===false)vis=false;
 b.el.style.display=vis?'':'none';if(vis){b.el.style.left=((V.x+1)/2*W)+'px';b.el.style.top=((1-V.y)/2*Hh)+'px';b.el.style.zIndex=String(1000-Math.round(d))}}}
// ---------- état du joueur
const P={x:0,z:0,y:0,h:0,v:0,steer:0,fuel:100,money:1000,rep:3,shake:0,started:false,rides:0};
{let best=null,bd=1e9;for(const r of ROADS)if(r.cls<=3)r.pts.forEach((p,k)=>{const d=Math.hypot(p[0]-MARKET.x,p[1]-MARKET.z);if(d<bd&&d>25){bd=d;best=[r,k]}});
 if(best){const[r,k]=best,[tx,tz]=tangent(r,k);P.x=r.pts[k][0]+tz*r.w*.25;P.z=r.pts[k][1]-tx*r.w*.25;P.h=Math.atan2(tx,tz)}}
const fwd=()=>[Math.sin(P.h),Math.cos(P.h)];
const K={};let joyX=0,joyY=0,joyId=null;
addEventListener('keydown',e=>{K[e.code]=1;if(e.code==='Space'){e.preventDefault();if(!e.repeat)horn()}if(dlgOpen&&/^Digit[1-5]$/.test(e.code))doc.querySelectorAll('#dlg button')[+e.code[5]-1]?.click()});
addEventListener('keyup',e=>{K[e.code]=0});addEventListener('blur',()=>{for(const k in K)K[k]=0});
const hold=(id,k)=>{const b=$(id),on=e=>{e.preventDefault();K[k]=1;b.classList.add('on')},off=()=>{K[k]=0;b.classList.remove('on')};b.addEventListener('pointerdown',on);for(const ev of['pointerup','pointerleave','pointercancel'])b.addEventListener(ev,off)};
hold('gaz','Gaz');hold('frein','Frein');$('pim').addEventListener('pointerdown',e=>{e.preventDefault();horn();$('pim').classList.add('on');setTimeout(()=>$('pim').classList.remove('on'),150)});
{const joy=$('joy'),knob=joy.firstChild,mv=e=>{const r=joy.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),m=r.width/2-12,l=Math.min(1,Math.hypot(dx,dy)/m),a=Math.atan2(dy,dx);joyX=Math.cos(a)*l;joyY=Math.sin(a)*l;knob.style.transform=`translate(${joyX*m}px,${joyY*m}px)`};
 joy.addEventListener('pointerdown',e=>{joyId=e.pointerId;joy.setPointerCapture(e.pointerId);mv(e)});joy.addEventListener('pointermove',e=>{if(e.pointerId===joyId)mv(e)});
 const end=e=>{if(e.pointerId!==joyId)return;joyId=null;joyX=joyY=0;knob.style.transform=''};joy.addEventListener('pointerup',end);joy.addEventListener('pointercancel',end)}
// ---------- sons (synthétisés)
let AC=null;const beep=(f,d,type='square',vol=.12)=>{try{AC=AC||new AudioContext();const o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.value=f;g.gain.setValueAtTime(vol,AC.currentTime);g.gain.exponentialRampToValueAtTime(.001,AC.currentTime+d);o.connect(g).connect(AC.destination);o.start();o.stop(AC.currentTime+d)}catch(e){}};
let engine=null;function engineSound(){if(engine||!AC)return;const o=AC.createOscillator(),f=AC.createBiquadFilter(),g=AC.createGain();o.type='sawtooth';f.type='lowpass';f.frequency.value=420;g.gain.value=.035;o.connect(f).connect(g).connect(AC.destination);o.start();engine={o,g}}
// ---------- argent, toasts, réputation
const fmt=n=>Math.round(n).toLocaleString('fr-FR').replace(/ | /g,' ')+' FCFA';
let toastT=0;function toast(html,d=2.6){const t=$('toast');t.innerHTML=html;t.classList.add('on');toastT=d}
function pay(n){P.money+=n;$('money').textContent=fmt(P.money)}
const showRep=()=>{$('rep').textContent='⭐ '+P.rep.toFixed(1)+' · '+P.rides+' course'+(P.rides>1?'s':'')};
// ---------- boîte de dialogue générique
const dlg=$('dlg');let dlgOpen=null;
function dialog(owner,who,line,buttons,info=''){dlgOpen=owner;dlg.style.display='block';dlg.innerHTML=`<p><b>${esc(who)}</b> ${line}</p>${info?`<div class="info">${info}</div>`:''}<div class="row">${buttons.map((b,i)=>`<button class="t ${b.c||''}" data-i="${i}">${esc(b.t)}</button>`).join('')}</div>`;
 dlg.querySelectorAll('button').forEach(e=>e.onclick=()=>buttons[+e.dataset.i].f())}
function closeDlg(){dlgOpen=null;dlg.style.display='none';dlg.innerHTML=''}
// ---------- piétons : marchent, traversent, s'écartent, râlent
const PED_LINES={horn:['Eh benskin !','On a entendu hein !','Tu klaxonnes pour qui ?','Mbom, doucement !','Ça va, ça va…'],dodge:['Eh ! Attention !','Tu veux me tuer ?','Ralentis mon frère !','Regarde devant !'],hit:['Tu es fou ?!','Tu vas payer le docteur !','Aïe ! Benskineur sans permis !','On va régler ça !'],cross:['Attends, je traverse !','Laisse-moi passer !','Doucement, je traverse !']};
function roadSpot(minD,maxD,maxCls=5,tries=80){for(let t=0;t<tries;t++){const a=R()*6.283,d=minD+R()*(maxD-minD),x=P.x+Math.cos(a)*d,z=P.z+Math.sin(a)*d;const ri=roadInfo(x,z,14);if(!ri.s||ri.d>5||ri.s[3].cls>maxCls)continue;return ri.s}return null}
function sidePos(r,k,side,off){const kk=clamp(k,0,r.pts.length-1.001),i=kk|0,f=kk-i,a=r.pts[i],b=r.pts[Math.min(r.pts.length-1,i+1)],[tx,tz]=tangent(r,i),x=lerp(a[0],b[0],f),z=lerp(a[1],b[1],f);return[x-tz*off*side,z+tx*off*side,tx,tz]}
const peds=[];
function placePed(p,minD=35,maxD=110){for(let t=0;t<12;t++){const s=roadSpot(minD,maxD,5);if(!s)continue;const r=s[3],side=R()<.5?1:-1,off=r.w/2+1.1,[x,z]=sidePos(r,s[4],side,off);if(inBuilding(x,z,.3))continue;
 Object.assign(p,{r,k:s[4],side,off,extra:0,ex:0,cx:0,dir:R()<.5?1:-1,sp:.9+R()*.6,state:'walk',t:0,cd:0});p.g.visible=true;p.g.userData.play('Walk_Loop',.8+p.sp*.25);return true}p.g.visible=false;return false}
for(let n=0;n<(MOB?10:14);n++){const g=person(n%5,'Walk_Loop');sc.add(g);const p={g};peds.push(p);placePed(p,8,110)}
function hitPed(p,dx,dz){const g=p.g;p.state='stun';p.t=2.2;g.userData.play('Hit_Chest',1,true);g.rotation.y=Math.atan2(-dx,-dz);say(g,pick(PED_LINES.hit),'',3);P.v*=.15;P.shake=.5;pay(-200);P.rep=Math.max(1,P.rep-.3);showRep();
 toast('<b style="color:#c0392b">-200 FCFA</b>Le piéton réclame le docteur !');beep(140,.25,'sawtooth',.15);for(const r of riders){r.comfort-=30}if(riders[0])say(riders[0].seat,'Eh ! Tu as cogné quelqu\'un !','pas',3,1.9)}
function updPeds(dt){const[fx,fz]=fwd();for(const p of peds){const g=p.g;if(!g.visible){if(R()<.02)placePed(p);continue}
 const dx=g.position.x-P.x,dz=g.position.z-P.z,dist=Math.hypot(dx,dz);if(dist>140&&p.state!=='cross'){placePed(p);continue}
 p.t-=dt;p.cd-=dt;const along=dx*fx+dz*fz,lat=Math.abs(dx*fz-dz*fx);
 if(p.state==='walk'||p.state==='dodge'){p.k+=p.dir*p.sp*(p.state==='dodge'?1.6:1)*dt/3;if(p.k<=0||p.k>=p.r.pts.length-1){p.dir*=-1;p.k=clamp(p.k,0,p.r.pts.length-1.001)}
  if(p.state==='dodge'&&p.t<=0){p.state='walk';g.userData.play('Walk_Loop',.8+p.sp*.25)}
  if(P.v>4&&along>0&&along<10&&lat<2.4&&p.state==='walk'){p.state='dodge';p.t=.9;p.ex=2.4;g.userData.play('Jog_Fwd_Loop',1.2);if(p.cd<=0&&R()<.7){say(g,pick(PED_LINES.dodge));p.cd=4}}
  // traversée : quelqu'un traverse devant toi (il faut freiner ou klaxonner)
  else if(p.state==='walk'&&p.r.cls<=4&&along>14&&along<45&&lat<12&&R()<dt*.12){p.state='cross';p.cs=1.2;g.userData.play('Walk_Loop',1);if(R()<.5)say(g,pick(PED_LINES.cross),'',2.2)}}
 else if(p.state==='cross'){p.cx+=p.cs*dt/(2*p.off);if(p.cx>=1){p.cx=0;p.side*=-1;p.state='walk';g.userData.play('Walk_Loop',.8+p.sp*.25)}}
 else if(p.state==='look'){g.rotation.y=Math.atan2(-dx,-dz);if(p.t<=0){p.state='walk';g.userData.play('Walk_Loop',.8+p.sp*.25)}}
 else if(p.state==='stun'&&p.t<=0){p.state='look';p.t=2;p.cx=0;g.userData.play('Idle_Talking_Loop')}
 p.extra=lerp(p.extra,p.ex,Math.min(1,dt*5));if(p.ex>0&&p.state==='walk')p.ex=Math.max(0,p.ex-dt*.3);
 const off=p.state==='cross'||(p.state==='stun'&&p.cx>0)?p.off*(1-2*p.cx):p.off+p.extra,[x,z,tx,tz]=sidePos(p.r,p.k,p.side,off);
 if(p.state!=='stun'||p.t>1.6)g.position.set(x,H(x,z)+(p.state==='cross'?.2:.1),z);
 if(p.state==='walk'||p.state==='dodge')g.rotation.y=Math.atan2(tx*p.dir,tz*p.dir);else if(p.state==='cross')g.rotation.y=Math.atan2(tz*p.side,-tx*p.side);
 if(dist<1.15&&Math.abs(P.v)>2.5&&p.state!=='stun')hitPed(p,dx,dz)}}
// ---------- clients : profils, négociation en plusieurs tours, plusieurs passagers
const FEM=['Mama Rose','Aïcha','Mami Ngono','Prisca','Maman Thérèse','Nadège','Ma Clarisse','Sandrine','Christelle'],MAS=['Tonton Paul','Brice','Junior','Étienne','Kevin','Yannick','Arnold','Ulrich','Samuel'];
const TYPES=[
 {k:'étudiant',lbl:'étudiant·e',bud:[.85,1.02],pat:2,open:-100,care:1,hurry:0,why:['C\'est la fin du mois hein !','Je suis étudiant, aie pitié.','Mes parents n\'ont pas encore envoyé.']},
 {k:'maman',lbl:'maman du marché',bud:[1.0,1.2],pat:3,open:-50,care:2,hurry:0,why:['J\'ai mes paniers, roule doucement.','Mon fils, c\'est le prix normal ça.','Tu veux que je dorme dehors ?']},
 {k:'pressé',lbl:'fonctionnaire pressé',bud:[1.3,1.6],pat:1,open:0,care:.5,hurry:1,why:['Je suis en retard, on y va !','Le chef m\'attend, vite !','Pas le temps de discuter !']},
 {k:'commerçante',lbl:'commerçante',bud:[1.05,1.2],pat:4,open:-100,care:1,hurry:0,why:['Ah non, toi aussi tu exagères !','Même le taxi ne prend pas ça.','On se connaît, fais-moi un prix.']},
 {k:'tonton',lbl:'tonton tranquille',bud:[1.1,1.3],pat:2,open:-50,care:1.2,hurry:0,why:['Mon petit, sois raisonnable.','Je connais le prix, hein.','Toi tu es de quel village même ?']}];
const DEST=POIS.filter(p=>p.k!=='police');
const clients=[];let riders=[];
function routeInfo(x0,z0,x1,z1){let dirt=0,climb=0,ph=H(x0,z0);for(let i=1;i<=12;i++){const x=lerp(x0,x1,i/12),z=lerp(z0,z1,i/12),ri=roadInfo(x,z,14),h=H(x,z);if(!(ri.s&&ri.d<3&&ri.s[3].paved))dirt++;climb+=Math.max(0,h-ph);ph=h}return{dirt:dirt/12,climb}}
function placeClient(c,minD=45,maxD=170){for(let t=0;t<15;t++){const s=roadSpot(minD,maxD,4);if(!s)continue;const r=s[3],side=R()<.5?1:-1,[x,z,tx,tz]=sidePos(r,s[4],side,r.w/2+1.2);if(inBuilding(x,z,.3))continue;
 const far=DEST.filter(d=>{const q=Math.hypot(d.x-x,d.z-z);return q>220&&q<1100});if(!far.length)continue;
 const ty=pick(TYPES),fem=R()<.55||ty.k==='maman'||ty.k==='commerçante';if(c.g)c.g.visible=false;
 c.g=c.pool[fem?pick([0,2,4]):(R()<.75?3:1)];
 Object.assign(c,{state:'wait',dest:pick(far),name:pick(fem?FEM:MAS),ty,cool:0,t:0});c.g.position.set(x,H(x,z)+.1,z);c.g.rotation.y=Math.atan2(tz*side,-tx*side);c.g.visible=true;c.g.userData.play('Idle_Talking_Loop');say(c.g,'!','ex',1e9,2.6);return true}
 if(c.g)c.g.visible=false;c.state='gone';c.t=3;return false}
// chaque client a sa réserve de 5 corps (un par modèle) ; un seul visible
for(let n=0;n<5;n++){const c={pool:[0,1,2,3,4].map(i=>{const g=person(i,'Idle_Talking_Loop');g.visible=false;sc.add(g);return g})};clients.push(c);placeClient(c,n===0?25:45,n===0?60:170)}
function openTalk(c){c.state='talk';unsay(c.g,'ex');const d=Math.hypot(c.dest.x-P.x,c.dest.z-P.z),ri=routeInfo(P.x,P.z,c.dest.x,c.dest.z),n=riders.length;
 let fair=100+d*.13+ri.dirt*d*.05+ri.climb*2.5;if(n)fair-=50;fair=clamp(r50(fair),100,600);
 c.fair=fair;c.budget=r50(fair*lerp(c.ty.bud[0],c.ty.bud[1],R())*(1+(P.rep-3)*.06));c.offer=Math.max(100,r50(fair+c.ty.open*.6));c.pat=c.ty.pat;c.dist=d;c.route=ri;c.g.userData.play('Idle_Talking_Loop');
 // la moto est déjà chargée ?
 if(n>=3){refuse(c,pick(['Vous êtes déjà quatre là-dessus ! Je ne monte pas.','Je ne suis pas un sac de manioc !']));return}
 if(n===2&&R()<.55){refuse(c,pick(['Vous êtes déjà deux derrière, je vais m\'asseoir où ?','Trois sur la moto ? La police va nous attraper !']));return}
 const same=riders.find(r=>{const a=Math.atan2(r.dest.x-P.x,r.dest.z-P.z),b=Math.atan2(c.dest.x-P.x,c.dest.z-P.z);return Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))<.6});
 const greet=pick(['Bonsoir chauffeur','On dit quoi benskin','Chauffeur','Mon frère','Mbom']);
 talkRound(c,`« ${greet} ! ${esc(c.dest.name)}… ${c.offer} francs ? »`+(n?` <small>(${n===1?'il y a déjà quelqu\'un derrière':'ça fera trois derrière'})</small>`:''),same)}
function infoChips(c,same){const ri=c.route,ch=[`📍 ${Math.round(c.dist)} m`];if(ri.climb>8)ch.push(`⛰ montée ${Math.round(ri.climb)} m`);if(ri.dirt>.4)ch.push('🟫 piste en terre');if(same)ch.push('↗ même direction que '+same.c.name);ch.push(c.ty.lbl);return ch.map(s=>`<span>${esc(s)}</span>`).join('')}
function talkRound(c,line,same){const o=c.offer;dialog(c,c.name,line,[{t:`D'accord : ${o} F`,f:()=>accept(c,o)},{t:`+50 → ${o+50}`,c:'alt',f:()=>counter(c,o+50)},{t:`+100 → ${o+100}`,c:'alt',f:()=>counter(c,o+100)},{t:`+200 → ${o+200}`,c:'alt',f:()=>counter(c,o+200)},{t:'Laisse',c:'no',f:()=>{closeDlg();say(c.g,'Tchuip…','',2);c.state='wait';c.cool=8;say(c.g,'!','ex',1e9,2.6)}}],infoChips(c,same))}
function counter(c,ask){const b=c.budget;
 if(ask<=b*.9||(ask<=b&&R()<.4)){say(c.g,pick(['Bon… on fait comme ça.','Tchié ! D\'accord, mais roule bien.','Toi aussi hein ! OK.','Ça va, monte-moi vite.']),'',2.5);accept(c,ask);return}
 if(ask<=b){let n=r50((c.offer+ask)/2);if(n<=c.offer)n=c.offer+50;c.offer=Math.min(n,ask);c.pat--;
  if(c.offer>=ask){say(c.g,'Bon, OK.','',2);accept(c,ask);return}talkRound(c,`« ${pick(c.ty.why)} On coupe la poire en deux : <b>${c.offer}</b>. »`);return}
 c.pat--;if(c.pat<0){refuse(c,pick(['Non, c\'est trop ! Je prends un autre.','Tu me prends pour un Blanc ?','Tchuip ! Laisse, je marche.','Tu veux me plumer ? Va !']));return}
 c.offer=Math.min(r50(b*.95),c.offer+50);talkRound(c,`« ${pick(c.ty.why)} ${pick(['Tu exagères !','Eh ! C\'est trop cher.','Non non non.'])} Je mets <b>${c.offer}</b>, c'est mon dernier prix. »`)}
function refuse(c,line){closeDlg();say(c.g,line,'',3);c.state='leave';c.t=4;c.g.userData.play('Walk_Loop');c.g.rotation.y+=Math.PI*.5}
function layoutSeats(){Object.values(seatCache).forEach(p=>p.visible=false);riders.forEach((r,s)=>{r.slot=s;r.seat=seatPerson(s,r.c.g.userData.i);r.seat.visible=true})}
function accept(c,price){closeDlg();c.state='ride';const g=c.g;g.visible=false;unsay(g,'ex');
 const r={c,i:g.userData.i,name:c.name,ty:c.ty,dest:c.dest,price,comfort:100,talkT:8+R()*6,slowT:0,t:0,eta:c.dist/6+25};riders.push(r);layoutSeats();
 // le client a "quitté" son spot : on lui prépare un nouveau corps pour plus tard
 c.state='riding';say(r.seat,pick(['On y va !','Vite, je suis en retard !','Roule doucement hein.','Allez, en route !']),'pas',2.6,1.9);beep(660,.08,'square',.06)}
const RIDE_LINES=['Il fait chaud hein !','Le ndolé de ma mère m\'attend.','Tu as vu le match des Lions ?','Chauffeur, tu es de quel quartier ?','On est bientôt ?','Mon gars, tu roules bien hein.','Passe par le goudron, pas la poussière.'];
const CROWD=['On est serrés comme des sardines !','Pousse-toi un peu, tu m\'écrases !','Chauffeur, tu veux charger le quartier entier ?','Mon pagne va se déchirer !'];
function updClients(dt){for(const c of clients){c.t-=dt;c.cool-=dt;if(c.state==='riding')continue;const g=c.g;
 if(c.state==='gone'){if(c.t<=0)placeClient(c);continue}
 const dx=g.position.x-P.x,dz=g.position.z-P.z,dist=Math.hypot(dx,dz);
 if(c.state==='wait'){if(dist>230){placeClient(c);continue}
  if(dist<35&&R()<dt*.25&&!dlgOpen)say(g,pick(['Moto ! Moto !','Benskin ! Ici !','Chauffeur !','Tssst ! Moto !']),'',2,2.5);
  if(!dlgOpen&&c.cool<=0&&dist<6&&Math.abs(P.v)<1.6){c.state='come';c.t=2.2;g.userData.play('Walk_Loop',.9)}}
 else if(c.state==='come'){const[fx,fz]=fwd(),tx=P.x-fz*1.3,tz=P.z+fx*1.3,ddx=tx-g.position.x,ddz=tz-g.position.z,l=Math.hypot(ddx,ddz);
  if(l>.4&&c.t>0){g.position.x+=ddx/l*Math.min(l,1.6*dt);g.position.z+=ddz/l*Math.min(l,1.6*dt);g.position.y=H(g.position.x,g.position.z)+.1;g.rotation.y=Math.atan2(ddx,ddz)}else{g.rotation.y=Math.atan2(-dx,-dz);openTalk(c)}
  if(dist>9){c.state='wait';g.userData.play('Idle_Talking_Loop');say(g,'!','ex',1e9,2.6)}}
 else if(c.state==='talk'){if(dist>9){closeDlg();say(g,'Il part comme ça ?!','',2.5);c.state='wait';c.cool=6;g.userData.play('Idle_Talking_Loop');say(g,'!','ex',1e9,2.6)}}
 else if(c.state==='leave'){g.position.x+=Math.sin(g.rotation.y)*1.2*dt;g.position.z+=Math.cos(g.rotation.y)*1.2*dt;g.position.y=H(g.position.x,g.position.z)+.1;if(c.t<=0){g.visible=false;c.state='gone';c.t=5}}}}
// passagers pendant la course
const walkers=[];
function updRiders(dt){const n=riders.length,spd=Math.abs(P.v);
 for(const r of [...riders]){r.t+=dt;r.talkT-=dt;r.slowT-=dt;const lim=r.ty.hurry?15.3:11.5;
  if(spd>lim){r.comfort-=5*r.ty.care*dt;if(r.slowT<=0){say(r.seat,pick(['Doucement !','Doucement chauffeur !','Tu veux me tuer ?','Hé, on n\'est pas pressés !']),'pas',2.6,1.9);r.slowT=6}}
  if(roadInfo(P.x,P.z,8).d>.5&&spd>3)r.comfort-=3*r.ty.care*dt;
  if(n>=3){r.comfort-=2.5*dt;if(r.slowT<=0&&R()<dt*.5){say(r.seat,pick(CROWD),'pas',2.8,1.9);r.slowT=5}}
  if(r.ty.hurry&&r.t>r.eta){r.comfort-=2*dt;if(r.slowT<=0){say(r.seat,pick(['On va arriver demain ?','Accélère, je suis en retard !','Mon chef va me tuer !']),'pas',2.6,1.9);r.slowT=7}}
  if(r.talkT<=0){r.talkT=14+R()*10;if(n>=2&&R()<.5){const o=riders.find(q=>q!==r);say(r.seat,pick([`${o.name}, tu descends où ?`,'Toi aussi tu vas au marché ?','Eh, tu es de Mvog-Mbi aussi ?']),'pas',3,1.9)}else say(r.seat,pick(RIDE_LINES),'pas',3,1.9)}
  // arrivée
  const d=Math.hypot(r.dest.x-P.x,r.dest.z-P.z);
  if(d<24&&spd<1.6){const cf=r.comfort;let gain=r.price,line='Merci chauffeur !',stars=cf>=85?5:cf>=65?4:cf>=45?3:cf>=25?2:1;
   if(cf>=85){gain+=r.ty.hurry&&r.t<r.eta?100:50;line=r.ty.hurry&&r.t<r.eta?'Tu es rapide ! Prends 100 de plus.':'Tu roules bien, garde la monnaie !'}
   else if(cf<20){gain=r50(r.price/2);line='Tu m\'as tué ! Je paie la moitié.'}else if(cf<45){gain=Math.max(100,gain-100);line='Tu m\'as secoué ! Je retire 100.'}
   pay(gain);P.rides++;P.rep=clamp(P.rep*.75+stars*.25,1,5);showRep();toast(`<b>+${gain} FCFA</b>${esc(r.name)} ${'⭐'.repeat(stars)}<br>« ${esc(line)} »`,3.4);beep(880,.1,'square',.07);setTimeout(()=>beep(1175,.12,'square',.07),110);
   riders.splice(riders.indexOf(r),1);layoutSeats();
   // il descend et marche vers le lieu (corps « libre » d'un client)
   const[fx,fz]=fwd(),c=r.c,g=c.pool[r.i];c.g=g;g.position.set(P.x-fz*1.3,H(P.x,P.z)+.1,P.z+fx*1.3);g.rotation.y=Math.atan2(r.dest.x-P.x,r.dest.z-P.z);g.visible=true;g.userData.play('Walk_Loop');c.state='leave';c.t=5;say(g,line,'',3)}}}
// ---------- police : contrôle devant les vrais postes (surcharge = amende)
const COPS=[];for(const p of POIS.filter(p=>p.k==='police')){const ri=roadInfo(p.x,p.z,40);if(!ri.s||ri.d>30||ri.s[3].cls>3)continue;const r=ri.s[3],[x,z,tx,tz]=sidePos(r,ri.s[4],1,r.w/2+1.4);if(inBuilding(x,z,.3))continue;
 const g=person(3,'Idle_Loop');g.position.set(x,H(x,z)+.1,z);g.rotation.y=Math.atan2(tz,-tx);sc.add(g);const cap=new T.Mesh(new T.CylinderGeometry(.32,.36,.22,12),toon(0x23395d));cap.position.y=2.12;g.add(cap);
 const cone=new T.Mesh(new T.ConeGeometry(.25,.7,10),toon(0xff6a1a));for(const s of[-1,1]){const k=cone.clone();k.position.set(x+tx*2.5*s-tz*.8,H(x,z)+.35,z+tz*2.5*s+tx*.8);sc.add(k)}
 COPS.push({g,x,z,name:p.name,cd:0,warn:0})}
function updCops(dt){for(const c of COPS){c.cd-=dt;c.warn-=dt;const d=Math.hypot(c.x-P.x,c.z-P.z);if(d>16)continue;
 if(riders.length>=3&&c.cd<=0&&!dlgOpen){c.cd=60;P.v=0;c.g.userData.play('Idle_Talking_Loop');say(c.g,'Halte ! Contrôle !','',2.5);
  dialog(c,'Gendarme',`« Trois passagers ? Tu veux tuer les gens ou quoi ? C'est une amende. »`,[{t:'Payer l\'amende : 2 000 F',f:()=>{pay(-2000);closeDlg();say(c.g,'Circule. Et je ne veux plus te voir comme ça.','',3);c.g.userData.play('Idle_Loop')}},
   {t:'Faire descendre le dernier',c:'alt',f:()=>{const r=riders.pop();layoutSeats();closeDlg();P.rep=Math.max(1,P.rep-.4);showRep();const cl=r.c,g=cl.pool[r.i];cl.g=g;g.position.set(P.x+1.5,H(P.x,P.z)+.1,P.z);g.visible=true;g.userData.play('Walk_Loop');cl.state='leave';cl.t=5;say(g,'Je ne paie rien ! Tchuip !','',3);c.g.userData.play('Idle_Loop')}}])}
 else if(Math.abs(P.v)>15&&c.warn<=0){c.warn=8;say(c.g,pick(['Eh ! Doucement le benskin !','Tu roules comme un fou !']),'',2.5)}}}
// ---------- taxis jaunes sur les grands axes
const taxis=[];
function car(){const g=new T.Group(),mk=(w,h,d,c,y,z=0)=>{const geo=new T.BoxGeometry(w,h,d),m=new T.Mesh(geo,toon(c));m.position.set(0,y,z);m.castShadow=true;g.add(m);const o=new T.Mesh(geo,INK);o.position.copy(m.position);o.scale.setScalar(1.04);g.add(o);return m};
 mk(1.9,.9,4.3,0xffcf33,.75);mk(1.7,.75,2.2,0xffcf33,1.55,-.2);const w=new T.Mesh(new T.BoxGeometry(1.74,.5,2.1),toon(0x223344));w.position.set(0,1.58,-.2);g.add(w);mk(1.95,.12,4.35,0x2c8a2c,.95);
 for(const[sx,sz]of[[-1,1.35],[1,1.35],[-1,-1.35],[1,-1.35]]){const wh=new T.Mesh(new T.CylinderGeometry(.36,.36,.3,10),toon(0x151515));wh.rotation.z=Math.PI/2;wh.position.set(sx*.9,.36,sz);g.add(wh)}sc.add(g);return g}
function placeTaxi(t){const s=roadSpot(70,230,3);if(!s){t.g.visible=false;return}Object.assign(t,{r:s[3],k:s[4],dir:R()<.5?1:-1,sp:7+R()*3,cur:0,cd:0});t.g.visible=true}
for(let n=0;n<(MOB?4:5);n++){const t={g:car()};taxis.push(t);placeTaxi(t)}
function updTaxis(dt){for(const t of taxis){if(!t.g.visible){placeTaxi(t);continue}const g=t.g,dx=P.x-g.position.x,dz=P.z-g.position.z,dist=Math.hypot(dx,dz);if(dist>280){placeTaxi(t);continue}t.cd-=dt;
 const hx=Math.sin(g.rotation.y),hz=Math.cos(g.rotation.y),ahead=dx*hx+dz*hz,lat=Math.abs(dx*hz-dz*hx),block=ahead>0&&ahead<9&&lat<2.6;
 t.cur=lerp(t.cur,block?0:t.sp,Math.min(1,dt*(block?4:1)));if(block&&t.cd<=0&&dist<12){say(g,pick(['Pim pim ! Pousse-toi !','Benskin, la route n\'est pas à toi !','Tchuip !']),'',2.4,2.6);beep(330,.25,'square',.08);t.cd=5}
 t.k+=t.dir*t.cur*dt/3;if(t.k<=0||t.k>=t.r.pts.length-1){t.dir*=-1;t.k=clamp(t.k,0,t.r.pts.length-1.001)}
 const[x,z,tx,tz]=sidePos(t.r,t.k,-t.dir,t.r.w*.25);g.position.set(x,H(x,z)+.15,z);g.rotation.y=Math.atan2(tx*t.dir,tz*t.dir);
 if(dist<2.6&&Math.abs(P.v)+t.cur>2){const l=dist||1;P.x+=dx/l*.8;P.z+=dz/l*.8;P.v=-1.5;P.shake=.5;beep(120,.2,'sawtooth',.15);for(const r of riders)r.comfort-=20;if(riders[0])say(riders[0].seat,'Aïe ! Mon dos !','pas',2.6,1.9)}}}
// vendeuses du marché
for(let n=0;n<3;n++){const g=person((n*2)%5,n===1?'Dance_Loop':'Idle_Talking_Loop');for(let t=0;t<40;t++){const a=R()*6.283,d=6+R()*30,x=MARKET.x+Math.cos(a)*d,z=MARKET.z+Math.sin(a)*d;if(!inBuilding(x,z,.6)&&roadInfo(x,z,8).d>.5){g.position.set(x,H(x,z)+.1,z);g.rotation.y=R()*6;break}}sc.add(g)}
const beacon=new T.Mesh(new T.CylinderGeometry(3,3,40,24,1,true),new T.MeshBasicMaterial({color:0xffcf33,transparent:true,opacity:.35,depthWrite:false,side:T.DoubleSide}));beacon.visible=false;sc.add(beacon);
// ---------- klaxon
function horn(){beep(520,.16,'square',.1);setTimeout(()=>beep(440,.2,'square',.1),170);if(!P.started)return;const[fx,fz]=fwd();
 for(const p of peds){if(!p.g.visible||p.state==='stun')continue;const dx=p.g.position.x-P.x,dz=p.g.position.z-P.z,d=Math.hypot(dx,dz);if(d>20)continue;const along=dx*fx+dz*fz;
  if(p.state==='cross'){p.cs=3;p.g.userData.play('Jog_Fwd_Loop',1.3);if(p.cd<=0){say(p.g,'Ça va, je cours !');p.cd=4}continue}
  if(along>0&&along<16){p.ex=2.4}p.state='look';p.t=1.5;p.g.userData.play('Idle_Talking_Loop');if(p.cd<=0&&R()<.6){say(p.g,pick(PED_LINES.horn));p.cd=4}}
 for(const c of clients)if(c.state==='wait'&&Math.hypot(c.g.position.x-P.x,c.g.position.z-P.z)<45)say(c.g,pick(['Moto ! Ici !','Chauffeur, attends !','Benskin !']),'',2.2,2.5)}
// ---------- conduite (le poids des passagers compte)
function blocked(x,z){const[fx,fz]=fwd(),s=Math.sign(P.v)||1,qx=x+fx*.9*s,qz=z+fz*.9*s;if(inBuilding(qx,qz)||inBuilding(x,z))return true;return waterDist(qx,qz)<3.2&&roadInfo(qx,qz,8).d>0}
let refuel=null;
function drive(dt){const gas=K.ArrowUp||K.KeyW||K.KeyZ||K.Gaz||joyY<-.35,brk=K.ArrowDown||K.KeyS||K.Frein||joyY>.45;
 let st=((K.ArrowLeft||K.KeyA||K.KeyQ)?1:0)-((K.ArrowRight||K.KeyD)?1:0);if(Math.abs(joyX)>.08)st=-joyX;
 const n=riders.length,load=1+n*.28,ri=roadInfo(P.x,P.z,8),onRoad=ri.d<.4,paved=onRoad&&ri.s[3].paved,vmax=(P.fuel<=0?1.5:paved?16.7:onRoad?12.5:8)*(1-n*.06);
 if(dlgOpen){P.v=lerp(P.v,0,Math.min(1,dt*3))}
 else if(gas){P.v+=(P.v<0?9:P.v<vmax?4.2/load*(1-P.v/(vmax*1.15)):-2)*dt}
 else if(brk){if(P.v>.3)P.v-=10/Math.sqrt(load)*dt;else P.v=Math.max(-3,P.v-2.5*dt)}
 else P.v-=Math.sign(P.v)*Math.min(Math.abs(P.v),(1.1+(onRoad?0:1.6))*dt);
 if(P.v>vmax)P.v-=4*dt;
 const[fx,fz]=fwd(),slope=(H(P.x+fx,P.z+fz)-H(P.x-fx,P.z-fz))/2;P.v-=slope*9.8*.5*load*dt;
 P.steer=lerp(P.steer,st,Math.min(1,dt*7));if(n>=3)P.steer+=Math.sin(performance.now()/180)*.05*Math.min(1,Math.abs(P.v)/6);
 P.h+=P.steer*clamp(Math.abs(P.v)*.42,0,1.9)/(1+Math.abs(P.v)*.05)*dt*Math.sign(P.v||1);
 const nx=P.x+fx*P.v*dt,nz=P.z+fz*P.v*dt;
 if(blocked(nx,nz)){if(Math.abs(P.v)>2.2){P.shake=.4;beep(100,.18,'sawtooth',.14);for(const r of riders)r.comfort-=25;if(riders[0])say(riders[0].seat,pick(['Bam ! Tu vois le mur ?','Aïe mon dos !']),'pas',2.6,1.9)}P.v=-P.v*.25}
 else{P.x=clamp(nx,X0+4,X1-4);P.z=clamp(nz,Z0+4,Z1-4)}
 P.fuel=Math.max(0,P.fuel-Math.abs(P.v)*dt/32*(1+n*.15));
 const st2=FUEL.find(f=>Math.hypot(f.x-P.x,f.z-P.z)<18);
 if(st2&&Math.abs(P.v)<1&&P.fuel<97&&P.money>0&&!dlgOpen){if(!refuel){refuel={l:0};say(st2.o,'Pompiste : Je mets combien ?','',2.5,-6)}const q=Math.min(30*dt,100-P.fuel);P.fuel+=q;refuel.l+=q;P.money-=q*15;$('money').textContent=fmt(P.money)}
 else if(refuel&&(!st2||Math.abs(P.v)>=1||P.fuel>=97)){toast(`<b style="color:#b5402a">-${Math.round(refuel.l*15)} FCFA</b>Essence : le plein est fait.`);refuel=null}}
// ---------- mini-carte (orientée dans le sens de la moto)
const mc=$('map').getContext('2d');
function drawMap(){const S=300,sc2=.55,[fx,fz]=fwd(),mp=(x,z)=>{const dx=x-P.x,dz=z-P.z;return[S/2+(-dx*fz+dz*fx)*sc2,S/2-(dx*fx+dz*fz)*sc2]};
 mc.clearRect(0,0,S,S);mc.save();mc.beginPath();mc.arc(S/2,S/2,S/2,0,7);mc.clip();mc.fillStyle='#e8c79a';mc.fillRect(0,0,S,S);mc.lineCap=mc.lineJoin='round';const R2=S/2/sc2+20;
 mc.strokeStyle='#3d8cbd';mc.lineWidth=4;for(const pts of WATER){mc.beginPath();pts.forEach((p,k)=>{const[a,b]=mp(p[0],p[1]);k?mc.lineTo(a,b):mc.moveTo(a,b)});mc.stroke()}
 for(const r of ROADS){const[a,b,c,d]=r.bb;if(b<P.x-R2||a>P.x+R2||d<P.z-R2||c>P.z+R2)continue;mc.strokeStyle=r.paved?'#5b5a61':'#a94e2e';mc.lineWidth=Math.max(2.5,r.w*.7);mc.beginPath();r.pts.forEach((p,k)=>{const[x,y]=mp(p[0],p[1]);k?mc.lineTo(x,y):mc.moveTo(x,y)});mc.stroke()}
 const dot=(x,z,c,r=7,lbl)=>{let[a,b]=mp(x,z);const dd=Math.hypot(a-S/2,b-S/2);if(dd>S/2-12){a=S/2+(a-S/2)*(S/2-12)/dd;b=S/2+(b-S/2)*(S/2-12)/dd}mc.fillStyle=c;mc.strokeStyle='#2a1a10';mc.lineWidth=3;mc.beginPath();mc.arc(a,b,r,0,7);mc.fill();mc.stroke();if(lbl){mc.fillStyle='#2a1a10';mc.font='bold 15px system-ui';mc.textAlign='center';mc.textBaseline='middle';mc.fillText(lbl,a,b+1)}};
 for(const f of FUEL)if(Math.hypot(f.x-P.x,f.z-P.z)<R2)dot(f.x,f.z,'#fff',9,'⛽');
 for(const c of COPS)if(Math.hypot(c.x-P.x,c.z-P.z)<R2)dot(c.x,c.z,'#23395d',6);
 for(const c of clients)if(c.state==='wait'&&c.g.visible)dot(c.g.position.x,c.g.position.z,'#ffcf33',8,'!');
 riders.forEach((r,k)=>dot(r.dest.x,r.dest.z,'#e0442e',11,String(k+1)));
 mc.fillStyle='#fff3d6';mc.strokeStyle='#2a1a10';mc.lineWidth=3;mc.beginPath();mc.moveTo(S/2,S/2-13);mc.lineTo(S/2+9,S/2+10);mc.lineTo(S/2,S/2+5);mc.lineTo(S/2-9,S/2+10);mc.closePath();mc.fill();mc.stroke();mc.restore()}
// ---------- mission + flèche GPS
let lastMission='';
function mission(){const[fx,fz]=fwd();let tgt=null,txt;const dd=o=>Math.hypot(o.x-P.x,o.z-P.z);
 if(dlgOpen)txt='Discussion en cours…';
 else if(riders.length){const r=riders.reduce((a,b)=>dd(a.dest)<dd(b.dest)?a:b);tgt=r.dest;txt=`${r.dest.icon} ${esc(r.name)} → ${esc(r.dest.name)} · ${Math.round(dd(tgt))} m`+(riders.length>1?` <small>(+${riders.length-1})</small>`:'')}
 else if(P.fuel<22){tgt=FUEL.reduce((a,f)=>!a||dd(f)<dd(a)?f:a,null);txt=`⛽ Presque vide : ${esc(tgt?.name||'station')} · ${tgt?Math.round(dd(tgt)):0} m`}
 else{let b=null,bd=1e9;for(const c of clients)if(c.state==='wait'&&c.g.visible){const d=Math.hypot(c.g.position.x-P.x,c.g.position.z-P.z);if(d<bd){bd=d;b=c}}tgt=b&&{x:b.g.position.x,z:b.g.position.z};txt=b?`Client « ! » à ${Math.round(bd)} m : arrête-toi à côté`:'Cherche un client…'}
 if(riders.length&&!dlgOpen){const r=riders.reduce((a,b)=>dd(a.dest)<dd(b.dest)?a:b);beacon.visible=true;beacon.position.set(r.dest.x,H(r.dest.x,r.dest.z)+20,r.dest.z)}else beacon.visible=false;
 let arrow='';if(tgt){const dx=tgt.x-P.x,dz=tgt.z-P.z,a=Math.atan2(-dx*fz+dz*fx,dx*fx+dz*fz);arrow=`<span class="arrow" style="transform:rotate(${a.toFixed(2)}rad)">⬆</span> `}
 const html=arrow+txt;if(html!==lastMission){$('mission').innerHTML=html;lastMission=html}}
function labels(){const near=POIS.map(p=>[Math.hypot(p.x-P.x,p.z-P.z),p]).filter(a=>a[0]<130).sort((a,b)=>a[0]-b[0]).slice(0,MOB?4:6).map(a=>a[1]);
 for(const p of POIS){const on=near.includes(p)||riders.some(r=>r.dest===p);if(on)say(p.o,p.icon+' '+p.name,'lbl',1e9,0);else unsay(p.o,'lbl')}}
// ---------- caméra
const camT=new T.Vector3(),look=new T.Vector3();let camInit=false;
function updCam(dt){const[fx,fz]=fwd(),back=6.4+riders.length*.4,tx=P.x-fx*back,tz=P.z-fz*back;camT.set(tx,Math.max(P.y+3,H(tx,tz)+1.8),tz);if(!camInit){cam.position.copy(camT);camInit=true}else cam.position.lerp(camT,1-Math.exp(-dt*4));
 look.set(P.x+fx*5,P.y+1.3,P.z+fz*5);if(P.shake>0){look.x+=(R()-.5)*P.shake;look.y+=(R()-.5)*P.shake;P.shake=Math.max(0,P.shake-dt)}cam.lookAt(look)}
// ---------- boucle
function resize(){rd.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.fov=innerWidth<innerHeight?72:60;cam.updateProjectionMatrix()}addEventListener('resize',resize);resize();
$('go').onclick=()=>{$('intro').remove();P.started=true;beep(1,.01);engineSound()};
if(/auto/.test(location.hash)){$('intro').remove();P.started=true}
let last=performance.now(),fr=0;
function frame(now){requestAnimationFrame(frame);const dt=Math.min(.05,(now-last)/1000);last=now;fr++;
 if(P.started)drive(dt);
 const[fx,fz]=fwd(),hf=H(P.x+fx*.7,P.z+fz*.7),hr=H(P.x-fx*.7,P.z-fz*.7);P.y=(hf+hr)/2+.12;bike.position.set(P.x,P.y,P.z);bike.rotation.y=P.h;bodyG.rotation.x=-Math.atan2(hf-hr,1.4);bodyG.rotation.z=-P.steer*clamp(P.v/9,0,1)*.32;fork.rotation.y=P.steer*.35;for(const w of wheels)w.rotation.x+=P.v*dt/.48;
 if(engine){engine.o.frequency.value=55+Math.abs(P.v)*9;engine.g.gain.value=.025+Math.min(.04,Math.abs(P.v)*.003)}
 updPeds(dt);updClients(dt);updTaxis(dt);updRiders(dt);updCops(dt);
 for(const g of MIX){if(!g.visible)continue;if(!g.userData.always&&Math.hypot(g.position.x-P.x,g.position.z-P.z)>(MOB?55:75))continue;g.userData.mx.update(dt)}
 sun.position.copy(bike.position).add(SUN);sun.target.position.copy(bike.position);sky.position.copy(cam.position);
 if(beacon.visible)beacon.material.opacity=.25+.12*Math.sin(now/200);
 updCam(dt);if(fr%30===1)labels();if(fr%3===0)drawMap();mission();drawBubbles(dt);
 $('kmh').textContent=Math.round(Math.abs(P.v)*3.6);$('fuelbar').style.width=P.fuel+'%';$('fuelbar').style.background=P.fuel<22?'#e0442e':'#4cbf4a';
 if(toastT>0){toastT-=dt;if(toastT<=0)$('toast').classList.remove('on')}
 if(window.__camHook)window.__camHook(cam,{P,peds,clients,taxis,bike});
 rd.render(sc,cam)}
$('money').textContent=fmt(P.money);showRep();requestAnimationFrame(frame);
window.__bl={P,peds,clients,taxis,POIS,COPS,openTalk,accept,counter,horn,get riders(){return riders},get dlg(){return dlgOpen}};
})();
