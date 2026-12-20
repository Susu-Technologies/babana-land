// Arrêts au bord de la route, barrages d'ordures et moto classique.  node arrets.cjs [phone]
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
const phone=process.argv.includes('phone'),tag=phone?'-tel':'',b=await chromium.launch({channel:'msedge'});
try{
 const c=await b.newContext({viewport:phone?{width:390,height:844}:{width:1100,height:640},hasTouch:phone,isMobile:phone,serviceWorkers:'block'}),p=await c.newPage();p.setDefaultTimeout(40000);
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
 const shot=n=>p.screenshot({path:path.join(process.env.SHOTS||'.',n+tag+'.png')});
 await p.goto('http://127.0.0.1:8137/');await p.click('#go',{timeout:120000});await p.waitForFunction(()=>window.__bl?.P?.started);
 // 1. Chaque arrêt est au bord : sur la chaussée, à moins de 2,2 m du bord, jamais sur l'axe.
 const stops=await p.evaluate(()=>{const {DEST,roadInfo,streets,P,BLOCKS,HEAPS}=__bl,bad=[];let served=0;
  for(const d of DEST){const s=d.stop;if(!streets.plan(P.x,P.z,d))continue;served++;
   if(!s){bad.push([d.name,'sans arrêt']);continue}
   const r=roadInfo(s.x,s.z,30);
   if(r.d>.6||r.d<-2.2)bad.push([d.name,'bord '+r.d.toFixed(1)]);
   if(BLOCKS.some(o=>Math.hypot(o.x-s.x,o.z-s.z)<o.r)||HEAPS.some(o=>Math.hypot(o.x-s.x,o.z-s.z)<o.r))bad.push([d.name,'dans les ordures']);
   const end=streets.plan(P.x,P.z,d).short.path;const e=end[end.length-1];
   if(Math.hypot(e.x-s.x,e.z-s.z)>8)bad.push([d.name,'trajet fini à '+Math.hypot(e.x-s.x,e.z-s.z).toFixed(0)+' m']);
  }return {served,total:DEST.length,bad}});
 console.log('arrêts',JSON.stringify(stops));assert(stops.served>=95);assert.deepEqual(stops.bad,[]);
 // 2. La course ne se termine qu'à l'arrêt, et le client descend côté trottoir.
 await p.evaluate(()=>{const c=__bl.clients.find(c=>c.g?.visible);__bl.openTalk(c);__bl.accept(c,c.offer)});await p.waitForFunction(()=>!__bl.transfer);
 const at=back=>p.evaluate(back=>{const r=__bl.riders[0],s=r.dest.stop;window.lastRider=r;Object.assign(__bl.P,{x:s.x-Math.sin(s.h)*back,z:s.z-Math.cos(s.h)*back,h:s.h,v:0,minutes:720})},back);
 await at(18);await p.waitForTimeout(1200);
 assert.equal(await p.evaluate(()=>__bl.riders.length),1,'pas de dépose 18 m avant');await shot('arret-approche');
 await at(1);await p.waitForFunction(()=>__bl.riders.length===0);
 await p.waitForFunction(()=>!__bl.transfer);
 const sides=await p.evaluate(()=>{const {roadInfo}=__bl,g=lastRider.c.g.position;return {client:+roadInfo(g.x,g.z,30).d.toFixed(2),moto:+roadInfo(__bl.P.x,__bl.P.z,30).d.toFixed(2)}});
 console.log('descente',sides);assert(sides.client>=sides.moto,'le client est plus près du trottoir que la moto');await shot('arret-depose');
 // 3. Les barrages couvrent la chaussée et coûtent 4 % une seule fois par traversée.
 const blocks=await p.evaluate(()=>{const {BLOCKS,FUEL,RISKS,P,HEAPS}=__bl;const gap=(o,l)=>Math.min(...l.map(q=>Math.hypot(q.x-o.x,q.z-o.z)));return {n:BLOCKS.length,pompe:Math.min(...BLOCKS.map(o=>gap(o,FUEL))),risque:Math.min(...BLOCKS.map(o=>gap(o,RISKS))),tas:HEAPS.length}});
 console.log('barrages',blocks);assert(blocks.n>=10&&blocks.n<=12);assert(blocks.pompe>=30&&blocks.risque>=40);assert.equal(blocks.tas,43);
 const cross=(i,offset,o)=>p.evaluate(([i,offset,o])=>{const z=__bl.BLOCKS[i],w=z.road.w/2*offset;Object.assign(__bl.P,{x:z.x-Math.sin(z.h)*14+Math.cos(z.h)*w,z:z.z-Math.cos(z.h)*14-Math.sin(z.h)*w,h:z.h,v:8,fuel:60,minutes:720,coasting:false,...o})},[i,offset,o||{}]);
 const past=i=>p.waitForFunction(i=>{const z=__bl.BLOCKS[i],P=__bl.P;return (P.x-z.x)*Math.sin(z.h)+(P.z-z.z)*Math.cos(z.h)>z.r+2},i);
 const closeDlg=async()=>{const f=p.locator('#dlg').getByText('Fermer',{exact:true});if(await f.isVisible().catch(()=>false))await f.click()};
 for(const offset of [0,.8,-.8]){
  await closeDlg();await cross(0,offset);await p.keyboard.down('ArrowUp');
  if(!offset){await p.waitForFunction(()=>/4\s*%/.test(document.body.innerText));await shot('barrage-ordures')}
  await past(0);await p.keyboard.up('ArrowUp');const left=await p.evaluate(()=>__bl.P.fuel);
  console.log('traversée',offset,'reste',left.toFixed(2));assert(left<=56&&left>54.8,'4 % perdus une fois : '+left);
 }
 // 4. La moto : captures à l'arrêt, puis lancée en virage.
 await closeDlg();await p.evaluate(()=>{const z=__bl.RISKS.find(r=>r.kind==='school'&&__bl.FUEL.every(f=>Math.hypot(f.x-r.x,f.z-r.z)>60)),P=__bl.P,r=z.road.pts,a=r[Math.max(0,z.k-1)],q=r[z.k];Object.assign(P,{x:z.x,z:z.z,h:Math.atan2(q[0]-a[0],q[1]-a[1]),v:0,fuel:60,minutes:1100})});await p.waitForTimeout(900);await shot('moto-arret');
 // Tour de la moto : les volumes se jugent de profil, pas seulement de dos.
 const tris=await p.evaluate(()=>{let n=0;__bl.bodyG.traverse(o=>{if(o.isMesh&&o.visible){const g=o.geometry;n+=(g.index?g.index.count:g.attributes.position.count)/3}});return Math.round(n)});console.log('triangles moto + pilote',tris);
 await p.evaluate(()=>{__bl.P.v=15});await p.keyboard.down('ArrowUp');await p.keyboard.down('ArrowLeft');
 const lean=await p.waitForFunction(()=>Math.abs(__bl.bodyG.rotation.z)>.15&&__bl.bodyG.rotation.z,null,{polling:'raf',timeout:8000}).then(h=>h.jsonValue(),()=>null);
 await shot('moto-virage');await p.keyboard.up('ArrowLeft');await p.keyboard.up('ArrowUp');console.log('inclinaison',lean&&Math.round(lean*57.3)+'°');assert(lean,'la moto s’incline en virage');
 // 5. Marche arrière : garder le frein recule, le relâcher arrête et tient la moto.
 await p.evaluate(()=>{const z=__bl.RISKS.find(r=>r.kind==='school'&&__bl.FUEL.every(f=>Math.hypot(f.x-r.x,f.z-r.z)>60)),P=__bl.P,r=z.road.pts,a=r[Math.max(0,z.k-1)],q=r[z.k];Object.assign(P,{x:z.x,z:z.z,h:Math.atan2(q[0]-a[0],q[1]-a[1]),v:5,steer:0});window.from={h:P.h}});
 if(phone){const f=await p.locator('#frein').boundingBox();await p.mouse.move(f.x+f.width/2,f.y+f.height/2);await p.mouse.down()}else await p.keyboard.down('ArrowDown');
 await p.waitForFunction(()=>__bl.P.v===0||__bl.P.v<0);await p.evaluate(()=>Object.assign(from,{x:__bl.P.x,z:__bl.P.z}));
 const back=()=>p.evaluate(()=>-((__bl.P.x-from.x)*Math.sin(from.h)+(__bl.P.z-from.z)*Math.cos(from.h)));
 await p.waitForFunction(()=>-((__bl.P.x-from.x)*Math.sin(from.h)+(__bl.P.z-from.z)*Math.cos(from.h))>2);
 if(phone)await p.mouse.up();else await p.keyboard.up('ArrowDown');
 await p.waitForFunction(()=>__bl.P.v===0);const rest=await back();await p.waitForTimeout(700);assert(Math.abs(await back()-rest)<.01,'la moto tient une fois le frein relâché');console.log('recul',rest.toFixed(1)+' m');
 // Déjà arrêtée : le nouvel appui recule sans délai (une seconde de jeu = une minute).
 await p.evaluate(()=>{window.began=null;const f=()=>{const P=__bl.P,K=P.v<0;if(K&&began===null)began=P.minutes;if(began===null)requestAnimationFrame(f)};f();window.pressedAt=null;const mark=()=>{pressedAt??=__bl.P.minutes};addEventListener('keydown',mark,{once:true});addEventListener('pointerdown',mark,{once:true,capture:true})});
 if(phone)await p.mouse.down();else await p.keyboard.down('ArrowDown');
 await p.waitForFunction(()=>began!==null);const wait=await p.evaluate(()=>began-pressedAt);
 if(phone)await p.mouse.up();else await p.keyboard.up('ArrowDown');
 console.log('recul depuis l’arrêt après',wait.toFixed(2)+' s');assert(wait<.3,'recul immédiat depuis l’arrêt');
 assert.deepEqual(errors,[]);console.log('OK arrêts, barrages, moto',process.argv.slice(2));
}catch(e){await b.contexts()[0]?.pages()[0]?.screenshot({path:path.join(process.env.SHOTS||'.','echec'+tag+'.png')}).catch(()=>{});throw e}finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
