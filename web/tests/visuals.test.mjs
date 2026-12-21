import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {sculpt,headwear} from '../faces.js';

const bytes=name=>readFileSync(new URL('../'+name,import.meta.url));

test('les six portraits ont le cadrage attendu par les UV',()=>{
  const png=bytes('sprites/portraits.png');
  assert.equal(png.readUInt32BE(16),1536);
  assert.equal(png.readUInt32BE(20),1024);
});

test('le marché Blender est composé de volumes colorés',()=>{
  const data=bytes('models/marche.glb');
  assert.equal(data.toString('ascii',0,4),'glTF');
  const gltf=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)));
  for(const name of ['Etal','Safran','Lagune','Bissap','Indigo','Sac']){
    const node=gltf.nodes.find(n=>n.name===name);
    const attr=gltf.meshes[node.mesh].primitives[0].attributes;
    const pos=gltf.accessors[attr.POSITION];
    assert.equal(gltf.accessors[attr.COLOR_0].count,pos.count);
    assert(pos.min.every((x,i)=>pos.max[i]-x>.01));
  }
});

test('les têtes ont du relief et les accessoires suivent leur repère',()=>{
  const shapes=new Set();
  for(const id of ['f1','m1','f2','m2','f3']){
    const head=new T.Mesh(sculpt(T,id));
    const {position,rest0}=head.geometry.attributes;
    assert.equal(position.count,rest0.count);
    head.geometry.computeBoundingBox();
    const {min,max}=head.geometry.boundingBox;
    assert(min.z<-.9 && max.z>1.05);
    shapes.add(max.z);
    headwear(T,id,head);
    assert(head.getObjectByName('Coiffure').geometry.attributes.position.array.every(Number.isFinite));
  }
  assert.equal(shapes.size,5);
});
