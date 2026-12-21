import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const window={};
for(const file of ['mvog-data.js','heights.js'])
 runInNewContext(readFileSync(new URL('../'+file,import.meta.url),'utf8'),{window});
const {MVOG,HEIGHTS}=window;
test('une estimation ou une valeur manquante par empreinte OSM',()=>{
 assert.equal(HEIGHTS.length,MVOG.bld.length);
 assert(HEIGHTS.every(h=>Number.isFinite(h)&&h>=0));
 assert(HEIGHTS.filter(h=>h>0).length>HEIGHTS.length*.75);
 for(const [i,[levels]] of MVOG.bld.entries())if(levels)assert.equal(HEIGHTS[i],0);
});
test('le nord du secteur est du côté de la Poste centrale',()=>{
 const market=MVOG.pois.find(p=>p[0]==='marketplace');
 const post=MVOG.pois.find(p=>p[1]==='Poste Centrale');
 assert(post[3]<market[3]-1000);
 for(const [,,x,z] of [market,post]){
  assert(x>MVOG.elev.x0&&x<MVOG.elev.x1);
  assert(z>MVOG.elev.z0&&z<MVOG.elev.z1);
 }
});
