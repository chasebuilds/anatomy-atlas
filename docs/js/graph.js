// Nerve graph helpers. Pure.
import { KIND } from "./data.js";

const PRIORITY = { 1: 0, 2: 1, 5: 2 }; // branch_of, part_of, root_of

// One chosen parent per node (prefer branch_of, then part_of, then root_of; among roots take the median segment).
export function parentOf(d, i) {
  const pe = d.parentEdge[i];
  if (!pe.length) return -1;
  let best = PRIORITY[pe[0][1]] ?? 9;
  for (const [, t] of pe) best = Math.min(best, PRIORITY[t] ?? 9);
  const c = pe.filter(([, t]) => (PRIORITY[t] ?? 9) === best).map(([p]) => p).sort((a, b) => a - b);
  return c[Math.floor((c.length - 1) / 2)];
}

// Chain root -> ... -> i following parentOf (cycle safe).
export function chainTo(d, i) {
  const out = [i], seen = new Set([i]);
  let cur = i;
  for (let k = 0; k < 24; k++) {
    const p = parentOf(d, cur);
    if (p < 0 || seen.has(p)) break;
    out.push(p); seen.add(p); cur = p;
  }
  return out.reverse();
}

// Innervation path for a muscle or nerve: [center, plexus/root, ..., nerve, muscle]. Empty when unknown.
export function pathTo(d, i) {
  if (d.kind[i] === KIND.muscle) {
    const nerves = d.innervatedBy[i].filter((n) => d.kind[n] === KIND.nerve);
    if (!nerves.length) return [];
    let best = null;
    for (const n of nerves) { const c = chainTo(d, n); if (!best || c.length > best.length) best = c; }
    return [...best, i];
  }
  if (d.kind[i] === KIND.nerve || d.kind[i] === KIND.center) return chainTo(d, i);
  return [];
}

export function subtreeMuscles(d, i, seen = new Set()) {
  if (seen.has(i)) return [];
  seen.add(i);
  const out = [...d.supplies[i].filter((m) => d.kind[m] === KIND.muscle)];
  for (const c of d.children[i]) if (d.kind[c] === KIND.nerve) out.push(...subtreeMuscles(d, c, seen));
  return out;
}
