
import './compat.js';
import * as THREE from 'three';
import * as progress from './progress.js';
import * as save from './save.js';
import * as control from './control.js';
import * as mairie from './mairie.js';
import * as physics from './physics.js';
import * as money from './budget.js';
import * as risks from './risks.js';
import {prepareScenery} from './scenery.js';
import './heights.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {shopfronts} from './shopfronts.js';
import {loadPortraits} from './faces.js';
import {classicBikes,fitToBike} from './classic-bike.js';
import {makePose} from './pose.js';
import {dress} from './outfit.js';
import {prepModel} from './look.js';
import {chibify} from './chibi.js';
import {startMascot} from './mascot.js';
import {retry,download,loadScript} from './retry.js';
import {follow,vercel} from './visites.js';
const names=['f1','m1','f2','m2','f3'],sizes=[2511400,1626188,2748872,1662788,2427400],got=names.map(()=>0);
const total=sizes.reduce((a,b)=>a+b,0),go=document.getElementById('goSoon'),txt=document.getElementById('ltxt');
// Fréquentation, sur le site en ligne seulement. Les navigateurs pilotés par les tests ne comptent pas.
if(go&&location.protocol==='https:'&&!navigator.webdriver){
  const visit=follow({send:vercel(window,document),store:{getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v)}});
  go.addEventListener('click',()=>{if(go.id==='go')visit.play()});
  setInterval(()=>{const g=window.__bl;if(g?.P.started&&!document.hidden)visit.tick(5,g.P.rides)},5000);
}
// La barre de progression remplit le bouton Jouer ; les modèles représentent 90 %, la ville le reste.
// L'ancien parcours (classic.html) n'a pas ce bouton, seulement une barre.
const bar=document.getElementById('lbar');
let failed=false;
const progressTo=p=>{if(failed)return;if(go)go.style.setProperty('--p',p+'%');if(bar)bar.style.width=p+'%';txt.textContent='Mvog-Mbi se construit… '+p+' %'};
const show=()=>progressTo(Math.round(Math.min(90,got.reduce((a,b)=>a+b,0)/total*90)));
const manager=new THREE.LoadingManager();
if(window.pack)manager.setURLModifier(path=>path.endsWith('colormap.png')?pack.colormap:path);
const loader=new GLTFLoader(manager);
function loadAsset(n,progress){
 if(!window.pack)return retry(()=>download(url(n),progress)).then(data=>loader.parseAsync(data,'models/'));
 // Éviter le tableau intermédiaire de plusieurs millions d'octets sur téléphone.
 const data=atob(pack[n]),buf=new Uint8Array(data.length);
 for(let i=0;i<data.length;i++)buf[i]=data.charCodeAt(i);
 progress?.({loaded:buf.length});
 return loader.parseAsync(buf.buffer,'');
}
const url=n=>'models/'+n+'.glb';
// Dans une fonction : un await hors de toute fonction bloque les anciens navigateurs.
(async()=>{
try{
  // Style choisi (bouton en haut) : 3D cartoon (ombres en aplats + contour) ou 2D carton.
  let style='3d';try{style=localStorage.getItem('bl-style')||'3d'}catch(e){}
  // Place réservée au benskineur 3D de l'accueil, pour que la carte ne saute pas à son arrivée.
  const intro=document.getElementById('intro');
  if(style==='3d'&&intro){try{const c=document.createElement('canvas');if(c.getContext('webgl2')||c.getContext('webgl'))intro.classList.add('mascotPending')}catch(e){}}
  // Chaque modèle est préparé dès son arrivée (toon + contour, puis gabarit chibi) ; le benskineur de l'accueil (m1) s'affiche sans attendre les autres.
  const prep=(g,n)=>{prepModel(THREE,g);try{chibify(THREE,g,n)}catch(e){console.warn('chibi',n,e)}return g};
  const atlas=loadPortraits(THREE);atlas.catch(()=>{}); // l'échec est traité plus bas, à l'attente
  const models=await Promise.all(names.map(async(n,k)=>{
    const g=await loadAsset(n,e=>{got[k]=e.loaded;show()});
    prep(g,n);
    if(n==='m1'&&style==='3d'){
      try{startMascot(THREE,g,clone)}catch(e){console.warn(e)}
      finally{intro?.classList.remove('mascotPending')}
    }
    return g;
  }));
  const fleet={};
  progressTo(92);txt.textContent='Les motos arrivent… 92 %';
  await Promise.all(['marche','taxi','sedan','van','suv','hatchback-sports'].map(async name=>{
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
  await atlas;
  window.THREE=THREE;window.BL={classicBikes,fitToBike,shopfronts,pose:makePose(THREE,fleet.marche),models,clone,dress:m=>dress(THREE,m),style,fleet,prepareScenery,rules:{...progress,...save,...control,...mairie,...money,...risks,...physics}};
  if(window.pack){const script=document.createElement('script');script.textContent=window.townSource;document.body.appendChild(script)}
  else{
   // Sans la carte, la page d'accueil lancerait l'ancien parcours par erreur.
   if(!window.MVOG&&intro)await loadScript('mvog-data.js');
   await loadScript(window.MVOG?'town.js':'game.js');
  }
}catch(err){
  console.error(err);failed=true;
  txt.textContent='Connexion coupée. Vérifie ton réseau, puis réessaie.';
  if(go){go.textContent='Réessayer';go.disabled=false;go.onclick=()=>location.reload()}
}
})();
