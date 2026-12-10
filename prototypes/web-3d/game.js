(()=>{
const T=THREE,R=Math.random,cl=(v,a,b)=>Math.max(a,Math.min(b,v)),$=id=>document.getElementById(id);
document.head.insertAdjacentHTML('beforeend',`<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><style>
*{box-sizing:border-box;margin:0;padding:0;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
html,body{width:100%;height:100%;overflow:hidden;background:#2a1a10;font-family:system-ui,-apple-system,Roboto,sans-serif;touch-action:none;color:#fff}
#c{position:fixed;inset:0;width:100%;height:100%;display:block}
.p{position:fixed;background:rgba(20,12,6,.82);border-radius:12px;padding:8px 10px;font-size:13px;line-height:1.35}
#stats{left:8px;top:8px;max-width:52vw}#obj{left:8px;bottom:auto;top:auto}
#stats b{color:#ffd23f}.bar{height:6px;background:#553;border-radius:3px;margin:2px 0 4px;overflow:hidden}.bar i{display:block;height:100%;background:#7ed957}
#objp{left:8px;top:auto;bottom:150px;max-width:60vw;font-size:12px}#objp b{color:#ffd23f}
#mm{position:fixed;right:8px;top:8px;width:150px;height:150px;border-radius:50%;border:2px solid #ffd23f;background:#3b2a1d}
#big{position:fixed;inset:0;display:none;background:rgba(0,0,0,.85);align-items:center;justify-content:center;z-index:20}#big canvas{width:min(92vw,92vh);height:min(92vw,92vh);border-radius:14px}
#joy{position:fixed;left:18px;bottom:18px;width:120px;height:120px;border-radius:50%;background:rgba(255,255,255,.12);border:2px solid rgba(255,255,255,.35)}
#knob{position:absolute;left:35px;top:35px;width:50px;height:50px;border-radius:50%;background:rgba(255,210,63,.85)}
.btn{position:fixed;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:14px;border:3px solid rgba(255,255,255,.6);color:#fff}
#gas{right:16px;bottom:22px;width:92px;height:92px;background:#2e9e46}#brk{right:116px;bottom:18px;width:70px;height:70px;background:#c0392b}#hrn{right:22px;bottom:126px;width:62px;height:62px;background:#e69b00;font-size:11px}
.btn.on{filter:brightness(1.4);transform:scale(.95)}
#toast{position:fixed;left:50%;top:22%;transform:translateX(-50%);background:#ffd23f;color:#2a1a10;font-weight:800;padding:10px 16px;border-radius:12px;display:none;z-index:15;text-align:center;max-width:86vw}
#dlg{position:fixed;left:50%;bottom:50%;transform:translate(-50%,50%);width:min(92vw,420px);background:#fff7e6;color:#2a1a10;border-radius:16px;padding:16px;display:none;z-index:30;box-shadow:0 10px 40px #000a}
#dlg h3{margin-bottom:6px;color:#b5562f}#dlg p{margin-bottom:12px;font-size:15px}#dlg .bs{display:flex;flex-wrap:wrap;gap:8px}#dlg button{flex:1 1 40%;padding:12px 8px;border:0;border-radius:10px;background:#2e9e46;color:#fff;font-weight:700;font-size:14px}
#dlg button.n{background:#c0392b}#dlg button.m{background:#e69b00}
#title{position:fixed;inset:0;z-index:40;background:linear-gradient(#e8742c,#7a2e12);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:20px}
#title h1{font-size:40px;color:#ffd23f;text-shadow:3px 3px 0 #2a1a10}#title h2{font-size:16px;margin:6px 0 18px}#title ul{list-style:none;background:#2a1a10cc;border-radius:12px;padding:12px;font-size:13px;margin-bottom:20px;max-width:420px;text-align:left}#title li{margin:4px 0}
#title button{font-size:22px;font-weight:800;padding:14px 46px;border-radius:30px;border:0;background:#ffd23f;color:#2a1a10}
#pause{position:fixed;right:166px;top:8px;width:38px;height:38px;border-radius:10px;background:rgba(20,12,6,.8);border:0;color:#fff;font-size:18px}
</style>`);
document.body.innerHTML=`<canvas id="c"></canvas>
<div id="stats" class="p"></div><div id="objp" class="p"></div>
<canvas id="mm" width="300" height="300"></canvas><div id="tgt" class="p" style="right:8px;top:164px;font-size:12px;max-width:44vw;text-align:right"></div><div id="big"><canvas id="bigc" width="800" height="800"></canvas></div>
<button id="pause">⏸</button>
<div id="joy"><div id="knob"></div></div><div id="brk" class="btn">FREIN</div><div id="gas" class="btn">GAZ</div><div id="hrn" class="btn">KLAXON</div>
<div id="toast"></div><div id="dlg"><h3 id="dt"></h3><p id="dp"></p><div class="bs" id="db"></div></div>
<div id="title"><h1>BANANA LAND</h1><h2>Mvog-Mbi — la vie d'un benskin</h2><ul>
<li>🕹️ Joystick à gauche : tourner</li><li>🟢 GAZ : accélérer (la moto n'avance pas seule) · 🔴 FREIN : freiner / reculer</li>
<li>📣 KLAXON : « Pim pim ! »</li><li>🙋 Arrête-toi près d'un client pour négocier le prix</li><li>⛽ Station = essence · 🔧 Garage = réparations · 🗺️ Touche la carte pour l'agrandir</li>
<li>Clavier : flèches/WASD, Espace = frein, H = klaxon</li></ul><button id="play">JOUER</button></div>`;
// ---------- three setup
const cv=$('c'),rd=new T.WebGLRenderer({canvas:cv,antialias:true});rd.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
const sc=new T.Scene();sc.background=new T.Color(0x9fd3f0);sc.fog=new T.Fog(0x9fd3f0,80,190);
const cam=new T.PerspectiveCamera(62,1,.5,400);
const hemi=new T.HemisphereLight(0xfff2d6,0x6b4a2b,.75);sc.add(hemi);const sun=new T.DirectionalLight(0xffe0b0,.8);sun.position.set(60,100,30);sc.add(sun);
function rs(){rd.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}addEventListener('resize',rs);rs();
const M=c=>new T.MeshLambertMaterial({color:c}),box=(w,h,d,c)=>new T.Mesh(new T.BoxGeometry(w,h,d),M(c));
// ---------- world
const N=5,C=52,W=N*C,HR=6;// roads at k*C, half width 6
const ground=new T.Mesh(new T.PlaneGeometry(W+120,W+120),M(0x6f8f3a));ground.rotation.x=-Math.PI/2;ground.position.set(W/2,-.05,W/2);sc.add(ground);
const roadM=M(0xb5562f);
for(let k=0;k<=N;k++){const a=new T.Mesh(new T.PlaneGeometry(HR*2,W+HR*2),roadM);a.rotation.x=-Math.PI/2;a.position.set(k*C,0,W/2);sc.add(a);
const b=a.clone();b.rotation.z=Math.PI/2;b.position.set(W/2,.01,k*C);sc.add(b)}
const walls=[];function solid(x,z,w,d,h,c){const m=box(w,h,d,c);m.position.set(x,h/2,z);sc.add(m);walls.push({x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2});return m}
function facade(col){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.fillStyle='#'+col.toString(16).padStart(6,'0');x.fillRect(0,0,128,128);x.fillStyle='rgba(0,0,0,.08)';for(let i=0;i<40;i++)x.fillRect(Math.random()*128,Math.random()*128,6,3);
x.fillStyle='#3a5f7a';for(const wx of[14,84])for(const wy of[18,62]){x.fillRect(wx,wy,30,24);x.strokeStyle='#eee';x.lineWidth=3;x.strokeRect(wx,wy,30,24)}x.fillStyle='#6b3e1f';x.fillRect(52,82,24,46);x.fillStyle='#b5562f';x.fillRect(0,120,128,8);const t=new T.CanvasTexture(c);return t}
const facadeTex={};const FM=c=>facadeTex[c]||(facadeTex[c]=new T.MeshLambertMaterial({map:facade(c)}));
const signs=['Call-box','Orange Money','MTN MoMo','Pharmacie','Salon Bella','Chez Mama Kolo','Quincaillerie','Boulangerie','Snack-bar','Tailleur','Poissonnerie','Vulcanisateur'],signC=['#f39c12','#e67e22','#f1c40f','#27ae60','#8e44ad','#c0392b'];
const wallC=[0xe8d9b5,0xd9a066,0xf2e2c4,0xa7c4a0,0xe3b7a0,0xc9d6e3],roofC=[0x8a8f94,0x9c5a3c,0x6d7378];
function lab(t,bg='#2a1a10',fg='#ffd23f',s=1){const c=document.createElement('canvas'),x=c.getContext('2d');x.font='bold 44px sans-serif';const w=x.measureText(t).width+40;c.width=w;c.height=70;x.fillStyle=bg;x.beginPath();x.roundRect?x.roundRect(0,0,w,70,18):x.rect(0,0,w,70);x.fill();x.fillStyle=fg;x.font='bold 44px sans-serif';x.textBaseline='middle';x.fillText(t,20,37);
const sp=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c),depthTest:false,transparent:true}));sp.scale.set(w/70*2.2*s,2.2*s,1);sp.renderOrder=9;return sp}
const LM={};const lmBlocks={'1,1':'Marché Mvog-Mbi','3,0':'Station','0,3':'Garage','4,3':'Gare routière','2,4':'Église'};
for(let i=0;i<N;i++)for(let j=0;j<N;j++){const x0=i*C+HR+2,z0=j*C+HR+2,s=C-2*HR-4,cx=x0+s/2,cz=z0+s/2,key=i+','+j,name=lmBlocks[key];
if(name){const ax=cx,az=j*C;LM[name]={x:ax,z:az+0.1};const l=lab(name,'#2a1a10','#ffd23f',.8);l.position.set(cx,11,z0+4);sc.add(l);
if(name==='Marché Mvog-Mbi'){for(let a=0;a<4;a++)for(let b=0;b<3;b++){const px=x0+6+a*9,pz=z0+8+b*11;const t=box(4,1.1,3,0x7a4a26);t.position.set(px,.55,pz);sc.add(t);const u=new T.Mesh(new T.ConeGeometry(3,1.6,6),M([0xe74c3c,0xf1c40f,0x2e86de,0x27ae60][(a+b)%4]));u.position.set(px,3,pz);sc.add(u);walls.push({x0:px-2,x1:px+2,z0:pz-1.5,z1:pz+1.5})}}
else if(name==='Station'){solid(cx,cz+6,22,12,5,0xf0f0f0);const r=box(20,.6,10,0xd62828);r.position.set(cx,5.5,z0+7);sc.add(r);for(const d of[-5,5]){const p=box(1.2,2,1.2,0x333333);p.position.set(cx+d,1,z0+7);sc.add(p)}}
else if(name==='Garage'){solid(cx,cz+5,24,16,6,0x5d6d7e);const s2=lab('🔧 Garage de Tonton','#fff','#2a1a10',.7);s2.position.set(cx,6.8,z0+6);sc.add(s2)}
else if(name==='Gare routière'){solid(cx,cz+8,30,10,4,0xd4ac0d);for(let a=0;a<3;a++){const bus=box(3,3,9,0x1f618d);bus.position.set(x0+8+a*10,1.5,z0+7);sc.add(bus)}}
else{solid(cx,cz+2,14,22,10,0xf5f5f5);const t=box(4,8,4,0xf5f5f5);t.position.set(cx,14,cz+2);sc.add(t);const cr=box(.5,3,.5,0x5b2c6f);cr.position.set(cx,19.5,cz+2);sc.add(cr)}
continue}
const n=2;const q=s/n;for(let a=0;a<n;a++)for(let b=0;b<n;b++){if(R()<.15)continue;const w=q-4-R()*5,d=q-4-R()*5,h=3+R()*6,x=x0+a*q+q/2,z=z0+b*q+q/2;{const col=wallC[(R()*6)|0];const m=solid(x,z,w,d,h,col);m.material=FM(col);if(R()<.45){const sg=lab(signs[(R()*signs.length)|0],signC[(R()*6)|0],'#fff',.55);sg.position.set(x,Math.min(h,4)+.9,z+(z<j*C+C/2?-d/2-.3:d/2+.3));sc.add(sg)}}const rf=box(w+.8,.4,d+.8,roofC[(R()*3)|0]);rf.position.set(x,h+.2,z);sc.add(rf)}
for(let t=0;t<2;t++){const tx=x0+R()*s,tz=z0+R()*s;const tr=new T.Mesh(new T.CylinderGeometry(.3,.4,6),M(0x7a5230));tr.position.set(tx,3,tz);sc.add(tr);const lf=new T.Mesh(new T.ConeGeometry(2.6,2,7),M(0x2d8a3e));lf.position.set(tx,6.4,tz);sc.add(lf)}}
LM['Carrefour']={x:2*C,z:2*C};{const r=new T.Mesh(new T.CylinderGeometry(3.2,3.2,.5,16),M(0x3fa34d));r.position.set(2*C,.25,2*C);sc.add(r);walls.push({x0:2*C-2.6,x1:2*C+2.6,z0:2*C-2.6,z1:2*C+2.6});const l=lab('Carrefour','#2a1a10','#ffd23f',.8);l.position.set(2*C,11,2*C);sc.add(l)}
// sidewalks (raised 18 cm) + speed bumps
const SW=.18,swM=M(0xbdb6a8),kerbM=M(0xe8e4dc),lotM=M(0x7f9a45);
for(let i=0;i<N;i++)for(let j=0;j<N;j++){const x0=i*C+HR,z0=j*C+HR,s=C-2*HR,cx=x0+s/2,cz=z0+s/2;const sl=box(s,SW,s,0xbdb6a8);sl.material=swM;sl.position.set(cx,SW/2,cz);sc.add(sl);const lt=new T.Mesh(new T.PlaneGeometry(s-5,s-5),lotM);lt.rotation.x=-Math.PI/2;lt.position.set(cx,SW+.01,cz);sc.add(lt);
for(const [w,d,x,z] of [[s,.25,cx,z0],[s,.25,cx,z0+s],[.25,s,x0,cz],[.25,s,x0+s,cz]]){const kb2=box(w,SW+.04,d,0);kb2.material=kerbM;kb2.position.set(x,(SW+.04)/2,z);sc.add(kb2)}}
const bumps=[];{const sbM=M(0xf1c40f),sbM2=M(0x222222);for(let k=0;k<=N;k++)for(let m=0;m<N;m++){if(R()<.45)continue;const along=m*C+C/2+(R()-.5)*14,hor=R()<.5;const x=hor?along:k*C,z=hor?k*C:along;
for(let st=0;st<6;st++){const seg=new T.Mesh(new T.CylinderGeometry(.75,.75,HR*2/6,10,1,false,0,Math.PI),st%2?sbM:sbM2);seg.scale.y=1;seg.rotation.z=Math.PI/2;if(!hor)seg.rotation.y=Math.PI/2;seg.scale.set(1,1,.16);
const off=-HR+HR*2/6*(st+.5);seg.position.set(hor?x:x+off,0,hor?z+off:z);sc.add(seg)}bumps.push({x,z,hor})}}
function inBlock(x,z){const lx=x%C,lz=z%C;return x>HR&&z>HR&&x<W-HR&&z<W-HR&&lx>HR&&lx<C-HR&&lz>HR&&lz<C-HR}
function groundH(x,z){if(inBlock(x,z))return SW;let h=0;for(const b of bumps){const along=b.hor?x-b.x:z-b.z,lat=b.hor?z-b.z:x-b.x;if(Math.abs(lat)<HR&&Math.abs(along)<.75)h=Math.max(h,.12*Math.sqrt(1-(along/.75)**2))}return h}
const SU={y:0,vy:0,p:0,vp:0,hf:0,hr:0,pas:0,vpas:0};
function suspension(dt){const fx=P.x+Math.sin(P.h)*.72,fz=P.z+Math.cos(P.h)*.72,rx=P.x-Math.sin(P.h)*.68,rz=P.z-Math.cos(P.h)*.68;const hf=groundH(fx,fz),hr=groundH(rx,rz);
for(const [nh,ph,lbl] of [[hf,SU.hf,'f'],[hr,SU.hr,'r']]){const dh=nh-ph;if(Math.abs(dh)>.07&&Math.abs(P.v)>.5){const sp=Math.abs(P.v),up=dh>0;
SU.vy+=(up?1:-.6)*sp*.12;SU.vp+=(lbl==='f'?-1:1)*(up?1:-1)*sp*.18;SU.vpas+=sp*(up?.35:.25);shake=Math.max(shake,Math.min(.6,sp*.04));
if(dh>.15&&lbl==='f'){if(sp>9){crash('💥 Tu as pris le trottoir trop vite !');return}P.v*=sp>5?.55:.8;if(sp>6)P.cond=Math.max(0,P.cond-3)}
if(dh>.07&&dh<.15&&lbl==='f'&&sp>8){P.cond=Math.max(0,P.cond-2);say(bike,'Boum ! Le dos-d’âne…','#fff','#2a1a10',5)}
if(S.ride&&lbl==='r'){const hit=sp>8?30:sp>4?12:3;S.ride.comfort-=hit;if(sp>4&&insCd<=0){insCd=2;say(pas,sp>8?['Aïe mon dos !','Tu veux me tuer ?','Doucement chauffeur !'][(R()*3)|0]:'Hé doucement…','#c0392b','#fff',5)}if(sp>8)S.complain=true}snd.thud(Math.min(1,sp/10))}}
SU.hf=hf;SU.hr=hr;const ty=(hf+hr)/2,tp=Math.atan2(hf-hr,1.4);
SU.vy+=(60*(ty-SU.y)-9*SU.vy)*dt;SU.y+=SU.vy*dt;SU.vp+=(80*(tp-SU.p)-10*SU.vp)*dt;SU.p+=SU.vp*dt;SU.vpas+=(-40*SU.pas-6*SU.vpas)*dt;SU.pas+=SU.vpas*dt;
bike.position.y=SU.y;bodyG.rotation.x=-SU.p;pas.position.y=.58+Math.max(-.05,SU.pas*.08);pas.rotation.x=-SU.pas*.05}
// ---------- people & vehicles
const skins=[0x3b2416,0x4a2c1a,0x5a3825,0x6b4226,0x7a4b2a,0x8d5a35],pants=[0x1b1b1b,0x2c3e50,0x4b5320,0x5d4037,0x34495e,0x8a7a5c],hairC=[0x0b0b0b,0x141414,0x2b1a10];
const pagneC=[0xe67e22,0x8e44ad,0x16a085,0xc0392b,0xf1c40f,0x2980b9],wrapC=[0xe74c3c,0x2980b9,0xf39c12,0x27ae60,0x8e44ad],sneakC=[0x111111,0xc0392b,0x2980b9,0x27ae60,0xf1c40f,0x7f8c8d];
const _tx={};function tie(c){const k=c+'';if(_tx[k])return _tx[k];const cv=document.createElement('canvas');cv.width=cv.height=128;const x=cv.getContext('2d');const col=new T.Color(c);x.fillStyle='#'+col.getHexString();x.fillRect(0,0,128,128);const l=col.clone().lerp(new T.Color(0xffffff),.45),d=col.clone().multiplyScalar(.6);for(let i=0;i<26;i++){x.fillStyle='#'+(i%2?l:d).getHexString();x.globalAlpha=.55;x.beginPath();x.ellipse(R()*128,R()*128,6+R()*16,4+R()*10,R()*3,0,7);x.fill()}x.globalAlpha=1;const t=new T.CanvasTexture(cv);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(2,1);if(T.SRGBColorSpace)t.colorSpace=T.SRGBColorSpace;return _tx[k]=t}
// Personnages « chibi-lite » : ~3 têtes de haut, grosse tête ronde, corps trapu, streetwear et grosses baskets.
function person(shirt,o={}){const g=new T.Group(),sk=skins[(R()*skins.length)|0],pc=pants[(R()*pants.length)|0],fem=o.fem??R()<.5;const L=[],A=[];
const cap=(r,l,c,m)=>new T.Mesh(new T.CapsuleGeometry(r,l,5,12),m||M(c)),ball=(r,c,ws=14,hs=10)=>new T.Mesh(new T.SphereGeometry(r,ws,hs),M(c));
const pagne=fem&&R()<.45,patterned=R()<.5,shirtM=patterned?new T.MeshLambertMaterial({map:tie(shirt)}):M(shirt),sn=sneakC[(R()*sneakC.length)|0];
// jambes (pivot à la hanche) : pantalon large ou peau sous le pagne, baskets bicolores
for(const sx of[-.13,.13]){const hip=new T.Group();hip.position.set(sx,.62,0);const leg=pagne?sk:pc;const th=cap(pagne?.09:.135,.16,leg);th.position.y=-.16;hip.add(th);const sh2=cap(pagne?.08:.125,.13,leg);sh2.position.y=-.38;hip.add(sh2);
const sole=new T.Mesh(new T.BoxGeometry(.22,.07,.34),M(0xf5f5f5));sole.position.set(0,-.56,.05);hip.add(sole);const up=cap(.1,.14,sn);up.rotation.x=Math.PI/2;up.scale.set(1.05,1,.8);up.position.set(0,-.5,.04);hip.add(up);g.add(hip);L.push(hip)}
// buste : t-shirt oversize (uni ou tie-dye), pagne/kaba en option
const t=cap(.29,.2,0,shirtM);t.scale.set(1.12,1,.82);t.position.y=.94;g.add(t);
if(pagne){const pg=new T.Mesh(new T.CylinderGeometry(.3,.4,.46,16),M(pagneC[(R()*pagneC.length)|0]));pg.position.y=.5;g.add(pg)}
else{const belt=new T.Mesh(new T.CylinderGeometry(.27,.29,.12,16),M(pc));belt.position.y=.66;g.add(belt)}
if(R()<.35){const ch=new T.Mesh(new T.TorusGeometry(.17,.022,6,18),M(R()<.6?0xe8e8e8:0xf1c40f));ch.rotation.x=Math.PI/2.3;ch.position.set(0,1.18,.07);g.add(ch);const pd=ball(.04,0xe8e8e8,8,6);pd.position.set(0,1.04,.24);g.add(pd)}
// bras courts et épais (pivot à l'épaule) : manche large, avant-bras, main ronde
for(const sx of[-.36,.36]){const sh=new T.Group();sh.position.set(sx,1.16,0);const sl=cap(.12,.1,0,shirtM);sl.position.y=-.1;sh.add(sl);const fo=cap(.075,.14,sk);fo.position.y=-.3;sh.add(fo);const hd=ball(.085,sk,10,8);hd.position.y=-.44;sh.add(hd);
if(R()<.3){const br=new T.Mesh(new T.TorusGeometry(.08,.016,5,12),M(0xf1c40f));br.rotation.x=Math.PI/2;br.position.y=-.36;sh.add(br)}g.add(sh);A.push(sh)}
// grosse tête ronde : yeux sombres, petit nez, lèvres pleines
const nk=cap(.08,.04,sk);nk.position.y=1.22;g.add(nk);const HY=1.6,h=ball(.34,sk,20,16);h.scale.set(1,1.04,.97);h.position.y=HY;g.add(h);
for(const ex of[-.12,.12]){const e=ball(.05,0xffffff,10,8);e.scale.set(1,1.15,.5);e.position.set(ex,HY+.03,.3);g.add(e);const pu=ball(.034,0x1a0f08,10,8);pu.scale.set(1,1.15,.5);pu.position.set(ex,HY+.025,.325);g.add(pu);const bw=new T.Mesh(new T.BoxGeometry(.1,.022,.02),M(0x140c06));bw.position.set(ex,HY+.12,.31);bw.rotation.z=ex>0?.1:-.1;g.add(bw)}
const no=ball(.05,sk,8,6);no.scale.set(1.2,.8,.8);no.position.set(0,HY-.07,.34);g.add(no);const lc=new T.Color(sk).multiplyScalar(.72).getHex();
for(const[ly,lw]of[[-.165,.07],[-.195,.065]]){const lp=ball(lw,lc,10,6);lp.scale.set(1.25,.42,.5);lp.position.set(0,HY+ly,.315);g.add(lp)}
for(const ex of[-.34,.34]){const ea=ball(.06,sk,8,6);ea.scale.set(.5,1,.8);ea.position.set(ex,HY,0);g.add(ea)}
// coiffures : court, longs lisses, tresses, foulard, casquette
const hc=hairC[(R()*hairC.length)|0],style=fem?[1,1,2,3,0][(R()*5)|0]:[0,0,4,2,0][(R()*5)|0];
const top=(r,th)=>{const m=new T.Mesh(new T.SphereGeometry(r,18,10,0,Math.PI*2,0,th),M(hc));m.position.y=HY+.01;m.scale.set(1,1.04,.98);return m};
if(style===0)g.add(top(.355,Math.PI/2.6));
if(style===1){g.add(top(.36,Math.PI/1.9));const back=new T.Mesh(new T.BoxGeometry(.66,.78,.16),M(hc));back.position.set(0,HY-.33,-.22);g.add(back);for(const sx of[-.3,.3]){const s=new T.Mesh(new T.BoxGeometry(.1,.72,.3),M(hc));s.position.set(sx,HY-.3,-.02);g.add(s)}}
if(style===2){g.add(top(.355,Math.PI/2.2));for(let k=0;k<9;k++){const a=Math.PI*.15+k/8*Math.PI*.7,br=cap(.03,.42,hc);br.position.set(Math.cos(a)*.33,HY-.32,-Math.sin(a)*.28);g.add(br)}}
if(style===3){const w=new T.Mesh(new T.SphereGeometry(.38,16,10,0,Math.PI*2,0,Math.PI/1.9),M(wrapC[(R()*wrapC.length)|0]));w.position.y=HY+.05;w.scale.set(1,1.15,1);g.add(w);const kn=ball(.12,w.material.color.getHex(),10,8);kn.position.set(0,HY+.42,-.05);g.add(kn)}
if(style===4){g.add(top(.345,Math.PI/3));const cc=sneakC[(R()*sneakC.length)|0],cp=new T.Mesh(new T.SphereGeometry(.36,16,10,0,Math.PI*2,0,Math.PI/2.2),M(cc));cp.position.y=HY+.04;g.add(cp);const vz=new T.Mesh(new T.CylinderGeometry(.22,.22,.03,16,1,false,-Math.PI/2,Math.PI),M(cc));vz.position.set(0,HY+.09,.26);vz.scale.set(1,1,1.2);g.add(vz)}
// lunettes de soleil
if(R()<.25){const gl=new T.Group();for(const ex of[-.12,.12]){const ln=new T.Mesh(new T.BoxGeometry(.17,.1,.03),M(0x050505));ln.position.set(ex,0,0);gl.add(ln)}const br2=new T.Mesh(new T.BoxGeometry(.08,.02,.02),M(0x050505));gl.add(br2);gl.position.set(0,HY+.04,.34);g.add(gl)}
g.userData={L,A,ph:R()*6};return g}
function walk(g,dt,sp){const u=g.userData;u.ph+=dt*sp*4;const s2=Math.sin(u.ph)*.65;u.L[0].rotation.x=s2;u.L[1].rotation.x=-s2;u.A[0].rotation.x=-s2*.8;u.A[1].rotation.x=s2*.8}
function sit(g){const u=g.userData;u.L.forEach(l=>l.rotation.x=-1.35);u.A.forEach(a=>a.rotation.x=-1.1)}
const shirts=[0xe74c3c,0x3498db,0xf1c40f,0x9b59b6,0x1abc9c,0xe67e22,0xffffff];
const bike=new T.Group(),bodyG=new T.Group();bike.add(bodyG);const wheels=[];let fork;{const B=(w,h,d,c,x,y,z)=>{const m=box(w,h,d,c);m.position.set(x,y,z);bodyG.add(m);return m};
const tyre=()=>{const g=new T.Group();const w=new T.Mesh(new T.TorusGeometry(.36,.12,8,16),M(0x111111));w.rotation.y=Math.PI/2;g.add(w);const hub=new T.Mesh(new T.CylinderGeometry(.14,.14,.16,10),M(0xbbbbbb));hub.rotation.z=Math.PI/2;g.add(hub);for(let k=0;k<4;k++){const sp=box(.04,.62,.04,0x999999);sp.rotation.x=k*Math.PI/4;g.add(sp)}return g};
const rw=tyre();rw.position.set(0,.48,-.68);bodyG.add(rw);wheels.push(rw);fork=new T.Group();fork.position.set(0,.48,.72);bodyG.add(fork);const fw=tyre();fork.add(fw);wheels.push(fw);
const fl=B(.06,.9,.06,0x888888,-.13,.9,.62);fl.rotation.x=-.35;bodyG.remove(fl);fl.position.set(-.13,.42,-.1);fork.add(fl);const fr=fl.clone();fr.position.x=.13;fork.add(fr);
const bar=box(.9,.06,.06,0x222222);bar.position.set(0,.98,-.28);fork.add(bar);const hl=new T.Mesh(new T.CylinderGeometry(.14,.12,.12,10),new T.MeshBasicMaterial({color:0xfff6c0}));hl.rotation.x=Math.PI/2;hl.position.set(0,.8,-.1);fork.add(hl);
B(.22,.22,1.3,0x222222,0,.68,0);const tk=B(.42,.32,.62,0xd62828,0,1.0,.28);B(.36,.14,.75,0x1b1b1b,0,1.02,-.28);B(.4,.3,.38,0x555555,0,.62,.08);
const ex=new T.Mesh(new T.CylinderGeometry(.07,.08,.9,8),M(0x9a9a9a));ex.rotation.x=Math.PI/2;ex.position.set(.24,.48,-.45);bodyG.add(ex);B(.32,.06,.5,0x1b1b1b,0,.92,-.85);
const rider=person(0xffd23f,{fem:false});sit(rider);rider.userData.A.forEach(a=>{a.rotation.x=-1.25});rider.position.set(0,.54,-.25);bodyG.add(rider);const helm=new T.Mesh(new T.SphereGeometry(.4,14,10),M(0xd62828));helm.position.set(0,2.2,-.27);bodyG.add(helm);
const vis=box(.36,.12,.05,0x222222);vis.position.set(0,2.24,.03);bodyG.add(vis)}


