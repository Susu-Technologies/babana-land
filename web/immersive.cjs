const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'msedge',args:process.argv.includes('flat')?['--disable-webgl']:[]});
 try{
 const p=await b.newPage({viewport:{width:1040,height:620}});p.setDefaultTimeout(20000);
 const errors=[];p.on('pageerror',err=>{errors.push(err.message);console.log(err.stack)});
 p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('WebGL'))console.log(m.text().slice(0,250))});
 await p.context().setOffline(true);
 await p.goto(require('url').pathToFileURL(require('path').resolve('Babana-Land.html')).href);
 await p.click('#go');await p.waitForFunction(()=>__bl.guidance);
 const scenario=await p.evaluate(()=>{
 const {P,grade,roadInfo,clearPath,taxis}=__bl,orig={x:P.x,z:P.z,h:P.h};
 let dirt,hill;
 for(const [,name,f,pv] of MVOG.roads)for(let i=0;i<f.length-3;i+=2){
  const x=f[i],z=f[i+1],h=Math.atan2(f[i+2]-x,f[i+3]-z);
  if(Math.hypot(x,z)>450||!clearPath(x,z,f[i+2],f[i+3],.9))continue;
  const r=roadInfo(x,z).s?.[3];if(!r)continue;
  Object.assign(P,{x,z,h});
  if(!hill&&grade()>.055)hill={x,z,h,grade:grade()};
  if(!r.paved&&Math.hypot(f[i+2]-x,f[i+3]-z)>18&&(!dirt||Math.hypot(x,z)<Math.hypot(dirt.x,dirt.z)))dirt={x,z,h};
 }
 Object.assign(P,orig);
 return {hill,dirt,orig,grade:grade(),motos:taxis.filter(t=>t.g.userData.motorbike).length};
 });
 console.log(scenario);
 await p.evaluate(({dirt})=>Object.assign(__bl.P,dirt,{minutes:735,v:9}),scenario);
 await p.waitForFunction(()=>__bl.rough>.5&&__bl.dust.some(d=>d.puff.visible));
 if(!process.argv.includes('flat'))await p.screenshot({path:'laterite.jpg'});
 await p.evaluate(({hill})=>{
 const {P,clients,openTalk,accept,riders}=__bl;
 const c=clients.find(c=>c.g?.visible);openTalk(c);accept(c,400);
 Object.assign(riders[0],{metres:300,initialDistance:600});
 Object.assign(P,hill,{v:0,fuel:0,money:500});
 },scenario);
 await p.waitForSelector('#dlg button');console.log(await p.innerText('#dlg'));
 if(!process.argv.includes('flat'))await p.screenshot({path:'negociation.jpg'});await p.getByText(/Demander .*FCFA/).click();
 await p.getByText(/Conclure/).click();
 assert(await p.evaluate(()=>!__bl.riders.length&&__bl.P.money===700));
 await p.locator('#dlg').getByText('Fermer',{exact:true}).click();
 await p.keyboard.down('ArrowUp');await p.waitForFunction(()=>__bl.P.v>.3);
 console.log(await p.evaluate(()=>Object.values(__bl.arm).map(arr=>{const v=arr[2].getWorldPosition(new THREE.Vector3());return __bl.walker.worldToLocal(v).toArray()})));
 if(!process.argv.includes('flat'))await p.screenshot({path:'uphill.jpg'});
 await p.keyboard.up('ArrowUp');
 await p.evaluate(()=>__bl.P.money=0);await p.waitForSelector('#result');assert(await p.evaluate(()=>__bl.ended));
 if(!process.argv.includes('flat'))await p.screenshot({path:'fin.jpg'});await p.click('#restart');await p.waitForSelector('#go');
 assert(await p.evaluate(()=>__bl.P.money===1000&&__bl.P.fuel===100));assert.deepEqual(errors,[]);
 console.log('OK');
 }finally{await b.close()}
})();

