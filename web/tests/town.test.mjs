// Simulation Node sans navigateur ni carte graphique. Les géométries,
// le graphe, les collisions et les squelettes sont ceux du jeu.
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {readFileSync} from 'node:fs';
import {chibify} from '../chibi.js';
import {prepModel} from '../look.js';
import {classicBikes,fitToBike} from '../classic-bike.js';
import {makePose} from '../pose.js';
import {dress} from '../outfit.js';
import {shopfronts} from '../shopfronts.js';
import assert from 'node:assert/strict';
import test from 'node:test';

const read=file=>readFileSync(new URL('../'+file,import.meta.url));
const empty=()=>{};
function element(){
 return new Proxy({
  setAttribute(k,v){this[k]=v;if(k==='id')els[v]=this},style:{setProperty:empty},classList:{add:empty,contains:()=>false,remove:empty,toggle:empty},
  createImageData:()=>({data:[]}),getContext:element,querySelectorAll:()=>[],measureText:()=>({width:10}),
  querySelector:element,createLinearGradient:element,createRadialGradient:element,
  getBoundingClientRect:()=>({width:50,height:50,top:0}),children:[],dataset:{}
 },{get:(o,k)=>o[k]??empty});
}
const els={},document={body:element(),createElement:element,addEventListener:empty,
 getElementById:id=>els[id]||=element(),querySelectorAll:()=>[],querySelector:element};
let frame;
const keys={};
class Renderer{
 constructor(){this.domElement=element();this.shadowMap={};this.isWebGLRenderer=true}
 setSize(){} setPixelRatio(){} render(){}
}
Object.assign(globalThis,{self:globalThis,document,Image:class{},Option:class{},window:globalThis,
 THREE:{...T,WebGLRenderer:Renderer},innerWidth:1100,innerHeight:640,devicePixelRatio:1,
 addEventListener:(name,f)=>(keys[name]||=[]).push(f),matchMedia:()=>({matches:false}),requestAnimationFrame:f=>frame=f,
 localStorage:{getItem:()=>null,setItem:empty},location:{search:''}});
T.TextureLoader.prototype.load=function(url,done){const t=new T.Texture();if(done)done(t);return t};
await import('../mvog-data.js');
await import('../heights.js');
const rules={},loader=new GLTFLoader(),models=[],fleet={};
for(const f of ['progress','save','control','mairie','physics','budget','risks'])Object.assign(rules,await import('../'+f+'.js'));
// Les voitures ne participent pas aux mesures de géométrie.
for(const id of ['taxi','sedan','van','suv','hatchback-sports'])fleet[id]=new T.Group();
for(const id of ['f1','m1','f2','m2','f3','marche']){
 const g=await loader.parseAsync(Uint8Array.from(read('models/'+id+'.glb')).buffer,'');
 if(id==='marche')fleet[id]=g.scene;
 else{prepModel(T,g);chibify(T,g,id);models.push(g)}
}
globalThis.BL={classicBikes,fitToBike,models,fleet,clone,shopfronts,pose:makePose(T,fleet.marche),dress:m=>dress(T,m),prepareScenery:empty,rules};
await import('../town.js');
const {P,DEST,streets,rider,bodyG,clients,roadInfo,HEAPS,RISKS,FUEL,clearPath,BLOCKS}=__bl;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const paths=DEST.map(d=>streets.plan(P.x,P.z,d));

test('les mêmes 95 lieux sont desservis avec ou sans les 43 bacs',()=>{
 const missing=list=>list.map((p,i)=>p?null:i).filter(i=>i!==null);
 assert.equal(HEAPS.length,43);
 assert.equal(DEST.length,121);
 assert.deepEqual(missing(paths),[13,14,15,17,20,34,47,52,56,60,64,69,71,74,75,80,84,85,91,92,97,98,99,104,109,110]);
 const bare=__bl.streetNetwork(true);
 assert.deepEqual(missing(DEST.map(d=>bare.plan(P.x,P.z,d))),missing(paths));
 assert(DEST.some((d,i)=>d.k==='bus_station'&&paths[i]));
 assert(FUEL.every(d=>dist(d,d.stop)<18));
});

