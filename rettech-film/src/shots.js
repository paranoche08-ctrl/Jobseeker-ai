import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { W, H, logoMesh, buildPhone, buildLaptop, buildWatch, drawWatchFace, buildHeadset, buildRobot, buildChip, buildPedestal, circuitTexture, canvasScreen, drawWave } from './assets.js';
import { clamp, lerp, ramp, smooth, ease, easeOut, easeIn, rng, fbm, vnoise, logoOutline, pointInPoly } from './util.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

function stage(env) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x000000);
  s.environment = env;
  s.environmentIntensity = 1.5;
  return s;
}
function cam(fov = 30) {
  const c = new THREE.PerspectiveCamera(fov, W / H, 0.05, 400);
  return c;
}
function look(c, p, t) { c.position.copy(p); c.lookAt(t); }

function mirrorFloor(scene, y, dim = 0.72) {
  const r = new Reflector(new THREE.PlaneGeometry(60, 60), { textureWidth: W / 2, textureHeight: H / 2, color: 0x8a8a8a });
  r.rotation.x = -Math.PI / 2;
  r.position.y = y;
  scene.add(r);
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: dim }));
  veil.rotation.x = -Math.PI / 2;
  veil.position.y = y + 0.003;
  scene.add(veil);
  return r;
}

function glowSprite(size, strength = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.15, 'rgba(255,255,255,0.45)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.08)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: strength, toneMapped: false }));
  sp.scale.set(size, size, 1);
  return sp;
}

// ---------------- Points shader (soft round particles) ----------------
function pointsMaterial(extraUniforms = {}, vertexBody) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uProg: { value: 0 }, uSize: { value: 1 }, uAlpha: { value: 1 }, ...extraUniforms },
    vertexShader: `
      attribute vec3 aStart; attribute float aDelay; attribute float aBright;
      uniform float uTime; uniform float uProg; uniform float uSize;
      varying float vA;
      ${vertexBody}
    `,
    fragmentShader: `
      uniform float uAlpha; varying float vA;
      void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d);
        float a = smoothstep(0.5, 0.0, r); a = a*a;
        gl_FragColor = vec4(vec3(1.0), a * vA * uAlpha); }
    `,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

// ---------------- Earth ----------------
let cityCache = null;
function cityPoints() {
  if (cityCache) return cityCache;
  const r = rng(99);
  const pos = [], bri = [];
  let tries = 0;
  while (pos.length / 3 < 26000 && tries < 600000) {
    tries++;
    const u = r() * 2 - 1, th = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    const x = s * Math.cos(th), y = u, z = s * Math.sin(th);
    const land = fbm(x * 1.7 + 11, y * 1.7 + 3, z * 1.7 + 7);
    if (land < 0.52) continue;
    const dens = fbm(x * 9 + 2, y * 9, z * 9 + 5);
    if (dens < 0.5 + r() * 0.12) continue;
    pos.push(x, y, z);
    bri.push(Math.pow(vnoise(x * 55, y * 55, z * 55), 2) * 1.6 + 0.15 + (r() < 0.03 ? 1.2 : 0));
  }
  cityCache = { pos: new Float32Array(pos), bri: new Float32Array(bri) };
  return cityCache;
}

