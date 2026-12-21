import test from 'node:test';
import assert from 'node:assert/strict';
import {FINE,GRACE,DAY,onDuty,watchStop,fund,raised,bill,split} from '../mairie.js';
const total=g=>g.reduce((s,x)=>s+x.amount,0),steady=()=>.5;

test('les agents travaillent de 7 h à 18 h, tous les jours',()=>{
 for(const [h,on] of [[6.9,false],[7,true],[17.9,true],[18,false],[31,true],[23,false]])assert.equal(onDuty(h*60),on,h+' h');
});
test('le compteur descend à l’arrêt, se fige en roulant, repart une fois sorti',()=>{
 let left=watchStop(GRACE,{inside:true,stopped:true},4);assert.equal(left,6);
 left=watchStop(left,{inside:true,stopped:false},5);assert.equal(left,6);
 left=watchStop(left,{inside:true,stopped:true},20);assert.equal(left,0);
 assert.equal(watchStop(3,{inside:false,stopped:true},1),GRACE);
});
test('le quartier donne 20 % de l’amende par étoile',()=>{
 assert.equal(FINE,25000);
 for(const [rep,sum] of [[1,5000],[3,15000],[3.4,17000],[5,25000]])assert.equal(total(fund(rep,null,steady)),sum);
 for(const rep of [0,9,2.71])assert(total(fund(rep,null,Math.random))<=FINE);
});
test('les dons arrivent dans l’ordre, en une journée au plus',()=>{
 for(const rep of [1,2.7,5])for(const rose of [null,{rides:9,lastComfort:90}])for(let n=0;n<200;n++){
  const gifts=fund(rep,rose,Math.random);
  gifts.forEach((g,i)=>{assert(g.amount>0&&g.amount%50===0,JSON.stringify(g));assert(g.name&&g.text);assert(g.at>0&&g.at<=DAY);assert(!i||g.at>=gifts[i-1].at)});
  assert.equal(raised(gifts,0),0);assert.equal(raised(gifts,DAY),total(gifts));assert(total(gifts)<=FINE);
 }
});
test('Mama Rose donne plus à celui qui l’a souvent portée',()=>{
 const rose=r=>fund(3,r,steady).find(g=>g.name==='Mama Rose')?.amount||0;
 assert.equal(rose(null),0);assert(rose({rides:1,lastComfort:90})>0);
 assert(rose({rides:5,lastComfort:90})>rose({rides:1,lastComfort:90}));
 assert.equal(total(fund(3,{rides:1,lastComfort:90},steady)),15000+rose({rides:1,lastComfort:90}));
});
test('on garde 1 000 FCFA en poche et le propriétaire avance le reste',()=>{
 assert.deepEqual(bill(15000,4000),{own:3000,debt:7000});
 assert.deepEqual(bill(0,0),{own:0,debt:25000});
 assert.deepEqual(bill(25000,900),{own:0,debt:0});
 assert.deepEqual(bill(24500,90000),{own:500,debt:0});
 assert.deepEqual(bill(0,90000),{own:25000,debt:0});
});
test('le collègue est remboursé d’abord, puis la moitié du reste va au propriétaire',()=>{
 assert.deepEqual(split(300,0,10000),{net:150,debt:0,ownerDebt:9850,repaid:150});
 assert.deepEqual(split(300,100,10000),{net:100,debt:0,ownerDebt:9900,repaid:200});
 assert.deepEqual(split(300,0,50),{net:250,debt:0,ownerDebt:0,repaid:50});
 assert.deepEqual(split(300,0,0),{net:300,debt:0,ownerDebt:0,repaid:0});
 assert.deepEqual(split(-50,100,100),{net:-50,debt:100,ownerDebt:100,repaid:0});
});
