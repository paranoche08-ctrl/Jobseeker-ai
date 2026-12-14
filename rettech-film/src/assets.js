import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { logoOutline, rng } from './util.js';

export const W = 1920, H = 1080;

// ---------- studio environment (black room, softboxes + strip lights) ----------
export function makeEnvironment(renderer) {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x000000);
  const light = (w, h, intensity, pos, look) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(intensity), side: THREE.DoubleSide })
    );
    m.position.set(...pos);
    m.lookAt(...look);
    env.add(m);
  };
  light(14, 3, 6, [0, 9, 0], [0, 0, 0]); // overhead softbox
  light(0.8, 12, 16, [-8, 1, 2], [0, 0, 0]); // left strip
  light(0.8, 12, 13, [8, 1, -3], [0, 0, 0]); // right strip
  light(3, 3, 1.3, [6, 2, 7], [0, 0, 0]); // front-side key (sweeps across faces)
  light(10, 0.4, 5, [0, 2, -9], [0, 0, 0]); // back kicker
  light(3, 3, 1.2, [0, -2, 9], [0, 0, 0]); // faint fill
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(env, 0.02);
  return rt.texture;
}

// ---------- procedural textures ----------
export function brushedTexture(radial = false) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 512, 512);
  const r = rng(7);
  for (let i = 0; i < 2600; i++) {
    const v = 100 + r() * 70;
    g.strokeStyle = `rgba(${v},${v},${v},0.35)`;
    g.lineWidth = r() * 1.5;
    const y = r() * 512;
    g.beginPath();
    if (radial) { g.arc(256, 256, r() * 256, 0, Math.PI * 2); }
    else { g.moveTo(0, y); g.lineTo(512, y + (r() - 0.5) * 2); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function circuitTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 2048;
  const g = c.getContext('2d');
  g.fillStyle = '#050505';
  g.fillRect(0, 0, 2048, 2048);
  const r = rng(42);
  const traces = [];
  g.lineCap = 'round';
  for (let i = 0; i < 900; i++) {
    let x = Math.round(r() * 64) * 32, y = Math.round(r() * 64) * 32;
    // keep the chip footprint (centre) clear-ish
    const pts = [[x, y]];
    const steps = 2 + Math.floor(r() * 4);
    for (let s = 0; s < steps; s++) {
      const dir = Math.floor(r() * 4);
      const len = 32 * (1 + Math.floor(r() * 6));
      if (dir === 0) x += len; else if (dir === 1) x -= len;
      else if (dir === 2) { x += len; y += len; } else y += len;
      pts.push([x, y]);
    }
    const v = 40 + Math.floor(r() * 60);
    g.strokeStyle = `rgb(${v},${v},${v})`;
    g.lineWidth = 2 + r() * 4;
    g.beginPath();
    pts.forEach(([px, py], k) => (k ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.stroke();
    g.fillStyle = `rgb(${v + 30},${v + 30},${v + 30})`;
    g.beginPath(); g.arc(pts[0][0], pts[0][1], 5, 0, 7); g.fill();
    g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
    traces.push(pts);
  }
  // small SMD components
  for (let i = 0; i < 400; i++) {
    const v = 25 + r() * 50;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(r() * 2048, r() * 2048, 10 + r() * 30, 8 + r() * 14);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { tex, traces, canvas: c };
}

// ---------- materials ----------
export function materials(envMap) {
  const brushed = brushedTexture(false);
  const radial = brushedTexture(true);
  const m = {
    titanium: new THREE.MeshPhysicalMaterial({ color: 0x3a3a3a, metalness: 1, roughness: 0.3, roughnessMap: brushed, envMapIntensity: 1.2 }),
    silver: new THREE.MeshPhysicalMaterial({ color: 0xc8c8c8, metalness: 1, roughness: 0.18, envMapIntensity: 1.4 }),
    ring: new THREE.MeshPhysicalMaterial({ color: 0xb0b0b0, metalness: 1, roughness: 0.22, anisotropy: 1, anisotropyMap: radial, envMapIntensity: 1.6 }),
    satin: new THREE.MeshPhysicalMaterial({ color: 0x0b0b0b, metalness: 0.4, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.12 }),
    gloss: new THREE.MeshPhysicalMaterial({ color: 0x060606, metalness: 0.1, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.5 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x020202, metalness: 0, roughness: 0.02, clearcoat: 1, envMapIntensity: 2 }),
    ceramic: new THREE.MeshPhysicalMaterial({ color: 0x7a7a7a, metalness: 0.15, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 }),
    fabric: new THREE.MeshPhysicalMaterial({ color: 0x0a0a0a, metalness: 0, roughness: 0.9, sheen: 1, sheenColor: new THREE.Color(0x444444) }),
    alu: new THREE.MeshPhysicalMaterial({ color: 0x5a5a5a, metalness: 1, roughness: 0.34, roughnessMap: brushed, envMapIntensity: 1.1 }),
    glow: new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(4), toneMapped: false }),
    glowSoft: new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(1.6), toneMapped: false }),
    black: new THREE.MeshBasicMaterial({ color: 0x000000 }),
  };
  for (const k in m) if (m[k].isMeshPhysicalMaterial) m[k].envMap = null; // use scene.environment
  return m;
}

