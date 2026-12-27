import { loadData, wikidataUrl, KIND } from "./data.js";
import { buildCloud, computeView, viewVisibility, delaysFor, VIEW_INFO, VIEW_NAMES, gauss } from "./layouts.js";
import { nodeColors, pointColors, COLOR_MODES, KIND_COLORS, KIND_NAMES, REGION_COLORS } from "./colors.js";
import { parseHash, serializeHash } from "./hash.js";
import { searchNodes, indexOfId } from "./search.js";
import { pathTo } from "./graph.js";
import { posAt } from "./tween.js";
import { createRenderer } from "./render.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const reducedQ = matchMedia("(prefers-reduced-motion: reduce)");
const mobileQ = matchMedia("(max-width: 760px)");
const reduced = () => reducedQ.matches;
const fmt = new Intl.NumberFormat("en-US");

let d, cloud, R, canvas, overlay, octx;
const S = parseHash(location.hash);
const hadHash = location.hash.length > 1;
let light = false;
try { light = localStorage.getItem("anatomy-atlas-theme") === "light"; } catch {}
if (params.get("theme") === "light") light = true;
if (params.get("theme") === "dark") light = false;

const st = {
  view: S.view, color: S.color, hideKinds: new Set(S.hide), hideRegions: new Set(S.hideRegions), sel: -1, hover: -1, path: [],
  touring: !hadHash && !reduced() && !params.has("notour"),
  W: 1, H: 1, dpr: 1, L: 0, B: 0, lastInteract: -99, lastView: 0,
};
const layouts = {};
let from, to, delay, cur, vis, visT, c0, c1, cm = 1, cmStart = 0, flags, pathv, sizes;
let tStart = 0, dur = 1.5, stag = 0.95, now = 0, prev = 0;
let cam = { cx: 0, cy: 0, zoom: 1 }, tgt = { cx: 0, cy: 0, zoom: 1 };
let grid = null, visDirty = true, flagDirty = true;

const getLayout = (v) => (layouts[v] ||= computeView(v, d, cloud));
const total = () => dur + stag;
const elapsed = () => now - tStart;
const settled = () => elapsed() >= total();

function insets() { if (mobileQ.matches) { st.L = 0; st.B = Math.min(st.H * 0.5, $("panel").offsetHeight + 16); } else { st.L = $("panel").offsetWidth + 32; st.B = 0; } }
function baseScale() { const f = getLayout(st.view).fit; return Math.min((st.W - st.L) / f.w, (st.H - st.B) / f.h) * (mobileQ.matches ? 0.98 : 0.94); }
const scale = () => baseScale() * cam.zoom;
function w2s(x, y, c = cam) { const s = baseScale() * c.zoom; return [st.W / 2 + st.L / 2 + (x - c.cx) * s, st.H / 2 - st.B / 2 - (y - c.cy) * s]; }
function s2w(px, py, c = cam) { const s = baseScale() * c.zoom; return [c.cx + (px - st.W / 2 - st.L / 2) / s, c.cy - (py - st.H / 2 + st.B / 2) / s]; }
function fitCamera() { const f = getLayout(st.view).fit; tgt = { cx: f.cx, cy: f.cy, zoom: 1 }; }
function resize() {
  st.W = innerWidth; st.H = innerHeight; st.dpr = Math.min(devicePixelRatio || 1, 2);
  R.resize(st.W, st.H, st.dpr);
  overlay.width = Math.round(st.W * st.dpr); overlay.height = Math.round(st.H * st.dpr);
  insets();
}

