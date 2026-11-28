// Ball path and camera for vz02, pure math on top of songs.ts (three's Vector3 only), so a Node script can
// project points through the same camera to check the framing without rendering.
import * as THREE from "three";
import { BALL_Z, BR, FINAL_HIT, G, HITS, INTRO, SPANS, THUMPS, TRANSITION, type Hit } from "./songs.ts";

const V3 = THREE.Vector3;
export const land = (h: Hit) => new V3(h.x, h.y + BR, BALL_Z);
const smooth = (a: number, b: number, x: number) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/** one gravity for every arc: vy is solved so the ball leaves a at s=0 and lands on b at s=T */
export const arc = (a: THREE.Vector3, b: THREE.Vector3, T: number, s: number) => {
  const vy = (b.y - a.y) / T + (G * T) / 2;
  const u = s / T;
  return new V3(a.x + (b.x - a.x) * u, a.y + vy * s - (G * s * s) / 2, a.z + (b.z - a.z) * u);
};
export const velAt = (t: number) => {
  const i = lastIndex(t);
  if (i < 0 || i >= HITS.length - 1) return new V3();
  const a = HITS[i], b = HITS[i + 1];
  if (b.kind === "hold") return new V3();
  const T = b.t - a.t, s = t - a.t;
  return new V3((b.x - a.x) / T, (b.y - a.y) / T + (G * T) / 2 - G * s, 0);
};

export const lastIndex = (t: number) => {
  let lo = -1, hi = HITS.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (HITS[m].t <= t) lo = m;
    else hi = m - 1;
  }
  return lo;
};

const THUMP_HOP = 0.12; // the speaker cone throws the resting ball 3–4 cm up on every beat of the intro
export function ballAt(t: number): THREE.Vector3 {
  const p0 = land(HITS[0]);
  if (t <= HITS[0].t) {
    for (const c of THUMPS) {
      const s = t - c;
      if (s >= 0 && s < THUMP_HOP) p0.y += ((G * THUMP_HOP) / 2) * s - (G * s * s) / 2;
    }
    return p0;
  }
  const last = HITS[HITS.length - 1];
  if (t >= last.t) return land(last);
  const i = lastIndex(t);
  const a = HITS[i], b = HITS[i + 1];
  if (b.kind === "hold") return land(a); // sitting still on the pad
  return arc(land(a), land(b), b.t - a.t, t - a.t);
}

/** the camera follows a gaussian-smoothed track (±1 s), never the hop itself */
export function trackAt(t: number) {
  const p = new V3();
  let w = 0;
  for (let j = -12; j <= 12; j++) {
    const k = Math.exp(-((j / 6) ** 2));
    p.addScaledVector(ballAt(Math.min(FINAL_HIT.t + 1, Math.max(0, t + j * 0.08))), k);
    w += k;
  }
  return p.divideScalar(w);
}

/** which song the HUD and the world are on: switches at the crash cymbal before it */
export const songAt = (t: number) => {
  let k = -1;
  for (let i = 0; i < SPANS.length; i++) if (t >= SPANS[i].start - TRANSITION / 2 - 0.02) k = i;
  return k;
};

// a slight dutch angle that flips side at every song (blended through the cymbal hop)
const rollAt = (t: number) => {
  let r = -0.02;
  SPANS.forEach((s, i) => {
    const target = i % 2 ? 0.026 : -0.026;
    const u = smooth(s.start - TRANSITION / 2 - 0.15, s.start + 0.25, t);
    r += (target - r) * u;
  });
  return r * (1 - smooth(FINAL_HIT.t, FINAL_HIT.t + 2, t));
};

export function camAt(t: number) {
  const c = trackAt(t);
  const intro = 1 - smooth(INTRO - 0.9, INTRO + 0.6, t);
  const outro = smooth(FINAL_HIT.t, FINAL_HIT.t + 5, t);
  // a small punch on every hard landing (punk energy), scaled by the impact speed
  const i0 = lastIndex(t);
  const h = i0 >= 0 ? HITS[i0] : null;
  const k = h ? t - h.t : 9;
  const punch = h ? Math.min(1, h.v / 12) * 0.035 * Math.exp(-k / 0.07) : 0;
  const pos = new V3(
    c.x - 2.2 + 0.45 * Math.sin(t * 0.31) + 0.5 * outro - 0.5 * intro,
    c.y + 1.7 + 0.12 * Math.sin(t * 0.43) - punch + 0.5 * outro + 0.15 * intro,
    7.4 - 0.5 * outro + 0.5 * intro,
  );
  const look = new V3(c.x + 1.25 - 2.8 * outro + 0.9 * intro, c.y - 0.3 + 1.5 * outro + 1.15 * intro, 0);
  return { pos, look, roll: rollAt(t) };
}
