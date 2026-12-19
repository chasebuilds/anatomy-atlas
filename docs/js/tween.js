// Shared easing. The GLSL in render.js mirrors these formulas.
export const SWIRL = 0.16;

export function ease(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function progress(elapsed, delay, stagger, dur) {
  const t = (elapsed - delay * stagger) / dur;
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

// writes position of point i into out[2*i..]
export function posAt(from, to, delay, elapsed, stagger, dur, out) {
  const n = delay.length;
  for (let i = 0; i < n; i++) {
    const e = ease(progress(elapsed, delay[i], stagger, dur));
    const fx = from[2 * i], fy = from[2 * i + 1], dx = to[2 * i] - fx, dy = to[2 * i + 1] - fy;
    const s = Math.sin(Math.PI * e) * SWIRL;
    out[2 * i] = fx + dx * e - dy * s;
    out[2 * i + 1] = fy + dy * e + dx * s;
  }
  return out;
}
