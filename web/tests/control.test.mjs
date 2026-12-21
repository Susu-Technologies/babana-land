import test from 'node:test';
import assert from 'node:assert/strict';
import {inspect,bargain,manned} from '../control.js';
test('deux passagers à allure calme : en règle',()=>assert.deepEqual(inspect({riders:2,speed:11}),{ok:true,reason:'',fine:0}));
test('surcharge et vitesse donnent une amende de 500',()=>{
 for(const c of [{riders:3,speed:2},{riders:0,speed:11.1}]){const r=inspect(c);assert.equal(r.ok,false);assert.equal(r.fine,500);assert(r.reason)}
});
test('une bonne réputation fait baisser l’amende',()=>{assert.equal(bargain(3),250);assert.equal(bargain(2.9),400)});
test('un barrage sur deux est tenu, et la relève tourne',()=>{
 assert.notEqual(manned(0,360),manned(1,360));assert.notEqual(manned(0,360),manned(0,480));
});
