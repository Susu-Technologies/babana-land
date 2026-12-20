const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
const offline=process.argv.includes('file');
const b=await chromium.launch({channel:'msedge',args:process.argv.includes('2d')?['--disable-webgl']:[]});
try{
 const p=await b.newPage({viewport:offline?{width:390,height:844}:{width:1050,height:610},hasTouch:offline});
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,180))});
 await p.addInitScript(()=>{const A=window.AudioContext;window.AudioContext=class extends A{constructor(){super();window.audio=this}}});
 if(offline)await p.context().setOffline(true);
 await p.goto(offline?require('node:url').pathToFileURL(require('node:path').resolve('Babana-Land.html')).href:'http://127.0.0.1:8137/');
 await p.click('#go');
 await p.waitForFunction(()=>window.audio?.state==='running');
 await p.click('#pause');await p.click('#sound');await p.click('#pause');
 await p.waitForFunction(()=>!document.body.classList.contains('paused')&&window.audio.state==='suspended');
 if(offline){
  const session=await p.context().newCDPSession(p);
  const box=await p.locator('#gaz').boundingBox();
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+32,y:box.y+32}]});
  await p.waitForFunction(()=>__bl.P.v>0.5);
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 }
 await p.keyboard.down('z');
 await p.waitForFunction(()=>__bl.P.v>1);
 await p.keyboard.up('z');
 await p.screenshot({path:process.argv.includes('2d')?'flat.jpg':offline?'phone.jpg':'town.jpg'});
 if(!offline){
  const sky=()=>p.evaluate(()=>document.body.classList.contains('aerial'));
  await p.click('#camera');assert(await sky());assert.match(await p.innerText('#camera'),/Vue moto/);
  await p.waitForTimeout(400);await p.screenshot({path:'aerial.jpg'});
  await p.click('#camera');assert.equal(await sky(),false,'un appui ramène à la moto');
  await p.click('#pause');await p.click('#camera');assert(await sky());assert.equal(await p.evaluate(()=>document.body.classList.contains('paused')),false);await p.click('#camera');
 }
 await p.click('#map');await p.waitForSelector('#map.large');
 await p.keyboard.press('Escape');
 await p.click('#pause');
 if(!offline){await p.evaluate(()=>navigator.serviceWorker.ready);await p.context().setOffline(true)}
 await p.reload();
 await p.waitForSelector('#go');
 assert.equal(await p.innerText('#go'),'Continuer');
 assert.equal(await p.innerText('#sound'),'Son OFF');
 await p.click('#go');await p.click('#pause');await p.click('#sound');await p.click('#pause');await p.waitForFunction(()=>window.audio?.state==='running');
 assert.deepEqual(errors,[]);
 console.log('OK',process.argv.slice(2),await p.innerText('#rep'));
}finally{await b.close()}
})();
