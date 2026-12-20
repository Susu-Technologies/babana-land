// Panne sur la pente du marché, puis freinage et achat. node coast.cjs [phone] [3d]
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const phone=process.argv.includes('phone');
 const browser=await chromium.launch({channel:'msedge',args:process.argv.includes('3d')?[]:['--disable-webgl']});
 try{
  const p=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1100,height:640},hasTouch:phone,serviceWorkers:'block'});
  p.setDefaultTimeout(90000);
  const errors=[];p.on('pageerror',e=>{if(!errors.length)console.error(e.stack);errors.push(e.message)});
  const saddle=()=>phone?p.tap('#saddle'):p.keyboard.press('b');
  await p.goto('http://127.0.0.1:8137/');await p.click('#go');
  await p.evaluate(()=>{
   const {P,grade,clients,openTalk,accept}=__bl;
   if(grade()>0)P.h+=Math.PI;
   const c=clients.find(c=>c.g?.visible);
   openTalk(c);accept(c,c.offer);
  });
  await p.waitForFunction(()=>!__bl.transfer);
  await p.evaluate(()=>Object.assign(__bl.P,{v:0,fuel:0}));
  await p.waitForFunction(()=>__bl.walking&&!!__bl.dlg);
  console.log(await p.evaluate(()=>({pente:__bl.grade(),menu:document.querySelector('#dlg b').innerText})));
  await p.locator('#dlg').getByText('Fermer',{exact:true}).click();
  await p.waitForSelector('#saddle');
  assert(await p.evaluate(()=>__bl.grade()<=-.03&&__bl.walking));
  await saddle();
  await p.waitForFunction(()=>__bl.P.v>.35);
  assert(await p.evaluate(()=>__bl.P.coasting&&!__bl.walking&&__bl.riders.length===1&&
   __bl.rider.visible&&!__bl.walker.visible&&__bl.P.fuel===0&&__bl.engineState().g.gain.value===0));
  await p.keyboard.down('ArrowDown');await p.waitForFunction(()=>__bl.P.v===0);
  await p.waitForSelector('#saddle');await saddle();
  await p.keyboard.up('ArrowDown');
  assert(await p.evaluate(()=>__bl.walking&&!__bl.P.coasting&&!__bl.dlg));
  await saddle();await p.waitForFunction(()=>__bl.P.coasting);
  await p.evaluate(()=>__bl.saveTown());
  await p.reload();await p.click('#go');
  await p.waitForFunction(()=>__bl.P.coasting&&__bl.P.v>.1);
  assert(await p.evaluate(()=>__bl.riders.length===1&&__bl.engineState().g.gain.value===0));
  await p.evaluate(()=>{
   const {P,FUEL}=__bl;
   const {x,z}=FUEL[0];
   Object.assign(P,{x,z,v:0});
  });
  await p.locator('#dlg').getByText('Acheter à la pompe',{exact:true}).click();
  await p.locator('#dlg button').filter({hasText:'+10 %'}).click();
  await p.waitForFunction(()=>!__bl.P.coasting&&!__bl.walking&&__bl.P.fuel===10&&__bl.engineState().g.gain.value>0);
  assert.deepEqual(errors,[]);
  console.log('OK roue libre, frein, reprise et pompe',process.argv.slice(2));
 }catch(e){
  const p=browser.contexts()[0]?.pages()[0];
  if(p)console.log(await p.evaluate(()=>({P:window.__bl?.P,dlg:document.querySelector('#dlg')?.innerText,body:document.body.className})));
  throw e;
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
