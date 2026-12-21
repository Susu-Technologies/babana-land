const {chromium}=require('playwright-core');
(async()=>{
 const browser=await chromium.launch({channel:'msedge'});
 try{
 const p=await browser.newPage({viewport:{width:700,height:420}});
 await p.goto('http://127.0.0.1:8137/');
 await p.click('#go');
 const result=await p.evaluate(async()=>{
 let largest=0,count=0;
 for(let frame=0;frame<28;frame++){
 await new Promise(requestAnimationFrame);
 for(const {g,state} of __bl.peds){
 if(state!=='walk'||!g.visible||Math.hypot(g.position.x-__bl.P.x,g.position.z-__bl.P.z)>45)continue;
 const clearance=Math.min(...g.userData.feet.map(f=>f.getWorldPosition(new THREE.Vector3()).y-(f.name.includes('ball')?.045:.095)))-g.position.y;
 largest=Math.max(largest,Math.abs(clearance));count++;
 }
 }
 return {count,largest};
 });
 console.log(result);
 if(!result.count||result.largest>.1)process.exitCode=1;
 }finally{await browser.close()}
})();
