// Benskineur 3D de l'accueil : un clone du modèle m1 habillé comme la planche, rendu en direct
// dans un petit canvas. Il lève le pouce, tourne doucement et regarde un peu vers la souris.
// Le rendu s'arrête et libère son contexte WebGL dès que le joueur lance la partie.
import {dress} from './outfit.js';

// Pouce levé, bras droit plié : rotations locales ajoutées après l'animation (os UE : axe Y le long du membre).
const POSE = {
  upperarm_r: [.25, .8, -.8], lowerarm_r: [1.9, 0, 0], hand_r: [0, 1.4, 0],
  finger: [-1.3, 0, 0], thumb: [0, 0, .4],
};

export function startMascot(T, gltf, clone) {
  const host = document.getElementById('intro'), go = document.getElementById('goSoon');
  if (!host || !go || window.__noMascot) return null;
  let rd;
  try {
    const c = document.createElement('canvas');
    rd = new T.WebGLRenderer({canvas: c, antialias: true, alpha: true});
  } catch (e) {return null}
  const mobile = matchMedia('(max-width:760px)').matches;
  rd.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
  rd.setClearColor(0, 0);
  const cv = rd.domElement;
  cv.className = 'mascot3d'; cv.setAttribute('aria-hidden', 'true');
  const sc = new T.Scene(), cam = new T.PerspectiveCamera(24, .5, .1, 30);
  sc.add(new T.HemisphereLight(0xfff1d6, 0x9a6a40, .62));
  const key = new T.DirectionalLight(0xffe2b0, .7); key.position.set(-2, 3, 4); sc.add(key);
  const rim = new T.DirectionalLight(0xffc93c, .35); rim.position.set(3, 2, -2); sc.add(rim);

  const m = clone(gltf.scene);
  m.scale.setScalar(1.08);
  m.traverse(o => {if (o.isMesh) o.frustumCulled = false});
  dress(T, m);
  const body = new T.Group(); body.add(m); sc.add(body);
  // gabarit réel (chibi : tête ronde, corps court) pour cadrer des claquettes à la casquette
  body.updateMatrixWorld(true);
  const bb = new T.Box3(); m.traverse(o => {if (o.isMesh && o.visible && o.geometry) {o.geometry.computeBoundingBox(); bb.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld))}});
  const tall = isFinite(bb.max.y) ? Math.max(1.2, Math.min(2.2, bb.max.y)) : 1.9, wide = .95; // (la boîte de liaison est en T : largeur de l'idle fixée)

  // Ombre douce sous les pieds (dégradé radial, pas d'aplat)
  const g = document.createElement('canvas'); g.width = g.height = 128;
  const x = g.getContext('2d'), rg = x.createRadialGradient(64, 64, 4, 64, 64, 62);
  rg.addColorStop(0, 'rgba(20,48,31,.55)'); rg.addColorStop(.55, 'rgba(20,48,31,.25)'); rg.addColorStop(1, 'rgba(20,48,31,0)');
  x.fillStyle = rg; x.fillRect(0, 0, 128, 128);
  const shTex = new T.CanvasTexture(g);
  const shadow = new T.Mesh(new T.PlaneGeometry(1.25, .8), new T.MeshBasicMaterial({map: shTex, transparent: true, depthWrite: false}));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = .005; sc.add(shadow);

  const mx = new T.AnimationMixer(m), clip = gltf.animations.find(a => a.name === 'Idle_Loop');
  if (clip) mx.clipAction(clip).play();
  const bones = {};
  m.traverse(o => {if (o.isBone) bones[o.name] = o});
  const fingers = ['index', 'middle', 'ring', 'pinky'].flatMap(f => ['01', '02', '03'].map(k => bones[f + '_' + k + '_r'])).filter(Boolean);
  const thumbs = ['01', '02', '03'].map(k => bones['thumb_' + k + '_r']).filter(Boolean);
  const posed = [bones.upperarm_r, bones.lowerarm_r, bones.hand_r, ...fingers, ...thumbs].filter(Boolean), rest = posed.map(b => b.quaternion.clone());
  const e = new T.Euler(), q = new T.Quaternion();
  const turn = (b, r, w = 1) => {if (!b) return; e.set(r[0] * w, r[1] * w, r[2] * w); q.setFromEuler(e); b.quaternion.multiply(q)};

  const api = {fixRot: null};
  let mouse = 0, look = 0, raf = 0, alive = true, t0 = performance.now(), last = t0;
  const onMove = ev => {mouse = Math.max(-1, Math.min(1, (ev.clientX / innerWidth) * 2 - 1))};
  addEventListener('pointermove', onMove);
  const size = () => {
    const w = cv.clientWidth || 1, h = cv.clientHeight || 1;
    rd.setSize(w, h, false); cam.aspect = w / h;
    // cadrage : corps entier, des claquettes à la casquette
    const t = Math.tan(cam.fov * Math.PI / 360), fit = Math.max((tall + .05) / (2 * t), (wide + .15) / (2 * t * cam.aspect));
    cam.position.set(0, tall * .54, fit * 1.04); cam.lookAt(0, tall * .49, 0); cam.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(size);
  const frame = now => {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000), t = (now - t0) / 1000; last = now;
    posed.forEach((b, i) => b.quaternion.copy(rest[i])); // les os non animés ne cumulent pas la pose
    mx.update(dt);
    // pouce levé (pose additive sur l'idle)
    const w = POSE;
    turn(bones.upperarm_r, w.upperarm_r); turn(bones.lowerarm_r, w.lowerarm_r); turn(bones.hand_r, w.hand_r);
    for (const b of fingers) turn(b, w.finger);
    for (const b of thumbs) turn(b, w.thumb);
    look += (mouse - look) * Math.min(1, dt * 3);
    body.rotation.y = api.fixRot ?? .28 * Math.sin(t * .45) + look * .45 - .12;
    rd.render(sc, cam);
  };
  const stop = () => {
    if (!alive) return;
    alive = false; cancelAnimationFrame(raf); ro.disconnect();
    removeEventListener('pointermove', onMove); go.removeEventListener('click', stop);
    shTex.dispose(); shadow.geometry.dispose(); shadow.material.dispose();
    rd.dispose(); rd.forceContextLoss(); cv.remove();
    window.__mascot = null;
  };
  go.addEventListener('click', stop);
  host.prepend(cv);
  ro.observe(cv); size();
  requestAnimationFrame(t => {cv.classList.add('on'); frame(t)});
  Object.assign(api, {POSE, bones, stop, body, cam, tall, get alive() {return alive}});
  window.__mascot = api;
  return stop;
}