// ---- visibility and highlight state ----
function computeVisTargets() {
  const nv = viewVisibility(st.view, d);
  for (let i = 0; i < d.n; i++) if (st.hideKinds.has(d.kind[i]) || st.hideRegions.has(d.region[i])) nv[i] = 0;
  if (st.view === "pathway") for (const i of st.path) nv[i] = 1;
  for (let p = 0; p < cloud.n; p++) visT[p] = nv[cloud.owner[p]];
  visDirty = true;
}
function computeFlags() {
  flags.fill(0); pathv.fill(-1);
  const mark = (i, f) => { for (let p = cloud.start[i]; p < cloud.start[i + 1]; p++) flags[p] = f; };
  if (st.hover >= 0) mark(st.hover, 1);
  if (st.sel >= 0) mark(st.sel, 2);
  if (st.view === "pathway" && st.path.length) {
    const L = st.path.length;
    st.path.forEach((i, k) => { for (let p = cloud.start[i]; p < cloud.start[i + 1]; p++) { flags[p] = 3; pathv[p] = (k + (d.kind[i] === KIND.muscle ? 0.5 : cloud.t[p])) / L; } });
  }
  R.setFlags(flags, pathv);
}
function setSelection(i, { card = true, zoom = false } = {}) {
  st.sel = i;
  st.path = i >= 0 ? pathTo(d, i) : [];
  if (i >= 0 && zoom) {
    const v = viewVisibility(st.view, d)[i] === 0 || st.hideKinds.has(d.kind[i]) || st.hideRegions.has(d.region[i]);
    if (v) { st.hideKinds.delete(d.kind[i]); st.hideRegions.delete(d.region[i]); syncLegend(); setView(d.kind[i] === KIND.bone ? "skeleton" : d.kind[i] === KIND.muscle ? "muscles" : "body"); }
  }
  computeVisTargets(); computeFlags();
  if (i < 0 || !card) $("card").classList.add("hidden"); else renderCard(i);
  $("gl").setAttribute("aria-label", "Point cloud of human anatomy" + (i >= 0 ? ", selected: " + d.name[i] : ""));
  refreshPathStatus();
  if (i >= 0 && zoom) {
    const c = getLayout(st.view).centers;
    tgt = { cx: c[2 * i], cy: c[2 * i + 1], zoom: st.view === "index" ? 7 : d.kind[i] === KIND.center && /Brain/.test(d.name[i]) ? 6 : 4.5 };
  }
  persist();
}

// ---- transitions ----
function setView(v, { instant = false } = {}) {
  const first = !from;
  if (!first && v === st.view && !instant) return;
  if (!first) { posAt(from, to, delay, elapsed(), stag, dur, cur); from.set(cur); }
  st.view = v;
  const L = getLayout(v);
  to = L.pos; delay = delaysFor(to);
  if (first) {
    from = new Float32Array(cloud.n * 2);
    for (let p = 0; p < cloud.n; p++) { from[2 * p] = gauss(p, 40) * 0.08; from[2 * p + 1] = gauss(p, 41) * 0.08 + 0.1; }
  }
  R.setTransition(from, to, delay);
  tStart = now; st.lastView = now;
  if (reduced() || instant) { dur = 0.001; stag = 0; } else { dur = 1.5; stag = 0.95; }
  grid = null;
  computeVisTargets(); computeFlags();
  fitCamera();
  if (first || instant) cam = { ...tgt };
  refreshViewUI();
  refreshPathStatus();
}
function setColorMode(m, { instant = false } = {}) {
  const k = cm >= 1 ? c1 : c0.map((x, i) => x + (c1[i] - x) * cm);
  c0 = Float32Array.from(k);
  c1 = pointColors(nodeColors(m, d, light), cloud.owner);
  st.color = m;
  cm = instant || reduced() ? 1 : 0; cmStart = now;
  R.setColors(c0, c1);
  refreshColorUI();
}

