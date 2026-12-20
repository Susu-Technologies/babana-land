// Accueil + première course guidée : node tuto.cjs [phone] [flat]. Captures dans $SHOTS (par défaut le dossier courant).
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
const phone=process.argv.includes('phone'),flat=process.argv.includes('flat'),tag=(phone?'phone':'pc')+(flat?'-2d':'');
const shot=n=>path.join(process.env.SHOTS||'.',tag+'-'+n+'.png');
(async()=>{
const b=await chromium.launch({channel:'msedge',args:flat?['--disable-webgl']:[]});
try{
 const p=await b.newPage({viewport:phone?{width:390,height:844}:{width:1280,height:720},hasTouch:phone,isMobile:phone});p.setDefaultTimeout(60000);
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
 await p.addInitScript(()=>localStorage.setItem('bl-tuto','1'));
 await p.goto(require('node:url').pathToFileURL(path.resolve('Babana-Land.html')).href);
 await p.waitForSelector('#go:not([disabled])');
 assert.equal(await p.innerText('#go'),'Jouer');
 await p.screenshot({path:shot('1-accueil')});
 await p.click('#go');
 await p.waitForFunction(()=>__bl.tuto==='gas');
 await p.waitForTimeout(500);await p.screenshot({path:shot('2-gaz')});
 const step=s=>p.waitForFunction(s=>__bl.tuto===s,s);
 // Un seul geste doit suffire jusqu'au premier client, sans modifier la position.
 const box=await p.locator('#coach').boundingBox();
 assert(box.height<60&&box.y+box.height<(phone?184:85),'consigne compacte et en haut');
 assert(await p.locator('#mission').isHidden());
 assert(await p.evaluate(()=>{
   const {clients,P,guidance}=__bl,c=clients[0].g.position;
   return (c.x-P.x)*Math.sin(P.h)+(c.z-P.z)*Math.cos(P.h)>16&&guidance.plan.short.length>10;
 }));
 await p.click('#map');await p.waitForSelector('#map.large');
 assert(await p.locator('#coach').isHidden());
 await p.click('[aria-label="Rapprocher"]');await p.click('[aria-label="Éloigner"]');
 await p.click('#closeMap');
 const touch=phone&&await p.context().newCDPSession(p);
 const hold=async()=>{
  if(!phone)return p.keyboard.down('z');
  const r=await p.locator('#gaz').boundingBox();
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});
 };
 const release=()=>phone?touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}):p.keyboard.up('z');
 await hold();await step('find');
 await p.screenshot({path:shot('3-client')});
 await step('stop');await step('deal');await release();
 assert(await p.evaluate(()=>__bl.P.v<8));
 await p.waitForTimeout(300);await p.screenshot({path:shot('5-prix')});
 assert.equal(await p.locator('#dlg button:visible').count(),2);
 await p.click('#dlg .care');
 assert.match(await p.innerText('#dlg'),/30 km/);
 await p.click('#dlg button:visible');
 if(!flat)await p.waitForFunction(()=>!!__bl.transfer);
 await step('ride');
 await p.waitForTimeout(400);await p.screenshot({path:shot('6-suivre')});
 const dest=await p.evaluate(()=>{const d=__bl.riders[0].dest;return Math.hypot(d.x-__bl.P.x,d.z-__bl.P.z)});
 assert(dest<450,'première course courte : '+dest);
 await p.waitForFunction(()=>!__bl.transfer);
 await hold();
 await p.waitForFunction(()=>__bl.tuto==='drop',null,{timeout:240000});
 await step('paid');await release();
 assert.equal(await p.evaluate(()=>__bl.P.rides),1);
 assert(await p.locator('#fuelAction').isVisible());
 await p.waitForTimeout(700);await p.screenshot({path:shot('7-paye')});
 if(await p.locator('#coachOk').isVisible())await p.click('#coachOk');
 await p.waitForFunction(()=>__bl.tuto===null&&__bl.career.tutorial===true);
 await p.waitForTimeout(4500);
 await p.evaluate(()=>{__bl.saveTown()});
 await p.reload();await p.waitForSelector('#go:not([disabled])');
 assert.equal(await p.innerText('#go'),'Continuer');
 await p.click('#go');await p.waitForTimeout(500);
 assert.equal(await p.evaluate(()=>__bl.tuto),null);
 assert(await p.locator('#coach').isHidden());
 assert.deepEqual(errors,[]);
 console.log('OK tuto',tag);
}finally{await b.close()}
})();
