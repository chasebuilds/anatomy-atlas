// Palettes. Pure.
export const KIND_COLORS = ["#f4ead2", "#ff5a62", "#b8e65c", "#ffd56a"]; // bone ivory, muscle red, nerve gold-green, brain+cord gold
// light theme: ivory and gold vanish on cream, so each kind gets its own deeper ink
export const KIND_COLORS_LIGHT = ["#7a6342", "#c8323c", "#4f7d0c", "#b0700a"];
export const KIND_NAMES = ["Bones", "Muscles", "Nerves", "Brain and cord"];
export const REGION_COLORS = [
  "#ffb86b", "#ff8fa3", "#7fb6ff", "#6ee7b7", "#c4a1ff", "#ffd86b", "#5ad1e6", "#ff9d5c", "#8bd450", "#f78fb3", "#fff1a8", "#a3b8ff", "#ff6b6b", "#ffe27a",
];
export const COLOR_MODES = ["system", "region"];

export function hexToRgb(h) {
  const v = parseInt(h.slice(1), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}
const K = KIND_COLORS.map(hexToRgb), KL = KIND_COLORS_LIGHT.map(hexToRgb), R = REGION_COLORS.map(hexToRgb);

export function nodeColor(mode, d, i, light = false) {
  if (mode === "region") return R[d.region[i] % R.length];
  return (light ? KL : K)[Math.min(d.kind[i], K.length - 1)];
}

// per-node colors (n*3), darker on light backgrounds
export function nodeColors(mode, d, light = false) {
  const out = new Float32Array(d.n * 3), k = light && mode === "region" ? 0.62 : 1;
  for (let i = 0; i < d.n; i++) { const c = nodeColor(mode, d, i, light); out[3 * i] = c[0] * k; out[3 * i + 1] = c[1] * k; out[3 * i + 2] = c[2] * k; }
  return out;
}
// expand node colors to points
export function pointColors(nodeCols, owner) {
  const out = new Float32Array(owner.length * 3);
  for (let p = 0; p < owner.length; p++) { const o = owner[p] * 3; out[3 * p] = nodeCols[o]; out[3 * p + 1] = nodeCols[o + 1]; out[3 * p + 2] = nodeCols[o + 2]; }
  return out;
}
