// « Deux places, 500 ! » dans le vrai jeu, argent et essence lisibles.  node deux-places.cjs [phone]
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
const phone=process.argv.includes('phone'),tag=phone?'-tel':'',b=await chromium.launch({channel:'msedge'});
try{
 const p=await b.newPage({viewport:phone?{width:390,height:844}:{width:1100,height:640},hasTouch:phone,isMobile:phone});p.setDefaultTimeout(40000);
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
 const shot=n=>p.screenshot({path:path.join(process.env.SHOTS||'.',n+tag+'.png')});
 const gauges=async where=>{for(const id of ['#money','#fuelPct'])assert(await p.isVisible(id),id+' visible : '+where);assert.match(await p.innerText('#fuelPct'),/^\d+\s*%$/)};
 await p.goto(require('node:url').pathToFileURL(path.resolve('Babana-Land.html')).href);
 await p.click('#go',{timeout:120000});await p.waitForFunction(()=>__bl.P.started&&__bl.guidance);await gauges('en roulant');
 await p.evaluate(()=>{const {P,clients,placeClient}=__bl;P.rides=1;const c=clients[0];for(let i=0;i<200&&!(placeClient(c)&&c.seats===2);i++);window.duo=c;
  const g=c.g.position;Object.assign(P,{x:g.x+Math.sin(c.g.rotation.y)*5,z:g.z+Math.cos(c.g.rotation.y)*5,h:c.g.rotation.y+Math.PI,v:0});
  // Un client seul, plus proche, ne doit pas prendre la place du groupe.
  for(const o of clients)o.cool=99});
 assert.equal(await p.evaluate(()=>duo.seats),2);
 await p.waitForFunction(()=>/2 places · 500 F/.test(document.querySelector('#bubbles').textContent));await p.waitForTimeout(500);await shot('deux-trottoir');
 await p.evaluate(()=>{duo.cool=0});await p.waitForSelector('#dlg .row button');
 assert.match(await p.innerText('#dlg'),/deux places, 500 francs/);await gauges('pendant la discussion');await shot('deux-discussion');
 await p.locator('#dlg button').first().click();await p.waitForFunction(()=>__bl.riders.length===1&&!__bl.transfer);
 assert(await p.evaluate(()=>{const r=__bl.riders[0];return r.seats===2&&r.seat.visible&&r.mateSeat.visible}));await p.waitForTimeout(500);await shot('deux-selle');
 // Reprendre la partie garde les deux passagers.
 await p.evaluate(()=>__bl.saveTown());await p.reload();await p.click('#go',{timeout:120000});
 assert(await p.evaluate(()=>{const r=__bl.riders[0];return __bl.riders.length===1&&r.seats===2&&r.mateSeat.visible}),'reprise à deux');
 const money=await p.evaluate(()=>{const {P,riders}=__bl,r=riders[0];r.comfort=60;r.ty.hurry=0;Object.assign(P,r.dest.stop,{v:0});return P.money});
 await p.waitForFunction(()=>__bl.riders.length===0);assert.equal(await p.evaluate(()=>__bl.P.money)-money,500);
 await p.waitForFunction(()=>!__bl.transfer);await p.waitForTimeout(400);await shot('deux-depose');
 // Menu essence : argent et réservoir restent affichés.
 await p.waitForTimeout(3600);await p.evaluate(()=>{__bl.P.fuel=30;__bl.fuelOptions()});await p.waitForSelector('.fuelMenu #dlg button');await gauges('au menu essence');await shot('deux-essence');
 assert.deepEqual(errors,[]);console.log('OK deux places',process.argv.slice(2).join(' '));
}finally{await b.close()}
})().catch(e=>{console.log(e);process.exit(1)});
