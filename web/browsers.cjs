// Le jeu démarre et roule dans Firefox, Safari (WebKit) et un navigateur ancien simulé.
// node browsers.cjs [firefox] [webkit] [ancien]    (serveur : npm start)
const pw=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
const wanted=process.argv.slice(2),shots=process.env.SHOTS;
const cases=[['firefox','firefox',{width:1100,height:640}],['webkit','webkit',{width:1100,height:640}],['webkit-tel','webkit',{width:390,height:844}],['ancien','chromium',{width:390,height:844}]]
 .filter(([n])=>!wanted.length||wanted.some(w=>n.startsWith(w)));
(async()=>{
 let failed=0;
 for(const [name,engine,viewport] of cases){
  const b=await pw[engine].launch(engine==='chromium'?{channel:'msedge'}:{});
  try{
   const phone=viewport.width<500,c=await b.newContext({viewport,hasTouch:phone,serviceWorkers:'block'}),p=await c.newPage(),errors=[];
   p.setDefaultTimeout(120000);
   p.on('pageerror',e=>errors.push(e.message));
   // Fonctions absentes des navigateurs de 2020 (Safari 14, Chrome 85).
   if(name==='ancien')await p.addInitScript(()=>{
    delete Array.prototype.at;delete String.prototype.at;delete String.prototype.replaceAll;delete Object.hasOwn;delete window.structuredClone;
    delete CanvasRenderingContext2D.prototype.roundRect;delete Crypto.prototype.randomUUID;
    const A=window.AudioContext;delete window.AudioContext;window.webkitAudioContext=A;
    Object.defineProperty(window,'localStorage',{get(){throw new DOMException('bloqué','SecurityError')}});
   });
   // Et ses règles CSS : une règle contenant :has() y est ignorée en entier.
   if(name==='ancien')await p.route('**/*.css',async r=>{const x=await r.fetch();r.fulfill({response:x,body:(await x.text()).replace(/[^{}]*:has\([^{}]*\{[^{}]*\}/g,'')})});
   const t=Date.now();await p.goto('http://127.0.0.1:8137/');
   await p.waitForSelector('#go',{state:'attached'});const load=Date.now()-t;
   await p.click('#go');await p.keyboard.down('ArrowUp');
   await p.waitForFunction(()=>__bl.P.v>1);await p.keyboard.up('ArrowUp');
   const state=await p.evaluate(()=>({webgl:document.querySelector('#gl')?.getContext('webgl2')?'webgl2':document.querySelector('#gl')?.getContext('webgl')?'webgl1':'2d',messages:[...document.querySelectorAll('body>p')].map(e=>e.textContent)}));
   // La grande carte ne laisse pas les boutons du jeu par-dessus.
   await p.click('#map');await p.waitForSelector('#map.large');
   const over=await p.evaluate(()=>['ask','fuelAction','coach'].filter(id=>{const e=document.getElementById(id);return e&&getComputedStyle(e).display!=='none'}));
   if(shots)await p.screenshot({path:path.join(shots,'nav-'+name+'.png')});
   await p.keyboard.press('Escape');
   // Une négociation complète.
   await p.evaluate(()=>{const c=__bl.clients.find(c=>c.state==='wait'),g=c.g.position;Object.assign(__bl.P,{x:g.x+1.5,z:g.z,v:0});__bl.openTalk(c)});await p.waitForSelector('#dlg .row button');
   if(shots)await p.screenshot({path:path.join(shots,'nav-'+name+'-client.png')});
   await p.click('#dlg .row button');await p.waitForFunction(()=>__bl.riders.length===1);await p.waitForTimeout(1500);
   assert.deepEqual(errors,[]);assert.deepEqual(state.messages,[]);assert.deepEqual(over,[]);
   console.log('OK',name,state.webgl,load+' ms');
  }catch(e){failed++;console.log('ÉCHEC',name,String(e.message).slice(0,700))}
  finally{await b.close()}
 }
 process.exit(failed?1:0);
})();
