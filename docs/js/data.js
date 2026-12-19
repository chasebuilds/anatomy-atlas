// Decoder for docs/data/anatomy.json. Pure; no DOM.
export const KIND = { bone: 0, muscle: 1, nerve: 2, center: 3 };
const T = { innervated_by: 0, branch_of: 1, part_of: 2, origin: 3, insertion: 4, root_of: 5, segment: 6 };

export function decode(raw) {
  const rows = raw.nodes, n = rows.length;
  const d = {
    n, id: new Array(n), name: new Array(n), kind: new Uint8Array(n), region: new Uint8Array(n),
    bilateral: new Uint8Array(n), hand: new Uint8Array(n), ta: new Array(n),
    kinds: raw.kinds, regions: raw.regions, etypes: raw.etypes, src: raw.src || "",
    edges: raw.edges, // [a, b, type, hand]
  };
  for (let i = 0; i < n; i++) {
    const r = rows[i];
    d.id[i] = r[0]; d.name[i] = r[1]; d.kind[i] = r[2]; d.region[i] = r[3]; d.bilateral[i] = r[4]; d.hand[i] = r[5]; d.ta[i] = r[6] || "";
  }
  const mk = () => Array.from({ length: n }, () => []);
  d.innervatedBy = mk(); d.supplies = mk(); d.parents = mk(); d.children = mk(); d.origins = mk(); d.insertions = mk(); d.originOf = mk(); d.insertionOf = mk();
  d.parentEdge = mk(); // [parent, typeIndex] pairs, nerve tree
  for (const [a, b, t] of d.edges) {
    if (a < 0 || b < 0 || a >= n || b >= n) continue;
    switch (t) {
      case T.innervated_by: d.innervatedBy[a].push(b); d.supplies[b].push(a); break;
      case T.branch_of: case T.part_of: case T.root_of:
        if (t === T.root_of) { d.parents[b].push(a); d.children[a].push(b); d.parentEdge[b].push([a, t]); }
        else { d.parents[a].push(b); d.children[b].push(a); d.parentEdge[a].push([b, t]); }
        break;
      case T.origin: d.origins[a].push(b); d.originOf[b].push(a); break;
      case T.insertion: d.insertions[a].push(b); d.insertionOf[b].push(a); break;
    }
  }
  d.kindCount = new Int32Array(raw.kinds.length);
  for (let i = 0; i < n; i++) d.kindCount[d.kind[i]]++;
  d.regionCount = new Int32Array(raw.regions.length);
  for (let i = 0; i < n; i++) d.regionCount[d.region[i]]++;
  return d;
}

export async function loadData(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("data fetch failed: " + res.status);
  return decode(await res.json());
}

export function wikidataUrl(d, i) {
  return /^Q\d+$/.test(d.id[i]) ? "https://www.wikidata.org/wiki/" + d.id[i] : "";
}

export function kindLabel(d, i) { return d.kinds[d.kind[i]]; }
