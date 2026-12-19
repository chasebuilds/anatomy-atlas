// Shareable URL hash: #v=nervous&c=region&q=median&p=Q123&h=0,2&r=1
export const VIEWS = ["body", "nervous", "skeleton", "muscles", "pathway", "index"];
export const COLORS = ["system", "region"];
export const DEFAULTS = { view: "body", color: "system", q: "", p: "", hide: [], hideRegions: [] };

const ids = (s) => [...new Set((s || "").split(",").map((x) => parseInt(x, 10)).filter((x) => Number.isInteger(x) && x >= 0 && x < 64))].sort((a, b) => a - b);

export function parseHash(str) {
  const s = { ...DEFAULTS, hide: [], hideRegions: [] };
  const raw = (str || "").replace(/^#/, "");
  if (!raw) return s;
  const p = new URLSearchParams(raw);
  if (VIEWS.includes(p.get("v"))) s.view = p.get("v");
  if (COLORS.includes(p.get("c"))) s.color = p.get("c");
  s.q = (p.get("q") || "").slice(0, 80);
  const id = p.get("p") || "";
  if (/^[A-Za-z0-9:_-]{1,24}$/.test(id)) s.p = id;
  s.hide = ids(p.get("h"));
  s.hideRegions = ids(p.get("r"));
  return s;
}

export function serializeHash(s) {
  const p = new URLSearchParams();
  if (s.view !== DEFAULTS.view) p.set("v", s.view);
  if (s.color !== DEFAULTS.color) p.set("c", s.color);
  if (s.q) p.set("q", s.q);
  if (s.p) p.set("p", s.p);
  if (s.hide && s.hide.length) p.set("h", s.hide.join(","));
  if (s.hideRegions && s.hideRegions.length) p.set("r", s.hideRegions.join(","));
  const out = p.toString();
  return out ? "#" + out : "";
}
