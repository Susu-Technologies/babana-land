// Budget essence, choix du client, poubelles, odeurs et zones à risque.  node street-life.cjs [phone]
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
const phone=process.argv.includes('phone'),tag=phone?'-tel':'';
const b=await chromium.launch({channel:'msedge'});
try{
 const c=await b.newContext({viewport:phone?{width:390,height:844}:{width:1100,height:640},hasTouch:phone,isMobile:phone,serviceWorkers:'block'}),p=await c.newPage();p.setDefaultTimeout(25000);
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
 const shot=n=>p.screenshot({path:path.join(process.env.SHOTS||'.',n+tag+'.jpg')});
 await p.goto('http://127.0.0.1:8137/');await p.click('#go',{timeout:120000});
 const map=await p.evaluate(()=>{const {HEAPS,RISKS,SMELLS,P,DEST,streets}=__bl,n=k=>RISKS.filter(r=>r.kind===k).length;
  return {heaps:HEAPS.length,risks:[n('holes'),n('dark'),n('school')],smells:SMELLS.length,start:RISKS.every(r=>Math.hypot(r.x-P.x,r.z-P.z)>60),holes:RISKS.filter(r=>r.kind==='holes').map(r=>r.holes.length),served:DEST.filter(d=>streets.plan(P.x,P.z,d)).length+'/'+DEST.length}});
 console.log(JSON.stringify(map));
 const access=await p.evaluate(()=>{
  const {P,DEST,streets,streetNetwork}=__bl;
  const missing=network=>DEST.map((d,i)=>network.plan(P.x,P.z,d)?null:i).filter(i=>i!==null);
  return {without:missing(streetNetwork(true)),with:missing(streets)};
 });
 console.log('Inaccessibles sans / avec bacs',access.without.length,access.with.length);
 assert.deepEqual(access.with,access.without,'les mêmes destinations restent accessibles');
 assert(map.heaps>=30);assert.deepEqual(map.risks.slice(0,2),[4,3]);assert(map.risks[2]>=1);assert(map.start);assert(map.holes.every(n=>n>=2));
 // Deux clients : la comparaison annonce un gain et conduit au client choisi.
 await p.waitForSelector('#compareClients:not([hidden])');await shot('rue');
 await p.click('#compareClients');await p.waitForSelector('#dlg .pick');await shot('choix-client');
 const rows=await p.$$eval('#dlg .pick',l=>l.map(e=>e.innerText.replace(/\s+/g,' ')));console.log(rows.join('\n'));
 assert(rows.length>=2&&rows.length<=3&&rows.every(r=>/⛽ \d+ %/.test(r)));assert.equal(rows.filter(r=>/Le plus rentable/.test(r)).length,1);
 const fits=await p.$eval('#dlg',e=>{const r=e.getBoundingClientRect();const close=e.querySelector('.row button:last-child'),end=close.getBoundingClientRect();
  return getComputedStyle(close,'::before').content==='none'&&end.bottom<=r.bottom&&r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&e.scrollWidth<=e.clientWidth+1});assert(fits,'la comparaison tient à l’écran');
 await p.click('#dlg .pick');assert(await p.evaluate(()=>!!__bl.chosenClient));
 await p.waitForFunction(()=>/Client choisi/.test(document.querySelector('#mission').innerText));
 // La négociation montre le même budget, et l'essence brûlée en route lui correspond.
 await p.evaluate(()=>{const c=__bl.chosenClient,g=c.g.position;Object.assign(__bl.P,{x:g.x+1.4,z:g.z,v:0});__bl.openTalk(c);if(!document.getElementById('compareClients').hidden)throw Error('Comparaison encore visible')});
 await p.waitForSelector('#dlg .gas');console.log(await p.innerText('#dlg .info'));await shot('budget');
 await p.evaluate(()=>{const c=__bl.dlg;__bl.accept(c,c.offer)});await p.waitForFunction(()=>!__bl.transfer);
 // Place la moto au centre d'une zone, dans le sens de la rue.
 const put=(find,o={})=>p.evaluate(([find,o])=>{const z=eval(find),r=z.road,P=__bl.P;let h=P.h;if(r){const a=r.pts[Math.max(0,z.k-1)],b=r.pts[z.k];h=Math.atan2(b[0]-a[0],b[1]-a[1])}Object.assign(P,{x:z.x,z:z.z,h,v:0,...o})},[find,o]);
 const clear=()=>p.waitForFunction(()=>!document.querySelector('#toast').classList.contains('on')&&!document.querySelector('#coach.tip:not([hidden])'));
 const comfort=()=>p.evaluate(()=>__bl.riders[0].comfort);
 let before=await comfort();await put('__bl.HEAPS[0]',{v:7,minutes:600});await p.waitForFunction(v=>__bl.riders[0].comfort<v-5,before);
 await p.evaluate(()=>{__bl.P.v=0});await p.waitForFunction(()=>__bl.smell?.bad);await clear();await shot('ordures');
 // À Mfoundassi, la première école est aussi dans le rayon de la pompe.
 // Vérifier que le menu masque l’alerte, puis isoler le changement d’heure.
 await put("__bl.RISKS.find(r=>r.kind==='school')",{minutes:600,fuel:95});
 await p.waitForSelector('.atPump #dlg');
 assert(await p.isHidden('#riskAlert'));
 await p.locator('#dlg').getByText('Fermer',{exact:true}).click();
 const school="__bl.RISKS.find(r=>r.kind==='school'&&__bl.FUEL.every(f=>Math.hypot(f.x-r.x,f.z-r.z)>25))";
 // École : l'alerte arrive avant la zone ; la vitesse coûte un peu de réputation.
 await put(school,{minutes:600,rep:4});await p.waitForSelector('#riskAlert:not([hidden])');assert.match(await p.innerText('#riskAlert'),/école/i);
 assert(await p.evaluate(()=>[...document.querySelectorAll('#coach,#coach button')].every(e=>{const r=e.getBoundingClientRect();return !r.width||r.left>=0&&r.right<=innerWidth})),'la bulle d’aide tient à l’écran');
 assert(await p.evaluate(()=>{const c=document.querySelector('#coach');if(!c||c.hidden)return true;const a=c.getBoundingClientRect(),b=document.querySelector('#riskAlert').getBoundingClientRect();return !a.height||b.bottom<=a.top||b.top>=a.bottom}),'la bulle d’aide ne couvre pas la consigne');
 assert(await p.evaluate(()=>__bl.RISKS.filter(r=>r.kind==='dark').every(r=>__bl.FUEL.every(f=>Math.hypot(f.x-r.x,f.z-r.z)>=90))),'pas de coin sombre devant une station éclairée');await shot('risque-ecole');
 await p.evaluate(()=>{__bl.P.v=11});await p.waitForFunction(()=>__bl.P.rep<4);
 await put(school,{minutes:1200});await p.waitForFunction(()=>!/école/i.test(document.querySelector('#riskAlert:not([hidden])')?.innerText||''));
 // Nids-de-poule : secousse à vive allure seulement.
 await p.evaluate(()=>{const z=__bl.RISKS.find(r=>r.kind==='holes'),h=z.holes[0];Object.assign(__bl.P,{x:h.x,z:h.z,v:9,minutes:600});__bl.riders[0].comfort=90});await p.waitForFunction(()=>__bl.riders[0].comfort<=79);await p.evaluate(()=>{__bl.P.v=0});await clear();await shot('risque-trous');
 // Coin sombre : rien le jour ; la nuit, vol limité et une seule fois.
 const dark="__bl.RISKS.find(r=>r.kind==='dark')";
 // La rue monte de 9 % : à l'arrêt, la moto tient seule.
 await put(dark,{minutes:700,money:1000});await p.waitForTimeout(900);assert.equal(await p.evaluate(()=>__bl.lurkLeft),8);
 await put(dark,{minutes:1300,money:1000,dueDay:5});await p.waitForFunction(()=>__bl.lurkLeft<6);await clear();await shot('risque-nuit');
 await p.waitForFunction(()=>__bl.P.money===700);await p.waitForTimeout(1200);assert.equal(await p.evaluate(()=>__bl.lurkLeft),8);assert.equal(await p.evaluate(()=>__bl.P.money),700);
 // La carte montre les zones.
 await p.click('#map');await p.waitForSelector('#map.large');await shot('risque-carte');
 assert.deepEqual(errors,[]);console.log('OK rue',process.argv.slice(2));
}catch(e){console.log(await b.contexts()[0].pages()[0].evaluate(()=>JSON.stringify({dlg:!!__bl.dlg,ended:__bl.ended,body:document.body.className,v:__bl.P.v,min:__bl.P.minutes,fuel:__bl.P.fuel,alerte:document.querySelector('#riskAlert').outerHTML,boite:document.querySelector('#dlg').innerText.slice(0,200),promo:document.querySelector('#promo,#result')?.innerText})));await b.contexts()[0].pages()[0].screenshot({path:path.join(process.env.SHOTS||'.','echec.jpg')});throw e}finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