test('arrêts du côté du lieu, accessibles à moto, guidés jusqu’au bord',()=>{
 for(const [i,d] of DEST.entries()){
  const {x,z,h}=d.stop,info=roadInfo(x,z),[u,v]=info.s;
  assert(Number.isFinite(h)&&info.d>=-1.15&&info.d<-.45,d.name);
  assert((x-u)*(d.x-x)+(z-v)*(d.z-z)>0,d.name);
  assert(clearPath(x-Math.sin(h),z-Math.cos(h),x+Math.sin(h),z+Math.cos(h),.56),d.name);
  assert(BLOCKS.every(b=>dist(b,d.stop)>b.road.w/2+7));
  if(!paths[i])continue;
  const {short,fast,eco}=paths[i];
  for(const route of [short,fast,eco].filter(Boolean)){
   const path=route.path;
   assert.equal(path.at(-1),d.stop);
   for(let j=1;j<path.length;j++)assert(clearPath(path[j-1].x,path[j-1].z,path[j].x,path[j].z,.56),d.name);
  }
  if(eco){
   assert(eco.blocks<short.blocks);
   assert(rules.fuelNeed(eco)<rules.fuelNeed(short));
  }
 }
 assert(paths.some(p=>p?.eco));
});

test('barrages sur la chaussée, hors des pompes et zones à risque',()=>{
 assert.equal(BLOCKS.length,12);
 assert.equal(BLOCKS.filter(b=>dist(b,P)>=120&&dist(b,P)<=350).length,3);
 for(const b of BLOCKS){
  assert.deepEqual(b.road.pts[b.k],[b.x,b.z]);
  assert(FUEL.every(f=>dist(b,f)>=30));
  assert(RISKS.every(r=>dist(b,r)>=40+r.r));
  for(const side of [-1,0,1]){
   const u=side*b.road.w/2;
   assert(rules.onBlock(b,b.x+u*Math.cos(b.h),b.z-u*Math.sin(b.h)));
  }
 }
});

test('Aïcha suit le guidage, descend côté trottoir et finit à pied',()=>{
 els.goSoon.onclick();frame();frame();
 let time=performance.now();
 const tick=()=>frame(time+=50);
 const press=()=>keys.keydown.forEach(f=>f({code:'KeyZ'}));
 tick();
 // L'aide au premier arrêt ne doit pas annuler la marche arrière, même contre le client.
 const start={x:P.x,z:P.z,h:P.h},near=clients[0].g.position,gap=dist(P,near);
 Object.assign(P,{x:near.x+(P.x-near.x)/gap*5.2,z:near.z+(P.z-near.z)/gap*5.2,v:0});
 const from={x:P.x,z:P.z};
 keys.keydown.forEach(f=>f({code:'ArrowDown'}));
 for(let i=0;i<8;i++)tick();
 const back=-((P.x-from.x)*Math.sin(P.h)+(P.z-from.z)*Math.cos(P.h));
 keys.keyup.forEach(f=>f({code:'ArrowDown'}));
 assert(back>.1,'recul pendant le tutoriel : '+back);
 for(let i=0;i<20;i++)tick();
 assert.equal(P.v,0);
 Object.assign(P,start);
 press();
 assert(!bodyG.parent.parent.getObjectByName('Barrages d’ordures').visible);
 for(let i=0;i<300&&__bl.tuto!=='deal';i++)tick();
 assert.equal(__bl.tuto,'deal');
 const c=clients[0];
 __bl.accept(c,250);
 for(let i=0;i<45;i++)tick();
 const stop=c.dest.stop;
 assert(__bl.beacon.visible&&dist(__bl.beacon.position,stop)<.001);
 assert.equal(__bl.guidance.plan.short.blocks,0);
 press();
 for(let i=0;i<900&&!P.rides;i++)tick();
 assert.equal(__bl.tuto,'paid');
 assert(dist(P,stop)<7&&Math.abs(P.v)<1.6);
 keys.keyup.forEach(f=>f({code:'KeyZ'}));
 const foot=__bl.transfer.foot;
 assert(roadInfo(foot.x,foot.z).d>0);
 // Un passant arrêté devant le client le ferait attendre : on dégage l'arrêt.
 for(let i=0;i<50;i++){for(const p of __bl.peds)if(dist(p.g.position,foot)<6)p.g.visible=false;tick()}
 assert.equal(c.state,'leave');
 assert(dist(c.g.position,c.dest)<dist(foot,c.dest));
 __bl.tutoEnd();
});

