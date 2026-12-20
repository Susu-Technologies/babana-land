// Fréquentation du site, lue dans l'onglet Analytics du projet Vercel. Ni cookie, ni donnée personnelle.
// Chaque étape apparaît comme une page : /jouer, /retour, /premiere-course, /10-minutes.
export function vercel(win,doc){
 win.va=win.va||function(){(win.vaq=win.vaq||[]).push(arguments)};
 const s=doc.createElement('script');s.defer=true;s.src='/_vercel/insights/script.js';s.onerror=()=>{};doc.head.appendChild(s);
 return path=>win.va('pageview',{path,route:path});
}
export function follow({send,store,today=()=>new Date().toISOString().slice(0,10)}){
 const read=k=>{try{return store.getItem(k)}catch(e){return null}},write=(k,v)=>{try{store.setItem(k,v)}catch(e){}};
 const sent={};
 const once=path=>{if(sent[path]||read('bl-vu'+path))return;sent[path]=1;write('bl-vu'+path,'1');send(path)};
 let seconds=0;
 return {
  play(){
   const day=today(),first=read('bl-jour');
   send('/jouer');
   if(!first)write('bl-jour',day);
   // Revenu un autre jour : une fois par jour de retour.
   else if(first!==day&&read('bl-retour')!==day){write('bl-retour',day);send('/retour')}
  },
  tick(dt,rides){seconds+=dt;if(rides>0)once('/premiere-course');if(seconds>=600)once('/10-minutes')}
 };
}