function makeEarth(R) {
  const grp = new THREE.Group();
  const sun = { value: V3(0, 0.25, -1).normalize() };
  const surf = new THREE.Mesh(new THREE.SphereGeometry(R, 160, 120), new THREE.ShaderMaterial({
    uniforms: { uSun: sun, uRim: { value: 1 } },
    vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uSun; uniform float uRim; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
        float sd = dot(N, uSun);
        float day = pow(max(sd,0.), 1.4) * 0.35;
        float f = pow(1. - max(dot(N,V),0.), 6.);
        float rim = f * smoothstep(-0.45, 0.35, sd) * 1.1 * uRim;
        vec3 c = vec3(0.004) + vec3(day) + vec3(rim);
        gl_FragColor = vec4(c, 1.); }`,
  }));
  grp.add(surf);
  const atm = new THREE.Mesh(new THREE.SphereGeometry(R * 1.05, 160, 120), new THREE.ShaderMaterial({
    uniforms: { uSun: sun, uI: { value: 1 } },
    vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uSun; uniform float uI; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
        float d = clamp(-dot(N,V), 0., 1.);
        float g = pow(d, 3.5) * 0.55;
        float s = smoothstep(-0.35, 0.7, dot(N,uSun)) + 0.06;
        gl_FragColor = vec4(vec3(1.), g * s * uI); }`,
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  grp.add(atm);
  const cp = cityPoints();
  const g = new THREE.BufferGeometry();
  const p = new Float32Array(cp.pos.length);
  for (let i = 0; i < p.length; i++) p[i] = cp.pos[i] * R * 1.0015;
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('aBright', new THREE.BufferAttribute(cp.bri, 1));
  g.setAttribute('aStart', new THREE.BufferAttribute(p, 3));
  g.setAttribute('aDelay', new THREE.BufferAttribute(new Float32Array(cp.bri.length), 1));
  const cm = pointsMaterial({}, `void main(){ vec4 mv = modelViewMatrix*vec4(position,1.);
      vec3 wn = normalize(mat3(modelMatrix)*position); vec3 wp = (modelMatrix*vec4(position,1.)).xyz;
      float facing = dot(wn, normalize(cameraPosition - wp));
      vA = aBright * smoothstep(0.0, 0.25, facing) * uProg;
      gl_PointSize = uSize * (0.8 + aBright) * 30.0 / -mv.z; gl_Position = projectionMatrix*mv; }`);
  cm.uniforms.uProg.value = 1;
  const cities = new THREE.Points(g, cm);
  grp.add(cities);
  grp.userData = { sun, surf, atm, cities, R };
  return grp;
}

// ================= SHOT DEFINITIONS =================
export function buildShots(ctx) {
  const { env, m, faceImg } = ctx;
  const shots = {};

  // chrome for the logo
  const chrome = new THREE.MeshPhysicalMaterial({ color: 0xe6e6e6, metalness: 1, roughness: 0.1, clearcoat: 0.6, envMapIntensity: 1.8 });

  // ---------- 0. OPENING: darkness -> light reveals the mark ----------
  {
    const s = stage(env), c = cam(30);
    const logo = logoMesh(chrome, 1.15, 0.16, 0.025);
    s.add(logo);
    const line = new THREE.Mesh(new THREE.BoxGeometry(1, 0.0025, 0.0025), m.glowSoft);
    line.position.y = -1.05;
    s.add(line);
    const glint = glowSprite(1.4, 0);
    s.add(glint);
    shots.opening = (lt) => {
      s.environmentIntensity = smooth(ramp(lt, 1.0, 3.6)) * 1.7;
      s.environmentRotation.set(0.2, lerp(-1.9, 1.1, ease(ramp(lt, 0.8, 6))), 0);
      logo.rotation.set(lerp(0.12, 0.0, ease(ramp(lt, 0, 6))), lerp(-0.6, 0.1, easeOut(ramp(lt, 0.4, 6))), 0);
      const k = easeOut(ramp(lt, 2.4, 4.6));
      line.scale.x = 0.001 + k * 2.4;
      line.visible = k > 0.001;
      const gk = Math.sin(clamp(ramp(lt, 1.7, 3.4)) * Math.PI);
      glint.material.opacity = gk * 0.9;
      glint.position.set(lerp(-0.6, 0.7, ramp(lt, 1.7, 3.4)), lerp(0.45, 0.1, ramp(lt, 1.7, 3.4)), 0.3);
      look(c, V3(0, 0.02, lerp(7.2, 5.6, ease(ramp(lt, 0, 6)))), V3(0, 0, 0));
      return { scene: s, camera: c, bloom: [0.72, 0.5, 0.95], exposure: 1.0 };
    };
  }

  // ---------- 1. BRAND: sunrise over a sleeping planet ----------
  {
    const s = stage(env), c = cam(32);
    const R = 10;
    const earth = makeEarth(R);
    earth.position.set(0, -R, 0);
    s.add(earth);
    const flare = glowSprite(9, 0);
    flare.position.set(0, 0.25, -9.5);
    s.add(flare);
    const flare2 = glowSprite(2.2, 0);
    flare2.position.set(0, 0.05, -9.8);
    s.add(flare2);
    shots.earthIntro = (lt) => {
      const k = ease(ramp(lt, 0, 6));
      earth.rotation.set(0.25, 0.4 + lt * 0.02, 0);
      earth.userData.sun.value.set(0, lerp(-0.05, 0.22, ease(ramp(lt, 0, 4))), -1).normalize();
      earth.userData.atm.material.uniforms.uI.value = 0.6 + 0.4 * k;
      earth.userData.cities.material.uniforms.uProg.value = 0.3 + 0.7 * smooth(ramp(lt, 0.2, 3));
      earth.userData.cities.material.uniforms.uSize.value = 1.0;
      const fk = smooth(ramp(lt, 0.8, 3.5));
      flare.material.opacity = fk * 0.3;
      flare2.material.opacity = fk * 0.8;
      look(c, V3(0, lerp(0.55, 1.5, k), lerp(9.5, 8.6, k)), V3(0, lerp(0.9, 1.6, k), 0));
      return { scene: s, camera: c, bloom: [1.0, 0.7, 0.6], exposure: 1.0 };
    };
    shots._earthIntroObjs = { earth };
  }

  // ---------- 2. AI: a face assembles from intelligence ----------
  {
    const s = stage(env), c = cam(34);
    // sample the reference into a point cloud
    const cv = document.createElement('canvas');
    cv.width = faceImg.width; cv.height = faceImg.height;
    const g2 = cv.getContext('2d');
    g2.drawImage(faceImg, 0, 0);
    const data = g2.getImageData(0, 0, cv.width, cv.height).data;
    const r = rng(5);
    const tgt = [], st = [], del = [], br = [];
    const step = 1.25;
    for (let y = 0; y < cv.height; y += step) for (let x = 0; x < cv.width; x += step) {
      const v = data[(Math.floor(y) * cv.width + Math.floor(x)) * 4] / 255;
      if (v < 0.07 || r() > 0.25 + v * 1.6) continue;
      const tx = (x / cv.width - 0.5) * 4.4, ty = -(y / cv.height - 0.5) * 4.2;
      const tz = v * 0.35 + (r() - 0.5) * 0.03;
      tgt.push(tx, ty, tz);
      const a = r() * Math.PI * 2, b = Math.acos(r() * 2 - 1), rad = 3 + r() * 5;
      st.push(tx + rad * Math.sin(b) * Math.cos(a), ty + rad * Math.cos(b), tz + rad * Math.sin(b) * Math.sin(a) - 2);
      del.push(clamp(1 - x / cv.width) * 0.45 + r() * 0.25);
      br.push(Math.min(1.5, 0.12 + v * 1.7));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(tgt, 3));
    geo.setAttribute('aStart', new THREE.Float32BufferAttribute(st, 3));
    geo.setAttribute('aDelay', new THREE.Float32BufferAttribute(del, 1));
    geo.setAttribute('aBright', new THREE.Float32BufferAttribute(br, 1));
    const fm = pointsMaterial({}, `void main(){
        float k = clamp((uProg - aDelay) / 0.45, 0., 1.); k = 1. - pow(1. - k, 3.);
        vec3 p = mix(aStart, position, k);
        p += 0.015 * vec3(sin(uTime*1.3 + position.y*7.), cos(uTime*1.1 + position.x*5.), 0.);
        vec4 mv = modelViewMatrix*vec4(p,1.);
        vA = aBright * (0.25 + 0.75*k);
        gl_PointSize = uSize * (0.7 + aBright*0.8) * 17.0 / -mv.z; gl_Position = projectionMatrix*mv; }`);
    const face = new THREE.Points(geo, fm);
    face.position.set(1.15, 0.2, 0);
    s.add(face);
    // dot wave field below
    const wp = [], wd = [];
    for (let i = 0; i < 260; i++) for (let j = 0; j < 60; j++) { wp.push(-7 + i * 0.054, 0, -3 + j * 0.08); wd.push(0); }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
    wg.setAttribute('aStart', new THREE.Float32BufferAttribute(wp, 3));
    wg.setAttribute('aDelay', new THREE.Float32BufferAttribute(wd, 1));
    wg.setAttribute('aBright', new THREE.Float32BufferAttribute(wd, 1));
    const wm = pointsMaterial({}, `void main(){ vec3 p = position;
        p.y = sin(p.x*0.9 + uTime*0.9 + p.z*0.6)*0.32 + sin(p.x*2.1 - uTime*0.6)*0.08;
        vec4 mv = modelViewMatrix*vec4(p,1.);
        vA = (0.25 + 0.75*smoothstep(-0.4,0.4,p.y)) * smoothstep(-3.,-1.5,p.z) * uProg;
        gl_PointSize = uSize * 14.0 / -mv.z; gl_Position = projectionMatrix*mv; }`);
    const wave = new THREE.Points(wg, wm);
    wave.position.set(0, -2.15, 0);
    s.add(wave);
    shots.face = (lt) => {
      fm.uniforms.uTime.value = lt; fm.uniforms.uProg.value = lt / 2.6; fm.uniforms.uSize.value = 1;
      wm.uniforms.uTime.value = lt; wm.uniforms.uProg.value = smooth(ramp(lt, 0.3, 2)) * 0.8;
      face.rotation.y = lerp(-0.18, 0.02, ease(ramp(lt, 0, 5)));
      look(c, V3(lerp(-0.4, 0.2, ease(ramp(lt, 0, 5))), 0.1, lerp(7.4, 6.4, ease(ramp(lt, 0, 5)))), V3(0.4, -0.1, 0));
      return { scene: s, camera: c, bloom: [0.8, 0.4, 0.5], exposure: 1.0 };
    };
  }

  // ---------- 3. AI SYSTEMS: holographic intelligence ----------
  {
    const s = stage(env), c = cam(32);
    s.environmentIntensity = 0.7;
    // dotted globe
    const gp = [], gb = [], gd = [];
    const N = 14000;
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2, rr = Math.sqrt(1 - y * y), th = i * 2.399963;
      const x = Math.cos(th) * rr, z = Math.sin(th) * rr;
      const land = fbm(x * 1.7 + 11, y * 1.7 + 3, z * 1.7 + 7) > 0.52;
      if (!land && i % 3) continue;
      gp.push(x, y, z); gb.push(land ? 1.0 : 0.22); gd.push(0);
    }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
    gg.setAttribute('aStart', new THREE.Float32BufferAttribute(gp, 3));
    gg.setAttribute('aDelay', new THREE.Float32BufferAttribute(gd, 1));
    gg.setAttribute('aBright', new THREE.Float32BufferAttribute(gb, 1));
    const gm = pointsMaterial({}, `void main(){ vec4 mv = modelViewMatrix*vec4(position,1.);
        vec3 wn = normalize(mat3(modelMatrix)*position);
        float facing = dot(wn, normalize(cameraPosition - (modelMatrix*vec4(position,1.)).xyz));
        vA = aBright * (0.25 + 0.75*smoothstep(-0.2,0.6,facing)) * uProg;
        gl_PointSize = uSize * 20.0 / -mv.z; gl_Position = projectionMatrix*mv; }`);
    const globe = new THREE.Points(gg, gm);
    globe.scale.setScalar(1.3);
    const globeG = new THREE.Group();
    globeG.add(globe);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.55 + i * 0.1, 0.0025, 6, 200), new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(0.35), toneMapped: false }));
      ring.rotation.set(Math.PI / 2 + 0.12 * (i - 1), 0.08 * i, 0);
      globeG.add(ring);
    }
    globeG.position.y = 0.2;
    s.add(globeG);
    // hub device
    const hub = new THREE.Mesh(new RoundedBoxGeometry(3.0, 0.38, 2.4, 6, 0.16), m.titanium);
    hub.position.y = -1.75;
    s.add(hub);
    const hubStrip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.015, 0.01), m.glow);
    hubStrip.position.set(0, -1.75, 1.21);
    s.add(hubStrip);
    const floorRing = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.012, 8, 200), m.glowSoft);
    floorRing.rotation.x = Math.PI / 2;
    floorRing.position.y = -1.95;
    s.add(floorRing);
    mirrorFloor(s, -1.95, 0.8);
    const beam = glowSprite(4, 0.35);
    beam.position.set(0, -1.2, 0);
    s.add(beam);
    // glass panels
    const panels = [];
    const defs = [
      { a: -0.95, y: 0.05, w: 1.5, h: 1.0, kind: 'city' },
      { a: -0.5, y: 0.15, w: 1.55, h: 1.55, kind: 'list' },
      { a: 0.5, y: 0.2, w: 1.25, h: 1.5, kind: 'stats' },
      { a: 0.92, y: 0.05, w: 1.05, h: 1.25, kind: 'face' },
    ];
    defs.forEach((d, i) => {
      const scr = canvasScreen(Math.round(d.w * 400), Math.round(d.h * 400));
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(d.w, d.h), new THREE.MeshBasicMaterial({ map: scr.tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      const R = 3.0;
      mesh.position.set(Math.sin(d.a) * R, d.y, Math.cos(d.a) * R - 2.3);
      mesh.lookAt(0, d.y, 6);
      s.add(mesh);
      panels.push({ ...d, scr, mesh, i });
    });
    const drawPanel = (p, lt) => {
      const { g, c: cv, tex } = p.scr;
      const w = cv.width, h = cv.height;
      const k = easeOut(ramp(lt, 0.3 + p.i * 0.18, 1.2 + p.i * 0.18));
      g.clearRect(0, 0, w, h);
      g.globalAlpha = k;
      g.fillStyle = 'rgba(255,255,255,0.06)';
      g.strokeStyle = 'rgba(255,255,255,0.55)';
      g.lineWidth = 3;
      g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 34); g.fill(); g.stroke();
      g.fillStyle = '#fff';
      g.textBaseline = 'middle';
      if (p.kind === 'list') {
        g.font = '500 44px Sora'; g.fillText('RetTech AI', 50, 70);
        g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 3;
        g.beginPath();
        for (let x = 0; x < w - 100; x += 4) {
          const a = Math.sin(x * 0.09 + lt * 9) * Math.sin(x * 0.013 + lt * 2) * 46 * Math.exp(-Math.pow((x - (w - 100) / 2) / 210, 2));
          g.moveTo(50 + x, 170 - a); g.lineTo(50 + x, 170 + a);
        }
        g.stroke();
        ['Create', 'Analyse', 'Automate', 'Optimise'].forEach((t, j) => {
          const kk = easeOut(ramp(lt, 0.9 + j * 0.2, 1.5 + j * 0.2));
          g.globalAlpha = k * kk;
          const yy = 290 + j * 82;
          g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2.5;
          g.beginPath(); g.arc(68, yy, 14, 0, 7); g.stroke();
          g.font = '300 34px Inter'; g.fillStyle = '#fff'; g.fillText(t, 100 + (1 - kk) * 30, yy);
          g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(50, yy + 38, w - 100, 1.5);
        });
      } else if (p.kind === 'stats') {
        const pct = Math.round(98 * easeOut(ramp(lt, 0.8, 3.0)));
        g.font = '300 120px Sora'; g.fillText(pct + '%', 46, 120);
        g.font = '300 32px Inter'; g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillText('Efficiency', 52, 210);
        for (let j = 0; j < 8; j++) {
          const bh = (60 + j * 34) * easeOut(ramp(lt, 1 + j * 0.08, 1.8 + j * 0.08)) * (0.9 + 0.1 * Math.sin(lt * 3 + j));
          g.fillStyle = `rgba(255,255,255,${0.35 + j * 0.08})`;
          g.fillRect(60 + j * 52, h - 60 - bh, 30, bh);
        }
      } else if (p.kind === 'face') {
        g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2;
        for (let j = 0; j < 14; j++) {
          g.beginPath();
          g.ellipse(w / 2, h * 0.42, 70 + j * 4, 100 + j * 3, 0, Math.PI * (0.1 + j * 0.02), Math.PI * (1.9 - j * 0.02) );
          g.globalAlpha = k * (0.15 + 0.05 * (j % 3));
          g.stroke();
        }
        g.globalAlpha = k;
        g.font = '300 34px Inter'; g.fillStyle = '#fff'; g.fillText('Real-time AI', 46, h - 110);
        g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(46, h - 60, w - 92, 6);
        g.fillStyle = '#fff'; g.fillRect(46, h - 60, (w - 92) * (0.2 + 0.75 * easeOut(ramp(lt, 0.8, 4))), 6);
      } else {
        for (let j = 0; j < 16; j++) {
          const bw = 18 + (j * 37) % 30, bh = 120 + ((j * 71) % 240);
          const x = 30 + j * 34;
          g.fillStyle = 'rgba(255,255,255,0.14)';
          g.fillRect(x, h - 40 - bh, bw, bh);
          for (let q = 0; q < bh / 22; q++) {
            if ((j * 13 + q * 7) % 5 < 2) { g.fillStyle = `rgba(255,255,255,${0.5 + 0.4 * Math.sin(lt * 2 + j + q)})`; g.fillRect(x + 4, h - 40 - bh + 10 + q * 22, 5, 5); }
          }
        }
        g.font = '300 28px Inter'; g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillText('Global processing', 40, 50);
      }
      g.globalAlpha = 1;
      tex.needsUpdate = true;
      p.mesh.material.opacity = 1;
      p.mesh.position.y = p.y + (1 - k) * -0.25;
    };
    shots.aiSystems = (lt) => {
      gm.uniforms.uProg.value = smooth(ramp(lt, 0, 1.2));
      gm.uniforms.uSize.value = 1;
      globe.rotation.y = 0.6 + lt * 0.18;
      panels.forEach((p) => drawPanel(p, lt));
      s.environmentRotation.set(0, lt * 0.2, 0);
      const k = ease(ramp(lt, 0, 5));
      look(c, V3(lerp(-0.6, 0.5, k), lerp(0.5, 0.2, k), lerp(8.2, 6.9, k)), V3(0, -0.05, 0));
      return { scene: s, camera: c, bloom: [0.75, 0.45, 0.6], exposure: 1.0 };
    };
  }

  // ---------- 4. RETTECH ONE (phone) ----------
  {
    const s = stage(env), c = cam(26);
    const phone = buildPhone(m);
    s.add(phone);
    const halo = glowSprite(7, 0.22);
    halo.position.set(0.9, 0.3, -3);
    s.add(halo);
    shots.phone = (lt, opt = {}) => {
      const k = ease(ramp(lt, 0, 4));
      s.environmentIntensity = 1.7;
      s.environmentRotation.set(0.1, lerp(-0.9, 1.4, k), 0);
      phone.position.set(0.75, lerp(-0.15, 0.05, k), 0);
      phone.rotation.set(lerp(0.25, 0.05, k), Math.PI + lerp(0.75, -0.35, k), lerp(-0.12, 0.02, k));
      look(c, V3(0, 0.05, lerp(4.6, 4.1, k)), V3(0.15, 0.05, 0));
      return { scene: s, camera: c, bloom: [0.4, 0.4, 0.95], exposure: 1.05 };
    };
    shots._phone = phone;
  }

  // ---------- 5. RETTECH BOOK (laptop) ----------
  {
    const s = stage(env), c = cam(30);
    const lap = buildLaptop(m);
    lap.position.set(-0.7, -0.5, 0);
    s.add(lap);
    mirrorFloor(s, -0.5, 0.86);
    const { hinge, scr } = lap.userData;
    shots.laptop = (lt) => {
      const k = ease(ramp(lt, 0, 4));
      const open = ease(ramp(lt, 0.2, 2.8));
      hinge.rotation.x = -open * 1.86;
      drawWave(scr.g, scr.c.width, scr.c.height, lt, smooth(ramp(lt, 1.2, 2.6)) * 1.3);
      scr.tex.needsUpdate = true;
      s.environmentRotation.set(0, lerp(0.8, -0.6, k), 0);
      lap.rotation.y = lerp(-0.55, 0.32, k);
      look(c, V3(lerp(0.2, -0.2, k), lerp(1.7, 1.15, k), lerp(4.6, 4.9, k)), V3(-0.35, 0.05, 0));
      return { scene: s, camera: c, bloom: [0.44, 0.45, 0.95], exposure: 1.05 };
    };
  }

  // ---------- 6. RETTECH WATCH ----------
  {
    const s = stage(env), c = cam(24);
    const watch = buildWatch(m);
    s.add(watch);
    const face = watch.userData.face;
    shots.watch = (lt) => {
      const k = ease(ramp(lt, 0, 4));
      drawWatchFace(face, Math.max(0, lt - 0.8), smooth(ramp(lt, 0.6, 1.2)));
      s.environmentRotation.set(0.3, lerp(1.2, -0.8, k), 0);
      watch.position.set(0.75, 0.0, 0);
      watch.rotation.set(lerp(-0.35, -0.1, k), lerp(-0.9, -0.35, k), lerp(0.15, 0.04, k));
      look(c, V3(0, 0.15, lerp(5.6, 5.0, k)), V3(0.1, 0, 0));
      return { scene: s, camera: c, bloom: [0.48, 0.4, 0.95], exposure: 1.05 };
    };
  }

  // ---------- 7. ROBOTICS ----------
  {
    const s = stage(env), c = cam(30);
    const bot = buildRobot(m);
    bot.position.set(1.15, -0.1, 0);
    s.add(bot);
    const eye = bot.userData.eye;
    shots.robot = (lt) => {
      const k = ease(ramp(lt, 0, 5));
      bot.rotation.set(lerp(0.18, -0.05, k), lerp(-1.3, -0.3, ease(ramp(lt, 0.3, 4.2))), 0);
      const on = smooth(ramp(lt, 1.6, 2.2));
      const flick = lt > 1.6 && lt < 1.8 ? 0.4 : 1;
      eye.material.color.setScalar(on * 3.5 * flick);
      s.environmentRotation.set(0, lerp(2.6, 1.6, k), 0);
      s.environmentIntensity = 1.4;
      look(c, V3(lerp(-0.4, 0.1, k), lerp(-0.6, -0.2, k), lerp(6.4, 5.6, k)), V3(0.45, 0.15, 0));
      return { scene: s, camera: c, bloom: [0.64, 0.45, 0.95], exposure: 1.0 };
    };
  }

  // ---------- 8. VISION (spatial computing) ----------
  {
    const s = stage(env), c = cam(30);
    const hs = buildHeadset(m);
    s.add(hs);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.01, 12, 200), m.glowSoft);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -1.2;
    s.add(ring);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.23, 1.27, 0.05, 128), m.gloss);
    disc.position.y = -1.23;
    s.add(disc);
    mirrorFloor(s, -1.26, 0.78);
    const haze = glowSprite(9, 0.1);
    haze.position.set(0, 0.4, -4);
    s.add(haze);
    shots.headset = (lt) => {
      const k = ease(ramp(lt, 0, 4));
      hs.position.set(0, -0.15 + Math.sin(lt * 1.4) * 0.05, 0);
      hs.rotation.set(lerp(0.2, 0.08, k), lerp(-0.75, 0.38, k), 0);
      hs.userData.seam.material.color.setScalar(2.5 + 1.5 * Math.sin(lt * 3));
      s.environmentRotation.set(0, lerp(-0.5, 0.9, k), 0);
      look(c, V3(lerp(-0.5, 0.4, k), lerp(0.45, 0.7, k), lerp(5.4, 4.7, k)), V3(0, -0.45, 0));
      return { scene: s, camera: c, bloom: [0.68, 0.5, 0.95], exposure: 1.0 };
    };
  }

  // ---------- 9. CORE (chip) ----------
  {
    const s = stage(env), c = cam(32);
    const ct = circuitTexture();
    const em = canvasScreen(1024, 1024);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshPhysicalMaterial({ map: ct.tex, roughness: 0.45, metalness: 0.5, emissiveMap: em.tex, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 0.9 }));
    board.rotation.x = -Math.PI / 2;
    s.add(board);
    const chip = buildChip(m);
    s.add(chip);
    const pulses = ct.traces.slice(0, 220);
    const drawPulses = (lt, amt) => {
      const g = em.g;
      g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024);
      g.strokeStyle = '#fff'; g.lineCap = 'round';
      pulses.forEach((pts, i) => {
        const ph = ((lt * 0.55 + i * 0.137) % 1.6) / 1.6;
        if (ph > 1) return;
        const segs = pts.length - 1;
        const f = ph * segs, si = Math.floor(f), ff = f - si;
        if (si >= segs) return;
        const [x0, y0] = pts[si], [x1, y1] = pts[si + 1];
        const x = (x0 + (x1 - x0) * ff) / 2, y = (y0 + (y1 - y0) * ff) / 2;
        const tx = (x0 + (x1 - x0) * Math.max(0, ff - 0.35)) / 2, ty = (y0 + (y1 - y0) * Math.max(0, ff - 0.35)) / 2;
        g.globalAlpha = amt * (0.5 + 0.5 * Math.sin(ph * Math.PI));
        g.lineWidth = 2;
        g.beginPath(); g.moveTo(tx, ty); g.lineTo(x, y); g.stroke();
      });
      g.globalAlpha = 1;
      em.tex.needsUpdate = true;
    };
    shots.chip = (lt, opt = {}) => {
      const k = ease(ramp(lt, 0, 4));
      const on = smooth(ramp(lt, 0.5, 1.6));
      chip.userData.edge.material.color.setScalar(0.2 + on * 2.6);
      drawPulses(lt, on);
      s.environmentRotation.set(0, lerp(-1.0, 0.6, k), 0);
      s.environmentIntensity = 1.3;
      if (opt.macro) {
        s.environmentIntensity = 0.45; s.environmentRotation.set(0.5, lerp(-1.0, 0.6, k), 0);
        chip.userData.edge.material.color.setScalar(0.15 + on * 1.1);
        look(c, V3(lerp(2.3, 1.5, k), lerp(0.5, 0.38, k), lerp(1.9, 2.2, k)), V3(0.1, 0.12, 0.2));
        c.fov = 22; c.updateProjectionMatrix();
      } else {
        c.fov = 32; c.updateProjectionMatrix();
        const a = lerp(-0.7, 0.15, k);
        look(c, V3(Math.sin(a) * lerp(5.2, 4.2, k), lerp(3.4, 2.4, k), Math.cos(a) * lerp(5.2, 4.2, k)), V3(0.45, 0, 0.3));
      }
      return { scene: s, camera: c, bloom: [0.72, 0.5, 0.95], exposure: 1.0 };
    };
  }

  // ---------- 10. ECOSYSTEM ----------
  {
    const s = stage(env), c = cam(32);
    mirrorFloor(s, 0, 0.7);
    const items = [];
    const add = (obj, ped, x, z, y, rotY) => {
      const p = buildPedestal(m, ...ped);
      p.position.set(x, 0, z);
      p.rotation.y = rotY;
      s.add(p);
      obj.position.set(x, ped[1] + y, z);
      s.add(obj);
      items.push({ obj, top: V3(x, ped[1] + y, z) });
      return obj;
    };
    const w = buildWatch(m); w.scale.setScalar(0.55);
    add(w, [1.0, 0.6, 1.0], -3.6, 0.6, 0.38, 0.25).rotation.set(-0.1, 0.45, 0);
    const lap = buildLaptop(m); lap.scale.setScalar(0.85);
    lap.userData.hinge.rotation.x = -1.86;
    add(lap, [2.6, 0.3, 1.8], -1.0, 0, 0, 0.1).rotation.y = 0.15;
    const ph = buildPhone(m); ph.scale.setScalar(0.95);
    add(ph, [0.9, 0.45, 0.9], 1.25, 0.4, 0.78, -0.1).rotation.set(0, Math.PI + 0.35, 0);
    const hs = buildHeadset(m); hs.scale.setScalar(0.62);
    add(hs, [1.6, 0.4, 1.4], 3.35, 0.2, 0.35, -0.25).rotation.set(0.1, -0.45, 0);
    const sky = new THREE.Mesh(new THREE.TorusGeometry(6, 0.05, 8, 240), m.glowSoft);
    sky.rotation.x = Math.PI / 2;
    sky.position.set(0, 7, -3);
    s.add(sky);
    // connection arcs
    const arcs = [];
    const nodes = [V3(-3.6, 1.2, 0.6), V3(-1.0, 1.55, 0), V3(1.25, 1.55, 0.4), V3(3.35, 1.15, 0.2)];
    const pairs = [[0, 1], [1, 2], [2, 3], [0, 3], [1, 3]];
    pairs.forEach(([a, b], i) => {
      const A = nodes[a], B = nodes[b];
      const mid = A.clone().add(B).multiplyScalar(0.5);
      mid.y += 0.8 + A.distanceTo(B) * 0.22;
      mid.z -= 0.4;
      const curve = new THREE.QuadraticBezierCurve3(A, mid, B);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 120, 0.006, 6, false), m.glowSoft);
      const dot = glowSprite(0.35, 1);
      s.add(tube); s.add(dot);
      arcs.push({ curve, tube, dot, i, count: tube.geometry.index.count });
    });
    shots.ecosystem = (lt) => {
      const k = ease(ramp(lt, 0, 8));
      lap.userData.scr && drawWave(lap.userData.scr.g, 1280, 820, lt + 3, 1.2);
      lap.userData.scr.tex.needsUpdate = true;
      drawWatchFace(w.userData.face, 3, 1);
      s.environmentRotation.set(0, lerp(-0.4, 0.5, k), 0);
      arcs.forEach((a) => {
        const g = easeOut(ramp(lt, 2.2 + a.i * 0.25, 3.4 + a.i * 0.25));
        a.tube.geometry.setDrawRange(0, Math.floor(a.count * g / 6) * 6);
        a.tube.visible = g > 0;
        const ph = ((lt * 0.45 + a.i * 0.29) % 1);
        a.dot.position.copy(a.curve.getPoint(ph));
        a.dot.material.opacity = g * Math.sin(ph * Math.PI);
      });
      look(c, V3(lerp(-1.8, 1.2, k), lerp(2.3, 2.9, k), lerp(8.6, 10.2, k)), V3(lerp(-0.6, 0.2, k), 1.0, 0));
      return { scene: s, camera: c, bloom: [0.64, 0.5, 0.95], exposure: 1.0 };
    };
  }

  // ---------- 11. MACRO (phone lenses / frame) ----------
  {
    const s = stage(env), c = cam(14);
    const phone = buildPhone(m);
    phone.rotation.y = Math.PI;
    s.add(phone);
    shots.macroLens = (lt) => {
      const k = ease(ramp(lt, 0, 4));
      s.environmentRotation.set(0.25, lerp(-1.4, 1.2, k), 0);
      const camPlate = V3(0.17, 0.5, -0.06);
      s.environmentIntensity = 1.1;
      look(c, V3(lerp(0.75, 0.0, k), lerp(0.78, 0.6, k), lerp(0.95, 0.8, k)), V3(lerp(0.22, 0.14, k), 0.5, 0.06));
      return { scene: s, camera: c, bloom: [0.48, 0.4, 0.95], exposure: 1.1 };
    };
    shots.macroEdge = (lt) => {
      const k = ease(ramp(lt, 0, 2));
      s.environmentRotation.set(0.1, lerp(0.4, 2.2, k), 0);
      s.environmentIntensity = 1.2;
      look(c, V3(lerp(-0.85, -0.6, k), lerp(1.25, 1.1, k), lerp(0.75, 0.6, k)), V3(lerp(-0.2, -0.05, k), lerp(0.7, 0.62, k), 0.02));
      return { scene: s, camera: c, bloom: [0.48, 0.4, 0.95], exposure: 1.1 };
    };
  }

  // ---------- 13. VISION: the connected planet ----------
  {
    const s = stage(env), c = cam(36);
    const R = 6;
    const earth = makeEarth(R);
    s.add(earth);
    const cp = cityPoints();
    const r = rng(3);
    const arcs = [];
    const arcMat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(0.9), toneMapped: false });
    const pick = () => { const i = Math.floor(r() * (cp.pos.length / 3)); return V3(cp.pos[i * 3], cp.pos[i * 3 + 1], cp.pos[i * 3 + 2]); };
    for (let i = 0; i < 46; i++) {
      const a = pick(), b = pick();
      if (a.angleTo(b) > 1.6 || a.angleTo(b) < 0.25) { i--; continue; }
      const mid = a.clone().add(b).normalize().multiplyScalar(R * (1 + a.angleTo(b) * 0.35));
      const curve = new THREE.QuadraticBezierCurve3(a.multiplyScalar(R), mid, b.multiplyScalar(R));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.006, 5, false), arcMat);
      earth.add(tube);
      arcs.push({ tube, count: tube.geometry.index.count, d: r() * 4 });
    }
    const sun = glowSprite(14, 0);
    s.add(sun);
    const earthYaw = 2.75;
    shots.vision = (lt) => {
      const k = ease(ramp(lt, 0, 8));
      earth.rotation.set(0.35, earthYaw + lt * 0.05, 0);
      earth.userData.sun.value.set(0.6, 0.5, -1).normalize();
      earth.userData.atm.material.uniforms.uI.value = 1.3;
      earth.userData.cities.material.uniforms.uSize.value = 1.3;
      arcs.forEach((a) => {
        const g = easeOut(ramp(lt, 0.5 + a.d, 1.8 + a.d));
        a.tube.geometry.setDrawRange(0, Math.floor(a.count * g / 6) * 6);
        a.tube.visible = g > 0;
      });
      sun.position.set(R * 0.95, R * 0.95, -R * 1.6);
      sun.material.opacity = 0.35 + 0.4 * smooth(ramp(lt, 2, 7));
      const a = lerp(-0.25, 0.25, k);
      look(c, V3(Math.sin(a) * lerp(15.5, 13, k), lerp(4.5, 3.5, k), Math.cos(a) * lerp(15.5, 13, k)), V3(0, lerp(4.2, 3.4, k), 0));
      return { scene: s, camera: c, bloom: [0.95, 0.6, 0.6], exposure: 1.0 };
    };
  }

  // ---------- 15. CONVERGE: everything becomes the mark ----------
  const LOGO_Y = 0.42, LOGO_S = 1.05;
  {
    const s = stage(env), c = cam(30);
    const { outer, hole } = logoOutline();
    const r = rng(11);
    const tg = [], st = [], dl = [], br = [];
    while (tg.length / 3 < 16000) {
      const x = r() - 0.55, y = r() - 0.5;
      if (!pointInPoly(x, y, outer) || pointInPoly(x, y, hole)) continue;
      tg.push(x * LOGO_S, y * LOGO_S + LOGO_Y, (r() - 0.5) * 0.08);
      const a = r() * Math.PI * 2, b = Math.acos(r() * 2 - 1), rad = 4 + r() * 9;
      st.push(rad * Math.sin(b) * Math.cos(a), rad * Math.cos(b) * 0.6, rad * Math.sin(b) * Math.sin(a) - 3);
      dl.push(r() * 0.35);
      br.push(0.5 + r() * 0.8);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(tg, 3));
    geo.setAttribute('aStart', new THREE.Float32BufferAttribute(st, 3));
    geo.setAttribute('aDelay', new THREE.Float32BufferAttribute(dl, 1));
    geo.setAttribute('aBright', new THREE.Float32BufferAttribute(br, 1));
    const pm = pointsMaterial({}, `void main(){
        float k = clamp((uProg - aDelay) / 0.65, 0., 1.); float e = 1. - pow(1. - k, 4.);
        vec3 p = mix(aStart, position, e);
        float sw = (1.-e) * 2.5; p.xz = mat2(cos(sw), -sin(sw), sin(sw), cos(sw)) * p.xz;
        vec4 mv = modelViewMatrix*vec4(p,1.);
        vA = aBright * (0.35 + 0.65*e);
        gl_PointSize = uSize * (0.7 + aBright) * 16.0 / -mv.z; gl_Position = projectionMatrix*mv; }`);
    const pts = new THREE.Points(geo, pm);
    s.add(pts);
    shots.converge = (lt) => {
      pm.uniforms.uProg.value = lt / 2.1;
      pm.uniforms.uTime.value = lt;
      pm.uniforms.uSize.value = 1;
      look(c, V3(0, 0.05, lerp(7.0, 6.0, ease(ramp(lt, 0, 2.5)))), V3(0, 0.05, 0));
      return { scene: s, camera: c, bloom: [0.9, 0.45, 0.55], exposure: 1.0 };
    };
  }

  // ---------- 16. CLOSING ----------
  {
    const s = stage(env), c = cam(30);
    const logo = logoMesh(chrome, LOGO_S, 0.16, 0.025);
    logo.position.y = LOGO_Y;
    s.add(logo);
    const R = 30;
    const earth = makeEarth(R);
    earth.position.set(0, -R - 2.55, -8);
    s.add(earth);
    shots.closing = (lt) => {
      const k = ease(ramp(lt, 0, 10));
      s.environmentIntensity = 1.1;
      s.environmentRotation.set(0.2, lerp(0.2, 2.6, k), 0);
      logo.rotation.set(0, lerp(-0.18, 0.06, easeOut(ramp(lt, 0, 6))), 0);
      earth.rotation.set(0.2, 1 + lt * 0.01, 0);
      earth.userData.sun.value.set(0, 0.04, -1).normalize();
      earth.userData.atm.material.uniforms.uI.value = 0.5 + 0.7 * smooth(ramp(lt, 1.5, 4));
      earth.userData.surf.material.uniforms.uRim.value = 0.4 + 0.8 * smooth(ramp(lt, 1.5, 4));
      earth.userData.cities.material.uniforms.uProg.value = smooth(ramp(lt, 1.5, 4)) * 0.6;
      look(c, V3(0, 0.05, lerp(6.0, 5.6, k)), V3(0, 0.05, 0));
      return { scene: s, camera: c, bloom: [0.68, 0.55, 0.95], exposure: 1.0 };
    };
  }
  return shots;
}
