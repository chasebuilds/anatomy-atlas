// Name search over structures. Pure.
export function norm(s) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}
const cache = new WeakMap();
function names(d) {
  let a = cache.get(d);
  if (!a) { a = d.name.map(norm); cache.set(d, a); }
  return a;
}
// Indices best first: name starts with query, then word starts, then substring; ties by index (anatomical order).
export function searchNodes(d, query, limit = 8) {
  const q = norm(query || "");
  if (q.length < 2) return [];
  const ns = names(d), hits = [];
  for (let i = 0; i < d.n; i++) {
    const at = ns[i].indexOf(q);
    if (at < 0) continue;
    hits.push([at === 0 ? 0 : ns[i][at - 1] === " " ? 1 : 2, ns[i].length, i]);
  }
  hits.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  return hits.slice(0, limit).map((h) => h[2]);
}
export function indexOfId(d, id) {
  return d.id.indexOf(id);
}
