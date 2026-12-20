// Mairie : zones interdites, fourrière et cagnotte du quartier. Aucun accès à l'écran ni à la scène.
export const FINE=25000,GRACE=10,DAY=1440,POCKET=1000;
export const onDuty=minutes=>{const m=minutes%DAY;return m>=7*60&&m<18*60};

// Le compteur ne repart à zéro qu'une fois sorti : avancer par à-coups ne suffit pas.
export function watchStop(left,{inside,stopped},dt){
 if(!inside)return GRACE;
 return stopped?Math.max(0,left-dt):left;
}

const GIVERS=[
 ['Un étudiant','Courage le benskin !'],['La vendeuse de beignets','Tu me déposes toujours bien.'],
 ['Tonton Paul','Mon petit, on est ensemble.'],['Le call-box du carrefour','Prends ça, ça va aller.'],
 ['Aïcha','Tu roules doux, je n’oublie pas.'],['Le syndicat des benskins','Aujourd’hui toi, demain nous.'],
 ['Le coiffeur','La mairie exagère, hein !'],['Maman Thérèse','Que Dieu te garde sur la route.'],
 ['Brice','On dit quoi ? Reprends ta moto.'],['Le pasteur','Le quartier ne te laisse pas.'],
 ['Les élèves du lycée','On a cotisé à la récré.'],['Un taximan','Entre collègues, on se soutient.'],
 ['La braiseuse','Passe manger quand tu sors.'],['Nadège','Tu m’as évité un retard, merci.'],
 ['Le boutiquier','Tu me devais déjà, mais bon.'],['Samuel','Force à toi, mbom.']];
const COLD=['Tu m’as secoué, mais bon.','Roule mieux la prochaine fois.','C’est pour ta mère que je donne.','Prends, et apprends à te garer.'];

const r50=v=>Math.round(v/50)*50;
export function fund(rep,rose,random=Math.random){
 const stars=Math.min(5,Math.max(1,rep)),cold=rep<2.5;
 const gift=rose?.rides?500+500*Math.min(rose.rides,6):0,goal=Math.min(r50(FINE*stars/5),FINE-gift);
 // Plus on est apprécié, plus il y a de donateurs.
 const count=Math.round(4+stars*2),from=Math.floor(random()*GIVERS.length);
 const weights=Array.from({length:count},()=>.5+random()),sum=weights.reduce((a,b)=>a+b,0);
 let part=0,given=0;
 const gifts=weights.map((w,i)=>{
  const [name,text]=GIVERS[(from+i)%GIVERS.length];
  // Arrondir le cumul plutôt que chaque don : le total tombe juste.
  part+=w;const reach=i===count-1?goal:r50(goal*part/sum),amount=reach-given;given=reach;
  return {at:Math.round(DAY*((i+1)/count)**1.4),name,text:cold?COLD[i%COLD.length]:text,amount};
 });
 if(gift)gifts.unshift({at:1,name:'Mama Rose',text:rose.lastComfort<45?'Tu as secoué mes paniers, mais tu restes mon fils.':'Tu roules bien, mon fils.',amount:gift});
 return gifts;
}
export const raised=(gifts,elapsed)=>gifts.reduce((s,g)=>s+(g.at<=elapsed?g.amount:0),0);

// Ce qu'on paie soi-même, en gardant de quoi repartir, et ce que le propriétaire avance.
export function bill(collected,money){
 const due=Math.max(0,FINE-collected),own=Math.min(due,Math.max(0,money-POCKET));
 return {own,debt:due-own};
}
// Ce qu'une course laisse au benskineur une fois ses dettes servies.
export function split(due,debt,ownerDebt){
 if(due<=0)return {net:due,debt,ownerDebt,repaid:0};
 const friend=Math.min(debt,due),owner=Math.min(ownerDebt,Math.ceil((due-friend)/2));
 return {net:due-friend-owner,debt:debt-friend,ownerDebt:ownerDebt-owner,repaid:friend+owner};
}
