import assert from 'node:assert/strict';
import test from 'node:test';
import {WAITS,retry,download} from '../retry.js';
test('une coupure passagère est rattrapée, une panne durable est signalée',async()=>{
 const slept=[],sleep=async ms=>{slept.push(ms)};let calls=0;
 assert.equal(await retry(async()=>{if(++calls<3)throw Error('réseau');return 'ok'},WAITS,sleep),'ok');
 assert.equal(calls,3);assert.deepEqual(slept,WAITS.slice(0,2));
 calls=0;await assert.rejects(retry(async()=>{calls++;throw Error('coupé')},WAITS,sleep),/coupé/);
 assert.equal(calls,WAITS.length+1);
});
test('un téléchargement coupé ou figé donne une erreur',async()=>{
 let act;
 globalThis.XMLHttpRequest=class{open(){} send(){act(this)} abort(){this.onabort()}};
 try{
  act=x=>{x.status=200;x.response='octets';x.onprogress({loaded:3});x.onload()};
  let seen=0;assert.equal(await download('a',e=>seen=e.loaded),'octets');assert.equal(seen,3);
  act=x=>{x.onprogress({loaded:1});x.onerror()};await assert.rejects(download('b'),/coupé/);
  act=x=>{x.status=404;x.response='';x.onload()};await assert.rejects(download('c'),/coupé/);
  act=()=>{};await assert.rejects(download('d',null,10),/coupé/);
 }finally{delete globalThis.XMLHttpRequest}
});
