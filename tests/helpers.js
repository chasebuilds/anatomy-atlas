import { decode } from "../docs/js/data.js";
import { hash01 } from "../docs/js/layouts.js";

export const KINDS = ["bone", "muscle", "nerve", "center"];
export const REGIONS = ["Head", "Neck", "Thorax", "Abdomen", "Pelvis", "Shoulder", "Arm", "Forearm", "Hand", "Thigh", "Leg", "Foot", "Brain", "Spinal cord"];
export const ETYPES = ["innervated_by", "branch_of", "part_of", "origin", "insertion", "root_of", "segment"];

// A small synthetic library with the same shape as docs/data/anatomy.json.
export function fakeRaw(nb = 120, nm = 200, nn = 60) {
  const nodes = [], edges = [];
  const add = (id, name, kind, region, bil, hand = 0) => { nodes.push([id, name, kind, region, bil, hand, ""]); return nodes.length - 1; };
  for (let i = 0; i < nb; i++) add("Q" + (1000 + i), i % 17 === 0 ? "Rib " + (i / 17 + 1) : "Bone " + i, 0, i % 12, i % 9 ? 1 : 0);
  for (let i = 0; i < nm; i++) add("Q" + (2000 + i), "Muscle " + i, 1, i % 12, 1);
  const brain = add("h:brain", "Brain", 3, 12, 0, 1), stem = add("h:stem", "Brainstem", 3, 12, 0, 1);
  add("h:cbl", "Cerebellum", 3, 12, 0, 1);
  const seg = {};
  const names = ["C1", "C2", "C3", "C4", "C5", "C6", "C7", "C8", ...Array.from({ length: 12 }, (_, i) => "T" + (i + 1)), ...Array.from({ length: 5 }, (_, i) => "L" + (i + 1)), ...Array.from({ length: 5 }, (_, i) => "S" + (i + 1)), "Co1"];
  for (const s of names) seg[s] = add("h:" + s, "Spinal cord segment " + s, 3, 13, 0, 1);
  const plex = {};
  for (const [nm_, segs] of [["brachial plexus", ["C5", "C6", "C7", "C8", "T1"]], ["lumbar plexus", ["L1", "L2", "L3", "L4"]], ["sacral plexus", ["L4", "L5", "S1", "S2", "S3"]]]) {
    plex[nm_] = add("h:" + nm_, nm_, 2, 5, 1, 1);
    for (const s of segs) edges.push([seg[s], plex[nm_], 5, 1]);
  }
  const cranial = add("h:vag", "vagus nerve", 2, 0, 1, 1);
  edges.push([stem, cranial, 5, 1]);
  const first = nodes.length, parents = Object.values(plex);
  for (let i = 0; i < nn; i++) {
    const id = add("Q" + (3000 + i), "Nerve " + i, 2, 5 + (i % 7), 1);
    const p = i < 6 ? parents[i % 3] : first + Math.floor(hash01(i, 3) * i);
    edges.push([id, p, i % 2 ? 1 : 2, 0]);
  }
  for (let i = 0; i < nm; i++) {
    edges.push([nb + i, first + Math.floor(hash01(i, 4) * nn), 0, 0]);
    edges.push([nb + i, Math.floor(hash01(i, 5) * nb), i % 2 ? 3 : 4, 0]);
  }
  return { v: 1, src: "test", kinds: KINDS, regions: REGIONS, etypes: ETYPES, nodes, edges };
}
export const fakeData = (...a) => decode(fakeRaw(...a));