// ---------- logo ----------
export function logoShape(scale = 1) {
  const { outer, hole } = logoOutline();
  const s = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x * scale, y * scale)));
  s.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x * scale, y * scale))));
  return s;
}
export function logoMesh(mat, scale = 1, depth = 0.12, bevel = 0.02) {
  const g = new THREE.ExtrudeGeometry(logoShape(scale), {
    depth: depth * scale, bevelEnabled: true, bevelThickness: bevel * scale, bevelSize: bevel * scale * 0.8,
    bevelSegments: 4, curveSegments: 24,
  });
  g.translate(0, 0, -depth * scale / 2);
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
export function logoDecal(mat, scale) {
  return logoMesh(mat, scale, 0.02, 0.004);
}

// ---------- dynamic canvas screens ----------
export function canvasScreen(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { c, g: c.getContext('2d'), tex };
}

export function drawWave(g, w, h, t, bright = 1) {
  const grd = g.createLinearGradient(0, 0, w, h);
  grd.addColorStop(0, '#000');
  grd.addColorStop(1, '#0b0b0b');
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 26; k++) {
    const a = (0.06 + 0.04 * Math.sin(k * 0.7)) * bright;
    g.strokeStyle = `rgba(255,255,255,${a})`;
    g.lineWidth = 2 + (k % 5);
    g.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const u = x / w;
      const y = h * (0.62 - 0.25 * u) + Math.sin(u * 4.2 + t * 0.6 + k * 0.11) * h * 0.12 + Math.sin(u * 9 + k * 0.3 - t * 0.4) * h * 0.02 + k * 3;
      x ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
  }
  g.globalCompositeOperation = 'source-over';
}

