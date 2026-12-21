const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
const b=await chromium.launch({channel:'msedge',args:process.argv.includes('3d')?[]:['--disable-webgl']});
try{
const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true});
p.setDefaultTimeout(25000);
const errors=[];
p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
await p.context().setOffline(true);
await p.goto(require('url').pathToFileURL(require('path').resolve('Babana-Land.html')).href);
await p.tap('#go');await p.waitForFunction(()=>__bl.guidance);
const ride=await p.evaluate(()=>{
 const {clients,streets,DEST,P,openTalk,accept}=__bl;
 const c=clients.find(c=>c.g?.visible);
 const {dest,plan}=DEST.map(dest=>({dest,plan:streets.plan(P.x,P.z,dest)})).filter(o=>o.plan).sort((a,b)=>b.plan.gain-a.plan.gain)[0];
 c.dest=dest;openTalk(c);accept(c,300);
 return {name:c.name,dest:dest.name,gain:plan.gain};
});
await p.tap('#ask');
await p.getByText('Je suis perdu. Ma destination ?').tap();
const answer=await p.innerText('#dlg');console.log(answer);
assert(answer.includes(ride.name)&&answer.includes(ride.dest)&&answer.includes('Dans '));
await p.getByText('Autre question').tap();
await p.getByText('Un raccourci ?').tap();
const shortcut=await p.innerText('#dlg');console.log(shortcut);
assert(shortcut.includes(ride.gain+' m'));
await p.screenshot({path:'conseil.jpg'});
await p.getByText('Suivre sans carte').tap();
await p.waitForSelector('#mission .turnHint');
assert.equal(await p.locator('#map.large').count(),0);
console.log(await p.innerText('#mission'));
await p.evaluate(()=>{
 const c=__bl.clients.find(c=>c.g?.visible);
 __bl.openTalk(c);__bl.accept(c,300);
});
await p.tap('#ask');await p.getByText('Je suis perdu. Ma destination ?').tap();
await p.locator('#dlg button').first().tap();
await p.getByText('Suivre sans carte').tap();
assert((await p.innerText('#mission')).includes(ride.dest));assert.deepEqual(errors,[]);
console.log('OK');
}finally{await b.close()}
})();
