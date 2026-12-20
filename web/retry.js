// Un réseau mobile coupe souvent une seule requête : on la relance au lieu de bloquer tout le jeu.
export const WAITS=[500,1500,4000,8000];
export async function retry(task,waits=WAITS,sleep=ms=>new Promise(r=>setTimeout(r,ms))){
 for(let i=0;;i++){
  try{return await task()}
  catch(e){if(i>=waits.length)throw e;await sleep(waits[i])}
 }
}
export const loadScript=src=>retry(()=>new Promise((resolve,reject)=>{
 const s=document.createElement('script');s.src=src;
 s.onload=()=>resolve();s.onerror=()=>{s.remove();reject(new Error(src))};
 document.body.appendChild(s);
}));
