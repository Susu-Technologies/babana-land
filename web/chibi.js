import {fitFace,sculpt,headwear} from './faces.js';
// Proportions « chibi » appliquées au chargement des personnages (même rig, mêmes animations) :
// grosse tête ronde, corps court et trapu, mains rondes, visage dessiné (grands yeux, sourire),
// peau brune chaude et vêtements en aplats aux motifs wax / ndop de notre création.
// Le gabarit est « cuit » dans une nouvelle pose de liaison : les os ne portent aucune échelle à l'exécution,
// donc rien ne bouge côté jeu (seatAt, mixer, clones SkeletonUtils, contour encre).

// Échelles locales uniformes (elles se cumulent le long de la chaîne d'os).
const SCALE = {spine_01: .9, neck_01: .71 / .9, Head: 1.62 / .71, thigh_l: .68, thigh_r: .68, foot_l: 1.2 / .68, foot_r: 1.2 / .68,
  upperarm_l: 1 / .9, upperarm_r: 1 / .9, hand_l: 1.13, hand_r: 1.13}; // bras gardés à leur longueur : les mains tiennent le guidon

// Chaque personnage : peau, visage, tenue. Couleurs en sortie linéaire (comme le reste de la scène).
export const LOOKS = {
  f1: {skin: 0x8a4f2e, lash: true, lips: '#8e3b2f', brow: 1, tee: {kind: 'wax', c: ['#E2652B', '#FFC93C', '#14301F', '#FFF4DC']}, pants: 0x14301f, hair: 0x1a120d},
  m1: {skin: 0x7a4428, lash: false, lips: '#6e2f25', brow: 1.25, tee: {kind: 'flat', c: ['#d8342a']}, pants: 0x27324a, hair: 0x15100c},
  f2: {skin: 0x93552f, lash: true, lips: '#a0402f', brow: .95, tee: {kind: 'flat', c: ['#FFC93C']}, pants: 0x2a6bd1, wrap: {kind: 'wax', c: ['#086042', '#ffbd20', '#193833', '#FFF4DC']}, hideGlasses: true},
  m2: {skin: 0x6c3b22, lash: false, lips: '#5f2a20', brow: 1.35, tee: {kind: 'ndop', c: ['#E2652B', '#FFF4DC', '#14301F']}, pants: 0x3a2a1e, hair: 0x15100c},
  f3: {skin: 0x844a2a, lash: true, lips: '#8e3b2f', brow: 1.05, tee: {kind: 'wax', c: ['#1d8f4e', '#d8342a', '#FFC93C', '#FFF4DC']}, pants: 0xd8342a},
};

const hexCss = h => '#' + h.toString(16).padStart(6, '0');

// ------------------------------------------------------------------ motifs de tissu (canvas)
function fabric(T, spec, seed = 1) {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const x = cv.getContext('2d'), [a, b, c, d] = spec.c;
  let r = seed * 9301 + 49297; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  x.fillStyle = a; x.fillRect(0, 0, S, S);
  if (spec.kind === 'wax') {
    // grands ronds concentriques et feuilles, façon pagne wax (dessin original)
    const dot = (cx, cy, rr) => {for (let k = 0; k < 4; k++) {x.fillStyle = [b, c, d, b][k]; x.beginPath(); x.arc(cx, cy, rr * (1 - k * .24), 0, 7); x.fill()}};
    for (const [cx, cy] of [[64, 64], [192, 192], [192, 64], [64, 192]]) {
      if ((cx + cy) % 256 === 0) dot(cx, cy, 46);
      else {x.save(); x.translate(cx, cy); x.rotate(.8); x.fillStyle = c; x.beginPath(); x.ellipse(0, 0, 44, 18, 0, 0, 7); x.fill(); x.strokeStyle = d; x.lineWidth = 4; x.beginPath(); x.moveTo(-40, 0); x.lineTo(40, 0); x.stroke(); x.restore()}
    }
    x.fillStyle = d; for (let k = 0; k < 26; k++) {x.beginPath(); x.arc(rnd() * S, rnd() * S, 3 + rnd() * 4, 0, 7); x.fill()}
  } else if (spec.kind === 'ndop') {
    // toile teinte à motifs géométriques (losanges, croix, lignes en zigzag)
    x.strokeStyle = b; x.fillStyle = b; x.lineWidth = 6;
    for (let gy = 0; gy < 2; gy++) for (let gx = 0; gx < 2; gx++) {
      const cx = 64 + gx * 128, cy = 64 + gy * 128;
      x.beginPath(); x.moveTo(cx, cy - 44); x.lineTo(cx + 44, cy); x.lineTo(cx, cy + 44); x.lineTo(cx - 44, cy); x.closePath(); x.stroke();
      if ((gx + gy) % 2) {x.fillRect(cx - 4, cy - 26, 8, 52); x.fillRect(cx - 26, cy - 4, 52, 8)} else {x.beginPath(); x.arc(cx, cy, 13, 0, 7); x.fill()}
    }
    x.lineWidth = 4;
    for (const y of [0, 128]) {x.beginPath(); for (let k = 0; k <= 16; k++) x.lineTo(k * 16, y + (k % 2 ? 8 : -8)); x.stroke()}
    x.fillStyle = c; for (const [px, py] of [[0, 0], [128, 0], [0, 128], [128, 128]]) {x.beginPath(); x.arc(px, py, 9, 0, 7); x.fill()}
  }
  const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(2, 2); t.encoding = T.LinearEncoding;
  return t;
}

