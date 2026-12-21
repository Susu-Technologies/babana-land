// Un réseau mobile coupe souvent une seule requête : on la relance au lieu de bloquer tout le jeu.
export const WAITS=[500,1500,4000,8000];
export async function retry(task,waits=WAITS,sleep=ms=>new Promise(r=>setTimeout(r,ms))){
 for(let i=0;;i++){
  try{return await task()}
  catch(e){if(i>=waits.length)throw e;await sleep(waits[i])}
 }
}
// Téléchargement d'un modèle. Le chargeur de Three.js ne signale pas une coupure au milieu du fichier :
// le jeu attendait sans fin. Ici, une coupure ou 20 s sans rien recevoir donnent une erreur, que retry relance.
export const download=(url,progress,quiet=20000)=>new Promise((resolve,reject)=>{
 const x=new XMLHttpRequest();let timer;
 const fail=()=>{clearTimeout(timer);reject(new Error('Téléchargement coupé : '+url))};
 const wait=()=>{clearTimeout(timer);timer=setTimeout(()=>x.abort(),quiet)};
 x.open('GET',url);x.responseType='arraybuffer';
 x.onprogress=e=>{wait();progress?.(e)};
 x.onerror=x.onabort=fail;
 x.onload=()=>{if(x.status===200&&x.response){clearTimeout(timer);resolve(x.response)}else fail()};
 wait();x.send();
});
export const loadScript=src=>retry(()=>new Promise((resolve,reject)=>{
 const s=document.createElement('script');s.src=src;
 s.onload=()=>resolve();s.onerror=()=>{s.remove();reject(new Error(src))};
 document.body.appendChild(s);
}));
