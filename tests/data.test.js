import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { decode, wikidataUrl, KIND } from "../docs/js/data.js";
import { fakeRaw } from "./helpers.js";

test("decode builds columns and adjacency", () => {
  const d = decode(fakeRaw());
  assert.equal(d.n, d.name.length);
  assert.equal(d.kindCount.reduce((a, b) => a + b, 0), d.n);
  let supplied = 0;
  for (let i = 0; i < d.n; i++) supplied += d.supplies[i].length;
  assert.equal(supplied, d.edges.filter((e) => e[2] === 0).length);
  for (let i = 0; i < d.n; i++) for (const n of d.innervatedBy[i]) assert.ok(d.supplies[n].includes(i));
});

test("wikidata url only for real ids", () => {
  const d = decode(fakeRaw());
  assert.match(wikidataUrl(d, 0), /wikidata\.org\/wiki\/Q1000/);
  assert.equal(wikidataUrl(d, d.name.indexOf("Brain")), "");
});

const p = new URL("../docs/data/anatomy.json", import.meta.url);
test("shipped dataset, when present, is well formed", { skip: !fs.existsSync(p) }, () => {
  const raw = JSON.parse(fs.readFileSync(p, "utf8"));
  const d = decode(raw);
  assert.ok(d.kindCount[KIND.bone] > 50 && d.kindCount[KIND.muscle] > 100 && d.kindCount[KIND.nerve] > 50);
  assert.equal(d.kindCount[KIND.center], 34); // brain, stem, cerebellum, 31 segments
  assert.ok(fs.statSync(p).size < 3 * 1024 * 1024);
  const ids = new Set(d.id);
  assert.equal(ids.size, d.n, "ids unique");
  for (const [a, b, t] of raw.edges) {
    assert.ok(a >= 0 && a < d.n && b >= 0 && b < d.n && a !== b);
    if (t === 0) assert.ok(d.kind[a] === KIND.muscle && d.kind[b] === KIND.nerve);
  }
  for (let i = 0; i < d.n; i++) assert.ok(d.name[i].length > 0 && d.region[i] < raw.regions.length);
});
