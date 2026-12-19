import test from "node:test";
import assert from "node:assert/strict";
import { searchNodes, norm, indexOfId } from "../docs/js/search.js";
import { fakeData } from "./helpers.js";

const d = fakeData();
test("norm strips accents", () => assert.equal(norm("Crème"), "creme"));
test("short queries return nothing", () => assert.deepEqual(searchNodes(d, "a"), []));
test("prefix beats substring, limit respected", () => {
  const r = searchNodes(d, "muscle 1", 5);
  assert.equal(r.length, 5);
  assert.ok(d.name[r[0]].toLowerCase().startsWith("muscle 1"));
});
test("finds hand-filled backbone by name", () => {
  const r = searchNodes(d, "brachial");
  assert.equal(d.name[r[0]], "brachial plexus");
});
test("indexOfId", () => { assert.equal(indexOfId(d, "Q1005"), 5); assert.equal(indexOfId(d, "nope"), -1); });