// ---- picking (nearest visible point, returns its node) ----
const CELL = 0.012, GX = 300, GY = 200;
function buildGrid() {
  const cells = GX * GY, start = new Int32Array(cells + 1), id = new Int32Array(cloud.n), ci = new Int32Array(cloud.n);
  for (let p = 0; p < cloud.n; p++) {
    const gx = Math.min(GX - 1, Math.max(0, Math.floor((to[2 * p] + 1.8) / CELL))), gy = Math.min(GY - 1, Math.max(0, Math.floor((to[2 * p + 1] + 1.2) / CELL)));
    ci[p] = gy * GX + gx; start[ci[p] + 1]++;
  }
  for (let c = 0; c < cells; c++) start[c + 1] += start[c];
  const fill = start.slice(0, cells);
  for (let p = 0; p < cloud.n; p++) id[fill[ci[p]]++] = p;
  grid = { start, id };
}
function pick(px, py) {
  if (!settled()) return -1;
  if (!grid) buildGrid();
  const r = (mobileQ.matches ? 18 : 9) / scale();
  const [wx, wy] = s2w(px, py);
  const g0x = Math.floor((wx - r + 1.8) / CELL), g1x = Math.floor((wx + r + 1.8) / CELL), g0y = Math.floor((wy - r + 1.2) / CELL), g1y = Math.floor((wy + r + 1.2) / CELL);
  let best = -1, bd = r;
  for (let gy = Math.max(0, g0y); gy <= Math.min(GY - 1, g1y); gy++) for (let gx = Math.max(0, g0x); gx <= Math.min(GX - 1, g1x); gx++) {
    const c = gy * GX + gx;
    for (let k = grid.start[c]; k < grid.start[c + 1]; k++) {
      const p = grid.id[k];
      if (visT[p] < 0.3) continue;
      const dist = Math.hypot(to[2 * p] - wx, to[2 * p + 1] - wy);
      if (dist < bd) { bd = dist; best = p; }
    }
  }
  return best < 0 ? -1 : cloud.owner[best];
}

// ---- card and tooltip ----
function names(list, max) { return list.slice(0, max); }
function renderCard(i) {
  $("cname").textContent = d.name[i];
  $("cmeta").textContent = KIND_NAMES[d.kind[i]].replace("Brain and cord", "Brain or spinal cord").replace(/s$/, "") + " · " + d.regions[d.region[i]] + (d.ta[i] ? " · TA98 " + d.ta[i] : "") + (d.hand[i] ? " · hand-filled backbone" : "");
  const box = $("cdetail");
  box.innerHTML = "";
  const sec = (title, list, max = 14) => {
    const l = [...new Set(list)];
    if (!l.length) return;
    const h = document.createElement("h4"); h.textContent = title + " (" + l.length + ")";
    const wrap = document.createElement("div"); wrap.className = "refs";
    for (const j of l.slice(0, max)) {
      const b = document.createElement("button"); b.className = "ref"; b.textContent = d.name[j];
      b.onclick = () => { userTouch(); setSelection(j, { zoom: true }); $("cname").focus({ preventScroll: true }); };
      wrap.append(b);
    }
    if (l.length > max) { const m = document.createElement("span"); m.className = "muted"; m.textContent = "+" + (l.length - max) + " more"; wrap.append(m); }
    box.append(h, wrap);
  };
  const k = d.kind[i];
  if (k === KIND.muscle) { sec("Innervated by", d.innervatedBy[i]); sec("Origin", d.origins[i]); sec("Insertion", d.insertions[i]); }
  if (k === KIND.nerve || k === KIND.center) { sec("Branch of / root", d.parents[i]); sec("Branches", d.children[i]); sec("Supplies", d.supplies[i], 12); }
  if (k === KIND.bone) { sec("Muscle origins here", d.originOf[i]); sec("Muscle insertions here", d.insertionOf[i]); }
  const path = pathTo(d, i);
  if (k === KIND.muscle && !d.innervatedBy[i].length) { const p = document.createElement("p"); p.className = "note"; p.textContent = "No innervation is recorded for this muscle in the source data."; box.append(p); }
  const trace = $("ctrace");
  trace.hidden = path.length < 2;
  trace.onclick = () => { userTouch(); setView("pathway"); persist(); };
  const wd = wikidataUrl(d, i);
  $("cwd").hidden = !wd; if (wd) $("cwd").href = wd;
  $("card").classList.remove("hidden");
}
function showTip(i, px, py) {
  const tip = $("tip");
  if (i < 0) { tip.classList.remove("on"); return; }
  tip.innerHTML = "";
  const b = document.createElement("b"); b.textContent = d.name[i];
  const s1 = document.createElement("span"); s1.textContent = KIND_NAMES[d.kind[i]].replace(/s$/, "").toLowerCase() + " · " + d.regions[d.region[i]];
  tip.append(b, s1);
  if (d.kind[i] === KIND.muscle && d.innervatedBy[i].length) { const s2 = document.createElement("span"); s2.textContent = "innervated by " + d.name[d.innervatedBy[i][0]]; tip.append(s2); }
  else if (d.kind[i] === KIND.nerve && d.supplies[i].length) { const s2 = document.createElement("span"); s2.textContent = "supplies " + d.supplies[i].length + " muscle" + (d.supplies[i].length > 1 ? "s" : ""); tip.append(s2); }
  const w = tip.offsetWidth;
  tip.style.left = Math.min(st.W - w / 2 - 8, Math.max(w / 2 + 8, px)) + "px";
  tip.style.top = Math.max(tip.offsetHeight + 12, py - 14) + "px";
  tip.classList.add("on");
}