test('roues en contact, mains sur les poignées en butée et pieds sur les repose-pieds',()=>{
 for(const name of ['front','rear']){
  const wheel=bodyG.getObjectByName('motorcycle_wheel_'+name);
  assert(Math.abs(wheel.rotation.x)>1);
  const center=wheel.getWorldPosition(new T.Vector3());
  const ground=__bl.surfaceHeight(center.x,center.z);
  assert(Math.abs(center.y-.383-ground)<.025,name);
 }
 const fork=bodyG.getObjectByName('motorcycle_steering');
 for(const angle of [-.35,0,.35]){
  fork.rotation.y=angle;rider.userData.fit();
  for(const [s,k] of [['l',1],['r',-1]]){
   // La paume (du poignet aux phalanges) couvre la poignée ; le poignet reste derrière elle.
   const wrist=rider.getObjectByName('hand_'+s).getWorldPosition(new T.Vector3());
   const knuckle=rider.getObjectByName('middle_01_'+s).getWorldPosition(new T.Vector3());
   const grip=fork.localToWorld(new T.Vector3(.292*k,1.432,-.362));
   const palm=new T.Line3(wrist,knuckle).closestPointToPoint(grip,true,new T.Vector3());
   assert(palm.distanceTo(grip)<.07,'paume à '+palm.distanceTo(grip).toFixed(3));
   assert(fork.worldToLocal(wrist.clone()).z<-.42,'poignet derrière la poignée');
   const ball=bodyG.worldToLocal(rider.getObjectByName('ball_'+s).getWorldPosition(new T.Vector3()));
   assert(Math.abs(ball.x*k-.26)<.03&&Math.abs(ball.y-.67)<.02);
  }
 }
 const taxis=__bl.taxis.filter(t=>t.g.userData.motorbike);
 const paint=t=>t.g.getObjectByName('Peinture');
 assert.equal(paint(taxis[0]).geometry,paint(taxis[1]).geometry);
 assert.notEqual(paint(taxis[0]).material,paint(taxis[1]).material);
});

test('annonce et perte de 4 % exactement une fois, même pendant la marge',()=>{
 let time=performance.now()+60000;
 const tick=()=>frame(time+=50);
 const b=BLOCKS[0],c=clients.find(c=>c.state==='wait');
 const put=(d,v)=>Object.assign(P,{x:b.x+d*Math.sin(b.h),z:b.z+d*Math.cos(b.h),h:b.h,v,steer:0});
 __bl.openTalk(c);__bl.accept(c,300);
 const r=__bl.riders[0];r.fuelLeft=0;
 P.fuel=100;
 put(-30,0);tick();
 assert.match(els.riskAlert.innerHTML,/Ordures sur la route à 30 m/);
 put(-1.2,10);tick();
 assert.equal(P.fuel,96);
 assert(P.v<4&&P.shake>0&&r.comfort<90);
 assert.match(els.toast.innerHTML,/−4 % d'essence/);
 tick();tick();tick();
 assert.equal(P.fuel,96);
 put(4,8);tick();put(1.2,-3);tick();
 assert.equal(P.fuel,92);
});

test('trois passagers sur la selle, puis passage moteur coupé et en poussant',()=>{
 let time=performance.now()+90000;
 const tick=()=>frame(time+=50);
 for(const c of clients.filter(c=>c.state==='wait').slice(0,2)){
  c.dist=400;
  __bl.accept(c,300);
 }
 tick();
 assert.equal(__bl.riders.length,3);
 const seatZ=__bl.riders.map(r=>{
  const p=bodyG.worldToLocal(r.seat.getObjectByName('pelvis').getWorldPosition(new T.Vector3()));
  assert(Math.abs(p.y-1.097)<.025);
  return p.z;
 });
 assert(seatZ[0]-seatZ[1]>.48&&seatZ[1]-seatZ[2]>.48);
 assert(bodyG.getObjectByName('Rallonge arrière').visible);
 const b=BLOCKS[2];
 const put=(d,v)=>Object.assign(P,{x:b.x+d*Math.sin(b.h),z:b.z+d*Math.cos(b.h),h:b.h,v,steer:0});
 put(-3,9);P.fuel=0;P.coasting=true;
 const comfort=__bl.riders[0].comfort;
 for(let i=0;i<14;i++)tick();
 assert(P.coasting&&P.v>6&&dist(P,b)>2);
 assert(P.fuel===0&&__bl.riders[0].comfort>comfort-4);
 put(-1.25,1);P.coasting=false;
 if(__bl.grade()>.02){put(1.25,1);P.h+=Math.PI}
 keys.keydown.forEach(f=>f({code:'KeyZ'}));
 for(let i=0;i<8;i++)tick();
 assert(__bl.walking&&P.fuel===0&&P.v>.2);
 assert.equal(P.block,2);
 assert(__bl.walker.visible&&!rider.visible);
});
