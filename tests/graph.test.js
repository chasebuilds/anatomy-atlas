import test from "node:test";
import assert from "node:assert/strict";
import { pathTo, chainTo, parentOf, subtreeMuscles } from "../docs/js/graph.js";
import { fakeData } from "./helpers.js";

const d = fakeData();
const muscle = d.kind.indexOf(1);

test("a muscle path runs from a cord segment, through a plexus or root, to the muscle", () => {
  const p = pathTo(d, muscle);
  assert.ok(p.length >= 3);
  assert.equal(p[p.length - 1], muscle);
  assert.equal(d.kind[p[0]], 3, "starts at a center");
  for (let k = 1; k < p.length - 1; k++) assert.equal(d.kind[p[k]], 2);
  assert.equal(new Set(p).size, p.length);
});

test("every muscle with a nerve gets a path; none loops", () => {
  let any = 0;
  for (let i = 0; i < d.n; i++) if (d.kind[i] === 1) { const p = pathTo(d, i); if (p.length) { any++; assert.equal(new Set(p).size, p.length); } }
  assert.ok(any > 100);
});

test("bones have no path", () => assert.deepEqual(pathTo(d, 0), []));

test("chain survives a cycle", () => {
  const raw = { v: 1, kinds: ["bone", "muscle", "nerve", "center"], regions: ["Head"], etypes: ["innervated_by", "branch_of"], nodes: [["a", "A", 2, 0, 1, 0, ""], ["b", "B", 2, 0, 1, 0, ""]], edges: [[0, 1, 1, 0], [1, 0, 1, 0]] };
  return import("../docs/js/data.js").then(({ decode }) => { const x = decode(raw); const c = chainTo(x, 0); assert.ok(c.length <= 2); assert.equal(parentOf(x, 0), 1); });
});

test("subtree muscles collects through branches", () => {
  let best = 0;
  for (let i = 0; i < d.n; i++) if (d.kind[i] === 2) best = Math.max(best, subtreeMuscles(d, i).length);
  assert.ok(best > 5);
});