const pas=person(0x2e86de);sit(pas);pas.userData.A.forEach(a=>a.rotation.x=-.6);pas.position.set(0,.58,-.85);pas.visible=false;bodyG.add(pas);sc.add(bike);
const hazards=[];{for(let n=0;n<26;n++){const along=R()*W,k=((R()*(N+1))|0)*C,lat=(R()-.5)*7,hor=R()<.5,x=hor?along:k+lat,z=hor?k+lat:along;const kd=R()<.75?'trou':'clous';
if(kd==='trou'){const m=new T.Mesh(new T.CircleGeometry(.9+R()*.5,14),new T.MeshBasicMaterial({color:0x3a2516}));m.rotation.x=-Math.PI/2;m.position.set(x,.03,z);sc.add(m);const rim=new T.Mesh(new T.RingGeometry(.9,1.15,14),new T.MeshBasicMaterial({color:0x8a5a3a}));rim.rotation.x=-Math.PI/2;rim.position.set(x,.025,z);sc.add(rim)}
else{const g2=new T.Group();for(let q=0;q<9;q++){const c2=new T.Mesh(new T.ConeGeometry(.05,.22,4),M(0xcfcfcf));c2.position.set((R()-.5)*1.2,.11,(R()-.5)*1.2);g2.add(c2)}const pl=box(.9,.04,.25,0x6b4a2b);pl.position.y=.03;g2.add(pl);g2.position.set(x,0,z);sc.add(g2)}
hazards.push({x,z,k:kd,cd:0})}}
const P={st:0,lean:0,mh:-Math.PI/2,spin:0,fall:0,x:C*1.5,z:C*2+3,h:-Math.PI/2,v:0,fuel:50,cond:100,flat:false,money:500};
// taxis loop around blocks
const taxis=[];for(let t=0;t<7;t++){const i=(R()*N)|0,j=(R()*N)|0;const pts=[[i*C-2.5,j*C-2.5],[(i+1)*C-2.5,j*C-2.5],[(i+1)*C-2.5,(j+1)*C-2.5],[i*C-2.5,(j+1)*C-2.5]].map(p=>[p[0]+ (p[0]<i*C?0:0),p[1]]);
if(R()<.5)pts.reverse();const g=new T.Group();const b=box(2.2,1.3,4.2,0xf4d03f);b.position.y=.95;g.add(b);const top=box(1.9,.8,2.2,0xf4d03f);top.position.set(0,1.95,-.2);g.add(top);const st=box(2.25,.25,4.25,0x27ae60);st.position.y=1.1;g.add(st);
sc.add(g);taxis.push({g,pts,i:0,x:pts[0][0],z:pts[0][1],cd:0})}
const peds=[];for(let t=0;t<22;t++){const vert=R()<.5,k=(R()*(N+1))|0,off=(R()<.5?-1:1)*(HR+1.2),a=R()*W;const g=person(shirts[(R()*7)|0]);sc.add(g);
peds.push({g,vert,line:k*C+off,a,dir:R()<.5?1:-1,sp:1+R(),stun:0,cd:0})}
// clients
const clients=[];const firstNames=['Mama Rose','Tonton Paul','Aïcha','Brice','Mami Ngono','Junior','Prisca','Étienne','Maman Thérèse','Kevin'];
function spawnClient(){const vert=R()<.5,k=(R()*(N+1))|0,a=C*.5+((R()*N)|0)*C,off=(R()<.5?-1:1)*(HR+.8);const x=vert?k*C+off:a,z=vert?a:k*C+off;
const g=person(shirts[(R()*7)|0]);const ex=lab('!','#ffd23f','#2a1a10',.8);ex.position.y=4;g.add(ex);g.position.set(x,0,z);sc.add(g);
clients.push({g,x,z,name:firstNames[(R()*firstNames.length)|0]})}
for(let i=0;i<4;i++)spawnClient();
const arrow=new T.Mesh(new T.ConeGeometry(.55,1.6,10),new T.MeshBasicMaterial({color:0x7ed957}));arrow.geometry.rotateX(Math.PI/2);sc.add(arrow);
function target(){if(S.ride)return{n:S.ride.dest,...LM[S.ride.dest]};const on=oi<OBJ.length?OBJ[oi][0]:'';if(/Station/.test(on)||P.fuel<15)return{n:'Station',...LM['Station']};if(/Garage/.test(on)||P.flat||P.cond<30)return{n:'Garage',...LM['Garage']};
let b=null,bd=1e9;for(const c of clients){const d=Math.hypot(c.x-P.x,c.z-P.z);if(d<bd&&S.lockId!==c){bd=d;b=c}}return b?{n:'Client : '+b.name,x:b.x,z:b.z}:null}
function route(t){const sn=v=>Math.round(v/C)*C;const a=[sn(P.x),sn(P.z)],b=[sn(t.x),sn(t.z)];return[[P.x,P.z],a,[b[0],a[1]],b,[t.x,t.z]]}
const beacon=new T.Mesh(new T.CylinderGeometry(3,3,40,16,1,true),new T.MeshBasicMaterial({color:0x7ed957,transparent:true,opacity:.35,side:T.DoubleSide,depthWrite:false}));beacon.visible=false;sc.add(beacon);
// ---------- bubbles / ui helpers
const bubbles=[];function say(obj,t,bg='#fff',fg='#2a1a10',y=3.4){if(obj===bike)y=3.3;const s=lab(t,bg,fg,obj===bike?.45:.6);s.position.y=y;obj.add(s);bubbles.push({s,obj,life:2.2})}
let toastT=0;function toast(t){const e=$('toast');e.innerHTML=t;e.style.display='block';toastT=2.6}
let paused=true,dlgOpen=false;function dialog(title,text,btns){dlgOpen=true;$('dt').textContent=title;$('dp').textContent=text;const d=$('db');d.innerHTML='';
btns.forEach(b=>{const e=document.createElement('button');e.textContent=b.t;if(b.c)e.className=b.c;e.onclick=ev=>{ev.stopPropagation();close();b.f&&b.f()};d.appendChild(e)});$('dlg').style.display='block'}
function close(){dlgOpen=false;$('dlg').style.display='none'}
// ---------- game state
const S={ride:null,refuel:0,deliv:0,earned:0,market:0,nego:0,clean:0,repaired:0,day:0,complain:false,lockId:null,time:6};
const OBJ=[['Fais le plein à la Station',()=>S.refuel>0],['Trouve ton premier client',()=>!!S.ride||S.deliv>0],['Gagne 1 000 FCFA',()=>S.earned>=1000],['Livre un client au Marché Mvog-Mbi',()=>S.market>0],
['Négocie plus que la première offre',()=>S.nego>0],['Fais 3 courses sans que le passager se plaigne',()=>S.clean>=3],['Répare ta moto au Garage',()=>S.repaired>0],['Gagne 5 000 FCFA dans la journée',()=>S.earned>=5000]];let oi=0;
function pay(n){P.money+=n;if(n>0)S.earned+=n}
function haggle(cl){let offer=[150,200,250,300][(R()*4)|0],first=offer,pat=1+((R()*3)|0);const others=Object.keys(LM).filter(k=>Math.hypot(LM[k].x-cl.x,LM[k].z-cl.z)>40);const dest=others[(R()*others.length)|0];
const step=(msg)=>dialog('🙋 '+cl.name,msg+` (offre : ${offer} FCFA)`,[{t:'Accepter',f:()=>start(cl,dest,offer,first)},{t:`Demander ${offer+100}`,c:'m',f:()=>{const ask=offer+100,r=R();
if(pat>0&&r<.45){offer=ask;dialog('🙋 '+cl.name,`« Bon… d'accord, ${ask}, on part ! »`,[{t:'En route !',f:()=>start(cl,dest,offer,first)}])}
else if(pat>0&&r<.8){pat--;offer=Math.round((offer+ask)/2/50)*50;step(['« Ah non, c\'est trop ! On fait '+offer+'. »','« Tu veux me tuer avec ton prix ? '+offer+' et c\'est fini. »'][(R()*2)|0])}
else{say(cl.g,'Voleur ! Je prends un autre !','#c0392b','#fff');S.lockId=cl;}}},{t:'Refuser',c:'n',f:()=>{S.lockId=cl}}]);
step(`« ${dest}, c'est combien ? »`)}
function start(cl,dest,price,first){if(price>first)S.nego++;clients.splice(clients.indexOf(cl),1);sc.remove(cl.g);pas.visible=true;S.ride={dest,price,comfort:100,t:0};S.complain=false;
beacon.position.set(LM[dest].x,20,LM[dest].z);beacon.visible=true;say(bike,"D'accord, on part !",'#fff','#2a1a10',5);setTimeout(spawnClient,4000)}
function arrive(){const r=S.ride,tip=Math.round(r.price*.4*r.comfort/100/50)*50;pay(r.price+tip);S.deliv++;if(r.dest==='Marché Mvog-Mbi')S.market++;if(!S.complain)S.clean++;
toast(`Course payée : ${r.price} FCFA${tip?` + ${tip} de pourboire`:''}`);say(bike,tip?'Merci chauffeur !':'Tiens ton argent.','#fff','#2a1a10',5);S.ride=null;pas.visible=false;beacon.visible=false}
function dropOff(){say(bike,'Je descends ici !','#c0392b','#fff',5);toast('Le client est descendu sans payer 😤');S.ride=null;pas.visible=false;beacon.visible=false}
function station(){const need=Math.ceil((100-P.fuel)/10),cost=need*100;dialog('⛽ Station','Le pompiste : « On met combien ? » (100 FCFA les 10 %)',[
{t:`Le plein (${cost} FCFA)`,f:()=>{const k=Math.min(need,Math.floor(P.money/100));if(k<=0)return toast("Pas assez d'argent !");P.money-=k*100;P.fuel=Math.min(100,P.fuel+k*10);S.refuel++;toast('Réservoir : '+Math.round(P.fuel)+' %')}},{t:'Partir',c:'n'}])}
function garage(){const cost=(P.flat?300:0)+Math.round((100-P.cond)*8/50)*50;dialog('🔧 Garage de Tonton',cost?`« Mon frère, ta moto souffre. Je te fais ça à ${cost} FCFA. »`:'« Ta moto est en forme, va travailler ! »',cost?[
{t:`Réparer (${cost})`,f:()=>{if(P.money<cost)return toast("Pas assez d'argent !");P.money-=cost;P.flat=false;P.cond=100;S.repaired++;toast('Moto réparée 🔧')}},{t:'Plus tard',c:'n'}]:[{t:'OK'}])}
let shake=0;const snd=(()=>{let ac,o1,o2,g,f;function init(){if(ac)return;try{ac=new (window.AudioContext||window.webkitAudioContext)();o1=ac.createOscillator();o2=ac.createOscillator();o1.type='sawtooth';o2.type='square';f=ac.createBiquadFilter();f.type='lowpass';f.frequency.value=500;g=ac.createGain();g.gain.value=0;
o1.connect(f);o2.connect(f);f.connect(g);g.connect(ac.destination);o1.start();o2.start()}catch(e){}}
return{init,set(r,th){if(!ac)return;const fr=38+r*95+th*12;o1.frequency.setTargetAtTime(fr,ac.currentTime,.05);o2.frequency.setTargetAtTime(fr*.5,ac.currentTime,.05);g.gain.setTargetAtTime(paused||dlgOpen?0:.04+th*.05,ac.currentTime,.1)},
beep(){if(!ac)return;const o=ac.createOscillator(),gg=ac.createGain();o.type='square';o.frequency.value=440;gg.gain.value=.08;o.connect(gg);gg.connect(ac.destination);o.start();o.frequency.setValueAtTime(370,ac.currentTime+.12);o.stop(ac.currentTime+.3)},
thud(k){if(!ac)return;const o=ac.createOscillator(),gg=ac.createGain();o.type='sine';o.frequency.setValueAtTime(90,ac.currentTime);o.frequency.exponentialRampToValueAtTime(40,ac.currentTime+.2);gg.gain.setValueAtTime(.3*k,ac.currentTime);gg.gain.exponentialRampToValueAtTime(.001,ac.currentTime+.25);o.connect(gg);gg.connect(ac.destination);o.start();o.stop(ac.currentTime+.3)},
crash(){if(!ac)return;const b=ac.createBuffer(1,ac.sampleRate*.4,ac.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length);const s2=ac.createBufferSource(),gg=ac.createGain();gg.gain.value=.25;s2.buffer=b;s2.connect(gg);gg.connect(ac.destination);s2.start()}}})();
// ---------- input
const IN={gas:0,brk:0,steer:0,kb:{}};const hold=(id,k)=>{const e=$(id);e.addEventListener('pointerdown',ev=>{ev.preventDefault();IN[k]=1;e.classList.add('on')});['pointerup','pointerleave','pointercancel'].forEach(t=>e.addEventListener(t,()=>{IN[k]=0;e.classList.remove('on')}))};hold('gas','gas');hold('brk','brk');
$('hrn').addEventListener('pointerdown',e=>{e.preventDefault();honk()});
const joy=$('joy'),kn=$('knob');let jid=null;joy.addEventListener('pointerdown',e=>{jid=e.pointerId;joy.setPointerCapture(e.pointerId);jm(e)});joy.addEventListener('pointermove',e=>{if(e.pointerId===jid)jm(e)});
['pointerup','pointercancel'].forEach(t=>joy.addEventListener(t,()=>{jid=null;IN.steer=0;kn.style.left='35px';kn.style.top='35px'}));
function jm(e){const r=joy.getBoundingClientRect(),dx=cl(e.clientX-r.left-60,-45,45),dy=cl(e.clientY-r.top-60,-45,45);kn.style.left=35+dx+'px';kn.style.top=35+dy+'px';{const v2=dx/45,a2=Math.abs(v2);IN.steer=a2<.12?0:Math.sign(v2)*Math.pow((a2-.12)/.88,1.4)}}
addEventListener('keydown',e=>{IN.kb[e.key.toLowerCase()]=1;if(e.key.toLowerCase()==='h')honk()});addEventListener('keyup',e=>IN.kb[e.key.toLowerCase()]=0);
let honkCd=0;function honk(){if(paused||honkCd>0)return;honkCd=.8;snd.beep();say(bike,'Pim pim !','#ffd23f','#2a1a10',5);peds.forEach(p=>{if(Math.hypot(p.g.position.x-P.x,p.g.position.z-P.z)<10)p.dir*=-1})}
$('mm').addEventListener('pointerdown',e=>{e.stopPropagation();$('big').style.display='flex';drawMap($('bigc'),true)});$('big').addEventListener('pointerdown',()=>$('big').style.display='none');
$('pause').onclick=()=>{if(dlgOpen)return;dialog('Pause','Banana Land — Mvog-Mbi',[{t:'Reprendre'},{t:'Recommencer',c:'n',f:()=>location.reload()}])};
$('play').onclick=()=>{snd.init();$('title').style.display='none';paused=false;toast('Objectif : '+OBJ[0][0])};
// ---------- map
function drawMap(c,big){const x=c.getContext('2d'),s=c.width,o=10;x.setTransform(1,0,0,1,0,0);x.fillStyle='#4f6b2a';x.fillRect(0,0,s,s);
let k;if(big){k=s/(W+20);x.translate(o*k,o*k)}else{k=s/110;x.translate(s/2,s/2);x.rotate(-Math.PI/2-Math.atan2(Math.cos(P.h),Math.sin(P.h)));x.translate(-P.x*k,-P.z*k)}
x.strokeStyle='#c8683a';x.lineWidth=HR*2*k;x.lineCap='square';for(let i=0;i<=N;i++){x.beginPath();x.moveTo(i*C*k,0);x.lineTo(i*C*k,W*k);x.stroke();x.beginPath();x.moveTo(0,i*C*k);x.lineTo(W*k,i*C*k);x.stroke()}
x.fillStyle='#8d7b68';for(const w of walls)x.fillRect(w.x0*k,w.z0*k,(w.x1-w.x0)*k,(w.z1-w.z0)*k);
const dot=(px,pz,col,r)=>{x.fillStyle=col;x.beginPath();x.arc(px*k,pz*k,r,0,7);x.fill();x.strokeStyle='#000';x.lineWidth=2;x.stroke()};
const t=target();if(t){x.strokeStyle='#39ff6a';x.lineWidth=big?6:5;x.setLineDash([10,6]);x.beginPath();route(t).forEach((p,i)=>i?x.lineTo(p[0]*k,p[1]*k):x.moveTo(p[0]*k,p[1]*k));x.stroke();x.setLineDash([])}
clients.forEach(c2=>dot(c2.x,c2.z,'#ffd23f',big?9:7));for(const n in LM)dot(LM[n].x,LM[n].z,'#fff',big?7:5);if(t)dot(t.x,t.z,'#39ff6a',big?13:9);
if(big){x.fillStyle='#fff';x.font='bold 22px sans-serif';x.shadowColor='#000';x.shadowBlur=4;for(const n in LM)x.fillText(n,LM[n].x*k+10,LM[n].z*k-8);x.shadowBlur=0}
if(big){x.save();x.translate(P.x*k,P.z*k);x.rotate(-P.h);x.fillStyle='#e74c3c';x.beginPath();x.moveTo(0,16);x.lineTo(-10,-10);x.lineTo(10,-10);x.fill();x.restore()}
else{x.setTransform(1,0,0,1,0,0);x.fillStyle='#e74c3c';x.beginPath();x.moveTo(s/2,s/2-16);x.lineTo(s/2-11,s/2+12);x.lineTo(s/2+11,s/2+12);x.fill();x.strokeStyle='#fff';x.lineWidth=2;x.stroke()}}
// ---------- loop
let last=performance.now(),compCd=0,insCd=0,mmT=0;
function hitWall(x,z){for(const w of walls)if(x>w.x0-.8&&x<w.x1+.8&&z>w.z0-.8&&z<w.z1+.8)return true;return x<-10||z<-10||x>W+10||z>W+10}
function crash(msg){if(P.fall>0)return;P.cond=Math.max(0,P.cond-15);P.fall=2;P.v=0;P.lean=0;shake=.5;if(S.ride){S.ride.comfort-=40;S.complain=true}toast(msg);snd.crash()}
function step(dt){const kb=IN.kb;let gas=IN.gas||kb.arrowup||kb.w,brk=IN.brk||kb.arrowdown||kb.s||kb[' '],st=IN.steer||((kb.arrowright||kb.d)?1:0)-((kb.arrowleft||kb.a)?1:0);
if(P.fall>0){P.fall-=dt;gas=brk=0;st=0;if(P.fall<=0)say(bike,'Wèèè ma moto…','#c0392b','#fff')}
P.st+=(st-P.st)*Math.min(1,dt*(Math.abs(st)>Math.abs(P.st)?3.5:6));
const vmax=16*(P.flat?.45:1)*(P.cond<25?.6:1),v=P.v;let a=0;
if(gas&&P.fuel>0){a+=v<0?8:6.5*Math.max(0,1-Math.pow(Math.max(v,0)/vmax,2));P.fuel=Math.max(0,P.fuel-.45*dt);if(P.fuel===0)toast("⛽ Panne d'essence ! Pousse jusqu'à la Station")}
if(brk){if(v>.3)a-=7.5;else a-=1.5}
a-=Math.sign(v)*(.35+.012*v*v)+(gas?0:Math.sign(v)*.9);
P.v+=a*dt;if(!gas&&!brk&&Math.abs(P.v)<.25)P.v=0;P.v=cl(P.v,-1.8,vmax);if(P.fuel<=0)P.v=Math.min(P.v,2.2);
const maxS=.6/(1+Math.abs(P.v)/4),steer=P.st*maxS;const yaw=P.v*Math.tan(steer)/1.4;P.h-=yaw*dt;
P.lean+=(cl(Math.atan(P.v*yaw/9.81),-.5,.5)-P.lean)*Math.min(1,dt*6);
P.mh+=(P.h-P.mh)*Math.min(1,dt*(Math.abs(P.v)>12?5:10));
const nx=P.x+Math.sin(P.mh)*P.v*dt,nz=P.z+Math.cos(P.mh)*P.v*dt;if(hitWall(nx,nz)){if(Math.abs(P.v)>6)crash('💥 Aïe ! Tu as tapé un mur');P.v*=-.15}else{P.x=nx;P.z=nz}
bike.position.set(P.x,0,P.z);bike.rotation.set(0,P.h,0);bodyG.rotation.z=P.fall>0?Math.min(1.35,(2-P.fall)*5)*(P.lean>=0?1:-1):P.lean;fork.rotation.y=steer*1.2;
P.spin+=P.v*dt/.48;wheels.forEach(w=>w.rotation.x=P.spin);bodyG.position.y=gas&&P.v<5?Math.sin(performance.now()/40)*.01:0;
snd.set(Math.abs(P.v)/16,gas?1:0);suspension(dt);
for(const hz of hazards){if(hz.cd>0){hz.cd-=dt;continue}if(Math.hypot(hz.x-P.x,hz.z-P.z)<1.1&&Math.abs(P.v)>3){hz.cd=6;if(hz.k==='trou'){P.cond=Math.max(0,P.cond-(P.v>9?8:3));shake=.35;say(bike,P.v>9?'Aïe le nid-de-poule !':'Doucement…','#fff','#2a1a10',5);if(S.ride){S.ride.comfort-=P.v>9?25:8;if(P.v>9)S.complain=true}}
else if(!P.flat&&R()<.6){P.flat=true;dialog('💥 Crevaison !',"Tu as roulé sur des clous. Un vulcanisateur au bord de la route propose de réparer.",[{t:'Réparer ici (500)',f:()=>{if(P.money<500)return toast("Pas assez d'argent !");P.money-=500;P.flat=false;toast('Pneu réparé')}},{t:'Continuer doucement',c:'n'}])}}}
if(P.cond<25&&P.v>5&&R()<.004){P.v=0;toast('⚙️ Le moteur cale ! Va au Garage')}
// passenger
if(S.ride){const r=S.ride;compCd-=dt;if(compCd<=0&&(P.v>16||Math.abs(turn*P.v)>18)){compCd=2.8;r.comfort-=14;S.complain=true;say(bike,['Doucement chauffeur !','Ralentis un peu !','Tu veux nous tuer ?','Eh Jésus ! Doucement !'][(R()*4)|0],'#fff','#c0392b',5)}
if(r.comfort<=0)dropOff();else{const d=LM[r.dest];if(Math.hypot(d.x-P.x,d.z-P.z)<7&&Math.abs(P.v)<2.5)arrive()}}
// clients
for(const c of clients){const d=Math.hypot(c.x-P.x,c.z-P.z);if(S.lockId===c&&d>10)S.lockId=null;c.g.lookAt(P.x,0,P.z);{const a=c.g.userData.A[1];a.rotation.x=-2.9;a.rotation.z=Math.sin(performance.now()/180)*.35}if(!S.ride&&!dlgOpen&&S.lockId!==c&&d<4.5&&Math.abs(P.v)<2.5){S.lockId=c;haggle(c);return}}
for(const n of['Station','Garage']){const l=LM[n],d=Math.hypot(l.x-P.x,l.z-P.z);if(S.lockId===n&&d>12)S.lockId=null;if(S.lockId!==n&&d<7&&Math.abs(P.v)<2.5&&!dlgOpen){S.lockId=n;n==='Station'?station():garage();return}}
// taxis
insCd-=dt;for(const t of taxis){const [tx,tz]=t.pts[(t.i+1)%4],dx=tx-t.x,dz=tz-t.z,d=Math.hypot(dx,dz);const pd=Math.hypot(P.x-t.x,P.z-t.z);
const ahead=pd<7&&((P.x-t.x)*dx+(P.z-t.z)*dz)>0;if(d<.5)t.i=(t.i+1)%4;else if(!ahead){const sp=Math.min(9,d);t.x+=dx/d*sp*dt;t.z+=dz/d*sp*dt}else if(insCd<=0){insCd=2.5;say(t.g,['Ndem ! Bouge de là !','Regarde devant toi !','Benskineur sans permis !'][(R()*3)|0],'#c0392b','#fff')}
t.g.position.set(t.x,0,t.z);if(d>.5)t.g.rotation.y=Math.atan2(dx,dz);{const ry=t.g.rotation.y,cs=Math.cos(ry),sn=Math.sin(ry),rx=P.x-t.x,rz=P.z-t.z,lx=rx*cs-rz*sn,lz=rx*sn+rz*cs;
if(Math.abs(lx)<1.5&&Math.abs(lz)<2.8){const rel=Math.abs(P.v);if(rel>4.5){crash('💥 Accident avec un taxi !');say(t.g,'Tu conduis comme un mouton !','#c0392b','#fff')}else if(rel>1.5&&insCd<=0){insCd=2;say(t.g,'Eh ! Tu rayes ma voiture !','#c0392b','#fff')}
const px=Math.abs(1.5-Math.abs(lx)),pz=Math.abs(2.8-Math.abs(lz));let nlx=lx,nlz=lz;if(px<pz)nlx=Math.sign(lx||1)*1.5;else nlz=Math.sign(lz||1)*2.8;
P.x=t.x+nlx*cs+nlz*sn;P.z=t.z-nlx*sn+nlz*cs;P.v*=.3}}}
// pedestrians
for(const p of peds){p.stun-=dt;p.cd-=dt;if(p.stun<=0){p.a+=p.dir*p.sp*dt;if(p.a<0||p.a>W)p.dir*=-1}const x=p.vert?p.line:p.a,z=p.vert?p.a:p.line;p.g.position.set(x,0,z);if(p.stun<=0)walk(p.g,dt,p.sp);p.g.rotation.y=p.vert?(p.dir>0?0:Math.PI):(p.dir>0?Math.PI/2:-Math.PI/2);
const d=Math.hypot(x-P.x,z-P.z);if(d<1.1&&d>0){const k2=(1.1-d)/d;P.x+=(P.x-x)*k2;P.z+=(P.z-z)*k2;P.v*=.6}if(d<1.6&&Math.abs(P.v)>3&&p.cd<=0){p.cd=3;p.stun=1.5;P.cond=Math.max(0,P.cond-8);P.v*=.3;pay(-100);say(p.g,['Ndem ! Tu m\'as cogné !','Regarde devant toi !','Benskineur sans permis !'][(R()*3)|0],'#c0392b','#fff');toast('Tu as bousculé un passant (-100 FCFA)')}
else if(d<3.2&&Math.abs(P.v)>12&&p.cd<=0){p.cd=4;say(p.g,['Doucement !','Tu es fou ou quoi ?','Ndem !'][(R()*3)|0],'#c0392b','#fff')}}
// objectives & time
if(oi<OBJ.length&&OBJ[oi][1]()){pay(200);oi++;toast(oi<OBJ.length?`✅ Objectif réussi (+200 FCFA)<br>Suivant : ${OBJ[oi][0]}`:'🏆 Tous les objectifs sont réussis !')}
S.time+=dt*14/900;if(S.time>=20&&!S.day){S.day=1;dialog('🌙 Journée terminée !',`Courses : ${S.deliv} · Gagné : ${S.earned} FCFA · Objectifs : ${oi}/${OBJ.length}`,[{t:'Continuer à rouler'},{t:'Nouvelle journée',c:'n',f:()=>location.reload()}])}}
function frame(now){requestAnimationFrame(frame);const dt=Math.min(.05,(now-last)/1000);last=now;
if(!paused&&!dlgOpen)step(dt);honkCd-=dt;
for(let i=bubbles.length-1;i>=0;i--){const b=bubbles[i];b.life-=dt;b.s.material.opacity=Math.min(1,b.life);if(b.life<=0){b.obj.remove(b.s);bubbles.splice(i,1)}}
if(toastT>0){toastT-=dt;if(toastT<=0)$('toast').style.display='none'}
const tx=P.x-Math.sin(P.h)*11,tz=P.z-Math.cos(P.h)*11;cam.position.lerp(new T.Vector3(tx,6.5,tz),Math.min(1,dt*4));cam.lookAt(P.x+Math.sin(P.h)*4,1.2,P.z+Math.cos(P.h)*4);cam.rotateZ(-P.lean*.12);if(shake>0){shake-=dt;cam.position.x+=(R()-.5)*shake;cam.position.y+=(R()-.5)*shake}
{const t=target();arrow.visible=!!t&&!paused;if(t){arrow.position.set(P.x+Math.sin(P.h)*4,2.9+Math.sin(now/250)*.15,P.z+Math.cos(P.h)*4);arrow.lookAt(t.x,2.9,t.z);if(mmT<=0)$('tgt').innerHTML=`🧭 <b>${t.n}</b><br>${Math.round(Math.hypot(t.x-P.x,t.z-P.z))} m`}}beacon.material.opacity=.25+.15*Math.sin(now/300);const day=cl((S.time-6)/14,0,1);sun.intensity=.85-.4*Math.max(0,day-.7)/.3;
rd.render(sc,cam);mmT-=dt;if(mmT<=0){mmT=.15;drawMap($('mm'),false);const hh=Math.floor(S.time),mm=Math.floor((S.time%1)*60);
$('stats').innerHTML=`<b>${P.money} FCFA</b> · 🕐 ${hh}h${String(mm).padStart(2,'0')}<br>Vitesse ${Math.round(Math.abs(P.v)*3.6)} km/h${P.flat?' · 🛞 crevé':''}<br>⛽ Essence<div class="bar"><i style="width:${P.fuel}%;background:${P.fuel<20?'#e74c3c':'#7ed957'}"></i></div>🔧 Moto<div class="bar"><i style="width:${P.cond}%;background:${P.cond<25?'#e74c3c':'#f1c40f'}"></i></div>`+
(S.ride?`🙋 → <b>${S.ride.dest}</b> · ${S.ride.price} FCFA<br>Confort<div class="bar"><i style="width:${Math.max(0,S.ride.comfort)}%;background:#5dade2"></i></div>`:'🔎 Cherche un client 🙋');
$('objp').innerHTML=`🎯 <b>Objectif ${Math.min(oi+1,OBJ.length)}/${OBJ.length}</b><br>${oi<OBJ.length?OBJ[oi][0]:'Tous réussis !'}`}}
requestAnimationFrame(frame);
})();
