// Réseau instable : une coupure est rattrapée, une panne durable propose de réessayer.  node chargement.cjs
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),U='http://127.0.0.1:8137/';
(async()=>{const b=await chromium.launch({channel:'msedge'});try{
 for(const file of ['sprites/portraits.png','models/m2.glb','models/taxi.glb','mvog-data.js','town.js']){
  const p=await b.newPage({viewport:{width:900,height:600},serviceWorkers:'block'}),errs=[];let cut=0;p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/'+file,r=>cut++<2?r.abort('connectionrefused'):r.continue());
  await p.goto(U);await p.waitForSelector('#go',{timeout:60000});
  assert(cut>=(file==='mvog-data.js'?2:3),file+' : '+cut+' essais');assert.deepEqual(errs,[]);console.log('rattrapé',file,cut,'essais');await p.close();
 }
 const p=await b.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});let down=true;
 await p.route('**/models/f3.glb',r=>down?r.abort('internetdisconnected'):r.continue());
 await p.goto(U);const again=p.locator('#goSoon',{hasText:'Réessayer'});await again.waitFor({timeout:60000});
 assert(await again.isEnabled());assert.match(await p.innerText('#ltxt'),/réseau/);await p.screenshot({path:(process.env.SHOTS||'.')+'/reessayer.png'});
 down=false;await again.click();await p.waitForSelector('#go',{timeout:60000});console.log('OK chargement');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
