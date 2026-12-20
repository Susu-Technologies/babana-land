const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
// Carrière : objectif, promotion, reprise, recommencer, ancienne partie, sauvegarde illisible, Mama Rose.
(async()=>{
const phone=process.argv.includes('phone');
const b=await chromium.launch({channel:'msedge',args:process.argv.includes('flat')?['--disable-webgl']:[]});
try{
 const p=await b.newPage({viewport:phone?{width:390,height:844}:{width:1000,height:620},hasTouch:phone,isMobile:phone});p.setDefaultTimeout(20000);
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
 await p.context().setOffline(true);
 const url=require('url').pathToFileURL(require('path').resolve('Babana-Land.html')).href,key='banana-town-1';
 const ride=price=>p.evaluate(price=>{
  const {P,clients,openTalk,accept}=__bl,c=clients.find(c=>c.state==='wait'&&c.g.visible);
  openTalk(c);accept(c,price);const r=__bl.riders.at(-1);Object.assign(P,{...r.dest.stop,v:0});return r.name;
 },price);
 await p.goto(url);await p.click('#go');
 const start=await p.evaluate(()=>({x:__bl.P.x,z:__bl.P.z}));
 // En roulant l'écran reste léger ; l'objectif et le grade se lisent en pause.
 for(const id of ['#gradeName','#clock','#rep','#sound','#camera','#restartNow'])assert.equal(await p.isVisible(id),false,id+' caché en roulant');
 await p.click('#pause');
 await p.waitForFunction(()=>/première course/.test(document.querySelector('#mission').innerText));
 assert(await p.isVisible('#gradeName'));assert.equal(await p.innerText('#gradeName'),'Débutant');
 await p.screenshot({path:'carriere-objectif'+(phone?'-tel':'')+'.jpg'});
 await p.click('#pause');assert.equal(await p.isVisible('#gradeName'),false);
 await p.evaluate(()=>__bl.careerEvent({type:'refuel'}));
 await ride(1000);
 await p.waitForSelector('#promo');
 assert.match(await p.innerText('#promo'),/Benskineur/);
 await p.waitForTimeout(500);await p.screenshot({path:'carriere-promo'+(phone?'-tel':'')+'.jpg'});
 const minute=await p.evaluate(()=>__bl.P.minutes);await p.waitForTimeout(300);
 assert.equal(await p.evaluate(()=>__bl.P.minutes),minute);
 await p.keyboard.press('Escape');await p.waitForSelector('#promo',{state:'detached'});
 await p.waitForFunction(m=>__bl.P.minutes>m,minute);
 assert.equal(await p.innerText('#gradeName'),'Benskineur');
 // Reprise puis nouvelle partie : le grade reste, l'argent repart à 1 000.
 await p.reload();await p.click('#go');
 assert.equal(await p.innerText('#gradeName'),'Benskineur');assert.equal(await p.evaluate(()=>__bl.P.rides),1);
 assert.equal(await p.isVisible('#restartNow'),false);await p.click('#pause');
 p.once('dialog',d=>d.accept());await p.click('#restartNow');
 await p.waitForFunction(()=>window.__bl&&!__bl.P.started&&__bl.P.rides===0);
 assert.deepEqual(await p.evaluate(()=>[__bl.career.grade,__bl.P.money]),[1,1000]);
 // Mama Rose au troisième grade.
 await p.click('#go');
 await p.evaluate(()=>{__bl.career.grade=2;for(let i=0;i<60&&!__bl.clients.some(c=>c.rose&&c.state==='wait');i++)__bl.placeClient(__bl.clients[0])});
 assert.equal(await p.evaluate(()=>__bl.clients.filter(c=>c.rose&&c.state==='wait').length),1);
 await p.evaluate(()=>{const c=__bl.clients.find(c=>c.rose);Object.assign(__bl.P,{x:c.g.position.x+2,z:c.g.position.z,v:0});__bl.openTalk(c)});
 assert.match(await p.innerText('#dlg'),/Mama Rose/);assert.match(await p.innerText('#dlg'),/on me dit que tu roules bien/);
 await p.evaluate(()=>{const c=__bl.clients.find(c=>c.rose);__bl.accept(c,300);const r=__bl.riders[0];Object.assign(__bl.P,{...r.dest.stop,v:0})});
 await p.waitForFunction(()=>__bl.career.regulars.rose?.rides===1);
 // Son colis part par la gare routière.
 const parcel=await p.evaluate(start=>{Object.assign(__bl.P,start);Object.assign(__bl.career,{grade:3});__bl.career.stats.parcels=0;
  for(const c of __bl.clients)c.rose=false;
  for(let i=0;i<200;i++){const c=__bl.clients[1];if(__bl.placeClient(c)&&c.rose)return c.dest.k}return null},start);
 assert.equal(parcel,'bus_station');
 // Ancien format : rien n'est perdu.
 const load=async text=>{await p.evaluate(()=>{__bl.P.started=false});await p.evaluate(([k,t])=>localStorage.setItem(k,t),[key,text]);await p.reload();await p.waitForSelector('#go')};
 await load(JSON.stringify({P:{x:37,z:80,money:640,rides:7,rep:4.2,fuel:55,minutes:800,h:0,y:0,debt:0,arrears:0,receipts:0,expenses:0,errand:null,loss:''},trips:[]}));
 assert.deepEqual(await p.evaluate(()=>[__bl.P.money,__bl.P.rides,__bl.career.stats.rides,__bl.career.grade]),[640,7,7,0]);
 assert.equal(await p.innerText('#go'),'Continuer');
 await p.click('#go');await p.waitForTimeout(300);
 // Texte tronqué : nouvelle partie, copie gardée.
 await load('{"schema":2,"care');
 assert.equal(await p.evaluate(()=>__bl.P.money),1000);
 assert.equal(await p.evaluate(k=>localStorage.getItem(k+'-illisible'),key),'{"schema":2,"care');
 assert.deepEqual(errors,[]);console.log('OK carrière',process.argv.slice(2).join(' '));
}finally{await b.close()}
})();