// ---------- device builders ----------
export function buildPhone(m) {
  const grp = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.76, 1.58, 0.085, 6, 0.1), m.titanium);
  grp.add(body);
  // back glass (satin) panel
  const back = new THREE.Mesh(new RoundedBoxGeometry(0.72, 1.54, 0.02, 6, 0.09), m.satin);
  back.position.z = -0.036;
  grp.add(back);
  // front display glass
  const front = new THREE.Mesh(new RoundedBoxGeometry(0.73, 1.55, 0.02, 6, 0.09), m.glass);
  front.position.z = 0.036;
  grp.add(front);
  // camera plateau
  const cam = new THREE.Group();
  const plate = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.36, 0.03, 6, 0.08), m.gloss);
  cam.add(plate);
  const lens = (x, y) => {
    const L = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.07, 0.045, 64), m.ring);
    ring.rotation.x = Math.PI / 2;
    L.add(ring);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.05, 64), m.glass);
    inner.rotation.x = Math.PI / 2;
    L.add(inner);
    const iris = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.004, 12, 64), m.silver);
    iris.position.z = -0.026;
    L.add(iris);
    L.position.set(x, y, -0.02);
    cam.add(L);
  };
  lens(-0.08, 0.08); lens(-0.08, -0.08); lens(0.08, 0);
  const flash = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.04, 24), m.glowSoft);
  flash.rotation.x = Math.PI / 2;
  flash.position.set(0.1, 0.12, -0.02);
  cam.add(flash);
  cam.position.set(-0.17, 0.5, -0.055);
  grp.add(cam);
  // side buttons
  const btn = (y, h, side) => {
    const b = new THREE.Mesh(new RoundedBoxGeometry(0.012, h, 0.03, 2, 0.005), m.silver);
    b.position.set(side * 0.385, y, 0);
    grp.add(b);
  };
  btn(0.35, 0.18, 1); btn(0.4, 0.08, -1); btn(0.25, 0.12, -1);
  const lg = logoDecal(m.silver, 0.14);
  lg.rotation.y = Math.PI;
  lg.position.set(0, -0.1, -0.048);
  grp.add(lg);
  grp.userData.cam = cam;
  return grp;
}

export function buildLaptop(m) {
  const grp = new THREE.Group();
  const base = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.055, 1.62, 4, 0.025), m.alu);
  base.position.y = 0.0275;
  grp.add(base);
  // keyboard well
  const kb = canvasScreen(1024, 512);
  kb.g.fillStyle = '#0a0a0a'; kb.g.fillRect(0, 0, 1024, 512);
  for (let r = 0; r < 6; r++) for (let k = 0; k < 14; k++) {
    kb.g.fillStyle = '#1a1a1a';
    kb.g.fillRect(12 + k * 72, 20 + r * 80, 64, 70);
  }
  kb.tex.needsUpdate = true;
  const keys = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.85), new THREE.MeshPhysicalMaterial({ map: kb.tex, roughness: 0.6, metalness: 0.2 }));
  keys.rotation.x = -Math.PI / 2;
  keys.position.set(0, 0.0565, -0.28);
  grp.add(keys);
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.48), m.gloss);
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0, 0.0563, 0.47);
  grp.add(pad);
  // lid pivots on the back edge
  const hinge = new THREE.Group();
  hinge.position.set(0, 0.055, -0.8);
  const lid = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.035, 1.6, 4, 0.016), m.alu);
  lid.position.set(0, 0.018, 0.8);
  hinge.add(lid);
  const scr = canvasScreen(1280, 820);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.24, 1.44), new THREE.MeshBasicMaterial({ map: scr.tex, toneMapped: false }));
  screen.rotation.x = Math.PI / 2;
  screen.position.set(0, -0.0005, 0.8);
  hinge.add(screen);
  const lg = logoDecal(m.silver, 0.24);
  lg.rotation.x = -Math.PI / 2;
  lg.position.set(0, 0.038, 0.8);
  hinge.add(lg);
  grp.add(hinge);
  grp.userData = { hinge, scr };
  return grp;
}

export function buildWatch(m) {
  const grp = new THREE.Group();
  const caseM = new THREE.Mesh(new RoundedBoxGeometry(0.9, 1.06, 0.26, 8, 0.2), m.titanium);
  grp.add(caseM);
  const face = canvasScreen(600, 720);
  const glassG = new RoundedBoxGeometry(0.82, 0.98, 0.04, 8, 0.17);
  const glass = new THREE.Mesh(glassG, m.glass);
  glass.position.z = 0.12;
  grp.add(glass);
  const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.84), new THREE.MeshBasicMaterial({ map: face.tex, toneMapped: false, transparent: true }));
  disp.position.z = 0.1425;
  grp.add(disp);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.09, 48), m.ring);
  crown.rotation.z = Math.PI / 2;
  crown.position.set(0.48, 0.18, 0);
  grp.add(crown);
  const btn = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.22, 0.07, 2, 0.012), m.silver);
  btn.position.set(0.455, -0.16, 0);
  grp.add(btn);
  // band
  for (const s of [1, -1]) {
    const band = new THREE.Group();
    for (let i = 0; i < 7; i++) {
      const seg = new THREE.Mesh(new RoundedBoxGeometry(0.74, 0.24, 0.07, 3, 0.03), m.fabric);
      const a = i * 0.32;
      seg.position.set(0, s * (0.52 + Math.sin(a) * 0.55 + 0.1 * i * 0), -0.05 - (1 - Math.cos(a)) * 0.55);
      seg.rotation.x = -s * a;
      band.add(seg);
    }
    grp.add(band);
  }
  grp.userData.face = face;
  return grp;
}

