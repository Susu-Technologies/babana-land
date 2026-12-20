import assert from 'node:assert/strict';
import test from 'node:test';
import {debit,BLOCK_LOSS,TANK,best,budget,burn,fare,fuelCost,fuelNeed} from '../budget.js';
import {blocksOn,onBlock,LURK,RISK,lurk,night,riskOn,risksOn,stolen} from '../risks.js';

const flat=length=>({length,dirt:0,climb:0});
test('un plein tient la distance annoncée et les clients pèsent',()=>{
 assert.equal(burn(TANK,0),100);
 assert(fuelNeed(flat(1000),1)>fuelNeed(flat(1000),0));
 assert(fuelNeed({length:1000,dirt:1,climb:30})>fuelNeed(flat(1000)));
});
test('le budget annoncé est ce que la moto consomme vraiment',()=>{
 // Même trajet, roulé mètre par mètre : 600 m de goudron plat, puis 400 m de piste à 5 %.
 let used=0;for(let i=0;i<1000;i++)used+=burn(1,1,i<600?0:1,i<600?0:.05);
 assert(Math.abs(used-fuelNeed({length:1000,dirt:.4,climb:20},1))<1e-9);
});
test('une course ordinaire laisse un gain, même avec l’approche',()=>{
 for(const m of [250,434,900,1400]){
  const trip=flat(m),b=budget({approach:flat(100),trip,price:fare(trip)});
  assert(b.net>0,m+' m : '+b.net);assert.equal(b.net,fare(trip)-fuelCost(b.need));
 }
});
test('le meilleur choix tient compte du réservoir et refuse une perte',()=>{
 const far={id:'loin',...budget({trip:flat(1400),price:500,fuel:10})},near={id:'près',...budget({trip:flat(300),price:150,fuel:10})};
 assert.equal(far.enough,false);assert.equal(best([far,near]).id,'près');
 assert.equal(best([{enough:true,net:-20},{enough:false,net:300}]),null);assert.equal(best([]),null);
});
test('les zones suivent l’heure',()=>{
 assert(riskOn({kind:'dark'},1300)&&riskOn({kind:'dark'},60)&&!riskOn({kind:'dark'},600));
 assert(riskOn({kind:'school'},600)&&!riskOn({kind:'school'},1200)&&riskOn({kind:'holes'},0));
 assert(Object.values(RISK).every(r=>r.icon&&r.name&&r.advice));
 const zones=[{kind:'dark',x:0,z:0,r:20},{kind:'holes',x:100,z:0,r:20}],path=[{x:5,z:5},{x:90,z:3}];
 assert.equal(risksOn(path,zones,1300).length,2);assert.equal(risksOn(path,zones,600).length,1);
});
test('avancer par à-coups n’efface pas le temps passé dans un coin sombre',()=>{
 let left=lurk(LURK,{inside:true,slow:true},3);left=lurk(left,{inside:true,slow:false},9);assert.equal(left,LURK-3);
 assert.equal(lurk(left,{inside:false,slow:true},1),LURK);assert.equal(lurk(1,{inside:true,slow:true},9),0);
});
test('un vol reste limité et une nuit ne change pas à minuit',()=>{
 assert.deepEqual([stolen(0),stolen(1000),stolen(90000),stolen(-5)],[0,300,2000,0]);
 assert.equal(night(1430),night(1450));assert.notEqual(night(1430),night(2870));
});

test('une traversée par bande, même entre deux sommets ou en plusieurs pas',()=>{
 const b={x:0,z:0,h:Math.PI/2,r:1.15,road:{w:12}};
 const count=(xs,z=0)=>blocksOn(xs.map(x=>({x,z})),[b]);
 assert(onBlock(b,0,6));
 assert.equal(count([-5,5],6),1);
 assert.equal(count([-5,5],7),0);
 assert.equal(count([-2,-1,0,0,1,1.3,1,2]),1);
 assert.equal(count([-5,0,2,0,-5]),2);
 assert.equal(blocksOn([{x:0,z:0},{x:3,z:0}],[b],b),0);
});
test('les sacs se paient sur les deux trajets, hors marge kilométrique',()=>{
 const approach={...flat(120),blocks:1},trip={...flat(600),blocks:2};
 const clean=budget({approach:flat(120),trip:flat(600),price:300});
 const b=budget({approach,trip,price:300,fuel:clean.need+11});
 assert.equal(BLOCK_LOSS,4);
 assert.equal(b.blocks,3);
 assert.equal(b.need,clean.need+12);
 assert.equal(b.cost,clean.cost+180);
 assert.equal(b.net,clean.net-180);
 assert.equal(b.enough,false);
 const account={fuelLeft:b.rolling};
 assert(Math.abs(debit(clean.need+2,[account])-clean.need)<1e-9);
 assert.equal(fuelNeed(trip,2),fuelNeed(flat(600),2)+8);
});
