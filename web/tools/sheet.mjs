// Planche de contrôle : les 5 modèles de face (?raw=1 : sans chibi ; ?anim=Walk_Loop&t=.3 ; ?dress=1 : tenue benskineur sur m1)
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {prepModel} from '../look.js';
import {dress} from '../outfit.js';
const Q = new URLSearchParams(location.search);
const raw = Q.has('raw'), anim = Q.get('anim') || 'Idle_Loop', at = +(Q.get('t') || .5);
let chibify = null; if (Q.has('debug')) window.__chibiDebug = 1; if (Q.has('noscale')) window.__chibiNoScale = 1;
if (!raw) try {chibify = (await import('../chibi.js')).chibify} catch (e) {console.warn(e)}
const W = +(Q.get('w') || 1500), H = +(Q.get('h') || 620);
const rd = new T.WebGLRenderer({antialias: true}); rd.setSize(W, H); rd.setClearColor(0xFFF4DC); document.body.appendChild(rd.domElement);
const sc = new T.Scene();
sc.add(new T.HemisphereLight(0xfff1d6, 0x9a6a40, .62));
const key = new T.DirectionalLight(0xffe2b0, .7); key.position.set(-2, 3, 4); sc.add(key);
const cam = new T.PerspectiveCamera(+(Q.get('fov') || 22), W / H, .1, 60);
if(chibify)await (await import('../faces.js')).loadPortraits(T,'../sprites/portraits.png');
const names = ['f1', 'm1', 'f2', 'm2', 'f3'], L = new GLTFLoader();
const sel = Q.get('only') ? Q.get('only').split(',') : names;
const gap=+(Q.get('gap')||1.15);
let x0 = -(sel.length - 1) / 2 * gap;
for (const role of sel) {
  const n=role==='driver'?'m1':role;
  const g = await L.loadAsync('../models/' + n + '.glb');
  prepModel(T, g); if (chibify) chibify(T, g, n); if (Q.has('debug')) {const bb = new T.Box3().setFromObject(g.scene); console.log(n, JSON.stringify(g.scene.userData.head), 'top', bb.max.y.toFixed(3))}
  const m = clone(g.scene); m.scale.setScalar(1.08);
  if (role==='driver' || Q.has('dress') && n === 'm1') dress(T, m);
  m.traverse(o => {if (o.isMesh) o.frustumCulled = false});
  const mx = new T.AnimationMixer(m), c = g.animations.find(a => a.name === anim);
  if (c) mx.clipAction(c).play(); mx.update(at);
  const grp = new T.Group(); grp.add(m); grp.position.x = x0; x0 += gap; grp.rotation.y = +(Q.get('ry') || 0); sc.add(grp);
  const fl = new T.Mesh(new T.CircleGeometry(.4, 24), new T.MeshBasicMaterial({color: 0xE2652B, transparent: true, opacity: .25})); fl.rotation.x = -Math.PI / 2; fl.position.set(grp.position.x, .002, 0); sc.add(fl);
}
const cy = +(Q.get('cy') || 1), cz = +(Q.get('cz') || 9.5);
cam.position.set(0, cy, cz); cam.lookAt(0, +(Q.get('ly') || cy), 0);
rd.render(sc, cam); document.title = 'ready';
