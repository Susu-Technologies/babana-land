import test from 'node:test';
import assert from 'node:assert/strict';
import {GRADES,newCareer,record,goal,roseLine} from '../progress.js';
const ride=o=>({type:'ride',earned:300,comfort:90,dest:'bank',haggled:false,regular:null,parcel:false,rep:3,price:300,...o});

test('le plein puis 1 000 FCFA mènent au grade 2',()=>{
 const c=newCareer();
 assert.equal(goal(c).id,'refuel');
 assert.deepEqual(record(c,{type:'refuel'}),{done:['refuel'],promoted:false});
 assert.equal(goal(c).id,'first');
 const r=record(c,ride({earned:1000}));
 assert.deepEqual(r.done,['first','earn']);
 assert.equal(r.promoted,true);assert.equal(c.grade,1);
});
test('un objectif rempli en avance compte',()=>{
 const c=newCareer();
 record(c,ride({earned:1000}));
 assert.equal(c.grade,0);assert.equal(goal(c).id,'refuel');
 assert.equal(record(c,{type:'refuel'}).promoted,true);
});
test('un événement ne fait monter que d’un grade et le suivant rattrape',()=>{
 const c=newCareer();
 for(let i=0;i<3;i++)record(c,ride({earned:1000,dest:'marketplace',haggled:true}));
 record(c,{type:'refuel'});assert.equal(c.grade,1);
 record(c,ride({}));assert.equal(c.grade,2);
});
test('une course est sans plainte à partir de 65 de confort',()=>{
 const c=newCareer();
 record(c,ride({comfort:64}));assert.equal(c.stats.clean,0);
 record(c,ride({comfort:65}));assert.equal(c.stats.clean,1);
});
test('un versement manqué remet la série à zéro, le record reste',()=>{
 const c=newCareer();
 record(c,{type:'day',paid:true});record(c,{type:'day',paid:true});record(c,{type:'day',paid:false});
 assert.equal(c.stats.paidStreak,0);assert.equal(c.stats.bestStreak,2);
});
test('tous les grades sont atteignables et le dernier n’a pas d’objectif',()=>{
 const c=newCareer();
 record(c,{type:'refuel'});record(c,{type:'control',ok:true});
 for(let i=0;i<3;i++)record(c,{type:'day',paid:true});
 for(let i=0;i<20;i++)record(c,ride({earned:1000,dest:'marketplace',haggled:true,regular:'rose',rep:4.5,parcel:i>16}));
 assert.equal(c.grade,GRADES.length-1);assert.equal(goal(c),null);
 assert(c.districts.includes('mokolo'));
});
test('un refus au contrôle ne compte pas',()=>{
 const c=newCareer();record(c,{type:'control',ok:false});assert.equal(c.stats.controls,0);
});
test('Mama Rose se souvient',()=>{
 const c=newCareer(),first=roseLine(undefined);
 record(c,ride({regular:'rose',comfort:95,price:400}));
 assert.deepEqual(c.regulars.rose,{rides:1,lastPrice:400,lastComfort:95});
 const good=roseLine(c.regulars.rose);
 record(c,ride({regular:'rose',comfort:20,price:400}));
 const bad=roseLine(c.regulars.rose);
 assert.equal(new Set([first,good,bad]).size,3);assert.match(good,/400/);
});
