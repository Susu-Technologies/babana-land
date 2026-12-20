import {test} from 'node:test';
import assert from 'node:assert/strict';
import {STEP,GRAVITY,MAX_SPEED,triangleHeight,gradient,gravity,velocity,steering,freewheel,suspension,REVERSE_DELAY,brakeHeld,reverseSpeed} from '../physics.js';
import {MARGIN,debit,budget,fuelCost} from '../budget.js';

function run(options,v=0,seconds=5){
 for(let i=0;i<seconds/STEP;i++)v=velocity(v,options);
 return v;
}
test('pente signée, pesanteur et roue libre sans moteur',()=>{
 assert.equal(gradient(8,10,8),.25);
 assert(Math.abs(gravity(-.75)-GRAVITY*.6)<1e-12);
 const down={slope:-.08,motor:false};
 assert(run(down)>3);
 assert.equal(run({...down,gas:true}),run(down));
 assert(run({...down,dirt:true})<run(down));
 assert(run({slope:.08})<0);
 assert(run({gas:true,slope:.08})<run({gas:true}));
 assert(run({gas:true,slope:-.08})>run({gas:true}));
});
test('plat, arrêt et maintien au frein dans les deux sens',()=>{
 assert.equal(run({motor:false},3,40),0);
 for(const slope of [-.2,.2])for(const v of [-2,0,10]){
  assert.equal(run({motor:false,brake:true,slope},v),0);
  assert.equal(run({gas:true,brake:true,slope},v),0);
 }
});
test('garder le frein à l’arrêt fait reculer, un simple freinage non',()=>{
 let t=0;for(let i=0;i<1/STEP;i++)t=brakeHeld(t,{brake:true,v:6});
 assert.equal(t,0);
 for(let i=0;i<.6/STEP;i++)t=brakeHeld(t,{brake:true,v:0});
 assert(t>REVERSE_DELAY);
 assert.equal(brakeHeld(t,{brake:true,gas:true,v:0}),0);
 assert.equal(brakeHeld(t,{brake:false,v:-1}),0);
 // Déjà arrêtée : un nouvel appui recule tout de suite. En roulant, il freine d'abord.
 assert(brakeHeld(0,{brake:true,v:0,pressed:true})>REVERSE_DELAY);
 assert.equal(brakeHeld(0,{brake:true,v:6,pressed:true}),0);
 let v=0;for(let i=0;i<2/STEP;i++)v=reverseSpeed(v);
 assert(Math.abs(v+2.2)<1e-9);
 // Frein relâché : la moto s'arrête et tient, en montée comme en descente.
 for(const slope of [-.12,.12])assert.equal(run({brake:true,slope},v),0);
});
test('charge, vitesse terminale et limite en forte descente',()=>{
 assert(run({gas:true,riders:2})<run({gas:true}));
 assert(run({brake:true,riders:2},10,.5)>run({brake:true},10,.5));
 const descent={motor:false,slope:-.06},terminal=run(descent,0,180);
 assert(terminal>8&&terminal<MAX_SPEED);
 assert(Math.abs(velocity(terminal,descent)-terminal)<1e-6);
 assert.equal(run({motor:false,slope:-.7},0,30),MAX_SPEED);
});
test('monter sur demande, franchir une bosse, descendre à l’arrêt ou au frein',()=>{
 assert(!freewheel(false,-.05,0));
 assert(!freewheel(false,-.025,0,true));
 assert(freewheel(false,-.03,0,true));
 assert(freewheel(true,-.025,0));
 assert(freewheel(true,.04,3,true));
 assert(!freewheel(true,-.04,.3,true));
 assert(!freewheel(true,0,0));
 assert(!freewheel(true,.05,.01));
});
test('30 et 120 images par seconde donnent la même trajectoire et la même assiette',()=>{
 function course(fps){
  let v=0,x=0,h=0,steer=0,state;
  for(let i=0;i<fps*6;i++)for(let k=0;k<1/fps/STEP;k++){
   const before=v;
   v=velocity(v,{slope:-.07,gas:i<fps*4,brake:i>=fps*5});
   const t=steering(steer,.35,v,false,false);steer=t.steer;h+=t.yaw*STEP;x+=v*STEP;
   state=suspension(state,{front:-.07*(x+.82),rear:-.07*(x-.86),center:-.07*x,v,yaw:t.yaw,accel:(v-before)/STEP});
   assert(!state.air&&state.height>=state.floor);
  }
  return {v,x,h,steer,state};
 }
 assert.deepEqual(course(30),course(120));
});
test('une crête peut faire décoller, puis la suspension amortit la réception',()=>{
 const relief=x=>Math.max(0,.32-.12*Math.abs(x));
 let s,air=0,compressed=false;
 for(let i=0;i<360;i++){
  const x=-5+i*STEP*14;
  s=suspension(s,{front:relief(x+.82),rear:relief(x-.86),center:relief(x),v:14,yaw:0,accel:0});
  assert(s.height>=s.floor);
  if(s.air)air+=STEP;
  if(s.travel<-.002)compressed=true;
 }
 assert(air>0&&air<.6&&compressed);
 assert(!s.air&&Math.abs(s.travel)<.0001);
});
test('le devis couvre un petit écart, jamais un long détour',()=>{
 const client={fuelLeft:5};
 assert.equal(debit(4,[client]),4);
 const restored=JSON.parse(JSON.stringify(client));
 assert.equal(debit(3,[restored]),1); // 1 % encore prévu, 2 % offerts
 assert.equal(debit(3,[restored]),2); // dernier 1 % offert, puis plein tarif
 assert.equal(debit(10,[restored]),10);
 assert.equal(debit(1,[]),1);
});
test('rouler par petits pas offre exactement la marge, même à deux clients',()=>{
 const a={fuelLeft:2},b={fuelLeft:2};let used=0;
 for(let i=0;i<2000;i++)used+=debit(.01,[a,b]);
 assert(Math.abs(20-used-MARGIN)<1e-6,String(used));
});
test('contact sur le triangle et hors chaussée',()=>{
 const p=[1,0,1, 3,2,1, 1,4,3];
 assert.equal(triangleHeight(p,0,3,6,1.5,1.5),1.5);
 assert.equal(triangleHeight(p,0,3,6,3,3),-Infinity);
 assert.equal(triangleHeight(p,0,0,6,1,1),-Infinity);
});
test('la comparaison couvre aussi le trajet vers le client',()=>{
 const trip={length:500,dirt:0,climb:3},approach={length:125,dirt:1,climb:4};
 const near=budget({trip,price:250}),far=budget({approach,trip,price:250});
 assert(far.need>near.need&&far.net<near.net);
 assert.equal(far.cost,fuelCost(far.need));
});