// ---- hash ----
let writing = false;
function persist() {
  if (st.touring) return;
  const s = { view: st.view, color: st.color, q: $("search").value.trim(), p: st.sel >= 0 ? d.id[st.sel] : "", hide: [...st.hideKinds].sort((a, b) => a - b), hideRegions: [...st.hideRegions].sort((a, b) => a - b) };
  writing = true;
  history.replaceState(null, "", location.pathname + location.search + serializeHash(s));
  writing = false;
}

// ---- UI ----
function refreshViewUI() { for (const b of $("views").children) { b.classList.toggle("on", b.dataset.v === st.view); b.setAttribute("aria-pressed", b.dataset.v === st.view); } $("hint").textContent = VIEW_INFO[st.view].hint; }
function refreshPathStatus() {
  const status = $("path-status");
  status.hidden = st.view !== "pathway";
  if (status.hidden) return;
  if (st.sel < 0) status.textContent = "Choose a muscle or nerve to trace.";
  else if (st.path.length < 2) status.textContent = "No route recorded for " + d.name[st.sel] + ".";
  else {
    const inferred = st.path.some((child, i) => i > 0 && d.edges.some(([a, b, , hand]) => hand && ((a === child && b === st.path[i - 1]) || (b === child && a === st.path[i - 1]))));
    const coverage = inferred ? "Includes inferred branches" : "Schematic route";
    status.textContent = coverage + " · " + d.name[st.path[0]] + " → " + d.name[st.sel];
  }
}
function refreshColorUI() {
  for (const b of $("colors").children) { b.classList.toggle("on", b.dataset.c === st.color); b.setAttribute("aria-pressed", b.dataset.c === st.color); }
  $("colorkey").textContent = st.color === "system" ? "Bone ivory, muscle red, nerve gold-green, brain and cord gold." : "Each body region has its own color.";
}
function syncLegend() {
  for (const c of $("legend").children) { const off = st.hideKinds.has(+c.dataset.k); c.classList.toggle("off", off); c.setAttribute("aria-pressed", String(!off)); }
  for (const c of $("regions").children) { const off = st.hideRegions.has(+c.dataset.r); c.classList.toggle("off", off); c.setAttribute("aria-pressed", String(!off)); }
}
function chip(label, color, count, onclick, attrs) {
  const b = document.createElement("button"); b.className = "chip"; b.type = "button";
  const dot = document.createElement("i"); dot.style.background = color; dot.style.color = color;
  const sm = document.createElement("small"); sm.textContent = fmt.format(count);
  b.append(dot, label, sm);
  Object.assign(b.dataset, attrs);
  b.onclick = onclick;
  return b;
}
function buildUI() {
  VIEW_NAMES.forEach((v) => {
    const b = document.createElement("button"); b.className = "pill"; b.dataset.v = v; b.textContent = VIEW_INFO[v].label;
    b.onclick = () => { userTouch(); setView(v); persist(); };
    $("views").append(b);
  });
  COLOR_MODES.forEach((m) => {
    const b = document.createElement("button"); b.className = "pill"; b.dataset.c = m; b.textContent = m === "system" ? "System" : "Region";
    b.onclick = () => { userTouch(); setColorMode(m); persist(); };
    $("colors").append(b);
  });
  KIND_NAMES.forEach((nm, k) => $("legend").append(chip(nm, KIND_COLORS[k], d.kindCount[k], () => {
    userTouch(); st.hideKinds.has(k) ? st.hideKinds.delete(k) : st.hideKinds.add(k); syncLegend(); computeVisTargets(); persist();
  }, { k })));
  d.regions.forEach((nm, r) => $("regions").append(chip(nm, REGION_COLORS[r % REGION_COLORS.length], d.regionCount[r], () => {
    userTouch(); st.hideRegions.has(r) ? st.hideRegions.delete(r) : st.hideRegions.add(r); syncLegend(); computeVisTargets(); persist();
  }, { r })));
  $("allsys").onclick = () => { userTouch(); st.hideKinds.clear(); syncLegend(); computeVisTargets(); persist(); };
  $("allreg").onclick = () => { userTouch(); st.hideRegions.clear(); syncLegend(); computeVisTargets(); persist(); };
  $("sub").textContent = fmt.format(d.n) + " structures, " + fmt.format(cloud.n) + " points: " + d.kindCount[0] + " bones, " + d.kindCount[1] + " muscles, " + d.kindCount[2] + " nerves";
  $("theme").onclick = () => { userTouch(); setTheme(!light); };
  $("tour").onclick = () => { st.touring = !st.touring; st.lastView = now; tourUI(); if (!st.touring) persist(); };
  $("share").onclick = async () => {
    st.touring = false; tourUI(); persist();
    try { await navigator.clipboard.writeText(location.href); $("share").textContent = "Copied"; } catch { $("share").textContent = "Copy from the address bar"; }
    setTimeout(() => ($("share").textContent = "Copy link"), 1800);
  };
  $("cardclose").onclick = () => { setSelection(-1); $("search").focus({ preventScroll: true }); };
  const setCollapsed = (collapsed) => {
    $("panel").classList.toggle("collapsed", collapsed);
    $("handle").setAttribute("aria-expanded", String(!collapsed));
    setTimeout(insets, 320); // re-fit the figure once the sheet has moved
  };
  $("handle").onclick = () => setCollapsed(!$("panel").classList.contains("collapsed"));
  $("panel").addEventListener("pointerdown", userTouch);
  $("card").addEventListener("pointerdown", userTouch);
  const search = $("search"), results = $("results");
  let hits = [], hi = 0;
  const renderHits = () => {
    results.innerHTML = "";
    hits.forEach((i, k) => {
      const li = document.createElement("li"); li.className = k === hi ? "sel" : "";
      li.id = "hit-" + k; li.setAttribute("role", "option"); li.setAttribute("aria-selected", String(k === hi));
      const a = document.createElement("span"); a.textContent = d.name[i];
      const b = document.createElement("small"); b.textContent = KIND_NAMES[d.kind[i]].replace(/s$/, "").toLowerCase() + " · " + d.regions[d.region[i]];
      li.append(a, b); li.onclick = () => choose(i); results.append(li);
    });
    search.setAttribute("aria-expanded", String(hits.length > 0));
    if (hits.length) search.setAttribute("aria-activedescendant", "hit-" + hi); else search.removeAttribute("aria-activedescendant");
  };
  const choose = (i) => { userTouch(); search.value = d.name[i]; hits = []; renderHits(); setSelection(i, { zoom: true }); if (mobileQ.matches) setCollapsed(true); };
  search.addEventListener("input", () => { userTouch(); hits = searchNodes(d, search.value, 7); hi = 0; renderHits(); });
  search.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && hits[hi] != null) choose(hits[hi]);
    else if (e.key === "ArrowDown") { hi = Math.min(hits.length - 1, hi + 1); renderHits(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { hi = Math.max(0, hi - 1); renderHits(); e.preventDefault(); }
    else if (e.key === "Escape") { hits = []; renderHits(); }
  });
  search.addEventListener("search", () => { if (!search.value) setSelection(-1); });
  refreshViewUI(); refreshColorUI(); tourUI(); syncLegend();
}
function tourUI() { $("tour").textContent = "Auto-tour: " + (st.touring ? "on" : "off"); $("tour").classList.toggle("on", st.touring); }
function userTouch() {
  st.lastInteract = now;
  if (tourMuscle >= 0) { tourMuscle = -1; setSelection(-1); } // drop the tour's card-less pick
  if (st.touring) { st.touring = false; tourUI(); persist(); }
}
function setTheme(l) {
  light = l;
  document.documentElement.dataset.theme = l ? "light" : "dark";
  document.querySelector('meta[name="theme-color"]').content = l ? "#f6efe6" : "#0b0a14";
  try { localStorage.setItem("anatomy-atlas-theme", l ? "light" : "dark"); } catch {}
  if (d && R) { c1 = pointColors(nodeColors(st.color, d, light), cloud.owner); c0 = c1; cm = 1; R.setColors(c0, c1); }
}

