import assert from 'node:assert/strict';
import test from 'node:test';
import {follow} from '../visites.js';
const store=()=>{const m={};return {getItem:k=>m[k]??null,setItem:(k,v)=>m[k]=v}};
test('étapes suivies : jouer, première course, 10 minutes, retour un autre jour',()=>{
 const log=[],s=store();let day='2026-12-20';
 const open=()=>follow({send:p=>log.push(p),store:s,today:()=>day});
 let v=open();v.play();v.tick(5,0);assert.deepEqual(log,['/jouer']);
 v.tick(5,1);v.tick(5,2);assert.deepEqual(log,['/jouer','/premiere-course']);
 for(let i=0;i<240;i++)v.tick(5,2);assert.deepEqual(log.slice(2),['/10-minutes']);
 log.length=0;v=open();v.play();assert.deepEqual(log,['/jouer'],'même jour : pas un retour');
 day='2026-12-21';log.length=0;v=open();v.play();v.play();v.tick(600,3);
 assert.deepEqual(log,['/jouer','/retour','/jouer']);
});
test('stockage refusé : le jeu continue et chaque étape part une fois',()=>{
 const log=[],no=()=>{throw Error('refusé')};
 const v=follow({send:p=>log.push(p),store:{getItem:no,setItem:no}});
 v.play();v.tick(5,1);v.tick(5,1);assert.deepEqual(log,['/jouer','/premiere-course']);
});
