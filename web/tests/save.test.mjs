import test from 'node:test';
import assert from 'node:assert/strict';
import {SCHEMA,decode,encode} from '../save.js';
import {newCareer} from '../progress.js';
const ids=['bank:a','fuel:b'];
const v1=JSON.stringify({P:{x:4,z:5,money:700,rides:6,rep:4.1,minutes:900,pendingPolice:true},trips:[{i:2,name:'Brice',dest:1,price:300}]});

test('absence de sauvegarde',()=>assert.deepEqual(decode(null,ids),{save:null,bad:false}));
test('une partie version 1 est convertie sans perte',()=>{
 const {save,bad}=decode(v1,ids);
 assert.equal(bad,false);assert.equal(save.schema,SCHEMA);
 assert.equal(save.run.player.money,700);assert.equal(save.run.trips[0].dest,'fuel:b');
 assert.equal(save.run.trips[0].name,'Brice');
 assert.equal(save.career.stats.rides,6);assert.equal(save.career.stats.bestRep,4.1);
 assert.equal('pendingPolice' in save.run.player,false);
});
test('aller-retour version 2',()=>{
 const career=newCareer();career.grade=2;
 const a=encode(null,{career,run:{district:'mvog-mbi',mapVersion:1,player:{x:1,z:2},trips:[]}},1000,()=>'id1');
 assert.equal(a.revision,1);assert.equal(a.saveId,'id1');
 const b=encode(a,{career,run:null},2000,()=>'id2');
 assert.equal(b.revision,2);assert.equal(b.saveId,'id1');
 const {save}=decode(JSON.stringify(b),ids);
 assert.deepEqual(save,JSON.parse(JSON.stringify(b)));
 assert.equal(save.run,null);assert.equal(save.career.grade,2);
});
test('texte illisible, schéma futur ou contenu incohérent',()=>{
 for(const text of [v1.slice(0,40),'null','[]','{}','{"schema":9,"career":{}}','{"schema":2,"career":{"grade":99}}','{"schema":2,"career":{"grade":1},"run":{"player":{"x":"a"}}}'])
  assert.deepEqual(decode(text,ids),{save:null,bad:true},text);
});
test('les statistiques manquantes sont complétées',()=>{
 const {save}=decode('{"schema":2,"saveId":"a","revision":1,"career":{"grade":1,"stats":{"rides":3}},"run":null}',ids);
 assert.equal(save.career.stats.rides,3);assert.equal(save.career.stats.clean,0);assert.deepEqual(save.career.regulars,{});
});
test('le drapeau tutoriel et les bulles vues survivent, les anciennes carrières restent valides',()=>{
 const career={...newCareer(),tutorial:true,seen:{police:1,map:1}};
 const a=encode(null,{career,run:null},1,()=>'t');
 const {save}=decode(JSON.stringify(a),ids);
 assert.equal(save.career.tutorial,true);assert.deepEqual(save.career.seen,{police:1,map:1});
 const old=decode('{"schema":2,"career":{"grade":0,"stats":{"rides":0}},"run":null}',ids).save.career;
 assert.equal('tutorial' in old,false);assert.equal('seen' in old,false);
 assert.equal(decode('{"schema":2,"career":{"grade":0,"tutorial":"oui","seen":[1]},"run":null}',ids).save.career.tutorial,undefined);
});
