const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
// Barrages : annoncés, évitables, jamais de fin de partie.
(async()=>{
const b=await chromium.launch({channel:'msedge',args:process.argv.includes('flat')?['--disable-webgl']:[]});
try{
 const p=await b.newPage({viewport:{width:1000,height:620}});p.setDefaultTimeout(20000);
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
 await p.context().setOffline(true);
 await p.goto(require('url').pathToFileURL(require('path').resolve('Babana-Land.html')).href);
 await p.click('#go');
 console.log('barrages',await p.evaluate(()=>__bl.COPS.map(c=>[c.name,Math.round(c.x),Math.round(c.z),c.on])));
 assert(await p.evaluate(()=>__bl.COPS.length>=2));
 // Place la moto à distance voulue, sur la chaussée, tournée vers l'agent.
 const approach=(back,o={})=>p.evaluate(([back,o])=>{
  const {P,COPS,clearPath}=__bl,c=COPS.find(c=>c.on)||COPS[0];
  Object.assign(c,{on:true,armed:true,next:0});c.set.visible=true;
  let best=null;for(const [,,f] of MVOG.roads)for(let i=0;i<f.length-3;i+=2)for(let t=0;t<=1;t+=.1){
   const x=f[i]+(f[i+2]-f[i])*t,z=f[i+1]+(f[i+3]-f[i+1])*t,d=Math.abs(Math.hypot(x-c.x,z-c.z)-back);
   if(clearPath(x,z,x,z,.9)&&(!best||d<best.d))best={x,z,d}}
  Object.assign(P,{x:best.x,z:best.z,h:Math.atan2(c.x-best.x,c.z-best.z),v:1,...o});
 },[back,o]);
 const riders=n=>p.evaluate(n=>{__bl.riders.length=0;for(let i=0;i<n;i++){const c=__bl.clients[i];__bl.placeClient(c);__bl.accept(c,300)}},n);
 await riders(3);
 await approach(45,{v:0});await p.waitForSelector('#mission .police');
 await p.waitForSelector('#dropThird:not([hidden])');await p.screenshot({path:'barrage.jpg'});
 await p.click('#dropThird');assert.equal(await p.evaluate(()=>__bl.riders.length),2);
 const ok=await p.evaluate(()=>__bl.career.stats.controls);
 await approach(5);await p.waitForFunction(n=>__bl.career.stats.controls===n+1,ok);
 assert.equal(await p.evaluate(()=>__bl.dlg),null);
 // Surcharge, négociation.
 await riders(3);await p.evaluate(()=>Object.assign(__bl.P,{money:900,rep:3}));
 await approach(5);await p.waitForSelector('#dlg button');await p.screenshot({path:'barrage-amende.jpg'});
 await p.keyboard.press('Escape');assert(await p.isVisible('#dlg'));
 await p.locator('#dlg button').filter({hasText:'Négocier'}).click();
 await p.locator('#dlg button').filter({hasText:'Payer 250'}).click();
 assert.equal(await p.evaluate(()=>__bl.P.money),650);
 // Sans argent : on attend, la partie continue.
 await riders(3);await p.evaluate(()=>Object.assign(__bl.P,{money:0,rep:3,fuel:60}));
 const before=await p.evaluate(()=>__bl.P.minutes);
 await approach(5);await p.waitForSelector('#dlg button');
 assert.equal(await p.locator('#dlg button').filter({hasText:'Payer'}).count(),0);
 await p.locator('#dlg button').filter({hasText:'Refuser'}).click();
 assert(await p.evaluate(m=>!__bl.ended&&__bl.P.rep===2.5&&__bl.P.minutes>=m+20,before));
 await p.waitForTimeout(400);assert.equal(await p.evaluate(()=>__bl.ended),false);
 assert.deepEqual(errors,[]);console.log('OK barrages',process.argv.slice(2).join(' '));
}finally{await b.close()}
})();
