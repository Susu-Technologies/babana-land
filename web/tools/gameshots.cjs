// Captures du jeu pour la revue des personnages : node tools/gameshots.cjs <dossier> (serveur dist sur 8137)
// accueil PC 1280×720, accueil téléphone 390×844, moto pilote + passager, client qui attend, marché et vendeurs.
const {chromium}=require('playwright-core'),path=require('node:path');
const out=process.argv[2]||'.',only=process.argv[3]||'';
const launch=()=>chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
(async()=>{
 const b=await launch();
 try{
  for(const [tag,vp,phone] of [['accueil-pc',{width:1280,height:720},false],['accueil-tel',{width:390,height:844},true]]){
   if(only&&!only.includes('accueil'))continue;
   const p=await b.newPage({viewport:vp,hasTouch:phone,isMobile:phone});p.setDefaultTimeout(90000);
   p.on('pageerror',e=>console.log('ERR',e.message));
   await p.goto('http://127.0.0.1:8137/');await p.waitForSelector('#go:not([disabled])');
   await p.waitForFunction(()=>window.__mascot?.alive);await p.waitForTimeout(1500);
   await p.screenshot({path:path.join(out,tag+'.png')});await p.close();
  }
  const p=await b.newPage({viewport:{width:1280,height:720}});p.setDefaultTimeout(90000);
  p.on('pageerror',e=>console.log('ERR',e.message));
  await p.addInitScript(()=>{localStorage.setItem('bl-tuto','1')});
  await p.goto('http://127.0.0.1:8137/');await p.waitForSelector('#go:not([disabled])');await p.click('#go');
  await p.waitForFunction(()=>window.__bl&&__bl.clients.length);
  await p.evaluate(()=>{try{__bl.tutoEnd&&__bl.tutoEnd()}catch(e){}});
  await p.waitForTimeout(800);
  // Caméra libre : on regarde un point depuis une position donnée (la boucle du jeu continue).
  const look=(from,to)=>p.evaluate(([f,t])=>{window.__camOverride=(cam)=>{cam.position.set(...f);cam.lookAt(...t)}},[from,to]);
  // 1) client qui attend, gros plan
  const c=await p.evaluate(()=>{const c=__bl.clients.find(c=>c.state==='wait'&&c.g.visible)||__bl.clients[0];c.g.visible=true;const g=c.g.position,P=__bl.P;P.x=g.x+9;P.z=g.z+9;P.v=0;return [g.x,g.y,g.z,c.g.rotation.y]});
  await p.waitForTimeout(600);
  {const [x,y,z,r]=c,fx=Math.sin(r),fz=Math.cos(r);await look([x+fx*3.2+fz*.6,y+1.35,z+fz*3.2-fx*.6],[x,y+1.05,z])}
  await p.waitForTimeout(900);await p.screenshot({path:path.join(out,'client-attend.png')});
  // 2) pilote + passager : on accepte la course du client
  await p.evaluate(()=>{window.__camOverride=null;const c=__bl.clients.find(c=>c.state==='wait'&&c.g.visible)||__bl.clients[0];__bl.accept(c,500)});
  await p.waitForTimeout(800);
  await p.evaluate(()=>{const P=__bl.P;P.v=0});
  // place dégagée sur une route : la caméra doit voir la moto de profil sans façade entre les deux
  const bk=await p.evaluate(()=>{const P=__bl.P,ok=(x,z)=>__bl.roadInfo(x,z,8).d<-1&&[[6,0],[-6,0],[0,6],[0,-6],[4,4],[-4,-4],[4,-4],[-4,4]].every(([a,b])=>__bl.clearPath(x,z,x+a,z+b,.3));
   for(let r=20;r<400;r+=7)for(let a=0;a<6.28;a+=.35){const x=P.x+Math.cos(a)*r,z=P.z+Math.sin(a)*r;if(ok(x,z)){P.x=x;P.z=z;P.v=0;return 1}}return 0});
  console.log('route dégagée',bk);
  await p.waitForTimeout(1500);
  {const [x,y,z,r]=await p.evaluate(()=>{const b=__bl.bike;return [b.position.x,b.position.y,b.position.z,b.rotation.y]}),sx=Math.cos(r),sz=-Math.sin(r),fx=Math.sin(r),fz=Math.cos(r);
   await look([x+sx*4.2+fx*1.6,y+1.5,z+sz*4.2+fz*1.6],[x,y+1.0,z]);await p.waitForTimeout(900);await p.screenshot({path:path.join(out,'moto-profil.png')});
   await look([x+fx*3.4-sx*1.4,y+1.6,z+fz*3.4-sz*1.4],[x,y+1.1,z]);await p.waitForTimeout(700);await p.screenshot({path:path.join(out,'moto-face.png')})}
  // 3) marché : vendeurs à leur étal
  const m=await p.evaluate(()=>{const P=__bl.P,v=__bl.vendors;const m=v.reduce((a,g)=>{a[0]+=g.position.x;a[1]+=g.position.z;return a},[0,0]).map(s=>s/v.length);P.x=m[0]+14;P.z=m[1]+16;P.v=0;return m});
  await p.waitForTimeout(1500);
  const vs=await p.evaluate(()=>__bl.vendors.filter(g=>g.visible).map(g=>[g.position.x,g.position.y,g.position.z,g.rotation.y]));
  console.log('vendeurs visibles',vs.length);
  // points de vue dégagés (aucune façade entre la caméra et le vendeur)
  const views=await p.evaluate(()=>{const out={};for(const g of __bl.vendors.filter(g=>g.visible)){const {x,y,z}=g.position,r=g.rotation.y,fx=Math.sin(r),fz=Math.cos(r);
    if(!out.wide)for(let a=0;a<6.28;a+=.3){const cx=x+Math.cos(a)*10,cz=z+Math.sin(a)*10;if(__bl.clearPath(x,z,cx,cz,.3)){out.wide=[[cx,y+4.5,cz],[x,y+.9,z]];break}}
    if(!out.close)for(const sd of [1,-1]){const cx=x+fz*sd*2.3+fx*.45,cz=z-fx*sd*2.3+fz*.45;if(__bl.clearPath(x,z,cx,cz,.25)){out.close=[[cx,y+1.45,cz],[x,y+1.3,z]];break}}
    if(out.wide&&out.close)break}return out});
  if(views.wide){await look(...views.wide);await p.waitForTimeout(900);await p.screenshot({path:path.join(out,'marche-vendeurs.png')})}
  if(views.close){await look(...views.close);await p.waitForTimeout(700);await p.screenshot({path:path.join(out,'marche-vendeur-gros-plan.png')})}
  await p.close();
 }finally{await b.close()}
})();