export function drawWatchFace(face, t, on = 1) {
  const { g, c } = face;
  const w = c.width, h = c.height;
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#000';
  g.beginPath(); g.roundRect(0, 0, w, h, 110); g.fill();
  g.globalAlpha = on;
  // activity rings
  const rings = [[0.82, 230], [0.64, 200], [0.9, 170]];
  rings.forEach(([p, r], i) => {
    g.strokeStyle = 'rgba(255,255,255,0.12)';
    g.lineWidth = 16;
    g.beginPath(); g.arc(w / 2, h / 2 + 40, r, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = `rgba(255,255,255,${0.95 - i * 0.25})`;
    g.lineCap = 'round';
    g.beginPath(); g.arc(w / 2, h / 2 + 40, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p * Math.min(1, t / 2.2)); g.stroke();
  });
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.font = '200 150px Sora';
  g.fillText('10:09', w / 2, h / 2 + 92);
  g.font = '400 30px Inter';
  g.fillStyle = 'rgba(255,255,255,0.6)';
  g.fillText('TUE 14', w / 2, 120);
  g.font = '400 26px Inter';
  g.fillText('72 BPM', w / 2, h - 70);
  g.globalAlpha = 1;
  face.tex.needsUpdate = true;
}

function bend(geo, R) {
  // wrap geometry around the Y axis: x becomes arc length on a circle of radius R
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const a = x / R, r = R + z;
    p.setX(i, r * Math.sin(a));
    p.setZ(i, r * Math.cos(a) - R);
  }
  geo.computeVertexNormals();
  return geo;
}
export function buildHeadset(m) {
  const grp = new THREE.Group();
  const R = 1.05;
  const body = new THREE.Mesh(bend(new RoundedBoxGeometry(1.95, 0.66, 0.5, 8, 0.2), R), m.alu);
  grp.add(body);
  const visor = new THREE.Mesh(bend(new RoundedBoxGeometry(1.86, 0.58, 0.2, 8, 0.1), R), m.glass);
  visor.position.z = 0.2;
  grp.add(visor);
  // light seam under the visor
  const seam = new THREE.Mesh(bend(new THREE.BoxGeometry(1.4, 0.008, 0.008, 40, 1, 1), R), m.glow.clone());
  seam.position.set(0, -0.335, 0.2);
  grp.add(seam);
  // facial interface + strap
  const pad = new THREE.Mesh(bend(new RoundedBoxGeometry(1.75, 0.5, 0.24, 6, 0.1), R), m.fabric);
  pad.position.z = -0.3;
  grp.add(pad);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.09, 16, 120, Math.PI * 1.25), m.fabric);
  strap.rotation.x = Math.PI / 2;
  strap.rotation.z = -Math.PI / 2 - (Math.PI * 1.25) / 2;
  strap.scale.set(0.98, 1.25, 1.6);
  strap.position.z = -0.42;
  grp.add(strap);
  for (const sgn of [1, -1]) {
    const hinge = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.3, 0.42, 3, 0.05), m.titanium);
    hinge.position.set(sgn * 0.88, 0, -0.38);
    hinge.rotation.y = sgn * 0.7;
    grp.add(hinge);
  }
  const lg = logoDecal(m.silver, 0.1);
  lg.position.set(0.7, 0.13, 0.05);
  lg.rotation.y = 0.75;
  grp.add(lg);
  grp.userData.seam = seam;
  return grp;
}

