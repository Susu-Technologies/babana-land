import {fitFace} from './faces.js';
// Tenue du benskineur (planche « benskin ») posée sur un modèle homme cloné :
// casquette bleue à l'envers, gilet fluo à bandes grises sur maillot rouge à col vert et étoile jaune,
// short cargo sombre (le pantalon est coupé au genou, la jambe du corps apparaît), claquettes noires.
// Tout est calculé dans l'espace de liaison du maillage (attribut position), donc suit les os.

const VEST = `#include <color_fragment>
  {
   vec3 q=garment;float edge=abs(q.x);
   vec3 red=vec3(.66,.06,.035),green=vec3(.04,.36,.13),grey=vec3(.50,.53,.52),star=vec3(1.,.80,.12);
   bool front=q.z>0.;
   // ouverture en V du gilet sur le devant
   float open=.012+(q.y-.90)*.2;
   bool jersey=edge>.232||q.y>1.205||q.y<.70||(front&&edge<open&&q.y>.90);
   if(jersey){
     vec3 c=red;
     if(edge>.352||q.y>1.235||q.y<.685)c=green; // bords de manche, col, bas du maillot
     // étoile jaune à cinq branches au milieu de la poitrine
     vec2 p=vec2(q.x,q.y-1.065)/.034;
     float a=atan(p.x,p.y),r=length(p),k=6.2831853/5.;
     float f=cos(k*.5)/cos(mod(a+k*.5,k)-k*.5);
     if(front&&r<mix(.45,1.,pow(max(0.,f-.809)/.191,2.))*1.)c=star;
     diffuseColor.rgb=c;
   }else if(abs(q.y-.795)<.03||abs(q.y-.925)<.03||(q.y>.925&&abs(edge-.162)<.024))
     diffuseColor.rgb=grey;
  }`;
// Le corps n'a pas de jambes sous le pantalon ni de pieds dans les chaussures :
// le bas du pantalon et le dessus de la chaussure prennent la couleur de peau (mollet, pied nu).
const SKIN = 'vec3(.45,.30,.22)';
const SHORTS = `#include <color_fragment>
  if(garment.y<KNEE)diffuseColor.rgb=SKIN;
  else if(garment.y<KNEE+.03)diffuseColor.rgb*=.65; // ourlet
  else if(abs(garment.x)>.17&&garment.y>.44&&garment.y<.58)diffuseColor.rgb*=1.45; // poches cargo`;
const SLIDE = `#include <color_fragment>
  if(!(garment.y<.118&&garment.z>-.02&&garment.z<.10))diffuseColor.rgb=SKIN; // seule la bride reste noire`;
const KNEE = '.42';

// Gabarit chibi : rest0 garde les coordonnées aux proportions d'origine, sur lesquelles les tailles ci-dessus sont réglées.
let SRC = 'position', skinV = SKIN;
function garmentShader(sh, frag, src, skin = SKIN) {
  sh.vertexShader = (src === 'rest0' ? 'attribute vec3 rest0;\n' : '') + 'varying vec3 garment;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n garment = ' + src + ';');
  sh.fragmentShader = 'varying vec3 garment;\n#define KNEE ' + KNEE + '\n#define SKIN ' + skin + '\n' + sh.fragmentShader.replace('#include <color_fragment>', frag);
}

// Rend la liste des matériaux de gilet (leur couleur suit le grade en jeu).
export function dress(T, model, {cap = true} = {}) {
  const vests = [];
  const patch = (m, kind) => {
    const v = m.clone(), src = SRC, skin = skinV;
    if (kind === 'vest') {v.map = null; v.color.setHex(0xe8f23a); vests.push(v); v.onBeforeCompile = sh => garmentShader(sh, VEST, src); v.customProgramCacheKey = () => 'bl-vest-' + src;}
    if (kind === 'shorts') {v.color.setHex(0x272b33); v.onBeforeCompile = sh => garmentShader(sh, SHORTS, src, skin); v.customProgramCacheKey = () => 'bl-shorts-' + src + skin;}
    if (kind === 'slide') {v.color.setHex(0x1d1f22); v.onBeforeCompile = sh => garmentShader(sh, SLIDE, src, skin); v.customProgramCacheKey = () => 'bl-slide-' + src + skin;}
    if (kind === 'skin' && !m.userData.faceShader) v.color.multiplyScalar(.7);
    if (kind === 'sole') {v.color.setHex(0x151515);}
    return v;
  };
  const kindOf = m => /Superhero/i.test(m.name) ? 'skin' : /Tee/i.test(m.name) ? 'vest' : /Pants/i.test(m.name) ? 'shorts' : /Upper/i.test(m.name) ? 'slide' : /Sole/i.test(m.name) ? 'sole' : null;
  const meshes = [];
  model.traverse(o => {if (o.isMesh) meshes.push(o)});
  SRC = meshes.some(o => o.geometry?.attributes.rest0) ? 'rest0' : 'position';
  // mollets et pieds nus de la couleur de la peau du modèle (même assombrissement que la peau)
  skinV = SKIN;
  for (const o of meshes) for (const m of [].concat(o.material)) if (m && /Superhero/i.test(m.name)) {const c = m.color.clone().multiplyScalar(m.userData.faceShader ? 1 : .7); skinV = `vec3(${c.r.toFixed(3)},${c.g.toFixed(3)},${c.b.toFixed(3)})`}
  for (const o of meshes) {
    if (o.name==='Visage'){
      const m=o.material.clone();
      fitFace(T,m,'driver',o.material.expression);
      o.material=m;
      continue;
    }
    if (/^Chain/.test(o.name)) {o.visible = false; continue}
    if (/_ink$/.test(o.name)) continue;
    const one = m => {const k = kindOf(m); return k ? patch(m, k) : m};
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
  }
  if (cap) addCap(T, model);
  return vests;
}

