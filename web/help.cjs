const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
const b=await chromium.launch({channel:'msedge',args:process.argv.includes('3d')?[]:['--disable-webgl']});
try{
const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true});
p.setDefaultTimeout(45000);
p.on('pageerror',e=>console.log(e.stack));
await p.context().setOffline(true);
await p.goto(require('url').pathToFileURL(require('path').resolve('Babana-Land.html')).href);
await p.tap('#go');await p.waitForFunction(()=>__bl.guidance);await p.tap('#ask');
await p.screenshot({path:'conversation.jpg'});console.log(await p.innerText('#dlg'));
await p.locator('#dlg button').first().tap();console.log(await p.innerText('#dlg'));
await p.getByText('Autre question').tap();await p.getByText('Le marché de Mvog-Mbi ?').tap();
console.log(await p.innerText('#dlg'));
await p.getByText('Autre question').tap();await p.getByText('Où est la station ?').tap();
console.log(await p.innerText('#dlg'));
await p.getByText('Voir le chemin').tap();await p.waitForSelector('#map.large');
await p.tap('#closeMap');await p.tap('#cancelStop');
await p.keyboard.press('e');await p.waitForSelector('#dlg');await p.keyboard.press('Escape');
assert(await p.evaluate(()=>!__bl.adviser&&!__bl.detour&&!__bl.dlg));
console.log('OK');
}finally{await b.close()}
})();
