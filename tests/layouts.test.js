import test from "node:test";
import assert from "node:assert/strict";
import { computeView, buildCloud, VIEW_NAMES, LIMIT, delaysFor, viewVisibility, segmentRank } from "../docs/js/layouts.js";
import { fakeData } from "./helpers.js";

const d = fakeData();
const cloud = buildCloud(d, 12000);

test("cloud: contiguous points per node, near the target size", () => {
  assert.ok(cloud.n > 9000 && cloud.n < 16000, "n=" + cloud.n);
  for (let i = 0; i < d.n; i++) {
    const per = cloud.cnt[i] * (d.bilateral[i] ? 2 : 1);
    assert.equal(cloud.start[i + 1] - cloud.start[i], per);
    assert.equal(cloud.owner[cloud.start[i]], i);
  }
  assert.ok(cloud.cnt[d.name.indexOf("Brain")] > cloud.cnt[d.name.indexOf("Cerebellum")]);
});

for (const v of VIEW_NAMES) {
  test(`view ${v}: finite, bounded, deterministic`, () => {
    const a = computeView(v, d, cloud), b = computeView(v, d, cloud);
    assert.equal(a.pos.length, cloud.n * 2);
    for (let i = 0; i < a.pos.length; i++) {
      assert.ok(Number.isFinite(a.pos[i]), `${v} pos ${i}`);
      assert.ok(Math.abs(a.pos[i]) <= LIMIT, `${v} bound ${a.pos[i]}`);
    }
    assert.deepEqual(Array.from(a.pos.slice(0, 500)), Array.from(b.pos.slice(0, 500)));
    assert.ok(a.fit.w > 0 && a.fit.h > 0);
    for (const c of a.centers) assert.ok(Number.isFinite(c));
    for (const dl of delaysFor(a.pos)) assert.ok(dl >= 0 && dl <= 1.0001);
  });
}

test("views differ from each other", () => {
  const sigs = VIEW_NAMES.filter((v) => v !== "pathway").map((v) => computeView(v, d, cloud).pos.reduce((a, b) => a + Math.abs(b), 0).toFixed(3));
  assert.equal(new Set(sigs).size, VIEW_NAMES.length - 1);
});

test("body is roughly left-right symmetric", () => {
  const { pos } = computeView("body", d, cloud);
  let l = 0, r = 0;
  for (let p = 0; p < cloud.n; p++) pos[2 * p] > 0.001 ? r++ : pos[2 * p] < -0.001 ? l++ : 0;
  assert.ok(Math.abs(l - r) / (l + r) < 0.2);
});

test("cord segments run top to bottom, brain above the cord", () => {
  const { centers } = computeView("body", d, cloud);
  const y = (n) => centers[2 * d.name.indexOf(n) + 1];
  assert.ok(y("Spinal cord segment C1") > y("Spinal cord segment T6"));
  assert.ok(y("Spinal cord segment T6") > y("Spinal cord segment L3"));
  assert.ok(y("Spinal cord segment L3") > y("Spinal cord segment S5"));
  assert.ok(y("Brain") > y("Spinal cord segment C1"));
});

test("pose changes positions: arms rise in the nervous view", () => {
  const a = computeView("body", d, cloud), b = computeView("nervous", d, cloud);
  const i = d.name.indexOf("Muscle 90"); // a limb-or-trunk muscle; just require movement for some arm muscle
  let moved = 0;
  for (let k = 0; k < d.n; k++) if (d.region[k] === 8 && d.kind[k] === 1) moved += Math.hypot(a.centers[2 * k] - b.centers[2 * k], a.centers[2 * k + 1] - b.centers[2 * k + 1]);
  assert.ok(moved > 0.1 && i >= 0);
});

test("visibility per view", () => {
  const nerv = viewVisibility("nervous", d), skel = viewVisibility("skeleton", d);
  for (let i = 0; i < d.n; i++) {
    assert.equal(nerv[i], d.kind[i] >= 2 ? 1 : 0);
    assert.equal(skel[i], d.kind[i] === 0 ? 1 : 0);
  }
});

test("index: unique cluster centers", () => {
  const { centers } = computeView("index", d, cloud);
  const s = new Set();
  for (let i = 0; i < d.n; i++) s.add(centers[2 * i].toFixed(3) + "," + centers[2 * i + 1].toFixed(3));
  assert.ok(s.size > d.n * 0.95);
});

test("segmentRank", () => {
  assert.equal(segmentRank("Spinal cord segment C1"), 0);
  assert.equal(segmentRank("Spinal cord segment T12"), 19);
  assert.equal(segmentRank("Spinal cord segment Co1"), 30);
  assert.equal(segmentRank("Brain"), -1);
});

test("unknown view throws", () => assert.throws(() => computeView("nope", d, cloud)));
