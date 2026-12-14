const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
(async()=>{
const b=await chromium.launch({channel:'msedge',args:process.argv.includes('flat')?['--disable-webgl']:[]});
try{
 const p=await b.newPage({viewport:{width:960,height:600}});
 const errors=[];p.on('pageerror',err=>{errors.push(err.message);console.log(err.stack)});
 await p.context().setOffline(true);
 await p.goto(require('url').pathToFileURL(require('path').resolve('Banana-Land.html')).href);
 await p.click('#go');await p.waitForFunction(()=>__bl.P.minutes>=361);
 await p.click('#pause');
 const minute=await p.evaluate(()=>__bl.P.minutes);
 await p.waitForTimeout(350);assert.equal(await p.evaluate(()=>__bl.P.minutes),minute);
 await p.click('#pause');
 await p.evaluate(()=>Object.assign(__bl.P,{fuel:.0001,v:4,minutes:720}));
 await p.locator('#dlg button').filter({hasText:'Pousser'}).click();
 await p.waitForFunction(()=>__bl.walking&&__bl.guidance?.plan);
 await p.keyboard.down('ArrowUp');
 await p.waitForFunction(()=>__bl.P.v>.75);
 console.log(await p.innerText('#mission'));
 assert(await p.evaluate(()=>__bl.P.v<=1.35&&__bl.walker.visible&&!__bl.rider.visible&&__bl.engineState().g.gain.value===0));
 if(!process.argv.includes('flat'))await p.screenshot({path:'push.jpg'});
 await p.keyboard.up('ArrowUp');
 await p.waitForFunction(()=>__bl.P.v===0);
 await p.evaluate(()=>__bl.P.minutes=1380);
 await p.waitForFunction(()=>__bl.sky.material.uniforms.day.value===0);
 if(!process.argv.includes('flat'))await p.screenshot({path:'night.jpg'});
 await p.evaluate(()=>{const {x,z}=__bl.guidance.plan.short.path.at(-1);Object.assign(__bl.P,{x,z,money:150,v:0,minutes:1439.9})});
 await p.locator('#dlg button').filter({hasText:'Acheter à la pompe'}).click();
 await p.locator('#dlg button').filter({hasText:'+10 %'}).click();
 await p.waitForFunction(()=>__bl.P.money<1&&!__bl.walking);
 console.log(await p.innerText('#clock'),await p.innerText('#fuelPct'));
 assert(await p.evaluate(()=>__bl.P.money>=0&&Math.abs(__bl.P.fuel-10)<.1&&__bl.rider.visible));
 // Minuit : le bilan du jour s'affiche avant de pouvoir repartir.
 await p.locator('#dlg button').filter({hasText:'Continuer'}).click();
 await p.evaluate(()=>Object.assign(__bl.P,{money:10,fuel:0}));
 for(const label of ['Entraide','Crédit du collègue','Accepter'])await p.locator('#dlg button').filter({hasText:label}).click();
 await p.waitForFunction(()=>__bl.P.fuel===10&&__bl.P.minutes>1440);
 await p.click('#pause');await p.reload();await p.click('#go');
 await p.waitForFunction(()=>__bl.P.minutes>1440&&__bl.P.fuel===10);
 console.log('OK',await p.innerText('#clock'));
 assert.deepEqual(errors,[]);
}finally{await b.close()}
})();
