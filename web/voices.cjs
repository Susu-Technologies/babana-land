const assert=require('node:assert/strict');
const s=require('node:fs').readFileSync('town.js','utf8');
const vm=require('node:vm');
const {voices,nearPlace,adviceText}=vm.runInNewContext(s.slice(s.indexOf('const voices='),s.indexOf('function roadReminder'))+';({voices,nearPlace,adviceText})',{
 esc:x=>x,directions:()=>({start:'Continue tout droit sur la rue 4.007',steps:[{distance:38,place:'Marché Mvog-Mbi',turn:'Tourne à gauche',road:' sur la rue 4.018'}]})
});
assert.equal(nearPlace('Marché Mvog-Mbi'),'près du Marché Mvog-Mbi');
assert.equal(nearPlace('Université de Yaoundé'),'près de l’Université de Yaoundé');
assert.equal(nearPlace('Pharmacie du Centre'),'près de la Pharmacie du Centre');
const replies=voices.map(v=>adviceText({gain:12,short:{length:58},access:0},{},true,v));
assert.equal(new Set(replies).size,5);
for(const answer of replies){
 assert(answer.includes('près du Marché Mvog-Mbi')&&answer.includes('38 m')&&answer.includes('à gauche')&&answer.includes('12 m'));
 console.log(answer);
}