// ------------------------------------------------------------------ cuisson des proportions
export function chibify(T, g, id) {
  const look = LOOKS[id] || LOOKS.m1;
  // Écarter les anciennes pièces remplacées par le visage avant les calculs
  // de voisinage et les clones de la foule. Les os et leurs pistes restent intacts.
  const meshes = [], replaced = [];
  g.scene.traverse(o => {
    if (!o.isSkinnedMesh) return;
    if (/^(Hair|Afro|Headband|Beard|Eyes|Eyebrows|Earring)/.test(o.name) ||
        (look.hideGlasses && /^Glasses/.test(o.name))) replaced.push(o);
    else if (!/_ink$/.test(o.name)) meshes.push(o);
  });
  for (const mesh of replaced) mesh.parent.remove(mesh);
  if (!meshes.length) return g;
  const sk = meshes[0].skeleton, bones = sk.bones, byName = {};
  for (const b of bones) byName[b.name] = b;
  sk.pose(); g.scene.updateMatrixWorld(true);
  const headIdx = bones.indexOf(byName.Head);
  const legIdx = new Set(['thigh_l', 'thigh_r', 'calf_l', 'calf_r'].map(n => bones.indexOf(byName[n])));
  const armIdx = new Set(['upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r'].map(n => bones.indexOf(byName[n])));
  const G = ['getX', 'getY', 'getZ', 'getW'];
  const wOf = (geo, i, set) => {let w = 0; const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight; for (let k = 0; k < 4; k++) if (set.has(si[G[k]](i))) w += sw[G[k]](i); return w};
  const headSet = new Set([headIdx]), neckSet = new Set([bones.indexOf(byName.neck_01)]);
  const skinMesh = meshes.find(o => /^Super/i.test(o.name)) || meshes[0];

  // Boîte de la tête (peau seule) dans l'espace de liaison d'origine
  const sg = skinMesh.geometry, sp = sg.attributes.position, box = new T.Box3();
  for (let i = 0; i < sp.count; i++) if (wOf(sg, i, headSet) > .3) box.expandByPoint(new T.Vector3().fromBufferAttribute(sp, i));
  if (window.__chibiDebug) {const hb = new T.Vector3().setFromMatrixPosition(byName.Head.matrixWorld), nb = new T.Vector3().setFromMatrixPosition(byName.neck_01.matrixWorld);
    const rows = {}; for (let i = 0; i < sp.count; i++) {const y = sp.getY(i), wh = wOf(sg, i, headSet), wn = wOf(sg, i, neckSet); if (y < 1.2) continue; const k = (Math.round(y * 50) / 50).toFixed(2); rows[k] = rows[k] || [0, 0, 0, 0]; rows[k][0]++; rows[k][1] += wh; rows[k][2] += wn; rows[k][3] = Math.max(rows[k][3], sp.getZ(i))}
    console.log(id, 'box', box.min.toArray().map(x => x.toFixed(3)), box.max.toArray().map(x => x.toFixed(3)), 'head', hb.toArray().map(x => x.toFixed(3)), 'neck', nb.toArray().map(x => x.toFixed(3)), JSON.stringify(Object.entries(rows).sort().map(([k, r]) => k + ':' + r[0] + '/' + (r[1] / r[0]).toFixed(2) + '/' + (r[2] / r[0]).toFixed(2) + '/z' + r[3].toFixed(2))))}
  const hc = box.getCenter(new T.Vector3()), hr = box.getSize(new T.Vector3()).multiplyScalar(.5);
  // ellipsoïde cible : tête ronde, un peu plus large que haute vue de face
  const R = new T.Vector3(hr.x * .985, hr.y * .98, hr.z * .92), C = hc.clone().add(new T.Vector3(0, hr.y * .08, -hr.z * .02));

  const v = new T.Vector3(), n = new T.Vector3(), d = new T.Vector3();
  // 1) peau : la tête est ramenée vers l'ellipsoïde (nez, menton, pommettes lissés) ; on garde le déplacement
  const anchors = [], moves = [];
  const order = [skinMesh, ...meshes.filter(o => o !== skinMesh)];
  for (const o of order) {
    const geo = o.geometry, pos = geo.attributes.position, nor = geo.attributes.normal;
    const isSkin = o === skinMesh, inflate = !/Shoe|Chain/.test(o.name);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i); n.fromBufferAttribute(nor, i);
      if (inflate) {const wl = wOf(geo, i, legIdx), wa = wOf(geo, i, armIdx); if (wl + wa > 0) v.addScaledVector(n, .03 * wl + .014 * wa)}
      const wh = wOf(geo, i, headSet);
      if (isSkin && (wh > 0 || wOf(geo, i, neckSet) > 0)) {
        // tout ce qui est au-dessus du bas de l'ellipsoïde devient la tête ronde ; le cou se resserre dessous
        const lo = C.y - R.y * 1.5, hi = C.y - R.y * .98, f = Math.max(0, Math.min(1, (v.y - lo) / (hi - lo)));
        d.copy(v).sub(C).divide(R); const len = d.length() || 1, k = .97 * f * f * (3 - 2 * f);
        if (k <= 0) {pos.setXYZ(i, v.x, v.y, v.z); continue}
        const tgt = d.clone().divideScalar(len).multiply(R).add(C);
        if (k > .3) {anchors.push(v.clone()); moves.push(tgt.clone().sub(v).multiplyScalar(k))}
        v.lerp(tgt, k);
        if (f > .5) rigidHead(geo, i); // tête d'un seul bloc : pas de mélange tête/cou qui étirerait la mâchoire
        n.lerp(d.clone().divideScalar(len).divide(R).normalize(), k).normalize(); nor.setXYZ(i, n.x, n.y, n.z);
      } else if (wh > 0) { // Le foulard suit la peau la plus proche.
        if (wh > .5) rigidHead(geo, i);
        if (/^Wrap/.test(o.name) && v.y > C.y + R.y * .5) v.y = C.y + R.y * .5 + (v.y - C.y - R.y * .5) * .5; // foulard moins haut
        v.addScaledVector(field(v), wh);
      }
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.setAttribute('rest0', pos.clone());
  }
  function rigidHead(geo, i) {
    const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
    si.setXYZW(i, headIdx, 0, 0, 0); sw.setXYZW(i, 1, 0, 0, 0); si.needsUpdate = sw.needsUpdate = true;
  }
  // déplacement de la peau autour d'un point (moyenne pondérée des 6 sommets les plus proches)
  function field(p) {
    const best = [];
    for (let j = 0; j < anchors.length; j++) {
      const dd = anchors[j].distanceToSquared(p);
      if (best.length < 6 || dd < best[best.length - 1][0]) {best.push([dd, j]); best.sort((a, b) => a[0] - b[0]); if (best.length > 6) best.pop()}
    }
    const out = new T.Vector3(); let ws = 0;
    for (const [dd, j] of best) {const w = 1 / (dd + 1e-6); out.addScaledVector(moves[j], w); ws += w}
    if (ws) out.divideScalar(ws);
    // au-delà de 6 cm de la peau, l'effet s'estompe (volume des coiffures conservé)
    const dist = Math.sqrt(best[0]?.[0] ?? 1);
    return out.multiplyScalar(Math.max(0, Math.min(1, 1.4 - dist / .1)));
  }

  // Pose chibi : échelles d'os puis peau calculée sur le CPU (positions dans l'espace du maillage).
  const skinAll = () => {
    g.scene.updateMatrixWorld(true);
    return meshes.map(o => {const p = o.geometry.attributes.rest0, out = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {v.fromBufferAttribute(p, i); o.boneTransform(i, v); out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z}
      return out});
  };
  if (!window.__chibiNoScale) for (const [name, s] of Object.entries(SCALE)) byName[name]?.scale.setScalar(s);
  for (const b of bones) if (/^(index|middle|ring|pinky|thumb)_0[23]/.test(b.name)) b.scale.setScalar(.85); // doigts courts, main ronde
  let out = skinAll();
  // pieds au sol : on descend le bassin de la hauteur gagnée
  let minY = Infinity;
  meshes.forEach((o, k) => {if (/Shoe|Super/i.test(o.name)) for (let i = 1; i < out[k].length; i += 3) minY = Math.min(minY, out[k][i])});
  const pel = byName.pelvis, drop = new T.Vector3(0, -minY, 0);
  const pInv = new T.Matrix4().copy(pel.parent.matrixWorld).invert(), dropLocal = drop.clone().transformDirection(pInv).multiplyScalar(drop.length());
  // transformDirection normalise : on remet la longueur (échelle du parent = 1)
  pel.position.add(minY ? dropLocal : new T.Vector3());
  out = skinAll();
  meshes.forEach((o, k) => {o.geometry.attributes.position.array.set(out[k]); o.geometry.attributes.position.needsUpdate = true; o.geometry.computeBoundingSphere(); o.geometry.computeBoundingBox()});

  // Tête dans la nouvelle pose de liaison (pour la casquette et les chapeaux) : transformation de l'os Head.
  const headNew = C.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(byName.Head.matrixWorld, sk.boneInverses[headIdx]));
  let hs = 1; for (let b = byName.Head; b && b.isBone; b = b.parent) hs *= b.scale.x;
  g.scene.userData.head = {c: headNew.toArray(), r: R.clone().multiplyScalar(hs).toArray()};

  // Nouvelle pose de liaison sans échelle : positions locales multipliées par l'échelle cumulée du parent.
  const cum = new Map();
  const S = b => {if (!b || !b.isBone) return 1; if (!cum.has(b)) cum.set(b, S(b.parent) * b.scale.x); return cum.get(b)};
  const parentS = new Map(bones.map(b => [b, S(b.parent)]));
  for (const b of bones) b.position.multiplyScalar(parentS.get(b));
  for (const b of bones) b.scale.setScalar(1);
  g.scene.updateMatrixWorld(true);
  const done = new Set();
  g.scene.traverse(o => {if (o.isSkinnedMesh && !done.has(o.skeleton)) {done.add(o.skeleton); o.skeleton.calculateInverses()}});
  // Animations : translations des os mises à l'échelle, échelles neutralisées, bassin descendu.
  const pelName = pel.name;
  for (const clip of g.animations) for (const tr of clip.tracks) {
    const [node, prop] = tr.name.split('.'), b = byName[node];
    if (!b) continue;
    if (prop === 'position') {
      const s = parentS.get(b);
      for (let i = 0; i < tr.values.length; i++) tr.values[i] *= s;
      if (node === pelName) for (let i = 0; i < tr.values.length; i += 3) {tr.values[i] += dropLocal.x; tr.values[i + 1] += dropLocal.y; tr.values[i + 2] += dropLocal.z}
    } else if (prop === 'scale') tr.values.fill(1);
  }

  // ---------------------------------------------------------------- peau, visage, tenue
  const recolor = (o, m) => {
    if (/Superhero/i.test(m.name)) {m.color.setHex(look.skin); m.emissive.setHex(look.skin).multiplyScalar(.45); m.userData.faceShader=true} // ombre adoucie sur le visage
    else if (/^M_Tee/.test(m.name) && look.tee) {if (look.tee.kind === 'flat') {m.map = null; m.color.set(look.tee.c[0])} else {m.map = fabric(T, look.tee, id.charCodeAt(1)); m.color.setHex(0xffffff)} m.needsUpdate = true}
    else if (/^M_Wrap/.test(m.name) && look.wrap) {m.map = fabric(T, look.wrap, 7); m.color.setHex(0xffffff); m.needsUpdate = true}
    else if (/^M_Pants/.test(m.name) && look.pants != null) {m.map = null; m.color.setHex(look.pants); m.needsUpdate = true}
  };
  g.scene.traverse(o => {
    if (!o.isMesh) return;
    if (/_ink$/.test(o.name)) return;
    for (const m of [].concat(o.material)) recolor(o, m);
  });
  // Une surface continue pour les expressions. L'ancien relief des orbites et
  // de la bouche crée sinon des plis dans le dessin quand la tête tourne.
  const positions=skinMesh.geometry.attributes.position;
  const radius=R.clone().multiplyScalar(hs);
  for(let i=0;i<positions.count;i++){
    if(wOf(skinMesh.geometry,i,headSet)<.5)continue;
    v.fromBufferAttribute(positions,i).sub(headNew);
    if(v.y<-.7*radius.y)v.y=Math.max(v.y,-.86*radius.y);
    v.multiplyScalar(.82).add(headNew);
    positions.setXYZ(i,v.x,v.y,v.z);
  }
  positions.needsUpdate=true;
  const sphere=sculpt(T,id);
  const skin=new T.MeshLambertMaterial({color:look.skin,emissive:new T.Color(look.skin).multiplyScalar(.45)});
  const bodySkin=skin.clone();
  bodySkin.name=skinMesh.material.name;
  bodySkin.userData.faceShader=true;
  skinMesh.material=bodySkin;
  // L'enveloppe retournée de l'ancienne tête forme des pointes dans la nuque.
  // Ne garder que les triangles de contour du corps, sans modifier la peau.
  const outline=g.scene.getObjectByName(skinMesh.name+'_ink');
  if(outline){
    const original=skinMesh.geometry,edges=[],index=original.index;
    const neck=i=>wOf(original,i,headSet)>0||wOf(original,i,neckSet)>.05;
    for(let k=0;k<(index?index.count:positions.count);k+=3){
      const a=index?index.getX(k):k,b=index?index.getX(k+1):k+1,c=index?index.getX(k+2):k+2;
      if(!neck(a)&&!neck(b)&&!neck(c))edges.push(a,b,c);
    }
    const shell=new T.BufferGeometry();
    for(const [key,attr] of Object.entries(original.attributes))shell.setAttribute(key,attr);
    shell.setIndex(edges);outline.geometry=shell;
  }
  fitFace(T,skin,id);
  const cheeks=new T.Mesh(sphere,skin);
  cheeks.name='Visage';cheeks.position.copy(headNew);cheeks.scale.copy(radius);
  const edge=new T.Mesh(sphere,new T.MeshBasicMaterial({color:0x23130c,side:T.BackSide}));
  edge.name='Visage_ink';edge.scale.setScalar(1.017);cheeks.add(edge);
  // Le pan inférieur du foulard couvre la nuque jusque derrière les oreilles.
  if(id==='f2'){
    const cap=new T.SphereGeometry(1,32,18,0,Math.PI*2,0,Math.PI*.53);
    cap.rotateX(-.75);
    const cloth=fabric(T,look.wrap,7);
    cloth.repeat.set(3,1.8);
    const scarf=new T.Mesh(cap,new T.MeshLambertMaterial({map:cloth,side:T.DoubleSide}));
    scarf.name='Foulard';scarf.scale.set(1.025,1.055,1.06);cheeks.add(scarf);
  }
  headwear(T,id,cheeks);
  g.scene.add(cheeks);byName.Head.attach(cheeks);
  return g;
}
