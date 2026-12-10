import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildEstate } from './estate.js';
import { VOID_DECK, FLOOR_H, FLOORS, LIFT_TARGET, POLE_FLOOR, ease, floorY, liftFloorAt, liftClimbDuration } from './routes.js';

const W = 12;
const D = 4;
const FRONT = D / 2;
const H = VOID_DECK + FLOORS * FLOOR_H;
const CORE_X = 7;
const POLE_X = -2.8;
const GIFT = 0.7;
const START = new THREE.Vector3(3.2, GIFT / 2, 5.2);
const COLORS = {
  facade: 0xf6ead6, ledge: 0xffffff, stripe: 0x3cc0ad, roof: 0xd63a31, core: 0xff9f80, coreLit: 0xffc83d,
  deck: 0x4b5a7a, pillar: 0xe9dcc4, glassDark: 0x5b6b9a, lit: 0xffc83d, curtain: 0x1f8a4c, pole: 0xc98a4b,
  snow: 0xffffff, tree: 0x1f8a4c, gift: 0xd63a31, ribbon: 0xffc83d
};

function toonRamp() {
  const data = new Uint8Array([90, 170, 255]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function labelTexture(lines, { w = 512, h = 256, bg = null, fg = '#fff', font = 'Fredoka' } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  lines.forEach(([text, size, y]) => { g.font = `700 ${size}px ${font}, Nunito, system-ui, sans-serif`; g.fillText(text, w / 2, y); });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function mountScene(stage, { reducedMotion = false, onLiftFloor, onEnding } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.className = 'scene3d';
  canvas.setAttribute('aria-hidden', 'true');
  stage.prepend(canvas);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x5b4f9e, 60, 190);
  const camera = new THREE.PerspectiveCamera(35, 2, 0.1, 260);
  const ramp = toonRamp();
  const glow = glowTexture();
  const glowMat = (color, opacity = 0.9) => new THREE.SpriteMaterial({ map: glow, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  const mats = new Map();
  const toon = (color) => {
    if (!mats.has(color)) mats.set(color, new THREE.MeshToonMaterial({ color, gradientMap: ramp }));
    return mats.get(color);
  };
  const box = (w, h, d, color, x, y, z, parent = scene) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon(color));
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  scene.add(new THREE.HemisphereLight(0xb7c4ff, 0x5a4a9a, 1.35));
  const lamp = new THREE.PointLight(0xffb86b, 30, 14, 1.6);
  lamp.position.set(2, 1.1, 4);
  scene.add(lamp);
  const sun = new THREE.DirectionalLight(0xdfe8ff, 1.9);
  sun.position.set(-14, 22, 16);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 18, bottom: -6, near: 1, far: 70 });
  sun.shadow.bias = -0.0008;
  scene.add(sun);

  const ground = new THREE.Mesh(new THREE.CircleGeometry(110, 64), toon(COLORS.snow));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  for (const [x, z, s] of [[-9, 6, 2.2], [10.5, 5, 1.6], [-12, -3, 3], [13, -4, 2.6], [0, 9, 1.4]]) {
    const mound = new THREE.Mesh(new THREE.SphereGeometry(s, 16, 10), toon(COLORS.snow));
    mound.scale.y = 0.35;
    mound.position.set(x, 0, z);
    mound.receiveShadow = true;
    scene.add(mound);
  }

  // Void deck: open ground floor with pillars around a darker recess.
  box(W - 0.8, VOID_DECK, D - 0.9, COLORS.deck, 0, VOID_DECK / 2, -0.2);
  for (let x = -5.6; x <= 5.7; x += 2.8) box(0.45, VOID_DECK, 0.45, COLORS.pillar, x, VOID_DECK / 2, FRONT - 0.3);

  const slab = box(W, FLOORS * FLOOR_H, D, COLORS.facade, 0, VOID_DECK + (FLOORS * FLOOR_H) / 2, 0);
  slab.castShadow = true;
  for (let f = 1; f <= FLOORS + 1; f++) box(W + 0.3, 0.12, 0.5, COLORS.ledge, 0, floorY(f), FRONT + 0.1);
  box(0.32, FLOORS * FLOOR_H, 0.12, COLORS.stripe, 0, VOID_DECK + (FLOORS * FLOOR_H) / 2, FRONT + 0.06);
  box(0.32, FLOORS * FLOOR_H, 0.12, COLORS.stripe, -W / 2 + 0.16, VOID_DECK + (FLOORS * FLOOR_H) / 2, FRONT + 0.06);
  box(W + 0.4, 0.5, D + 0.4, COLORS.roof, 0, H + 0.25, 0);
  box(2.4, 1.3, 1.6, 0xb9c6dd, -3.5, H + 1.1, -0.4);

  const roofSign = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), new THREE.MeshBasicMaterial({ map: labelTexture([['BLK 1225', 150, 128]], { w: 1024, h: 256 }), transparent: true }));
  roofSign.position.set(2.5, H + 1.15, FRONT - 0.2);
  scene.add(roofSign);
  box(4.2, 1.15, 0.12, COLORS.roof, 2.5, H + 1.1, FRONT - 0.3);

  const gable = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2), new THREE.MeshBasicMaterial({ map: labelTexture([['1225', 230, 140]], { w: 512, h: 300, fg: '#d63a31' }), transparent: true }));
  gable.position.set(-W / 2 - 0.01, H - 1.6, 0);
  gable.rotation.y = -Math.PI / 2;
  scene.add(gable);

  // Windows are one instanced mesh so lights can flick on and off cheaply.
  const cols = 8;
  const winGeo = new THREE.BoxGeometry(0.72, 0.5, 0.06);
  const windows = new THREE.InstancedMesh(winGeo, new THREE.MeshBasicMaterial(), cols * FLOORS);
  const tmp = new THREE.Object3D();
  const winColors = [new THREE.Color(COLORS.glassDark), new THREE.Color(COLORS.lit), new THREE.Color(COLORS.curtain)];
  let wi = 0;
  for (let f = 1; f <= FLOORS; f++) {
    for (let c = 0; c < cols; c++) {
      const x = -4.9 + c * 1.4;
      tmp.position.set(x, floorY(f) + 0.52, FRONT + 0.02);
      tmp.updateMatrix();
      windows.setMatrixAt(wi, tmp.matrix);
      windows.setColorAt(wi, winColors[(f * 7 + c * 3) % 5 === 0 ? 2 : (f + c) % 3 === 0 ? 1 : 0]);
      wi++;
    }
  }
  scene.add(windows);
  const haloGeo = new THREE.PlaneGeometry(1.5, 1.2);
  const halos = new THREE.InstancedMesh(haloGeo, new THREE.MeshBasicMaterial({ map: glow, color: COLORS.lit, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), windows.count);
  const lit = new Array(windows.count).fill(false);
  function setWindow(i, on, color) {
    windows.setColorAt(i, color);
    lit[i] = on;
    windows.getMatrixAt(i, tmp.matrix);
    tmp.matrix.decompose(tmp.position, tmp.quaternion, tmp.scale);
    tmp.position.z = FRONT + 0.07;
    tmp.scale.setScalar(on ? 1 : 0);
    tmp.updateMatrix();
    halos.setMatrixAt(i, tmp.matrix);
  }
  { const c = new THREE.Color(); for (let i = 0; i < windows.count; i++) { windows.getColorAt(i, c); setWindow(i, c.equals(winColors[1]), c.clone()); } }
  scene.add(halos);
  const order = [...Array(windows.count).keys()].sort((a, b) => ((a * 7919) % 97) - ((b * 7919) % 97));
  let turnout = -1;
  function lightTurnout(n) {
    // During a round every vote switches on a few more flats.
    order.forEach((idx, k) => setWindow(idx, k < n * 4, winColors[k < n * 4 ? 1 : 0]));
    windows.instanceColor.needsUpdate = true;
    halos.instanceMatrix.needsUpdate = true;
  }

  // Lift core with a glass slot so the car is visible climbing.
  const core = box(2, H + 1.2, 2.6, COLORS.core, CORE_X, (H + 1.2) / 2, 0);
  box(1.1, H - 0.2, 0.05, 0x2b3552, CORE_X, (H - 0.2) / 2 + 0.1, 1.31);
  const liftCar = box(0.9, 0.82, 0.22, 0xb9c6dd, CORE_X, 0.45, 1.45);
  const liftSign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.5), new THREE.MeshBasicMaterial({ map: labelTexture([['LIFT A', 140, 128]], { w: 512, h: 256, fg: '#1d2a44' }), transparent: true }));
  liftSign.position.set(CORE_X, H + 0.7, 1.32);
  scene.add(liftSign);

  // Laundry poles sticking out of flats, with clothes that sway.
  const clothes = [];
  const clothColors = [0xffffff, 0x3fa9f5, 0xff8fa3, 0xffc83d, 0x1f8a4c, 0xd63a31];
  const poleGeo = new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6);
  poleGeo.rotateX(Math.PI / 2);
  let heroShorts = null;
  const poleSpots = [[POLE_X, POLE_FLOOR], [-4.9, 3], [1.4, 5], [4.2, 2], [-0.7, 9], [3.5, 8], [-4.2, 6]];
  poleSpots.forEach(([x, f], i) => {
    const y = floorY(f) + 0.85;
    const p = new THREE.Mesh(poleGeo, toon(COLORS.pole));
    p.position.set(x, y, FRONT + 1.15);
    p.castShadow = true;
    scene.add(p);
    for (let k = 0; k < 2; k++) {
      const shirt = k === 0;
      const g = new THREE.BoxGeometry(shirt ? 0.55 : 0.45, shirt ? 0.6 : 0.42, 0.04);
      g.translate(0, -(shirt ? 0.3 : 0.21), 0);
      const cloth = new THREE.Mesh(g, toon(clothColors[(i * 2 + k) % clothColors.length]));
      cloth.position.set(x, y - 0.02, FRONT + 0.7 + k * 0.85);
      cloth.rotation.y = Math.PI / 2;
      cloth.castShadow = true;
      cloth.userData.phase = i * 1.3 + k;
      scene.add(cloth);
      if (i === 0 && k === 1) { heroShorts = cloth; cloth.material = toon(0x3fa9f5); }
      else clothes.push(cloth);
    }
  });

  // Fairy lights along the roof edge.
  const bulbs = [];
  const bulbGeo = new THREE.SphereGeometry(0.09, 8, 6);
  const bulbColors = [0xffc83d, 0xd63a31, 0x3cc0ad, 0xffffff];
  for (let i = 0; i < 26; i++) {
    const b = new THREE.Mesh(bulbGeo, new THREE.MeshBasicMaterial({ color: bulbColors[i % 4] }));
    b.position.set(-W / 2 + 0.2 + i * ((W - 0.4) / 25), H + 0.02 - Math.sin((i % 5) / 4 * Math.PI) * 0.12, FRONT + 0.22);
    scene.add(b);
    const halo = new THREE.Sprite(glowMat(bulbColors[i % 4], 0.8));
    halo.scale.setScalar(0.7);
    b.add(halo);
    bulbs.push(b);
  }

  for (const [x, z, s] of [[-8.6, 3.2, 1.1], [10, 2.6, 0.9], [-9.8, -1.5, 0.8], [9.4, -2.2, 1.2]]) {
    const tree = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.2 - k * 0.3, 1.3, 8), toon(COLORS.tree));
      cone.position.y = 0.9 + k * 0.75;
      cone.castShadow = true;
      tree.add(cone);
    }
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshBasicMaterial({ color: COLORS.ribbon }));
    star.position.y = 3.05;
    tree.add(star);
    const starGlow = new THREE.Sprite(glowMat(COLORS.ribbon, 0.8));
    starGlow.scale.setScalar(1.3);
    star.add(starGlow);
    tree.position.set(x, 0, z);
    tree.scale.setScalar(s);
    scene.add(tree);
  }

  const gift = new THREE.Group();
  box(GIFT, GIFT, GIFT, COLORS.gift, 0, 0, 0, gift);
  box(GIFT + 0.02, GIFT + 0.02, 0.1, COLORS.ribbon, 0, 0, 0, gift);
  box(0.1, GIFT + 0.02, GIFT + 0.02, COLORS.ribbon, 0, 0, 0, gift);
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.045, 6, 12), toon(COLORS.ribbon));
  bow.position.y = GIFT / 2 + 0.08;
  gift.add(bow);
  const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.45, 4), toon(0x1d2a44));
  hook.position.y = GIFT / 2 + 0.22;
  hook.visible = false;
  gift.add(hook);
  gift.position.copy(START);
  scene.add(gift);

  // Little cast for the endings: Santa (who keeps losing the parcel) and the auntie (who keeps finding it).
  function person({ body, head = 0xffd7b5, extra }) {
    const g = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.7, 10), toon(body));
    torso.position.y = 0.45;
    g.add(torso);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), toon(head));
    h.position.y = 0.98;
    g.add(h);
    extra(g);
    g.traverse((m) => { m.castShadow = true; });
    g.scale.setScalar(0);
    scene.add(g);
    return g;
  }
  const santa = person({ body: COLORS.roof, extra: (g) => {
    box(0.62, 0.08, 0.62, 0x1d2a44, 0, 0.42, 0, g);
    const beard = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), toon(0xffffff));
    beard.position.set(0, 0.88, 0.1);
    g.add(beard);
    const hatS = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 10), toon(COLORS.roof));
    hatS.position.y = 1.3;
    hatS.rotation.z = 0.3;
    g.add(hatS);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), toon(0xffffff));
    pom.position.set(-0.13, 1.5, 0);
    g.add(pom);
  } });
  const auntie = person({ body: 0xe0457b, extra: (g) => {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), toon(0x3a3a48));
    bun.position.set(0, 1.18, -0.05);
    g.add(bun);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon(0x3a3a48));
    hair.position.y = 1.0;
    g.add(hair);
    box(0.5, 0.06, 0.5, 0xffc83d, 0, 0.12, 0, g);
  } });
  const barrier = new THREE.Group();
  for (let i = 0; i < 5; i++) box(0.36, 0.22, 0.12, i % 2 ? 0x1d2a44 : COLORS.ribbon, CORE_X - 0.72 + i * 0.36, 0.7, 1.45, barrier);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.5), new THREE.MeshBasicMaterial({ map: labelTexture([['UPGRADING', 86, 128]], { w: 512, h: 256, bg: '#ffc83d', fg: '#1d2a44' }) }));
  sign.position.set(CORE_X, 1.35, 1.46);
  barrier.add(sign);
  barrier.visible = false;
  scene.add(barrier);

  const sleigh = new THREE.Group();
  box(1.3, 0.45, 0.7, COLORS.roof, 0, 0, 0, sleigh);
  box(1.6, 0.06, 0.08, COLORS.ribbon, 0.1, -0.3, 0.28, sleigh);
  box(1.6, 0.06, 0.08, COLORS.ribbon, 0.1, -0.3, -0.28, sleigh);
  box(0.42, 0.5, 0.42, COLORS.roof, -0.2, 0.45, 0, sleigh);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), toon(0xffd7b5));
  face.position.set(-0.2, 0.86, 0);
  sleigh.add(face);
  const beard = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), toon(0xffffff));
  beard.position.set(-0.05, 0.76, 0);
  sleigh.add(beard);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 10), toon(COLORS.roof));
  hat.position.set(-0.2, 1.17, 0);
  hat.rotation.z = 0.35;
  sleigh.add(hat);
  for (const dx of [1.5, 2.6]) {
    box(0.75, 0.32, 0.28, 0x8a5a3c, dx, 0.25, 0, sleigh);
    box(0.26, 0.3, 0.22, 0x8a5a3c, dx + 0.42, 0.52, 0, sleigh);
    box(0.04, 0.3, 0.25, 0x5b3a26, dx + 0.36, 0.78, 0, sleigh);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2b2b }));
  nose.position.set(3.17, 0.55, 0);
  sleigh.add(nose);
  const noseGlow = new THREE.Sprite(glowMat(0xff2b2b, 1));
  noseGlow.scale.setScalar(1.1);
  nose.add(noseGlow);
  sleigh.scale.setScalar(0.9);
  scene.add(sleigh);

  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(160 * 3);
  for (let i = 0; i < 160; i++) {
    const a = (Math.random() - 0.5) * Math.PI * 1.4;
    starPos.set([Math.sin(a) * 60, 14 + Math.random() * 30, -Math.cos(a) * 60], i * 3);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xfff4c7, size: 0.35, fog: false, transparent: true, opacity: 0.9 })));

  // Pooled confetti: one instanced mesh, slots recycled, nothing allocated per vote.
  const POOL = 90;
  const confetti = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.16, 0.04), new THREE.MeshBasicMaterial(), POOL);
  confetti.frustumCulled = false;
  const parts = Array.from({ length: POOL }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: 0 }));
  let slot = 0;
  for (let i = 0; i < POOL; i++) { tmp.scale.setScalar(0); tmp.updateMatrix(); confetti.setMatrixAt(i, tmp.matrix); confetti.setColorAt(i, new THREE.Color(0xffffff)); }
  scene.add(confetti);
  const confettiColor = new THREE.Color();
  function emit(at, colors, n, speed) {
    for (let k = 0; k < n; k++) {
      const q = parts[slot];
      q.life = 1;
      q.p.copy(at);
      q.v.set((Math.random() - 0.5) * speed, Math.random() * speed * 0.8 + speed * 0.4, (Math.random() - 0.5) * speed);
      q.r = Math.random() * 6;
      confetti.setColorAt(slot, confettiColor.set(colors[k % colors.length]));
      slot = (slot + 1) % POOL;
    }
    confetti.instanceColor.needsUpdate = true;
    kick();
  }
  let shake = 0;
  // Sparkle trail: a small pool of glow sprites dropped behind the parcel while it is moving fast.
  const trail = Array.from({ length: 28 }, () => {
    const sp = new THREE.Sprite(glowMat(COLORS.ribbon, 0.9));
    sp.visible = false;
    sp.userData.life = 0;
    scene.add(sp);
    return sp;
  });
  let trailSlot = 0;
  const lastGift = new THREE.Vector3().copy(START);
  let giftScale = 1;
  let lastDing = 0;
  let shakeY = 0;

  const estate = buildEstate(scene, toon);
  const flakes = 380;
  const snowGeo = new THREE.BufferGeometry();
  const snowPos = new Float32Array(flakes * 3);
  for (let i = 0; i < flakes; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 44;
    snowPos[i * 3 + 1] = Math.random() * 22;
    snowPos[i * 3 + 2] = (Math.random() - 0.5) * 30;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.16, transparent: true, opacity: 0.85, depthWrite: false }));
  snow.visible = !reducedMotion;
  scene.add(snow);

  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, {
    enableDamping: true, dampingFactor: 0.08, enablePan: false, enableZoom: false, rotateSpeed: 0.6,
    minPolarAngle: 0.95, maxPolarAngle: 1.5, minAzimuthAngle: -1.15, maxAzimuthAngle: 1.15
  });
  // OrbitControls claims every touch; pan-y hands vertical swipes back to the page so the stage never traps scrolling.
  canvas.style.touchAction = 'pan-y';
  const baseTarget = new THREE.Vector3(1.2, 6.6, 0);
  const focus = { waiting: baseTarget, tie: new THREE.Vector3(1.8, 6.4, 1), lift: new THREE.Vector3(3.6, 6.2, 0.5), pole: new THREE.Vector3(-1.5, 4.2, 2), round: baseTarget, empty: new THREE.Vector3(0.5, 4, 1) };
  focus.tie = new THREE.Vector3(-1.5, 5.5, 1);
  controls.target.copy(baseTarget);
  let idleSince = 0;
  let touched = false;
  controls.addEventListener('start', () => { idleSince = Infinity; touched = true; stage.classList.add('touched'); });
  controls.addEventListener('end', () => { idleSince = timer.getElapsed(); });

  const chip = stage.querySelector('.liftChip');
  let route = 'waiting';
  let routeStart = 0;
  let from = START.clone();
  let hopStart = -10;

  // Idle and voting show the whole estate; an ending dollies in so the disaster reads.
  let baseDist = 30;
  const WIDE = 1.6;
  function fit() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max(9 / half, (camera.aspect < 1.4 ? 9.5 : 12) / (half * camera.aspect));
    const dir = camera.position.clone().sub(controls.target);
    if (dir.lengthSq() < 0.01) dir.set(0.42, 0.2, 1);
    camera.position.copy(controls.target).add(dir.setLength(dist));
    baseDist = dist;
    controls.minDistance = dist * 0.9;
    controls.maxDistance = dist * 1.9;
    camera.updateProjectionMatrix();
    // Phones see the block smaller, so the parcel (the thing to watch) grows to stay readable.
    giftScale = camera.aspect < 1.4 ? 1.4 : 1;
    gift.scale.setScalar(giftScale);
  }

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (ray.intersectObject(gift, true).length) hopStart = timer.getElapsed();
  });

  const timer = new THREE.Timer();
  const v = new THREE.Vector3();
  const liftEnd = 1 + liftClimbDuration();
  const doorPos = new THREE.Vector3(CORE_X, GIFT / 2, 1.85);
  const corridor = new THREE.Vector3(CORE_X - 1.6, floorY(LIFT_TARGET) + 0.06 + GIFT / 2, FRONT + 0.2);
  const polePos = new THREE.Vector3(POLE_X, floorY(POLE_FLOOR) + 0.85 - 0.62, FRONT + 2.1);
  const tiePos = new THREE.Vector3(2.4, 6.6, 4.2);
  const auntieSpot = new THREE.Vector3(CORE_X - 1.5, floorY(LIFT_TARGET) + 0.06, FRONT + 0.25);
  const shortsHome = heroShorts ? heroShorts.position.clone() : new THREE.Vector3();
  const voidDeck = new THREE.Vector3(-1.5, GIFT / 2, 1.2);
  const ENDS = { lift: liftEnd + 2.9, pole: 3.6, tie: 7.2, empty: 1.4 };
  let endingFired = false;
  const pop = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2);
  function stairs(t) {
    // Zigzag up the outside of the gable end, one flight per storey.
    const flights = LIFT_TARGET;
    const k = Math.min(Math.max(t, 0) / 5.5, 1) * flights;
    const f = Math.floor(Math.min(k, flights - 1e-6));
    const w = k - f;
    // Climbs the front corridors, crossing back and forth like the stairwell would.
    const x = f % 2 ? -1.6 - w * 3.6 : -5.2 + w * 3.6;
    return v.set(x, floorY(Math.min(k, flights)) + 0.05, FRONT + 0.25);
  }

  function arc(a, b, k, lift) {
    v.lerpVectors(a, b, ease(k));
    v.y += Math.sin(Math.min(k, 1) * Math.PI) * lift;
    return v;
  }

  function poseGift(t, now) {
    let carFloor = null;
    let swing = 0;
    let spin = 0;
    hook.visible = false;
    santa.scale.setScalar(0);
    auntie.scale.setScalar(0);
    barrier.visible = route === 'tie';
    if (heroShorts) {
      heroShorts.scale.setScalar(1);
      heroShorts.position.copy(shortsHome);
      heroShorts.rotation.set(0, Math.PI / 2, Math.sin(now * 2.4) * 0.22);
    }
    if (route === 'waiting' || route === 'round') {
      v.lerpVectors(from, START, ease(t / 0.8));
      if (route === 'round') {
        // Nervous parcel: jitters harder as the round runs.
        const j = 0.05 + Math.min(t / 12, 1) * 0.12;
        v.x += Math.sin(now * 37) * j;
        v.y += Math.abs(Math.sin(now * 9)) * 0.25;
        spin = Math.sin(now * 23) * 0.15;
      } else v.y += Math.abs(Math.sin(now * 3)) * 0.3;
    } else if (route === 'lift') {
      if (t < 1) arc(from, doorPos, t, 0.6);
      else if (t < liftEnd) {
        carFloor = liftFloorAt(t - 1);
        v.set(CORE_X, floorY(carFloor) + GIFT / 2 + 0.05, 1.85);
      } else {
        // Wrong floor: the auntie pops out, takes the parcel, walks off. Then Santa steps out, too late.
        carFloor = LIFT_TARGET;
        const a = t - liftEnd;
        auntie.scale.setScalar(pop(a / 0.35) * 1.3);
        const walk = a < 0.6 ? 0 : a < 1.3 ? (a - 0.6) / 0.7 : 1 - Math.min((a - 1.3) / 1.0, 1) * 2.2;
        auntie.position.copy(auntieSpot).setX(auntieSpot.x + walk * 0.6);
        auntie.rotation.y = a < 1.3 ? Math.PI / 2 : -Math.PI / 2;
        auntie.position.y += Math.abs(Math.sin(a * 10)) * 0.05;
        if (a < 1.1) v.set(CORE_X, floorY(LIFT_TARGET) + GIFT / 2 + 0.05, 1.85);
        else v.copy(auntie.position).add(new THREE.Vector3(walk < 0.5 ? -0.5 : 0.5, 0.45, 0.35));
        if (a > 2.3) {
          santa.scale.setScalar(pop((a - 2.3) / 0.35) * 1.2);
          santa.position.set(CORE_X, floorY(LIFT_TARGET) + 0.06, 1.95);
          santa.rotation.y = -0.4 + Math.sin(now * 4) * 0.4;
        }
      }
    } else if (route === 'pole') {
      // Lands in the shorts, the shorts bulge, then both drop to the snow.
      const target = shortsHome.clone().add(new THREE.Vector3(0, -0.25, 0));
      if (t < 1.4) {
        arc(from, target, t / 1.4, 4.5);
        spin = (t / 1.4) * Math.PI * 3;
      } else {
        const drop = Math.max(0, t - 2.2);
        const fall = Math.min(4.9 * drop * drop, target.y - 0.3);
        const landed = fall >= target.y - 0.3;
        const bounce = landed ? Math.abs(Math.sin((drop - Math.sqrt((target.y - 0.3) / 4.9)) * 9)) * Math.max(0, 0.4 - (drop - 1.2)) : 0;
        if (heroShorts) {
          heroShorts.scale.set(2, 2.2 + (t < 2.2 ? Math.sin(t * 20) * 0.15 : 0), 2);
          heroShorts.position.copy(shortsHome).setY(shortsHome.y - fall + bounce + (landed ? 0.35 : 0));
          heroShorts.position.z += Math.min(drop, 1) * 0.6;
          heroShorts.rotation.set(landed ? -1.3 : 0, Math.PI / 2, landed ? 0 : drop * 2);
        }
        v.copy(target).setY(target.y - fall + bounce);
        v.z += Math.min(drop, 1) * 0.6;
        spin = landed ? 0.4 : drop * 6;
      }
    } else if (route === 'tie') {
      // Lift upgrading: Santa takes the stairs, parcel overhead, slowly.
      santa.scale.setScalar(pop(t / 0.4));
      if (t < 1.2) santa.position.lerpVectors(START, new THREE.Vector3(-5.2, 0.05, FRONT + 0.25), ease(t / 1.2));
      else santa.position.copy(stairs(t - 1.2));
      santa.rotation.y = 0.3;
      santa.position.y += Math.abs(Math.sin(now * 8)) * 0.06;
      v.copy(santa.position).add(new THREE.Vector3(0, 1.85 + Math.sin(now * 8) * 0.05, 0));
      if (t > 6.7) santa.rotation.z = Math.sin(now * 3) * 0.15;
    } else {
      arc(from, voidDeck, t / 1.2, 0.8);
    }
    if (!endingFired && ENDS[route] && t >= ENDS[route]) {
      endingFired = true;
      onEnding?.(route);
    }
    const hop = now - hopStart;
    if (hop < 0.6) { v.y += Math.sin((hop / 0.6) * Math.PI) * 1.1; spin += (hop / 0.6) * Math.PI * 2; }
    v.y += (giftScale - 1) * GIFT / 2;
    gift.position.copy(v);
    gift.rotation.set(swing, spin, 0);
    return carFloor;
  }

  let visible = true;
  let paused = false;
  let raf = 0;
  function frame() {
    raf = 0;
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    const now = timer.getElapsed();
    const t = reducedMotion ? 99 : now - routeStart;

    const carFloor = poseGift(t, reducedMotion ? 0 : now);
    const carTarget = carFloor ?? 0;
    liftCar.position.y = carFloor !== null ? floorY(carFloor) + 0.45 : THREE.MathUtils.lerp(liftCar.position.y, floorY(carTarget) + 0.45, 0.05);
    if (carFloor !== null && Number.isInteger(carFloor) && carFloor > 0 && carFloor !== lastDing) {
      lastDing = carFloor;
      onLiftFloor?.(carFloor);
    }
    if (!reducedMotion) {
      const speed = gift.position.distanceTo(lastGift) / Math.max(dt, 1e-3);
      if (speed > 2.5 && Math.random() < 0.7) {
        const sp = trail[trailSlot];
        trailSlot = (trailSlot + 1) % trail.length;
        sp.position.copy(gift.position).add(v.set((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, 0));
        sp.userData.life = 1;
        sp.visible = true;
      }
      for (const sp of trail) {
        if (!sp.visible) continue;
        sp.userData.life -= dt / 0.5;
        if (sp.userData.life <= 0) sp.visible = false;
        else sp.scale.setScalar(0.55 * sp.userData.life * giftScale);
      }
    }
    lastGift.copy(gift.position);
    if (chip) {
      const show = route === 'lift' && carFloor !== null;
      chip.hidden = !show;
      if (show) chip.textContent = `LIFT A ${carFloor < LIFT_TARGET ? '▲' : '●'} ${Math.max(1, Math.round(carFloor))}`;
    }

    if (!reducedMotion) {
      for (const c of clothes) c.rotation.z = Math.sin(now * 2.4 + c.userData.phase) * 0.22;
      bulbs.forEach((b, i) => b.scale.setScalar(0.8 + 0.4 * (0.5 + 0.5 * Math.sin(now * 4 + i * 1.7))));
      const a = now * 0.25;
      sleigh.position.set(Math.cos(a) * 11 + 1, 13.2 + Math.sin(now * 1.3) * 0.6, Math.sin(a) * 9 - 1);
      sleigh.rotation.set(0, -a - Math.PI / 2, Math.sin(now * 1.3) * 0.08);
      estate.update(now);
      for (let i = 0; i < flakes; i++) {
        let y = snowPos[i * 3 + 1] - dt * (0.9 + (i % 5) * 0.18);
        if (y < 0) y += 22;
        snowPos[i * 3 + 1] = y;
        snowPos[i * 3] += Math.sin(now + i) * dt * 0.15;
      }
      snowGeo.attributes.position.needsUpdate = true;
      if (turnout < 0 && Math.random() < dt * 1.5) {
        const i = Math.floor(Math.random() * windows.count);
        const on = Math.random() < 0.5;
        setWindow(i, on, winColors[on ? 1 : 0]);
        windows.instanceColor.needsUpdate = true;
        halos.instanceMatrix.needsUpdate = true;
      }
      if (now - idleSince > 2.5) {
        const off = camera.position.clone().sub(controls.target);
        const sph = new THREE.Spherical().setFromVector3(off);
        sph.theta += (Math.sin(now * 0.18) * 0.55 - sph.theta) * 0.01;
        camera.position.copy(controls.target).add(v.setFromSpherical(sph));
      }
    } else {
      sleigh.position.set(-6, 14.5, 4);
      sleigh.rotation.set(0, Math.PI, 0);
    }

    let alive = false;
    parts.forEach((q, i) => {
      if (q.life > 0) {
        q.life -= dt / 0.9;
        q.v.y -= 9 * dt;
        q.p.addScaledVector(q.v, dt);
        tmp.position.copy(q.p);
        tmp.rotation.set(q.r + now * 6, q.r * 2 + now * 4, 0);
        tmp.scale.setScalar(Math.max(q.life, 0));
        alive = true;
      } else tmp.scale.setScalar(0);
      tmp.updateMatrix();
      confetti.setMatrixAt(i, tmp.matrix);
    });
    confetti.instanceMatrix.needsUpdate = true;
    camera.position.y -= shakeY;
    shake = Math.max(0, shake - dt * 2.5);
    shakeY = Math.sin(now * 70) * shake * 0.25;
    camera.position.y += shakeY;
    core.material = toon(route === 'lift' ? COLORS.coreLit : COLORS.core);
    {
      const close = route === 'lift' || route === 'pole' || route === 'tie' || route === 'empty';
      const want = baseDist * (close ? 1 : WIDE);
      const off = camera.position.clone().sub(controls.target);
      const len = off.length();
      camera.position.copy(controls.target).add(off.setLength(len + (want - len) * (reducedMotion ? 1 : 0.03)));
    }
    const goal = focus[route] ?? baseTarget;
    const delta = goal.clone().sub(controls.target).multiplyScalar(reducedMotion ? 1 : 0.04);
    controls.target.add(delta);
    camera.position.add(delta);
    controls.update();
    renderer.render(scene, camera);
    if (visible && !paused && !document.hidden) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (!raf && visible && !paused && !document.hidden) { raf = requestAnimationFrame(frame); } };

  new ResizeObserver(() => { fit(); kick(); }).observe(stage);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; kick(); }).observe(stage);
  document.addEventListener('visibilitychange', kick);
  camera.position.set(9, 9, 24);
  fit();
  kick();

  return {
    setRoute(next, { instant = false } = {}) {
      if (next === route) return;
      from = next === 'round' || next === 'waiting' ? gift.position.clone() : START.clone();
      route = next;
      lastDing = 0;
      endingFired = false;
      routeStart = timer.getElapsed() - (instant ? 99 : 0);
      if (!touched) idleSince = timer.getElapsed();
      kick();
    },
    setPaused(p) { paused = p; kick(); },
    replay() {
      from = START.clone();
      lastDing = 0;
      endingFired = false;
      routeStart = timer.getElapsed();
      kick();
    },
    setTurnout(n) {
      if (n === turnout) return;
      turnout = n;
      if (n >= 0) lightTurnout(n);
      kick();
    },
    // Small burst at the parcel for every new vote, in the vote's colour.
    burst(choice) {
      if (reducedMotion) return;
      emit(gift.position, choice === 'lift' ? [COLORS.gift, COLORS.ribbon] : choice === 'pole' ? [COLORS.curtain, COLORS.ribbon] : [COLORS.ribbon, 0xffffff], 12, 4);
    },
    // Lead change: bigger three-colour confetti and a short camera kick.
    celebrate() {
      if (reducedMotion) return;
      emit(gift.position.clone().setY(gift.position.y + 0.5), [COLORS.gift, COLORS.curtain, COLORS.ribbon], 45, 7);
      shake = 0.6;
    }
  };
}
