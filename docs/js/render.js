// Point renderers: WebGL2 (additive glow, GPU tweens) with a Canvas2D fallback.
import { ease, progress, SWIRL } from "./tween.js";

const VS = `#version 300 es
precision highp float;
in vec2 aFrom; in vec2 aTo; in float aDelay; in vec3 aC0; in vec3 aC1; in float aSize; in float aVis; in float aFlag; in float aPath;
uniform float uT, uDur, uStag, uCm, uTime, uDrift, uPxScale, uDim, uLight, uPulse, uFocus;
uniform vec2 uCenter, uScale, uOff;
out vec3 vCol; out float vA;
void main(){
  float t = clamp((uT - aDelay*uStag)/uDur, 0.0, 1.0);
  float e = t < 0.5 ? 4.0*t*t*t : 1.0 - pow(-2.0*t+2.0, 3.0)/2.0;
  vec2 d = aTo - aFrom;
  vec2 p = mix(aFrom, aTo, e) + vec2(-d.y, d.x) * ${SWIRL.toFixed(3)} * sin(3.14159265*e);
  p += 0.003 * uDrift * vec2(sin(uTime*0.7 + aDelay*40.0), cos(uTime*0.55 + aDelay*31.0));
  vec2 c = (p - uCenter) * uScale + uOff;
  gl_Position = vec4(c, 0.0, 1.0);
  float s = aSize * uPxScale * aVis;
  vec3 col = mix(aC0, aC1, uCm);
  float a = 0.5 + 0.5*aVis;
  if (aFlag > 2.5) {
    float g = exp(-pow((aPath - uPulse) * 7.0, 2.0));
    vec3 highlight = mix(vec3(1.0, 0.97, 0.8), vec3(0.62, 0.12, 0.06), uLight);
    s = s * (2.2 + 3.0 * g); col = mix(col, highlight, 0.35 + 0.6 * g); a = 1.0;
  } else if (aFlag > 1.5) { s = max(s, 4.0 * uPxScale) * 2.0; col = mix(col, vec3(1.0), 0.5 - 0.35 * uLight); a = 1.0; }
  else if (aFlag > 0.5) { s *= 1.8; a = 1.0; }
  else if (uFocus > 0.5) { a *= uDim; }
  vCol = col; vA = a * aVis;
  gl_PointSize = max(s, 0.0);
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vCol; in float vA;
uniform float uLight;
out vec4 o;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float r2 = dot(c, c) * 4.0;
  if (r2 > 1.0) discard;
  float core = exp(-r2 * 7.0);
  float halo = exp(-r2 * 2.2) * 0.32;
  float a = (core + halo) * vA;
  if (uLight > 0.5) o = vec4(vCol * a, a);
  else o = vec4(vCol * a * 0.62, 0.0);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

export class GLRenderer {
  constructor(canvas) {
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "high-performance" });
    if (!gl) throw new Error("no webgl2");
    this.kind = "webgl2";
    this.gl = gl;
    this.canvas = canvas;
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    this.prog = prog;
    this.u = {};
    for (const k of ["uT", "uDur", "uStag", "uCm", "uTime", "uDrift", "uPxScale", "uDim", "uLight", "uCenter", "uScale", "uOff", "uPulse", "uFocus"]) this.u[k] = gl.getUniformLocation(prog, k);
    this.vao = gl.createVertexArray();
    this.bufs = {};
    this.n = 0;
  }
  _attr(name, size, data, usage) {
    const gl = this.gl;
    let b = this.bufs[name];
    gl.bindVertexArray(this.vao);
    if (!b) {
      b = this.bufs[name] = gl.createBuffer();
      const loc = gl.getAttribLocation(this.prog, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage || gl.DYNAMIC_DRAW);
  }
  init(n, sizes) { this.n = n; this._attr("aSize", 1, sizes, this.gl.STATIC_DRAW); }
  setTransition(from, to, delay) { this._attr("aFrom", 2, from); this._attr("aTo", 2, to); this._attr("aDelay", 1, delay); }
  setColors(c0, c1) { this._attr("aC0", 3, c0); this._attr("aC1", 3, c1); }
  setVis(v) { this._attr("aVis", 1, v); }
  setFlags(f, p) { this._attr("aFlag", 1, f); this._attr("aPath", 1, p); }
  resize(w, h, dpr) {
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }
  draw(f) {
    const gl = this.gl, u = this.u;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.prog);
    gl.enable(gl.BLEND);
    if (f.light) gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    else gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    gl.uniform1f(u.uT, f.t); gl.uniform1f(u.uDur, f.dur); gl.uniform1f(u.uStag, f.stag); gl.uniform1f(u.uCm, f.cm);
    gl.uniform1f(u.uTime, f.time); gl.uniform1f(u.uDrift, f.drift); gl.uniform1f(u.uPxScale, f.pxScale);
    gl.uniform1f(u.uDim, f.dim); gl.uniform1f(u.uLight, f.light ? 1 : 0);
    gl.uniform2f(u.uCenter, f.cam.cx, f.cam.cy); gl.uniform2f(u.uScale, f.cam.sx, f.cam.sy); gl.uniform2f(u.uOff, f.cam.ox, f.cam.oy);
    gl.uniform1f(u.uPulse, f.pulse); gl.uniform1f(u.uFocus, f.focus ? 1 : 0);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.POINTS, 0, this.n);
  }
}

export class CanvasRenderer {
  constructor(canvas) {
    this.kind = "canvas2d";
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.n = 0;
    this.w = 1; this.h = 1; this.dpr = 1;
  }
  init(n, sizes) { this.n = n; this.sizes = sizes; this.pos = new Float32Array(n * 2); }
  setTransition(from, to, delay) { this.from = from; this.to = to; this.delay = delay; }
  setColors(c0, c1) { this.c0 = c0; this.c1 = c1; }
  setVis(v) { this.vis = v; }
  setFlags(f, p) { this.flags = f; this.path = p; }
  resize(w, h, dpr) { this.w = w; this.h = h; this.dpr = dpr; this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr); }
  draw(f) {
    const ctx = this.ctx, n = this.n;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.globalCompositeOperation = f.light ? "source-over" : "lighter";
    const { from, to, delay, c0, c1, vis, sizes } = this;
    const small = n > 12000;
    const [hr, hg, hb] = f.light ? [158, 31, 15] : [255, 247, 204];
    for (let i = 0; i < n; i++) {
      const v = vis[i];
      if (v < 0.02) continue;
      const e = ease(progress(f.t, delay[i], f.stag, f.dur));
      const dx = to[2 * i] - from[2 * i], dy = to[2 * i + 1] - from[2 * i + 1], sw = Math.sin(Math.PI * e) * SWIRL;
      const x = from[2 * i] + dx * e - dy * sw, y = from[2 * i + 1] + dy * e + dx * sw;
      const sx = ((x - f.cam.cx) * f.cam.sx + f.cam.ox) * 0.5 + 0.5, sy = 0.5 - ((y - f.cam.cy) * f.cam.sy + f.cam.oy) * 0.5;
      const fl = this.flags[i];
      const pulse = fl === 3 ? Math.exp(-Math.pow((this.path[i] - f.pulse) * 7, 2)) : 0;
      const sizeMultiplier = fl === 3 ? 2.2 + 3 * pulse : fl > 0.5 ? 1.8 : 1;
      const s = Math.max(1, sizes[i] * f.pxScale * v) * sizeMultiplier;
      const tint = fl === 3 ? 0.35 + 0.6 * pulse : 0;
      const k = 3 * i, base = 255 * (1 - tint);
      const red = Math.round((c0[k] + (c1[k] - c0[k]) * f.cm) * base + hr * tint);
      const green = Math.round((c0[k + 1] + (c1[k + 1] - c0[k + 1]) * f.cm) * base + hg * tint);
      const blue = Math.round((c0[k + 2] + (c1[k + 2] - c0[k + 2]) * f.cm) * base + hb * tint);
      const a = (fl > 0.5 ? 1 : f.focus ? f.dim : 0.8) * v * (small ? 0.55 : 0.8);
      ctx.fillStyle = `rgba(${red},${green},${blue},${a})`;
      const px = sx * this.canvas.width, py = sy * this.canvas.height;
      if (small) ctx.fillRect(px - s / 2, py - s / 2, s, s);
      else { ctx.beginPath(); ctx.arc(px, py, s / 2, 0, 6.2832); ctx.fill(); }
    }
    ctx.globalCompositeOperation = "source-over";
  }
}

export function createRenderer(canvas, force) {
  if (force !== "canvas2d") {
    try { return new GLRenderer(canvas); } catch (e) { console.warn("WebGL2 unavailable, using Canvas2D", e); }
    const fresh = canvas.cloneNode(false);
    canvas.replaceWith(fresh);
    canvas = fresh;
  }
  return new CanvasRenderer(canvas);
}