// Casquette bleue portée visière en arrière, accrochée à l'os de la tête dans la pose de liaison.
function addCap(T, model) {
  const head = model.getObjectByName('Head');
  if (!head) return;
  model.traverse(o => {if (o.isSkinnedMesh) o.skeleton.pose()});
  model.updateMatrixWorld(true);
  const blue = new T.MeshToonMaterial({color: 0x2f58b8}), dark = new T.MeshToonMaterial({color: 0x1f3d86});
  const ink = new T.MeshBasicMaterial({color: 0x1b120c, side: T.BackSide});
  const g = new T.Group();
  // Tête chibi (chibi.js) : centre et rayons dans la pose de liaison ; sinon la tête d'origine.
  const hd = model.userData.head, c = hd ? hd.c : [0, 1.5, .008], r = hd ? hd.r : [.152, .158, .175];
  const dome = new T.Mesh(new T.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * .55), blue);
  dome.scale.set(r[0] * 1.06, r[1] * .78, r[2] * 1.07);
  const brim = new T.Mesh(new T.CylinderGeometry(1, 1, .018 * r[0] / .152, 24, 1, false, Math.PI * .5, Math.PI), dark);
  brim.scale.set(r[0] * 1.07, 1, r[2] * 1.15); brim.position.set(0, .012 * r[1] / .158, -r[2] * .6);
  const button = new T.Mesh(new T.SphereGeometry(.018 * r[0] / .152, 8, 6), dark); button.position.y = r[1] * .78;
  g.add(dome, brim, button);
  // Galon, coutures et écusson en relief sur la calotte.
  const gold = new T.MeshLambertMaterial({color:0xffc535});
  const trim = new T.Mesh(new T.TorusGeometry(1,.024,6,32),gold);
  trim.rotation.x=Math.PI/2;
  trim.scale.set(r[0]*1.065,r[2]*1.074,r[0]);
  trim.position.y=.018;g.add(trim);
  for(const sign of [-1,1]){
    const seam=new T.Mesh(new T.TorusGeometry(1,.015,5,22,Math.PI),dark);
    seam.scale.set(r[0]*1.07,r[1]*.79,r[2]);
    seam.rotation.y=sign*.86;g.add(seam);
  }
  const star=new T.Shape();
  for(let k=0;k<10;k++){
    const a=k*Math.PI/5,d=k%2?.042:.088;
    star[k?'lineTo':'moveTo'](Math.sin(a)*d,Math.cos(a)*d);
  }
  star.closePath();
  const badge = new T.Mesh(new T.ExtrudeGeometry(star,{depth:.009,bevelEnabled:false}),gold);
  badge.position.set(0,r[1]*.36,-r[2]*.98);
  badge.rotation.set(.54,Math.PI,0);g.add(badge);
  for (const m of [dome, brim]) {const o = new T.Mesh(m.geometry, ink); o.scale.copy(m.scale).multiplyScalar(1.06); o.position.copy(m.position); o.position.y -= .004; g.add(o)}
  g.traverse(o => {if (o.isMesh) {o.castShadow = true; o.frustumCulled = false}});
  g.name = 'cap';
  // Position dans l'espace du modèle (pose de liaison), puis rattachement à l'os.
  g.position.set(c[0], c[1] + r[1] * .4, c[2] - r[2] * .1); g.rotation.x = -.12;
  const root = model.children[0] || model;
  model.add(g); g.updateMatrixWorld(true);
  head.attach(g);
}
