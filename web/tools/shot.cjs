// node tools/shot.cjs <query> <out.png> [w h] : capture de tools/sheet.html (serveur sur 8139)
const {chromium}=require('playwright-core');
(async()=>{const [q,out,w='1500',h='620']=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:+w,height:+h}});p.on('console',m=>console.log(m.text().slice(0,300)));p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://127.0.0.1:8139/tools/sheet.html?w='+w+'&h='+h+'&'+q);await p.waitForFunction(()=>document.title==='ready',null,{timeout:60000});
await p.screenshot({path:out});await b.close()})();
