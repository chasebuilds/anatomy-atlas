import test from "node:test";
import assert from "node:assert/strict";
import { ease, progress, posAt } from "../docs/js/tween.js";

test("ease endpoints and monotonic", () => {
  assert.equal(ease(0), 0); assert.equal(ease(1), 1);
  let prev = -1;
  for (let t = 0; t <= 1; t += 0.05) { const e = ease(t); assert.ok(e >= prev); prev = e; }
});
test("progress clamps and honors delay", () => {
  assert.equal(progress(0, 1, 1, 1), 0); assert.equal(progress(5, 0, 1, 1), 1); assert.equal(progress(1.5, 1, 1, 1), 0.5);
});
test("posAt hits the endpoints", () => {
  const from = new Float32Array([0, 0, 1, 1]), to = new Float32Array([2, 3, -1, 4]), delay = new Float32Array([0, 1]), out = new Float32Array(4);
  posAt(from, to, delay, 0, 1, 1, out); assert.deepEqual(Array.from(out), [0, 0, 1, 1]);
  posAt(from, to, delay, 10, 1, 1, out); assert.deepEqual(Array.from(out), [2, 3, -1, 4]);
});
