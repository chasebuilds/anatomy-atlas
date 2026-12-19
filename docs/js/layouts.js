// Pure layout functions: the body figure, the nerve tree, and the index grid.
// World space has y up; the figure is about 2 tall. Right-side structures have x > 0 and are mirrored for the left.
import { KIND } from "./data.js";
import { parentOf, subtreeMuscles } from "./graph.js";

export const VIEW_INFO = {
  body: { label: "Body", hint: "Every bone, muscle and nerve in the library, as one cloud. Ivory bone, red muscle, gold-green nerve." },
  nervous: { label: "Nervous", hint: "Only the brain, the cord and the nerve tree. Everything else fades." },
  skeleton: { label: "Skeleton", hint: "Bones only." },
  muscles: { label: "Muscles", hint: "Skeletal muscles only." },
  pathway: { label: "Pathway", hint: "Choose a muscle or nerve to follow a schematic route." },
  index: { label: "Index", hint: "The whole library sorted by region. Hover or click anything." },
};
export const VIEW_NAMES = Object.keys(VIEW_INFO);
export const LIMIT = 1.7;
const POSE = { body: 0, skeleton: 0.35, muscles: 0.15, nervous: 1, pathway: 1 };

export function hash01(i, salt = 0) {
  let x = (Math.imul(i | 0, 374761393) + Math.imul(salt | 0, 668265263)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
export function gauss(i, salt = 0) {
  const u = Math.max(1e-9, hash01(i, salt * 2 + 1)), v = hash01(i, salt * 2 + 2);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const GOLD = 2.399963229728653;

// ---- figure geometry ----
const JOINTS = {
  shoulder: [[0.19, 0.62], [0.19, 0.62]], elbow: [[0.34, 0.31], [0.52, 0.6]], wrist: [[0.46, 0.02], [0.82, 0.58]], tip: [[0.51, -0.14], [0.98, 0.56]],
  hip: [[0.09, -0.12], [0.09, -0.12]], knee: [[0.14, -0.52], [0.28, -0.5]], ankle: [[0.13, -0.88], [0.36, -0.86]], toe: [[0.22, -0.97], [0.46, -0.94]],
};
function joint(name, alpha) { const [a, b] = JOINTS[name]; return [lerp(a[0], b[0], alpha), lerp(a[1], b[1], alpha)]; }
export function regionRoutes(regions, alpha) {
  const j = (n) => joint(n, alpha);
  const R = {
    Head: { a: [0, 0.8], b: [0, 0.95], hw: 0.075, mid: false }, Neck: { a: [0, 0.77], b: [0, 0.64], hw: 0.045 },
    Thorax: { a: [0, 0.62], b: [0, 0.3], hw: 0.17 }, Abdomen: { a: [0, 0.3], b: [0, 0.04], hw: 0.15 }, Pelvis: { a: [0, 0.04], b: [0, -0.12], hw: 0.17 },
    Shoulder: { a: [0.03, 0.62], b: j("shoulder"), hw: 0.04 }, Arm: { a: j("shoulder"), b: j("elbow"), hw: 0.04 }, Forearm: { a: j("elbow"), b: j("wrist"), hw: 0.04 },
    Hand: { a: j("wrist"), b: j("tip"), hw: 0.05 }, Thigh: { a: j("hip"), b: j("knee"), hw: 0.06 }, Leg: { a: j("knee"), b: j("ankle"), hw: 0.045 },
    Foot: { a: j("ankle"), b: j("toe"), hw: 0.045 }, Brain: { a: [0, 0.9], b: [0, 0.9], hw: 0.08 }, "Spinal cord": { a: [0, 0.76], b: [0, 0], hw: 0.01 },
  };
  const out = [];
  for (const name of regions) out.push(R[name] || R.Thorax);
  return out;
}
const BLOB = new Set(["Head", "Hand", "Foot", "Thorax", "Pelvis", "Abdomen", "Neck", "Shoulder"]);
const LIMBS = new Set(["Arm", "Forearm", "Hand", "Thigh", "Leg", "Foot", "Shoulder"]);
const SEG_ORDER = { C: 0, T: 8, L: 20, S: 25, Co: 30 };
export function segmentRank(name) {
  const m = /segment (C|T|L|S|Co)(\d+)$/.exec(name);
  return m ? SEG_ORDER[m[1]] + (+m[2] - 1) : -1;
}

// ---- the point cloud (which node owns which point) ----
export function buildCloud(d, target = 36000) {
  const w = new Float64Array(d.n);
  let sum = 0;
  for (let i = 0; i < d.n; i++) {
    let x;
    const j = 0.65 + 0.7 * hash01(i, 90);
    if (d.kind[i] === KIND.bone) x = 1.9 * j; // bones need density to read as a skeleton
    else if (d.kind[i] === KIND.muscle) x = 0.9 * j + 0.08 * d.innervatedBy[i].length;
    else if (d.kind[i] === KIND.nerve) x = 0.45 + 0.1 * Math.min(8, d.children[i].length) + 0.04 * Math.min(20, d.supplies[i].length);
    else if (/^Brain$/.test(d.name[i])) x = 60;
    else if (/Cerebellum/.test(d.name[i])) x = 14;
    else if (/Brainstem/.test(d.name[i])) x = 9;
    else x = 1.6;
    w[i] = x * (d.bilateral[i] ? 2 : 1);
    sum += w[i];
  }
  const cnt = new Int32Array(d.n), start = new Int32Array(d.n + 1);
  for (let i = 0; i < d.n; i++) {
    const per = Math.max(3, Math.round((target * w[i]) / sum / (d.bilateral[i] ? 2 : 1)));
    cnt[i] = per;
    start[i + 1] = start[i] + per * (d.bilateral[i] ? 2 : 1);
  }
  const N = start[d.n];
  const owner = new Int32Array(N), side = new Uint8Array(N), t = new Float32Array(N), local = new Int32Array(N);
  for (let i = 0; i < d.n; i++) {
    const sides = d.bilateral[i] ? 2 : 1;
    for (let s = 0; s < sides; s++) for (let k = 0; k < cnt[i]; k++) {
      const p = start[i] + s * cnt[i] + k;
      owner[p] = i; side[p] = s; local[p] = k;
      t[p] = clamp((k + hash01(p, 91)) / cnt[i], 0, 1);
    }
  }
  return { n: N, owner, side, t, local, start, cnt };
}

// ---- node geometry ----
const routePoint = (g, t) => {
  if (g.type === "bez") { const m = 1 - t; return [m * m * g.a[0] + 2 * m * t * g.c[0] + t * t * g.b[0], m * m * g.a[1] + 2 * m * t * g.c[1] + t * t * g.b[1]]; }
  if (g.type === "ell") return [g.cx, g.cy];
  return [lerp(g.a[0], g.b[0], t), lerp(g.a[1], g.b[1], t)];
};

export function buildGeometry(d, alpha) {
  const routes = regionRoutes(d.regions, alpha);
  const g = new Array(d.n).fill(null);
  // rank inside (kind, region) groups, in data order (anatomical order)
  const groupCount = new Map(), rank = new Int32Array(d.n);
  for (let i = 0; i < d.n; i++) { const k = d.kind[i] * 64 + d.region[i]; rank[i] = groupCount.get(k) || 0; groupCount.set(k, rank[i] + 1); }
  let ribs = 0;
  const ribOf = new Int32Array(d.n).fill(-1);
  for (let i = 0; i < d.n; i++) if (d.kind[i] === KIND.bone && /\brib\b/i.test(d.name[i]) && ribs < 14) ribOf[i] = ribs++;

  for (let i = 0; i < d.n; i++) {
    const kind = d.kind[i], reg = d.regions[d.region[i]], R = routes[d.region[i]];
    if (kind === KIND.nerve) continue;
    if (kind === KIND.center) {
      const nm = d.name[i];
      if (nm === "Brain") g[i] = { type: "ell", cx: 0, cy: lerp(0.905, 0.93, alpha), rx: lerp(0.085, 0.16, alpha), ry: lerp(0.065, 0.12, alpha) };
      else if (/Cerebellum/.test(nm)) g[i] = { type: "ell", cx: 0, cy: lerp(0.835, 0.83, alpha) - alpha * 0.07, rx: lerp(0.05, 0.1, alpha), ry: lerp(0.025, 0.045, alpha) };
      else if (/Brainstem/.test(nm)) g[i] = { type: "seg", a: [0, 0.83 - alpha * 0.05], b: [0, 0.76], sigma: 0.009 };
      else {
        const r = segmentRank(nm), y = r >= 0 ? 0.76 - (r * 0.76) / 30 : 0.4;
        g[i] = { type: "seg", a: [0, y + 0.012], b: [0, y - 0.012], sigma: 0.006 };
      }
      continue;
    }
    const cnt = groupCount.get(kind * 64 + d.region[i]);
    if (ribOf[i] >= 0) {
      const y = 0.585 - 0.026 * ribOf[i];
      g[i] = { type: "bez", a: [0.012, y + 0.035], c: [0.235 - ribOf[i] * 0.004, y + 0.03], b: [0.06, y - 0.075], sigma: 0.004 };
      continue;
    }
    const t0 = (rank[i] + 0.5) / cnt;
    const dt = clamp((kind === KIND.muscle ? 2.4 : 1.4) / cnt, 0.035, 0.6);
    const ta = Math.max(0, t0 - dt / 2), tb = Math.min(1, t0 + dt / 2);
    const A = [lerp(R.a[0], R.b[0], ta), lerp(R.a[1], R.b[1], ta)], B = [lerp(R.a[0], R.b[0], tb), lerp(R.a[1], R.b[1], tb)];
    const len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, px = -(B[1] - A[1]) / len, py = (B[0] - A[0]) / len;
    let off;
    const h = hash01(i, 12);
    if (!d.bilateral[i]) off = (h - 0.5) * 0.3;
    else if (LIMBS.has(reg)) off = (h - 0.5) * 1.5;
    else off = 0.15 + 0.85 * h;
    // paired structures in the head and neck sit away from the midline; limbs use the limb axis
    const ox = px * off * R.hw, oy = py * off * R.hw;
    const blob = BLOB.has(reg);
    g[i] = { type: "seg", a: [A[0] + ox, A[1] + oy], b: [B[0] + ox, B[1] + oy], sigma: kind === KIND.muscle ? (blob ? 0.014 : 0.01) : blob ? 0.009 : 0.005 };
  }

  const cordY = (name) => { const r = segmentRank(name); return r >= 0 ? 0.76 - (r * 0.76) / 30 : null; };
  const memo = new Map(), busy = new Set();
  const muscleCenter = (m) => { const gm = g[m]; return gm ? routePoint(gm, 0.5) : null; };
  const anchorOf = (i) => { const R = routes[d.region[i]]; const t = 0.3 + 0.4 * hash01(i, 14); return [lerp(R.a[0], R.b[0], t) + 0.5 * R.hw, lerp(R.a[1], R.b[1], t)]; };

  function nerve(i) {
    if (g[i]) return g[i];
    if (busy.has(i)) return null;
    busy.add(i);
    const pe = d.parentEdge[i], roots = pe.filter(([, t]) => t === 5).map(([p]) => p);
    const p = parentOf(d, i);
    let a;
    if (roots.length > 1) {
      const ys = roots.map((r) => cordY(d.name[r])).filter((y) => y != null);
      a = [0.012, ys.length ? ys.reduce((s, y) => s + y, 0) / ys.length : 0.5];
    } else if (p >= 0 && d.kind[p] === KIND.center) {
      const gp = g[p]; a = gp ? routePoint(gp, 0.5) : [0, 0.78]; a = [Math.abs(a[0]) + 0.012, a[1]];
    } else if (p >= 0) {
      const gp = nerve(p);
      a = gp ? routePoint(gp, 0.25 + 0.6 * hash01(i, 15)) : [0.02, 0.5];
    } else a = [0.012, anchorOf(i)[1]];
    const ms = subtreeMuscles(d, i).map(muscleCenter).filter(Boolean);
    let b;
    if (ms.length) b = [ms.reduce((s, m) => s + m[0], 0) / ms.length, ms.reduce((s, m) => s + m[1], 0) / ms.length];
    else b = anchorOf(i);
    b = [Math.abs(b[0]), b[1]];
    let len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.04) { b = [a[0] + 0.03 + 0.04 * hash01(i, 16), a[1] - 0.05]; len = Math.hypot(b[0] - a[0], b[1] - a[1]); }
    const bend = (hash01(i, 17) - 0.5) * 0.4 * len, nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
    g[i] = { type: "bez", a, b, c: [(a[0] + b[0]) / 2 + nx * bend, (a[1] + b[1]) / 2 + ny * bend], sigma: 0.0035 + 0.0012 * Math.min(6, d.children[i].length) };
    busy.delete(i);
    return g[i];
  }
  for (let i = 0; i < d.n; i++) if (d.kind[i] === KIND.nerve) nerve(i);
  for (let i = 0; i < d.n; i++) if (!g[i]) g[i] = { type: "seg", a: [0, 0], b: [0, 0.01], sigma: 0.01 };
  return g;
}

function pointAt(g, side, t, k, salt) {
  let x, y;
  if (g.type === "ell") {
    const r = Math.sqrt(t), ang = k * GOLD;
    x = g.cx + g.rx * r * Math.cos(ang); y = g.cy + g.ry * r * Math.sin(ang);
  } else {
    const [bx, by] = routePoint(g, t);
    let dx, dy;
    if (g.type === "bez") { const m = 1 - t; dx = 2 * m * (g.c[0] - g.a[0]) + 2 * t * (g.b[0] - g.c[0]); dy = 2 * m * (g.c[1] - g.a[1]) + 2 * t * (g.b[1] - g.c[1]); }
    else { dx = g.b[0] - g.a[0]; dy = g.b[1] - g.a[1]; }
    const l = Math.hypot(dx, dy) || 1, s = g.sigma;
    x = bx - (dy / l) * gauss(k, salt) * s + (dx / l) * gauss(k, salt + 5) * s * 0.6;
    y = by + (dx / l) * gauss(k, salt) * s + (dy / l) * gauss(k, salt + 5) * s * 0.6;
  }
  return side ? [-x, y] : [x, y];
}

function bodyPositions(d, cloud, alpha) {
  const geo = buildGeometry(d, alpha), pos = new Float32Array(cloud.n * 2);
  for (let p = 0; p < cloud.n; p++) {
    const i = cloud.owner[p], [x, y] = pointAt(geo[i], cloud.side[p], cloud.t[p], p, 20 + (i % 7));
    pos[2 * p] = clamp(x, -LIMIT, LIMIT); pos[2 * p + 1] = clamp(y, -LIMIT, LIMIT);
  }
  return { pos, geo };
}

// Index: regions as panels, structures as small clusters sorted by kind then anatomical order.
function indexPositions(d, cloud) {
  const pos = new Float32Array(cloud.n * 2), labels = [];
  const R = d.regions.length, cols = 5, rows = Math.ceil(R / cols), bw = 0.52, bh = 0.64, gx = 0.06, gy = 0.06;
  const members = Array.from({ length: R }, () => []);
  for (let i = 0; i < d.n; i++) members[d.region[i]].push(i);
  for (let r = 0; r < R; r++) {
    const col = r % cols, row = Math.floor(r / cols);
    const x0 = -((cols * (bw + gx) - gx) / 2) + col * (bw + gx), y0 = ((rows * (bh + gy) - gy) / 2) - row * (bh + gy) - 0.07;
    const m = members[r].sort((a, b) => d.kind[a] - d.kind[b] || a - b), c = Math.max(1, Math.ceil(Math.sqrt(m.length * (bw / (bh - 0.07)))));
    const rr = Math.max(1, Math.ceil(m.length / c)), cell = Math.min(bw / c, (bh - 0.07) / rr);
    labels.push({ text: d.regions[r], x: x0 + bw / 2, y: y0 + 0.035, count: m.length, width: bw });
    m.forEach((i, k) => {
      const cx = x0 + (k % c) * cell + cell / 2 + (bw - c * cell) / 2, cy = y0 - Math.floor(k / c) * cell - cell / 2 - 0.0;
      const n = d.bilateral[i] ? cloud.cnt[i] * 2 : cloud.cnt[i];
      for (let q = 0; q < n; q++) {
        const p = cloud.start[i] + q, rad = cell * 0.46 * Math.sqrt((q + 0.5) / n), ang = q * GOLD;
        pos[2 * p] = cx + rad * Math.cos(ang); pos[2 * p + 1] = cy + rad * Math.sin(ang);
      }
    });
  }
  return { pos, labels, fit: { cx: 0, cy: 0, w: 2.9, h: 2.2 } };
}

const FITS = {
  body: { cx: 0, cy: -0.02, w: 1.6, h: 2.15 }, skeleton: { cx: 0, cy: -0.02, w: 1.75, h: 2.15 }, muscles: { cx: 0, cy: -0.02, w: 1.7, h: 2.15 },
  nervous: { cx: 0, cy: -0.02, w: 2.3, h: 2.15 }, pathway: { cx: 0, cy: -0.02, w: 2.3, h: 2.15 },
};

export function nodeCenters(d, cloud, pos) {
  const c = new Float32Array(d.n * 2);
  for (let i = 0; i < d.n; i++) {
    const n = cloud.cnt[i];
    let sx = 0, sy = 0;
    for (let k = 0; k < n; k++) { const p = cloud.start[i] + k; sx += pos[2 * p]; sy += pos[2 * p + 1]; }
    c[2 * i] = sx / n; c[2 * i + 1] = sy / n;
  }
  return c;
}

export function computeView(view, d, cloud) {
  let pos, labels = [], fit;
  if (view === "index") ({ pos, labels, fit } = indexPositions(d, cloud));
  else {
    const alpha = POSE[view];
    if (alpha == null) throw new Error("unknown view " + view);
    const r = bodyPositions(d, cloud, alpha);
    pos = r.pos; fit = FITS[view];
    if (view === "nervous" || view === "pathway") {
      for (let i = 0; i < d.n; i++) {
        if (d.kind[i] === KIND.nerve && /^(cervical|brachial|lumbar|sacral) plexus$/i.test(d.name[i])) { const p = routePoint(r.geo[i], 0.55); labels.push({ text: d.name[i], x: p[0] + 0.05, y: p[1], sub: true }); }
      }
      labels.push({ text: "brain", x: 0.27, y: 0.99, sub: true }, { text: "spinal cord", x: -0.13, y: 0.4, sub: true });
    }
  }
  return { pos, fit, labels, centers: nodeCenters(d, cloud, pos), view };
}

// per-node visibility target (0..1) for a view
export function viewVisibility(view, d) {
  const v = new Float32Array(d.n);
  for (let i = 0; i < d.n; i++) {
    const k = d.kind[i];
    if (view === "body" || view === "index") v[i] = 1;
    else if (view === "nervous") v[i] = k === KIND.nerve || k === KIND.center ? 1 : 0;
    else if (view === "skeleton") v[i] = k === KIND.bone ? 1 : 0;
    else if (view === "muscles") v[i] = k === KIND.muscle ? 1 : 0;
    else if (view === "pathway") v[i] = k === KIND.nerve || k === KIND.center ? 0.5 : k === KIND.muscle ? 0.45 : 0;
  }
  return v;
}

// per-point transition delay in 0..1: a wave from the center plus noise
export function delaysFor(pos) {
  const n = pos.length / 2, out = new Float32Array(n);
  let maxR = 1e-6;
  for (let i = 0; i < n; i++) maxR = Math.max(maxR, Math.hypot(pos[2 * i], pos[2 * i + 1]));
  for (let i = 0; i < n; i++) out[i] = 0.62 * (Math.hypot(pos[2 * i], pos[2 * i + 1]) / maxR) + 0.38 * hash01(i, 77);
  return out;
}
