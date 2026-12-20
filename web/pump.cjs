// Parcours station. Positionnement à l'entrée après validation du guidage.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:'msedge'});
 try{
  const p=await b.newPage({viewport:{width:768,height:675}});
  const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
  p.setDefaultTimeout(100000);
  await p.addInitScript(()=>localStorage.setItem('bl-tuto','1'));
  await p.goto('http://127.0.0.1:8137/');
  const shot=name=>p.screenshot({path:path.join(process.env.SHOTS||'.',name+'.png')});
  await p.click('#go');await p.waitForFunction(()=>window.__bl?.guidance);
  await p.waitForSelector('#fuelAction');
  assert.match(await p.getAttribute('#fuelAction','aria-label'),/Pompe/);
  await p.click('#map');await p.click('#toPump');
  await p.waitForFunction(()=>__bl.detour?.site&&__bl.guidance?.plan);
  await shot('gps-pompe');
  await p.evaluate(()=>{
   const {P,detour}=__bl,{x,z,a,s}=detour.site;
   Object.assign(P,{x:x+Math.sin(a)*8*s,z:z+Math.cos(a)*8*s,h:a+Math.PI,v:0,fuel:42});
  });
  await p.waitForSelector('.atPump #dlg');
  await p.waitForFunction(()=>__bl.pumpStaff.visible);
  await shot('service');
  await p.getByText('Acheter à la pompe',{exact:true}).click();
  await p.locator('#dlg button').first().click();
  await p.waitForFunction(()=>__bl.P.fuel>42&&__bl.P.money<1000);
  assert.deepEqual(errors,[]);
  console.log('OK station, pompiste, achat',await p.evaluate(()=>[__bl.P.money,__bl.P.fuel]));
 }finally{await b.close()}
})();
