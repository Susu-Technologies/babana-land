import assert from 'node:assert/strict';
import test from 'node:test';
import {WAITS,retry} from '../retry.js';
test('une coupure passagère est rattrapée, une panne durable est signalée',async()=>{
 const slept=[],sleep=async ms=>{slept.push(ms)};let calls=0;
 assert.equal(await retry(async()=>{if(++calls<3)throw Error('réseau');return 'ok'},WAITS,sleep),'ok');
 assert.equal(calls,3);assert.deepEqual(slept,WAITS.slice(0,2));
 calls=0;await assert.rejects(retry(async()=>{calls++;throw Error('coupé')},WAITS,sleep),/coupé/);
 assert.equal(calls,WAITS.length+1);
});
