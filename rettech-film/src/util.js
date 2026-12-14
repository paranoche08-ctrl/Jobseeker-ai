// Deterministic helpers: every frame is a pure function of time t.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const ramp = (t, a, b) => clamp((t - a) / (b - a));
export const smooth = (k) => k * k * (3 - 2 * k);
export const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
export const easeOut = (k) => 1 - Math.pow(1 - k, 3);
export const easeOutExpo = (k) => (k >= 1 ? 1 : 1 - Math.pow(2, -10 * k));
export const easeIn = (k) => k * k * k;
// fade in over [a,b], hold, fade out over [c,d]
export const window4 = (t, a, b, c, d) => smooth(ramp(t, a, b)) * (1 - smooth(ramp(t, c, d)));

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let r = Math.imul(s ^ (s >>> 15), 1 | s);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

// small 3D value noise (deterministic) for land masks etc.
function hash3(x, y, z) {
  let h = x * 374761393 + y * 668265263 + z * 2147483647;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = smooth(x - xi), yf = smooth(y - yi), zf = smooth(z - zi);
  let v = 0;
  for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) for (let dz = 0; dz < 2; dz++) {
    const w = (dx ? xf : 1 - xf) * (dy ? yf : 1 - yf) * (dz ? zf : 1 - zf);
    v += w * hash3(xi + dx, yi + dy, zi + dz);
  }
  return v;
}
export const fbm = (x, y, z) =>
  vnoise(x, y, z) * 0.5 + vnoise(x * 2.1, y * 2.1, z * 2.1) * 0.27 + vnoise(x * 4.3, y * 4.3, z * 4.3) * 0.15 + vnoise(x * 8.7, y * 8.7, z * 8.7) * 0.08;

// RetTech "R" mark as a single polygon outline + counter hole, in a 100-unit box.
// Italic skew gives it forward motion; the leg is a clean diagonal blade.
export function logoOutline() {
  const SK = 0.2;
  const k = (x, y) => [x + SK * y, y];
  const arc = (cx, cy, r, a0, a1, n) => {
    const p = [];
    for (let i = 0; i <= n; i++) {
      const a = a0 + (a1 - a0) * (i / n);
      p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    return p;
  };
  const outer = [
    [0, 100], [52, 100],
    ...arc(52, 71, 29, Math.PI / 2, -Math.PI / 2, 40),
    [52, 42], [84, 0], [63, 0], [34, 40], [17, 40], [17, 0], [0, 0],
  ].map(([x, y]) => k(x, y));
  const hole = [
    [17, 84], [52, 84],
    ...arc(52, 71, 13, Math.PI / 2, -Math.PI / 2, 28),
    [52, 58], [17, 58],
  ].map(([x, y]) => k(x, y));
  // centre on origin, unit height 1
  const cx = 52, cy = 50;
  const norm = (pts) => pts.map(([x, y]) => [(x - cx) / 100, (y - cy) / 100]);
  return { outer: norm(outer), hole: norm(hole) };
}

export function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
