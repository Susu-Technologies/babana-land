const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
// Mairie : zones interdites, enlèvement, cagnotte, dette envers le propriétaire.
(async()=>{
const phone=process.argv.includes('phone'),tag=phone?'-tel':'';
const b=await chromium.launch({channel:'msedge',args:process.argv.includes('flat')?['--disable-webgl']:[]});
try{
 const p=await b.newPage({viewport:phone?{width:390,height:844}:{width:1000,height:620},hasTouch:phone,isMobile:phone});p.setDefaultTimeout(30000);
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
 await p.context().setOffline(true);
 await p.goto(require('url').pathToFileURL(require('path').resolve('Babana-Land.html')).href);
 await p.click('#go');
 await p.waitForTimeout(300);assert(await p.evaluate(()=>[__bl.P.y,__bl.P.fuel,__bl.H(0,-1000)].every(Number.isFinite)),'relief valide');
 // La carte : zones au bon endroit, et rien d'indispensable dedans.
 const map=await p.evaluate(()=>{
  const {ZONES,POIS,FUEL,P,streets,inZone,poundSpot,COPS}=__bl,post=POIS.find(p=>/Poste Centrale/i.test(p.name)),spot=poundSpot();
  return {zones:ZONES.map(z=>[z.name,!!z.post,z.runs.length]),route:!!streets.plan(P.x,P.z,post),served:POIS.filter(p=>p.k==='government'&&streets.plan(P.x,P.z,p)).length,start:!!inZone(P.x,P.z),
   unreachable:ZONES.filter(z=>!streets.plan(P.x,P.z,{x:z.x,z:z.z,stopRadius:20})).map(z=>z.name),
   fuel:FUEL.filter(f=>inZone(f.x,f.z,15)).map(f=>f.name),spot:spot&&spot.slice(0,2),spotIn:!!inZone(spot[0],spot[1])};
 });
 console.log(JSON.stringify(map));
 assert(map.zones.some(z=>z[0]==='Poste Centrale'));assert(map.zones.filter(z=>/Minist/.test(z[0])).length>=5);
 assert(map.zones.every(z=>z[1]),'chaque zone a un agent');assert(map.route);assert(map.served>=10);assert.equal(map.start,false);
 assert.deepEqual(map.fuel,[]);assert.equal(map.spotIn,false);
 // Place la moto sur la chaussée, face à la Poste centrale.
 const enter=(o={})=>p.evaluate(o=>{
  const {P,ZONES}=__bl,z=ZONES.find(z=>z.name==='Poste Centrale'),a=z.road.pts[Math.max(0,z.k-1)],c=z.road.pts[z.k];
  Object.assign(P,{x:z.x,z:z.z,h:Math.atan2(c[0]-a[0],c[1]-a[1]),v:0,minutes:600,fuel:80,...o});
 },o);
 const passenger=price=>p.evaluate(price=>{const c=__bl.clients.find(c=>c.state==='wait');__bl.openTalk(c);__bl.accept(c,price)},price);
 // La nuit, pas d'agent.
 await enter({minutes:1320});await p.waitForTimeout(700);assert.equal(await p.isVisible('#zoneAlert'),false);
 assert.equal(await p.evaluate(()=>__bl.AGENTS.filter(a=>a.g.visible).length),0);
 // Un client est déposé devant la Poste sans perdre la moto.
 await enter();await passenger(300);
 await p.evaluate(()=>{const post=__bl.DEST.find(d=>d.name==='Poste Centrale');__bl.riders[0].dest=post;Object.assign(__bl.P,post.stop,{v:0})});
 await p.waitForFunction(()=>__bl.riders.length===0&&__bl.P.rides===1);
 assert.equal(await p.evaluate(()=>__bl.P.impound),null);
 // Le compteur ne repart qu'après la sortie.
 await p.waitForFunction(()=>__bl.zoneLeft<8);await p.waitForSelector('#zoneAlert:not([hidden])');await p.waitForFunction(()=>!document.querySelector('#toast').classList.contains('on'));await p.evaluate(()=>{__bl.P.v=2});await p.waitForTimeout(150);
 await p.screenshot({path:'zone'+tag+'.jpg'});
 const left=await p.evaluate(()=>{__bl.P.v=2;return __bl.zoneLeft});await p.waitForTimeout(250);
 assert(await p.evaluate(()=>__bl.zoneLeft)<=left);
 await p.evaluate(()=>{Object.assign(__bl.P,{x:37,z:150,v:0})});await p.waitForFunction(()=>__bl.zoneLeft===10);
 // La moto est prise : le passager paie la moitié.
 await enter({money:2000,rep:3,dueDay:1});
 await passenger(400);await p.evaluate(()=>{__bl.riders[0].dest=__bl.POIS.find(p=>/Marché Mvog/.test(p.name))});
 await p.waitForSelector('#impound',{timeout:40000});
 assert.deepEqual(await p.evaluate(()=>[__bl.riders.length,__bl.P.money]),[0,2200]);
 await p.waitForTimeout(400);await p.screenshot({path:'fourriere'+tag+'.jpg'});
 await p.keyboard.press('Escape');assert(await p.isVisible('#impound'));
 // Ni essence ni argent : la partie ne se termine pas. Puis rechargement en pleine cagnotte.
 await p.evaluate(()=>Object.assign(__bl.P,{fuel:0,money:0}));await p.waitForTimeout(300);
 assert.equal(await p.evaluate(()=>__bl.ended),false);
 await p.evaluate(()=>Object.assign(__bl.P,{fuel:60,money:2200}));
 await p.click('text=Lancer la cagnotte');await p.click('text=Attendre 1 h');await p.click('text=Attendre 1 h');
 await p.waitForTimeout(300);await p.screenshot({path:'cagnotte'+tag+'.jpg'});
 await p.reload();await p.click('#go');await p.waitForSelector('#impound');
 assert(await p.evaluate(()=>__bl.P.impound.since>=120&&__bl.P.impound.gifts.length===10));
 // Toute la journée passe, minuit compris.
 for(let i=0;i<24&&await p.locator('text=Attendre 1 h').count();i++)await p.click('text=Attendre 1 h',{timeout:3000}).catch(()=>{});
 assert.match(await p.innerText('#fundSum'),/15 000 FCFA sur 25 000/);
 const days=await p.evaluate(()=>[__bl.P.minutes,__bl.P.dueDay]);assert(days[0]>1440);
 await p.click('text=Reprendre avec');await p.waitForSelector('#impound',{state:'detached'});
 const back=await p.evaluate(()=>{const {P,inZone,clearPath}=__bl;return {money:P.money,owner:P.ownerDebt,impound:P.impound,zone:!!inZone(P.x,P.z),free:clearPath(P.x,P.z,P.x,P.z,.9),due:P.dueDay}});
 assert.deepEqual(back,{money:1000,owner:8800,impound:null,zone:false,free:true,due:2});
 await p.waitForTimeout(700);assert.equal(await p.evaluate(()=>__bl.dlg),null,'aucun versement réclamé');
 await p.screenshot({path:'reprise'+tag+'.jpg'});
 // La moitié de la course suivante rembourse le propriétaire.
 await passenger(400);await p.evaluate(()=>{const r=__bl.riders[0],{P}=__bl;r.comfort=70;Object.assign(P,r.dest.stop,{v:0})});
 await p.waitForFunction(()=>__bl.riders.length===0);
 assert.deepEqual(await p.evaluate(()=>[__bl.P.money,__bl.P.ownerDebt]),[1200,8600]);
 // Assez d'argent : on paie soi-même, sans dette ni cagnotte.
 await enter({money:30000,ownerDebt:0,minutes:2100});await p.waitForSelector('#impound',{timeout:40000});
 await p.click('text=Payer 25 000');await p.waitForSelector('#impound',{state:'detached'});
 assert.deepEqual(await p.evaluate(()=>[__bl.P.money,__bl.P.ownerDebt]),[5000,0]);
 assert.deepEqual(errors,[]);console.log('OK mairie',process.argv.slice(2));
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