// ---- pointer interaction ----
function bindPointer() {
  const pts = new Map();
  let drag = null, pinch = 0, moved = 0;
  canvas.addEventListener("pointerdown", (e) => {
    userTouch(); canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 1) { drag = { x: e.clientX, y: e.clientY }; moved = 0; canvas.classList.add("drag"); }
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) {
      if (e.pointerType === "mouse") {
        const i = pick(e.clientX, e.clientY);
        if (i !== st.hover) { st.hover = i; computeFlags(); }
        canvas.classList.toggle("pointer", i >= 0); showTip(i, e.clientX, e.clientY);
      }
      return;
    }
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()], dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch > 0) zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, dist / pinch);
      pinch = dist; moved = 99; return;
    }
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y, s = scale();
      moved += Math.abs(dx) + Math.abs(dy);
      cam.cx -= dx / s; cam.cy += dy / s; tgt.cx = cam.cx; tgt.cy = cam.cy; tgt.zoom = cam.zoom;
      drag = { x: e.clientX, y: e.clientY }; showTip(-1);
    }
  });
  const up = (e) => {
    const was = pts.has(e.pointerId);
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = 0;
    if (pts.size === 0) {
      canvas.classList.remove("drag");
      if (was && drag && moved < 6 && e.type === "pointerup") { const i = pick(e.clientX, e.clientY); if (i >= 0) setSelection(i); else if (st.sel >= 0) setSelection(-1); }
      drag = null;
    }
  };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("pointerleave", () => { if (!pts.size) { if (st.hover >= 0) { st.hover = -1; computeFlags(); } showTip(-1); } });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); userTouch(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016))); }, { passive: false });
  addEventListener("keydown", (e) => {
    if (/^(INPUT|TEXTAREA|BUTTON|A|SELECT)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey || e.key === "Tab") return;
    userTouch();
    const n = VIEW_NAMES.indexOf(st.view);
    if (e.key === "ArrowRight") { setView(VIEW_NAMES[(n + 1) % VIEW_NAMES.length]); persist(); }
    else if (e.key === "ArrowLeft") { setView(VIEW_NAMES[(n + VIEW_NAMES.length - 1) % VIEW_NAMES.length]); persist(); }
    else if (e.key === "Escape") setSelection(-1);
    else if (e.key === "0") fitCamera();
    else if (e.key === "/") { e.preventDefault(); $("search").focus(); $("search").select(); }
  });
}
function zoomAt(px, py, k) {
  const [wx, wy] = s2w(px, py), z = Math.min(120, Math.max(0.6, cam.zoom * k));
  cam.zoom = z; tgt.zoom = z;
  const s = baseScale() * z;
  cam.cx = wx - (px - st.W / 2 - st.L / 2) / s; cam.cy = wy + (py - st.H / 2 + st.B / 2) / s;
  tgt.cx = cam.cx; tgt.cy = cam.cy; showTip(-1);
}

