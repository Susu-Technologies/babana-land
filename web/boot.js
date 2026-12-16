
import * as THREE from 'three';
import * as progress from './progress.js';
import * as save from './save.js';
import * as control from './control.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {dress} from './outfit.js';
import {startMascot} from './mascot.js';
const names=['f1','m1','f2','m2','f3'],sizes=[2511400,1626188,2748872,1662788,2427400],got=names.map(()=>0);
const total=sizes.reduce((a,b)=>a+b,0),go=document.getElementById('goSoon'),txt=document.getElementById('ltxt');
// La barre de progression remplit le bouton Jouer ; les modèles représentent 90 %, la ville le reste.
const progressTo=p=>{go.style.setProperty('--p',p+'%');txt.textContent='Mvog-Mbi se construit… '+p+' %'};
const show=()=>progressTo(Math.round(Math.min(90,got.reduce((a,b)=>a+b,0)/total*90)));
const manager=new THREE.LoadingManager();
if(window.pack)manager.setURLModifier(path=>path.endsWith('colormap.png')?pack.colormap:path);
const loader=new GLTFLoader(manager);
function loadAsset(n,progress){
 if(!window.pack)return loader.loadAsync(url(n),progress);
 const buf=Uint8Array.from(atob(pack[n]),c=>c.charCodeAt(0));
 progress?.({loaded:buf.length});
 return loader.parseAsync(buf.buffer,'');
}
const url=n=>'models/'+n+'.glb';
try{
  // Style choisi (bouton en haut) : 3D cartoon (ombres en aplats + contour) ou 2D carton.
  let style='3d';try{style=localStorage.getItem('bl-style')||'3d'}catch(e){}
  // Place réservée au benskineur 3D de l'accueil, pour que la carte ne saute pas à son arrivée.
  const intro=document.getElementById('intro');
  if(style==='3d'&&intro){try{const c=document.createElement('canvas');if(c.getContext('webgl2')||c.getContext('webgl'))intro.classList.add('m3d')}catch(e){}}
  const grad=new THREE.DataTexture(new Uint8Array([90,90,90,255,175,175,175,255,255,255,255,255]),3,1);grad.minFilter=grad.magFilter=THREE.NearestFilter;grad.needsUpdate=true;
  const ink=new THREE.MeshBasicMaterial({color:0x1b120c,side:THREE.BackSide});
  ink.onBeforeCompile=sh=>{sh.vertexShader=sh.vertexShader.replace('#include <begin_vertex>','vec3 transformed = vec3( position ) + normal * 0.011;')};
  // Chaque modèle est préparé dès son arrivée ; le benskineur de l'accueil (m1) s'affiche sans attendre les autres.
  const prep=g=>{
  // La scène est rendue en sortie linéaire : on garde les couleurs des textures telles quelles.
  g.scene.traverse(o=>{if(o.isMesh){for(const m of[].concat(o.material)){for(const k of['map','emissiveMap'])if(m[k]){m[k].encoding=THREE.LinearEncoding;m[k].needsUpdate=true}m.envMapIntensity=0;if(/Chain|Gold/.test(m.name))m.metalness=.4;else{m.metalness=0;m.color.multiplyScalar(/Superhero/i.test(m.name)?1.6:/Eye/i.test(m.name)?1:1.15)}}}});
  {const add=[];g.scene.traverse(o=>{if(!o.isSkinnedMesh)return;
    o.material=[].concat(o.material).map(m=>{const t=new THREE.MeshToonMaterial({map:m.map||null,color:m.color,gradientMap:grad,transparent:m.transparent,alphaTest:m.alphaTest});t.name=m.name;return t});
    if(o.material.length===1)o.material=o.material[0];
    if(!/^Eye/.test(o.name)){const ol=new THREE.SkinnedMesh(o.geometry,ink);ol.name=o.name+'_ink';ol.bind(o.skeleton,o.bindMatrix);ol.frustumCulled=false;add.push([o.parent,ol])}});
    for(const[p,ol]of add)p.add(ol)}
  return g};
  const models=await Promise.all(names.map((n,k)=>loadAsset(n,e=>{got[k]=e.loaded;show()}).then(g=>{prep(g);if(n==='m1'&&style==='3d')try{startMascot(THREE,g,clone)||intro?.classList.remove('m3d')}catch(e){console.warn(e);intro?.classList.remove('m3d')}return g})));
  const fleet={};
  progressTo(92);txt.textContent='Les motos arrivent… 92 %';
  await Promise.all(['taxi','sedan','van','suv','hatchback-sports','motorcycle'].map(async name=>{
    const {scene}=await loadAsset(name);
    scene.traverse(o=>{
      if(!o.isMesh)return;
      o.castShadow=true;
      for(const m of [].concat(o.material)){
        if(m.map)m.map.encoding=THREE.LinearEncoding;
        m.metalness=0;
      }
    });
    fleet[name]=scene;
  }));
  window.THREE=THREE;window.BL={models,clone,dress:m=>dress(THREE,m),style,fleet,rules:{...progress,...save,...control}};
  const script=document.createElement('script');
  if(window.pack)script.textContent=window.townSource;
  else script.src=window.MVOG?'town.js':'game.js';
  script.onload=()=>{};
  script.onerror=()=>{txt.textContent='Chargement impossible. Recharge la page.'};
  document.body.appendChild(script);if(window.pack)script.onload();
}catch(err){txt.textContent='Échec du chargement • '+err.message;console.error(err)}
