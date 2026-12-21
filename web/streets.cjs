const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'msedge',args:['--disable-webgl']});
 try{
 const p=await b.newPage({viewport:{width:900,height:640}});
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
 await p.goto('http://127.0.0.1:8137/');
 await p.click('#go',{timeout:20000});
 await p.waitForFunction(()=>__bl.guidance,{},{timeout:8000});
 const stats=await p.evaluate(async()=>{
 const {P,peds,clients,walkable,streets,DEST,clearPath}=__bl;
 const paths=DEST.map(d=>({d,plan:streets.plan(P.x,P.z,d)})).filter(o=>o.plan);
 let invalid=0,frames=0;
 const prev=new Map();
 for(let i=0;i<100;i++){
  await new Promise(requestAnimationFrame);
  for(const {g} of [...peds,...clients]){
   if(!g?.visible)continue;
   const {x,z}=g.position;
   const [a,b]=prev.get(g)||[x,z];
   if(!walkable(a,b,x,z)&&Math.hypot(x-a,z-b)<6)invalid++;
   prev.set(g,[x,z]);frames++;
  }
 }
 const route=paths.sort((a,b)=>b.plan.gain-a.plan.gain)[0];
 const c=clients.find(c=>c.g?.visible);
 const current=__bl.guidance.plan?.short.length;
 if(route&&c){
  c.dest=route.d;__bl.openTalk(c);__bl.accept(c,300);
 }
 let blocked=0;
 for(const {plan} of paths)for(const {path} of [plan.short,plan.fast]){
  for(let i=1;i<path.length;i++)if(!clearPath(path[i-1].x,path[i-1].z,path[i].x,path[i].z,.56))blocked++;
 }
 return {frames,invalid,blocked,current,total:DEST.length,reachable:paths.length,gain:route?.plan.gain,clients:clients.filter(c=>c.g?.visible).length};
 });
 console.log(stats);assert(stats.frames>500&&stats.invalid===0&&stats.blocked===0&&stats.gain>0);
 await p.waitForFunction(()=>__bl.guidance?.plan?.gain>0);
 await p.click('#map');await p.screenshot({path:'route.jpg'});
 console.log(await p.innerText('#guidePanel'));await p.click('#compare');console.log(await p.innerText('#guidePanel'));
 assert.deepEqual(errors,[]);
 }finally{await b.close()}
})();