// ---- overlay ----
function effCam() {
  if (reduced() || now - st.lastInteract < 3 || st.sel >= 0) return cam;
  const k = Math.min(1, (now - st.lastInteract - 3) / 3);
  return { cx: cam.cx + 0.03 * Math.sin(now * 0.13) * k / cam.zoom, cy: cam.cy + 0.02 * Math.cos(now * 0.1) * k / cam.zoom, zoom: cam.zoom * (1 + 0.01 * Math.sin(now * 0.2) * k) };
}
function drawOverlay() {
  const c = octx, dpr = st.dpr;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, st.W, st.H);
  const ink = light ? "42,34,56" : "236,234,246", L = getLayout(st.view), eff = effCam(), pt = (x, y) => w2s(x, y, eff);
  const a = Math.max(0, Math.min(1, (elapsed() - total() * 0.72) / 0.7));
  if (a > 0) {
    c.textAlign = "center"; c.textBaseline = "middle";
    const placed = [];
    for (const lb of L.labels) {
      const [sx, sy] = pt(lb.x, lb.y);
      if (sx < -80 || sx > st.W + 80 || sy < -20 || sy > st.H + 20) continue;
      c.font = `${lb.sub || (lb.width && mobileQ.matches) ? 11 : 13}px ui-rounded, "Segoe UI", system-ui, sans-serif`;
      c.fillStyle = `rgba(${ink},${(lb.sub ? 0.55 : 0.82) * a})`;
      const label = lb.count != null && !mobileQ.matches ? lb.text + "  " + fmt.format(lb.count) : lb.text;
      const hw = Math.min(c.measureText(label).width, lb.width ? lb.width * baseScale() * eff.zoom : 1e9) / 2 + 4;
      if (placed.some(([x, y, w]) => Math.abs(x - sx) < w + hw && Math.abs(y - sy) < 16)) continue; // skip overlapping labels
      placed.push([sx, sy, hw]);
      const mw = lb.width ? lb.width * baseScale() * eff.zoom : undefined;
      c.lineJoin = "round"; c.lineWidth = 3.5; c.strokeStyle = light ? `rgba(250,244,236,${0.85 * a})` : `rgba(14,12,26,${0.85 * a})`; // halo keeps labels legible over the glow
      c.strokeText(label, sx, sy, mw);
      c.fillText(label, sx, sy, mw);
    }
  }
  if (st.sel >= 0 && settled() && !(st.view === "pathway" && st.path.length)) {
    const [sx, sy] = pt(L.centers[2 * st.sel], L.centers[2 * st.sel + 1]), r = 20 + 2.5 * Math.sin(now * 3.2);
    c.strokeStyle = light ? "rgba(194,65,12,0.9)" : "rgba(255,214,150,0.95)"; c.lineWidth = 1.5;
    c.beginPath(); c.arc(sx, sy, r, 0, 6.2832); c.stroke();
    c.font = '600 13px ui-rounded, "Segoe UI", system-ui, sans-serif'; c.textAlign = "left"; c.textBaseline = "middle";
    const w = c.measureText(d.name[st.sel]).width, tx = sx + r + 8;
    c.fillStyle = `rgba(${ink},0.95)`; c.fillText(d.name[st.sel], tx + w + 8 > st.W ? sx - r - 8 - w : tx, sy);
  }
}