export function buildRobot(m) {
  const grp = new THREE.Group();
  const head = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), m.ceramic);
  head.scale.set(0.9, 1.08, 1.0);
  grp.add(head);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(1.015, 96, 64, Math.PI * 0.12, Math.PI * 0.76, Math.PI * 0.34, Math.PI * 0.3), m.glass);
  visor.scale.set(0.9, 1.08, 1.0);
  grp.add(visor);
  // eye light strip (lives just inside the visor)
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.97, 0.012, 8, 96, 1.2), m.glow.clone());
  eye.rotation.x = Math.PI / 2;
  eye.rotation.z = Math.PI / 2 - 0.6;
  eye.scale.set(0.9, 1.0, 1);
  eye.position.y = 0.08;
  grp.add(eye);
  // ear pods
  for (const s of [1, -1]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.12, 64), m.ceramic);
    pod.rotation.z = Math.PI / 2;
    pod.position.set(s * 0.88, 0, -0.05);
    grp.add(pod);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.008, 8, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(0.8), toneMapped: false }));
    ring.rotation.y = Math.PI / 2;
    ring.position.set(s * 0.95, 0, -0.05);
    grp.add(ring);
  }
  // neck segments
  for (let i = 0; i < 4; i++) {
    const n = new THREE.Mesh(new THREE.CylinderGeometry(0.36 - i * 0.01, 0.38, 0.14, 64), i % 2 ? m.satin : m.ceramic);
    n.position.y = -1.05 - i * 0.15;
    grp.add(n);
  }
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(1.4, 64, 32, 0, Math.PI * 2, 0, Math.PI * 0.32), m.ceramic);
  shoulders.scale.set(1.3, 0.7, 0.8);
  shoulders.position.y = -2.4;
  grp.add(shoulders);
  const lg = logoDecal(m.silver, 0.16);
  lg.position.set(0, 0.62, 0.86);
  lg.rotation.x = -0.6;
  grp.add(lg);
  grp.userData.eye = eye;
  return grp;
}

export function buildChip(m) {
  const grp = new THREE.Group();
  const sub = new THREE.Mesh(new RoundedBoxGeometry(1.7, 0.08, 1.7, 3, 0.02), m.satin);
  sub.position.y = 0.04;
  grp.add(sub);
  const edge = new THREE.Mesh(new RoundedBoxGeometry(1.52, 0.03, 1.52, 3, 0.012), m.glow.clone());
  edge.position.y = 0.095;
  grp.add(edge);
  const top = new THREE.Mesh(new RoundedBoxGeometry(1.46, 0.16, 1.46, 5, 0.05), m.titanium);
  top.position.y = 0.18;
  grp.add(top);
  const lg = logoDecal(m.silver, 0.5);
  lg.rotation.x = -Math.PI / 2;
  lg.position.y = 0.262;
  grp.add(lg);
  // pins
  const pinG = new THREE.BoxGeometry(0.03, 0.02, 0.12);
  const pins = new THREE.InstancedMesh(pinG, m.silver, 4 * 24);
  const d = new THREE.Object3D();
  let n = 0;
  for (let s = 0; s < 4; s++) for (let i = 0; i < 24; i++) {
    const u = -0.78 + (i / 23) * 1.56;
    d.position.set(0, 0.01, 0);
    d.rotation.set(0, (s * Math.PI) / 2, 0);
    const off = new THREE.Vector3(u, 0.01, 0.9).applyAxisAngle(new THREE.Vector3(0, 1, 0), (s * Math.PI) / 2);
    d.position.copy(off);
    d.updateMatrix();
    pins.setMatrixAt(n++, d.matrix);
  }
  grp.add(pins);
  grp.userData.edge = edge;
  return grp;
}

export function buildPedestal(m, w, h, d) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, 0.02), m.satin);
  box.position.y = h / 2;
  g.add(box);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.012, 0.012), m.glow);
  strip.position.set(0, 0.01, d / 2 + 0.01);
  g.add(strip);
  return g;
}
