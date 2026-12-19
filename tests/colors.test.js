import test from "node:test";
import assert from "node:assert/strict";
import { nodeColors, pointColors, KIND_COLORS, REGION_COLORS, COLOR_MODES } from "../docs/js/colors.js";
import { buildCloud } from "../docs/js/layouts.js";
import { fakeData } from "./helpers.js";

const d = fakeData();
for (const m of COLOR_MODES) test(`colors ${m} finite in 0..1`, () => {
  for (const light of [false, true]) for (const x of nodeColors(m, d, light)) assert.ok(Number.isFinite(x) && x >= 0 && x <= 1);
});
test("palettes cover every kind and region, all distinct", () => {
  assert.equal(KIND_COLORS.length, d.kinds.length);
  assert.ok(REGION_COLORS.length >= d.regions.length);
  assert.equal(new Set(KIND_COLORS).size, KIND_COLORS.length);
});
test("point colors follow their owner", () => {
  const cloud = buildCloud(d, 3000), nc = nodeColors("system", d), pc = pointColors(nc, cloud.owner);
  assert.equal(pc.length, cloud.n * 3);
  const p = 1234, o = cloud.owner[p];
  assert.deepEqual([pc[3 * p], pc[3 * p + 1], pc[3 * p + 2]], [nc[3 * o], nc[3 * o + 1], nc[3 * o + 2]]);
});
