// Contrôles de police : règles visibles et prévisibles, sans tirage au sort.
export function inspect({riders,speed}){
 const reason=riders>2?'Trois passagers sur une moto, c’est une surcharge.':speed>11?'Tu es arrivé trop vite sur le barrage.':'';
 return {ok:!reason,reason,fine:reason?500:0};
}
export const bargain=rep=>rep>=3?250:400;
// Les équipes tournent toutes les deux heures de jeu.
export const manned=(index,minutes)=>(Math.floor(minutes/120)+index)%2===0;
