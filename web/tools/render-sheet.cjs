// Depuis web/ : node tools/render-sheet.cjs [angle en radians] [fichier.jpg]
const {chromium}=require('playwright-core');
const path=require('node:path');
const fs=require('node:fs');
(async()=>{
 const b=await chromium.launch({channel:'msedge'});
 try{
  const page=await b.newPage({viewport:{width:1600,height:480}});
  const base=path.resolve(__dirname,'..');
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  // Servir les modules locaux et les modèles de la planche sans toucher au serveur du jeu.
  await page.route('**/*',route=>{
   const url=new URL(route.request().url()),file=path.resolve(base,'.'+url.pathname);
   if(url.origin!=='http://planche.local'||!file.startsWith(base+path.sep)||!fs.existsSync(file))return route.abort();
   return route.fulfill({path:file,...(/\.m?js$/.test(file)?{contentType:'text/javascript'}:{})});
  });
  await page.goto('http://planche.local/tools/sheet.html?w=1600&h=480&gap=1.01&cy=1.36&cz=4.81&only=f1,m1,f2,m2,f3,driver&ry='+(Number(process.argv[2])||0));
  await page.waitForFunction(()=>document.title==='ready');
  if(errors.length)throw Error(errors.join('\n'));
  await page.screenshot({path:process.argv[3]||'personnages-3d.jpg',quality:95});
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
