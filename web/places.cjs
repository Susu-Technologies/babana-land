const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'msedge'});
 try{
 const p=await b.newPage({viewport:{width:1040,height:620}});p.setDefaultTimeout(30000);
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
 await p.context().setOffline(true);
 await p.goto(require('url').pathToFileURL(require('path').resolve('Babana-Land.html')).href);
 await p.click('#go');await p.waitForFunction(()=>__bl.guidance);
 console.log(await p.evaluate(()=>[__bl.streetArt.placed.length,__bl.streetArt.poles.length,__bl.FUEL.map(f=>[f.name,!!f.site])]));
 await p.screenshot({path:'depart.jpg'});
 await p.click('#map');
 const choice=await p.evaluate(()=>__bl.POIS.indexOf(__bl.FUEL.find(f=>f.site&&__bl.streets.plan(__bl.P.x,__bl.P.z,f))));
 await p.selectOption('#choosePlace',String(choice));await p.screenshot({path:'quartier.jpg'});
 await p.click('#closeMap');
 await p.evaluate(idx=>{
 const {P,POIS,clearPath}=__bl;const {x,z,a}=POIS[idx].site;
 let d=13;
 while(d>4&&!clearPath(x+Math.sin(a)*d,z+Math.cos(a)*d,x+Math.sin(a)*7,z+Math.cos(a)*7,.9))d-=1;

 Object.assign(P,{x:x+Math.sin(a)*d,z:z+Math.cos(a)*d,h:a+Math.PI,minutes:950});
 },choice);
 await p.waitForTimeout(600);
 await p.evaluate(idx=>{
  const {P,POIS,clearPath}=__bl,site=POIS[idx].site;
  const {x,z,a}=site;
  for(const side of [1,-1]){
   const u=x+Math.sin(a)*10+Math.cos(a)*side*13,v=z+Math.cos(a)*10-Math.sin(a)*side*13;
   if(!clearPath(u,v,u,v,1))continue;
   Object.assign(P,{x:u,z:v,h:Math.atan2(x-u,z-v),minutes:975});
   break;
  }
 },choice);
 await p.waitForFunction(()=>!document.querySelector('#toast').classList.contains('on'));await p.screenshot({path:'station.jpg'});
 assert.deepEqual(errors,[]);
 }finally{await b.close()}
})();
