import test from "node:test";
import assert from "node:assert/strict";
import { parseHash, serializeHash, DEFAULTS } from "../docs/js/hash.js";

test("defaults serialize to empty", () => assert.equal(serializeHash(parseHash("")), ""));
test("round trip", () => {
  const s = { view: "pathway", color: "region", q: "median nerve", p: "Q1364876", hide: [0, 2], hideRegions: [3, 4] };
  assert.deepEqual(parseHash(serializeHash(s)), s);
});
test("hand-filled ids survive", () => assert.equal(parseHash("#p=h:brachial").p, "h:brachial"));
test("garbage is ignored", () => {
  const s = parseHash("#v=evil&c=%00&h=x,-1,999&p=%3Cscript%3E&r=q");
  assert.equal(s.view, DEFAULTS.view); assert.equal(s.color, DEFAULTS.color);
  assert.deepEqual(s.hide, []); assert.equal(s.p, ""); assert.deepEqual(s.hideRegions, []);
});
