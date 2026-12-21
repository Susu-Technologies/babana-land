// Budget d'une course : essence, coût, gain. Aucun accès à l'écran ni à la scène.
export const BLOCK_LOSS=4;
export const TANK=9600;      // mètres parcourus avec un plein, seul et sur du plat goudronné
export const PUMP=15;        // FCFA pour 1 % de réservoir à la pompe
const r50=v=>Math.round(v/50)*50,clamp=(v,a,b)=>Math.min(b,Math.max(a,v));

// Réservoir consommé, en %. « rough » : secousses de la piste (0 à 1) ; « slope » : pente dans le sens de la marche.
export const burn=(metres,riders,rough=0,slope=0)=>metres*100/TANK*(1+riders*.15+rough*.14+Math.max(0,slope)*1.2);
// Le même calcul sur un itinéraire complet : la montée cumulée remplace la pente mètre par mètre.
export const fuelNeed=(route,riders=0)=>(route.blocks||0)*BLOCK_LOSS+burn(route.length,riders,route.dirt,route.climb/(route.length||1));
export const fuelCost=percent=>Math.ceil(percent*PUMP/5)*5;
// Le devis peut se tromper un peu : le jeu offre jusqu'à MARGIN % de réservoir au-delà
// (environ 290 m). Ensuite, un détour se paie. « fuelLeft » descend sous zéro pendant la marge.
export const MARGIN=3;
export function debit(requested,trips){
 let free=0;
 for(const r of trips)if(Number.isFinite(r.fuelLeft)){
  const over=requested-Math.max(0,r.fuelLeft),left=MARGIN+Math.min(0,r.fuelLeft);
  free=Math.max(free,Math.min(over,left));
  r.fuelLeft-=requested;
 }
 return requested-free;
}
export const fare=(route,riders=0)=>clamp(r50(100+route.length*.13+route.dirt*route.length*.05+route.climb*2.5-(riders?50:0)),100,600);

// approach : jusqu'au client ; trip : avec lui. « riders » compte ceux qui sont déjà en selle, « seats » les places qu'il prend.
export function budget({approach,trip,price,riders=0,seats=1,fuel=100}){
 const need=(approach?fuelNeed(approach,riders):0)+fuelNeed(trip,riders+seats),cost=fuelCost(need);
 const blocks=(approach?.blocks||0)+(trip.blocks||0);
 // Seule la consommation kilométrique ouvre droit à la marge du devis.
 return {need,blocks,rolling:need-blocks*BLOCK_LOSS,cost,net:price-cost,enough:need<=fuel,left:Math.max(0,fuel-need)};
}
// Le meilleur choix : le gain le plus élevé parmi ce que le réservoir permet, jamais à perte.
export function best(list){
 const ok=list.filter(c=>c.enough&&c.net>0);
 return ok.length?ok.reduce((a,b)=>b.net>a.net?b:a):null;
}
