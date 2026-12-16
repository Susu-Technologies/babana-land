
import * as THREE from 'three';
import * as progress from './progress.js';
import * as save from './save.js';
import * as control from './control.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {dress} from './outfit.js';
import {prepModel} from './look.js';
import {chibify} from './chibi.js';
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
  // Chaque modèle est préparé dès son arrivée (toon + contour, puis gabarit chibi) ; le benskineur de l'accueil (m1) s'affiche sans attendre les autres.
  const prep=(g,n)=>{prepModel(THREE,g);try{chibify(THREE,g,n)}catch(e){console.warn('chibi',n,e)}return g};
  const models=await Promise.all(names.map((n,k)=>loadAsset(n,e=>{got[k]=e.loaded;show()}).then(g=>{prep(g,n);if(n==='m1'&&style==='3d')try{startMascot(THREE,g,clone)||intro?.classList.remove('m3d')}catch(e){console.warn(e);intro?.classList.remove('m3d')}return g})));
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