// ---- frame ----
let tourMuscle = -1;
function frame(ts) {
  now = ts / 1000;
  const dt = Math.min(0.1, now - prev); prev = now;
  const k = 1 - Math.exp(-dt * (reduced() ? 40 : 4.5));
  cam.cx += (tgt.cx - cam.cx) * k; cam.cy += (tgt.cy - cam.cy) * k; cam.zoom += (tgt.zoom - cam.zoom) * k;
  if (cm < 1) cm = Math.min(1, (now - cmStart) / 0.9);
  if (visDirty) {
    let any = false;
    const kv = 1 - Math.exp(-dt * 7);
    for (let p = 0; p < cloud.n; p++) { const df = visT[p] - vis[p]; if (df !== 0) { vis[p] = Math.abs(df) < 0.01 ? visT[p] : vis[p] + df * kv; any = true; } }
    R.setVis(vis);
    if (!any) visDirty = false;
  }
  if (st.touring && settled() && now - st.lastView > 6.5) {
    if (st.view === "pathway" && tourMuscle >= 0) { tourMuscle = -1; setSelection(-1); }
    const n = VIEW_NAMES.indexOf(st.view), nx = VIEW_NAMES[(n + 1) % VIEW_NAMES.length];
    setView(nx);
    if (nx === "pathway") {
      if (tourMuscle < 0) for (let i = 0, c = 0; i < d.n && tourMuscle < 0; i++) if (d.kind[i] === KIND.muscle && d.region[i] === 8 && pathTo(d, i).length >= 4 && ++c > 2) tourMuscle = i;
      if (tourMuscle < 0) for (let i = 0; i < d.n; i++) if (d.kind[i] === KIND.muscle && pathTo(d, i).length >= 3) { tourMuscle = i; break; }
      if (tourMuscle >= 0) setSelection(tourMuscle, { card: false });
    }
  }
  const e = effCam(), s = baseScale() * e.zoom, small = Math.min(st.W, st.H) / 900;
  R.draw({
    t: now - tStart, dur, stag, cm: cm < 1 ? cm * cm * (3 - 2 * cm) : 1, time: now, drift: reduced() ? 0 : 1,
    pxScale: st.dpr * Math.max(0.8, Math.min(1.35, small)) * Math.pow(Math.max(e.zoom, 0.3), 0.55) * (mobileQ.matches ? 0.9 : 1),
    dim: st.view === "pathway" ? 0.55 : 0.3, light, focus: st.sel >= 0, pulse: reduced() ? 0.5 : ((now * 0.4) % 1.3) - 0.15,
    cam: { cx: e.cx, cy: e.cy, sx: (2 * s) / st.W, sy: (2 * s) / st.H, ox: st.L / st.W, oy: st.B / st.H },
  });
  drawOverlay();
  requestAnimationFrame(frame);
}

