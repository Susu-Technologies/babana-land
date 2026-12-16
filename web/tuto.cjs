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
 await p.goto(require('node:url').pathToFileURL(path.resolve('Banana-Land.html')).href);
 await p.waitForSelector('#go:not([disabled])');
 assert.equal(await p.innerText('#go'),'Jouer');
 await p.screenshot({path:shot('1-accueil')});
 await p.click('#go');
 await p.waitForFunction(()=>__bl.tuto==='gas');
 await p.waitForTimeout(500);await p.screenshot({path:shot('2-gaz')});
 const step=s=>p.waitForFunction(s=>__bl.tuto===s,s);
 // avancer
 if(phone){const box=await p.locator('#gaz').boundingBox(),s=await p.context().newCDPSession(p);
  await s.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+40,y:box.y+40}]});await step('turn');
  await s.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
 else{await p.keyboard.down('z');await p.waitForFunction(()=>__bl.P.v>1);
  console.log('clavier : vitesse',await p.evaluate(()=>__bl.P.v.toFixed(1)+' m/s'));
  // Le rendu logiciel est lent : on complète la distance si besoin pour ne tester que l'enchaînement.
  await p.waitForTimeout(3000);await p.evaluate(()=>{if(__bl.tuto==='gas'){const P=__bl.P;P.x+=Math.sin(P.h)*13;P.z+=Math.cos(P.h)*13}});
  await step('turn');await p.keyboard.up('z')}
 await p.waitForTimeout(300);await p.screenshot({path:shot('3-tourner')});
 // tourner (clavier dans les deux cas : le test vise la progression, pas le joystick)
 await p.evaluate(()=>{__bl.P.h+=1.3;__bl.P.v=3});
 await step('find');
 await p.waitForTimeout(600);await p.screenshot({path:shot('4-client')});
 // se rapprocher du client et s'arrêter
 await p.evaluate(()=>{const c=__bl.clients.find(c=>c.state==='wait'&&c.g.visible&&Math.hypot(c.g.position.x-__bl.P.x,c.g.position.z-__bl.P.z)<120)||__bl.clients[0];const g=c.g.position;__bl.P.x=g.x+2;__bl.P.z=g.z+2;__bl.P.v=0});
 await p.waitForFunction(()=>['stop','deal'].includes(__bl.tuto));
 await step('deal');
 await p.waitForTimeout(300);await p.screenshot({path:shot('5-prix')});
 assert.equal(await p.locator('#dlg button:visible').count(),1);
 await p.click('#dlg button:visible');
 await step('ride');
 await p.waitForTimeout(400);await p.screenshot({path:shot('6-suivre')});
 const dest=await p.evaluate(()=>{const d=__bl.riders[0].dest;return Math.hypot(d.x-__bl.P.x,d.z-__bl.P.z)});
 assert(dest<450,'première course courte : '+dest);
 await p.evaluate(()=>{const d=__bl.riders[0].dest;__bl.P.x=d.x+30;__bl.P.z=d.z;__bl.P.v=0});
 await step('drop');
 await p.evaluate(()=>{const d=__bl.riders[0].dest;__bl.P.x=d.x+8;__bl.P.z=d.z;__bl.P.v=0});
 await step('paid');
 await p.waitForTimeout(700);await p.screenshot({path:shot('7-paye')});
 await p.click('#coachOk');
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
