// Heure visible, pas de flèche ni de chevrons, passants imprudents et insultes.  node passants.cjs [phone]
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
const phone=process.argv.includes('phone'),tag=phone?'-tel':'',b=await chromium.launch({channel:'msedge'});
try{
 const p=await b.newPage({viewport:phone?{width:390,height:844}:{width:1100,height:640},hasTouch:phone,isMobile:phone});p.setDefaultTimeout(60000);
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
 const shot=n=>p.screenshot({path:path.join(process.env.SHOTS||'.',n+tag+'.png')});
 await p.goto(require('node:url').pathToFileURL(path.resolve('Babana-Land.html')).href);
 await p.click('#go',{timeout:120000});await p.waitForFunction(()=>__bl.P.started&&__bl.guidance);
 assert(await p.isVisible('#clock'));assert.match(await p.innerText('#clock'),/J1 · 06 h \d\d/);
 assert.equal(await p.isVisible('#mission'),false,'rien à afficher sans course');assert.equal(await p.isVisible('#insult'),false);
 await shot('passants-libre');
 await p.evaluate(()=>{const c=__bl.clients.find(c=>c.state==='wait'&&c.g.visible),g=c.g.position;Object.assign(__bl.P,{x:g.x+1.5,z:g.z,v:0});__bl.openTalk(c);__bl.accept(c,c.offer)});
 await p.waitForFunction(()=>!__bl.transfer&&!document.querySelector('#mission').classList.contains('calm'));
 assert(await p.isVisible('#mission'));assert.equal(await p.locator('#mission .arrow').count(),0);
 assert((await p.innerText('#mission')).includes(await p.evaluate(()=>__bl.riders[0].dest.name)));assert(!/\d+ m\b/.test(await p.innerText('#mission')));
 // Les imprudences arrivent d'elles-mêmes : rouler doucement près d'un passant finit par en provoquer.
 const seen=await p.evaluate(async()=>{const seen=new Set(),end=performance.now()+45000;
  while(performance.now()<end&&seen.size<2){const w=__bl.peds.filter(q=>q.g.visible&&q.state==='walk')[0];
   for(const q of __bl.peds){if(q.state==='walk')q.cd=0;if(q.fault>0)seen.add(q.kind)}
   if(w&&!__bl.peds.some(q=>q.fault>0)){const a=w.g.position,run=!seen.has('run');const d=run?2:13,h=w.g.rotation.y,[c]=[3,-3].map(l=>({x:a.x+Math.cos(h)*l-Math.sin(h)*d,z:a.z-Math.sin(h)*l-Math.cos(h)*d})).sort((m,n)=>__bl.roadInfo(m.x,m.z,30).d-__bl.roadInfo(n.x,n.z,30).d);Object.assign(__bl.P,{h,...c,v:run?3:1})}
   await new Promise(r=>setTimeout(r,120))}
  return [...seen].sort()});
 console.log('imprudences spontanées',seen);assert.deepEqual(seen,['cross','run']);
 for(const kind of ['run','cross']){
  await p.evaluate(kind=>{const {P,peds,clearPath}=__bl;for(const q of peds)q.fault=0;
   const q=peds.find(q=>q.g.visible&&q.state==='walk'&&[4,-4].some(s=>clearPath(q.g.position.x+s,q.g.position.z,q.g.position.x,q.g.position.z)))||peds.find(q=>q.g.visible),a=q.g.position,s=clearPath(a.x+4,a.z,a.x,a.z)?4:-4;
   Object.assign(P,{x:a.x+s,z:a.z,h:Math.atan2(-s,0),v:0});Object.assign(q,{cd:13},kind==='run'?{state:'run',t:6}:{state:'cross',careless:true,cs:1})},kind);
  await p.waitForSelector('#insult:not([hidden])');await p.waitForTimeout(250);await shot('passants-bouton-'+kind);
  if(kind==='run'){if(phone)await p.tap('#insult');else await p.keyboard.press('i')}else await p.click('#insult');
  await p.waitForSelector('.bub.moi',{state:'attached'});assert.equal(await p.locator('.bub.pas').count(),0,'le client se tait');await p.waitForTimeout(150);await shot('passants-'+kind);
  console.log(kind,await p.locator('.bub.moi').first().textContent());
  await p.waitForSelector('.bub.moi',{state:'detached'});
 }
 assert.deepEqual(errors,[]);console.log('OK passants',process.argv.slice(2).join(' '));
}finally{await b.close()}
})().catch(e=>{console.log(e);process.exit(1)});