async function main() {
  document.documentElement.dataset.theme = light ? "light" : "dark";
  document.querySelector('meta[name="theme-color"]').content = light ? "#f6efe6" : "#0b0a14";
  try { d = await loadData("data/anatomy.json"); } catch (err) { $("loading").textContent = "Could not load data: " + err.message; return; }
  cloud = buildCloud(d, mobileQ.matches ? 30000 : 44000);
  R = createRenderer($("gl"), params.get("renderer"));
  canvas = R.canvas; overlay = $("overlay"); octx = overlay.getContext("2d");
  sizes = new Float32Array(cloud.n);
  for (let p = 0; p < cloud.n; p++) {
    const k = d.kind[cloud.owner[p]];
    sizes[p] = (k === KIND.nerve ? 2.5 : k === KIND.center ? 2.3 : k === KIND.bone ? 2.1 : 2.0) * (0.8 + 0.5 * ((p * 2654435761) % 1000) / 1000);
  }
  R.init(cloud.n, sizes);
  cur = new Float32Array(cloud.n * 2); vis = new Float32Array(cloud.n); visT = new Float32Array(cloud.n); flags = new Float32Array(cloud.n); pathv = new Float32Array(cloud.n);
  c1 = pointColors(nodeColors(st.color, d, light), cloud.owner); c0 = c1; cm = 1; R.setColors(c0, c1);
  buildUI(); resize();
  if (S.p) { const i = indexOfId(d, S.p); if (i >= 0) { st.sel = i; st.path = pathTo(d, i); } }
  setView(st.view);
  if (reduced()) vis.set(visT);
  bindPointer();
  addEventListener("resize", resize);
  mobileQ.addEventListener("change", resize);
  addEventListener("hashchange", () => {
    if (writing) return;
    const n = parseHash(location.hash);
    st.hideKinds = new Set(n.hide); st.hideRegions = new Set(n.hideRegions); syncLegend();
    if (n.color !== st.color) setColorMode(n.color);
    if (n.view !== st.view) setView(n.view); else computeVisTargets();
    $("search").value = n.q;
    const i = n.p ? indexOfId(d, n.p) : -1;
    if (i >= 0) setSelection(i, { zoom: true });
    else { const h = n.q ? searchNodes(d, n.q, 1) : []; setSelection(h.length ? h[0] : -1); }
  });
  $("loading").classList.add("done");
  if (st.sel >= 0) renderCard(st.sel);
  else if (S.q) { $("search").value = S.q; const h = searchNodes(d, S.q, 1); if (h.length) setSelection(h[0]); }
  window.__atlas = { st, setView, setColorMode, select: (i, o) => setSelection(i, o), d: () => d, cloud: () => cloud, renderer: R.kind };
  requestAnimationFrame((t) => { prev = t / 1000; tStart = t / 1000; now = t / 1000; st.lastView = now; requestAnimationFrame(frame); });
}
main();
