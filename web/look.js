// Rendu commun des personnages : matériaux toon en aplats + contour encre (maillage retourné).
// Partagé par le jeu (boot.js) et la planche de contrôle (tools/sheet.html).
export function prepModel(T, g) {
  const grad = new T.DataTexture(new Uint8Array([90,90,90,255,175,175,175,255,255,255,255,255]), 3, 1);
  grad.minFilter = grad.magFilter = T.NearestFilter; grad.needsUpdate = true;
  const ink = new T.MeshBasicMaterial({color: 0x1b120c, side: T.BackSide});
  ink.onBeforeCompile = sh => {sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = vec3( position ) + normal * 0.011;')};
  // La scène est rendue en sortie linéaire : on garde les couleurs des textures telles quelles.
  g.scene.traverse(o => {if (o.isMesh) {for (const m of [].concat(o.material)) {for (const k of ['map', 'emissiveMap']) if (m[k]) {m[k].encoding = T.LinearEncoding; m[k].needsUpdate = true} m.envMapIntensity = 0; if (/Chain|Gold/.test(m.name)) m.metalness = .4; else {m.metalness = 0; m.color.multiplyScalar(/Superhero/i.test(m.name) ? 1.6 : /Eye/i.test(m.name) ? 1 : 1.15)}}}});
  const add = [];
  g.scene.traverse(o => {
    if (!o.isSkinnedMesh) return;
    o.material = [].concat(o.material).map(m => {const t = new T.MeshToonMaterial({map: m.map || null, color: m.color, gradientMap: grad, transparent: m.transparent, alphaTest: m.alphaTest}); t.name = m.name; return t});
    if (o.material.length === 1) o.material = o.material[0];
    if (!/^Eye/.test(o.name)) {const ol = new T.SkinnedMesh(o.geometry, ink); ol.name = o.name + '_ink'; ol.bind(o.skeleton, o.bindMatrix); ol.frustumCulled = false; add.push([o.parent, ol])}
  });
  for (const [p, ol] of add) p.add(ol);
  return g;
}
