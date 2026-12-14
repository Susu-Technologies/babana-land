// Carrière du benskineur : grades, objectifs, habitués. Aucun accès à l'écran ni à la scène.
const count=(id,label,stat,target)=>({id,label,target,value:c=>c.stats[stat]});

export const GRADES=[
 {name:'Débutant',vest:0xffe329,perk:'',goals:[
  count('first','Réussis ta première course','rides',1),
  count('refuel','Mets de l’essence dans ta moto','refuels',1),
  count('earn','Gagne 1 000 FCFA avec tes courses','earned',1000)]},
 {name:'Benskineur',vest:0xff8a1f,perk:'Courses plus longues et colis fragiles.',goals:[
  count('market','Dépose un client au marché','market',1),
  count('haggle','Négocie mieux que la première offre','haggled',1),
  count('clean','Fais 3 courses sans plainte','clean',3)]},
 {name:'Habitué du carrefour',vest:0x2fa36b,perk:'Mama Rose te connaît. Elle t’attend au bord de la route.',goals:[
  count('rides','Fais 15 courses','rides',15),
  count('control','Passe un contrôle en règle','controls',1),
  {id:'rose',label:'Fais 3 courses avec Mama Rose',target:3,value:c=>c.regulars.rose?.rides||0}]},
 {name:'Chef de secteur',vest:0x2b6cb8,perk:'Courses longues et clients pressés qui paient mieux.',goals:[
  count('rep','Atteins 4 étoiles de réputation','bestRep',4),
  count('owner','Paie le propriétaire 3 jours de suite','bestStreak',3),
  count('parcel','Porte le colis de Mama Rose à la gare routière','parcels',1)]},
 {name:'Légende de Mvog-Mbi',vest:0x8a3fb0,perk:'Tout le quartier te salue. Mokolo t’attend, il ouvrira bientôt.',goals:[]}
];

export const newStats=()=>({refuels:0,rides:0,earned:0,market:0,haggled:0,clean:0,controls:0,bestRep:0,paidStreak:0,bestStreak:0,parcels:0});
export const newCareer=()=>({grade:0,stats:newStats(),regulars:{},districts:['mvog-mbi']});

const reached=(g,c)=>g.value(c)>=g.target;

export function goal(career){
 const g=GRADES[career.grade].goals.find(g=>!reached(g,career));
 return g?{id:g.id,label:g.label,now:g.value(career),target:g.target}:null;
}

export function record(career,e){
 const s=career.stats,goals=GRADES[career.grade].goals,before=goals.map(g=>reached(g,career));
 if(e.type==='refuel')s.refuels++;
 if(e.type==='control'&&e.ok)s.controls++;
 if(e.type==='day'){s.paidStreak=e.paid?s.paidStreak+1:0;s.bestStreak=Math.max(s.bestStreak,s.paidStreak)}
 if(e.type==='ride'){
  s.rides++;s.earned+=e.earned;s.bestRep=Math.max(s.bestRep,e.rep);
  if(e.comfort>=65)s.clean++;
  if(e.dest==='marketplace')s.market++;
  if(e.haggled)s.haggled++;
  if(e.parcel)s.parcels++;
  if(e.regular)career.regulars[e.regular]={rides:(career.regulars[e.regular]?.rides||0)+1,lastPrice:e.price,lastComfort:Math.round(e.comfort)};
 }
 const done=goals.filter((g,i)=>!before[i]&&reached(g,career)).map(g=>g.id);
 const promoted=goals.length>0&&goals.every(g=>reached(g,career));
 if(promoted){
  career.grade++;
  if(career.grade===GRADES.length-1&&!career.districts.includes('mokolo'))career.districts.push('mokolo');
 }
 return {done,promoted};
}

export function roseLine(regular){
 if(!regular)return 'Mon fils, on me dit que tu roules bien. Moi c’est Mama Rose.';
 if(regular.lastComfort<45)return 'Ah, c’est toi ! La dernière fois, tu as secoué tous mes paniers. Doucement aujourd’hui.';
 return 'Mon benskineur ! La dernière fois c’était '+regular.lastPrice+' francs et tu as bien roulé.';
}
