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
 down=false;await again.click();await p.waitForSelector('#go',{timeout:60000});await p.close();
 // Coupure au milieu d'un fichier : un vrai serveur envoie la moitié du modèle puis ferme la connexion.
 const fs=require('node:fs');let cuts=0;
 const server=require('node:http').createServer((q,r)=>{
  const f='dist'+(q.url==='/'?'/index.html':q.url.split('?')[0]);if(!fs.existsSync(f)){r.statusCode=404;return r.end()}
  const body=fs.readFileSync(f);r.setHeader('Content-Type',{html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',jpeg:'image/jpeg'}[f.split('.').pop()]||'application/octet-stream');r.setHeader('Content-Length',body.length);
  if(/f2\.glb|taxi\.glb/.test(f)&&cuts++<2)return r.write(body.subarray(0,body.length>>1),()=>setTimeout(()=>r.destroy(),300));
  r.end(body);
 });await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 try{
  const p=await b.newPage({viewport:{width:900,height:600},serviceWorkers:'block'}),errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.waitForSelector('#go',{timeout:40000});
  assert(cuts>=3);assert.deepEqual(errs,[]);console.log('rattrapé : coupure au milieu d’un fichier');
 }finally{server.closeAllConnections();server.close()}
 console.log('OK chargement');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
