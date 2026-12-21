const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'msedge',args:process.argv.includes('3d')?[]:['--disable-webgl']});
 try{
 const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true});
 p.setDefaultTimeout(30000);
 const errs=[];p.on('pageerror',err=>{errs.push(err.message);console.log(err.stack)});
 await p.context().setOffline(true);
 await p.goto(require('url').pathToFileURL(require('path').resolve('Babana-Land.html')).href);
 const choose=async s=>p.locator('#dlg button').filter({hasText:s}).first().tap();
 await p.tap('#go');await p.waitForFunction(()=>__bl.guidance);
 const before=await p.evaluate(()=>{
 const {clients,openTalk,accept,P}=__bl;
 const c=clients.find(c=>c.g?.visible);openTalk(c);accept(c,300);
 Object.assign(P,{fuel:0,money:1000,minutes:720,v:0});if(__bl.grade()>=.03)P.h+=Math.PI;return {x:P.x,z:P.z};
 });
 await p.waitForSelector('.fuelMenu #dlg');console.log(await p.innerText('#dlg'));
 await p.screenshot({path:'choix.jpg'});
 await choose('Prendre un benskin');console.log(await p.innerText('#dlg'));
 await choose('Négocier');console.log(await p.innerText('#dlg'));
 await choose('Choisir l’essence');console.log(await p.innerText('#dlg'));
 await choose('+10 %');await p.waitForSelector('#tripMap');
 await p.screenshot({path:'trajet.jpg'});
 const ticket=await p.evaluate(()=>__bl.P.errand);
 await p.reload();await p.tap('#go');await p.waitForFunction(()=>__bl.P.fuel===10&&!__bl.P.errand);
 const result=await p.evaluate(()=>({P:__bl.P,comfort:__bl.riders[0]?.comfort}));
 console.log(result);
 assert.equal(result.P.money,1000-ticket.total);assert(result.comfort<100&&Math.hypot(before.x-result.P.x,before.z-result.P.z)<1);
 await p.keyboard.press('f');await p.keyboard.press('1');await choose('+10 %');
 assert.equal(await p.evaluate(()=>__bl.P.fuel),20);
 await p.evaluate(()=>Object.assign(__bl.P,{money:10,fuel:0}));
 await choose('Entraide');await choose('Avance du client');await choose('Accepter');
 assert(await p.evaluate(()=>__bl.riders[0].advance===150&&__bl.P.fuel===10));
 await p.evaluate(()=>Object.assign(__bl.P,{fuel:0}));
 await choose('Entraide');await choose('Crédit du collègue');await choose('Accepter');
 assert(await p.evaluate(()=>__bl.P.debt===150&&__bl.P.fuel===10));
 await p.evaluate(()=>{const {P,riders}=__bl;const r=riders[0];Object.assign(P,r.dest.stop,{v:0})});
 await p.waitForFunction(()=>__bl.P.rides===1);
 assert.equal(await p.evaluate(()=>__bl.P.debt),0);assert(await p.evaluate(()=>__bl.P.money<=110));
 assert.deepEqual(errs,[]);console.log('OK');
 }finally{await b.close()}
})();
