import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const EM = String.fromCharCode(0x2014);
const skip = new Set(["node_modules", ".git", "cache", "media"]);
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(js|html|css|md|py|json|yml)$/.test(e.name) && !e.name.endsWith(".log")) out.push(p);
  }
  return out;
}

test("no em dashes and no personal paths in tracked text files", () => {
  for (const f of walk(root)) {
    if (f.endsWith("nerds.json")) continue;
    const t = fs.readFileSync(f, "utf8");
    assert.ok(!t.includes(EM), "em dash in " + f);
    assert.ok(!/[A-Za-z]:[\\/]Users[\\/]/.test(t) || f.endsWith("repo.test.js"), "personal path in " + f);
  }
});

test("main canvas is exposed to screen readers as an image", () => {
  const html = fs.readFileSync(path.join(root, "docs", "index.html"), "utf8");
  assert.match(html, /<canvas id="gl" role="img" aria-label="[^"]+"/);
  const app = fs.readFileSync(path.join(root, "docs", "js", "app.js"), "utf8");
  assert.match(app, /\$\("gl"\)\.setAttribute\("aria-label"/);
});

test("search box is an ARIA combobox over a listbox of options", () => {
  const html = fs.readFileSync(path.join(root, "docs", "index.html"), "utf8");
  assert.match(html, /id="search"[^>]*role="combobox"[^>]*aria-controls="results"/);
  assert.match(html, /<ul id="results"[^>]*role="listbox"/);
  const app = fs.readFileSync(path.join(root, "docs", "js", "app.js"), "utf8");
  assert.match(app, /setAttribute\("role", "option"\)/);
  assert.match(app, /aria-activedescendant/);
});

test("card keeps keyboard focus when its links rebuild it or it closes", () => {
  const html = fs.readFileSync(path.join(root, "docs", "index.html"), "utf8");
  assert.match(html, /<h3 id="cname" tabindex="-1">/);
  const app = fs.readFileSync(path.join(root, "docs", "js", "app.js"), "utf8");
  assert.match(app, /\$\("cname"\)\.focus\(/);
  assert.match(app, /cardclose"\)\.onclick = \(\) => \{[^}]*\$\("search"\)\.focus\(/);
});

test("slash key jumps to the search box and says so", () => {
  const html = fs.readFileSync(path.join(root, "docs", "index.html"), "utf8");
  assert.match(html, /id="search"[^>]*aria-keyshortcuts="\/"/);
  const app = fs.readFileSync(path.join(root, "docs", "js", "app.js"), "utf8");
  assert.match(app, /e\.key === "\/"\) \{ e\.preventDefault\(\); \$\("search"\)\.focus\(\)/);
});
