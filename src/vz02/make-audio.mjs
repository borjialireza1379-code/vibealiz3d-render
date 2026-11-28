// Synthesises the whole soundtrack of vz02 from songs.ts: every note landing plays a distorted power chord
// (the Black Parade "G note" is a piano), a punk drum beat runs on each song's tempo, the transition cymbals crash,
// the intro speaker thumps, quiet effects (landing taps, subscribe stomp + ding, final chord). Effects stay well
// under the melody. Writes public/vz02/mix.wav; then loudnorm → mix-norm.wav (see the end of this file).
// Usage (project root): node --no-warnings src/vz02/make-audio.mjs
import fs from "node:fs";
import { CTA_HIT, DURATION, FINAL_HIT, HITS, LAUNCH_HIT, SONGS, SPANS, TEMPO, THUMPS } from "./songs.ts";

const SR = 44100;
const N = Math.ceil((DURATION + 0.5) * SR);
const lead = new Float32Array(N);
const drums = new Float32Array(N);
const sfx = new Float32Array(N);
const TAU = Math.PI * 2;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const add = (buf, t0, len, fn, gain) => {
  const i0 = Math.round(t0 * SR);
  for (let i = 0; i < len * SR && i0 + i < N; i++) if (i0 + i >= 0) buf[i0 + i] += gain * fn(i / SR);
};

// ─── distorted guitar: a power chord (root + fifth + octave) or a single lead note, two detuned saws per
// partial, tanh drive, one-pole low-pass
function guitar(t0, f, dur, gain, power = true) {
  const len = dur + 0.14, i0 = Math.round(t0 * SR);
  const parts = power ? [[1, 1], [1.4983, 0.75], [2, 0.45]] : [[1, 1], [2, 0.25]];
  const ph = new Float64Array(parts.length * 2);
  let lp = 0, lp2 = 0;
  for (let i = 0; i < len * SR && i0 + i < N; i++) {
    const s = i / SR;
    const env = Math.min(1, s / 0.004) * (s < dur ? 0.72 + 0.28 * Math.exp(-s / 0.07) : Math.exp(-(s - dur) / 0.035));
    let x = 0, k = 0;
    for (const [m, a] of parts)
      for (const d of [0.9965, 1.0035]) {
        ph[k] += (f * m * d) / SR;
        x += a * 2 * (ph[k] - Math.floor(ph[k] + 0.5));
        k++;
      }
    const y = Math.tanh(1.3 * x);
    lp += (y - lp) * 0.32;
    lp2 += (lp - lp2) * 0.5;
    lead[i0 + i] += gain * env * lp2;
  }
}
const piano = (f) => (s) => {
  let v = 0;
  for (let n = 1; n <= 8; n++) v += (Math.sin(TAU * f * n * (1 + 0.0004 * n * n) * s) / n ** 1.4) * Math.exp(-s / (1.3 / n ** 0.7));
  return Math.min(1, s / 0.002) * v;
};

// ─── drums
const kick = (s) => Math.sin(TAU * (45 * s + (75 / 30) * (1 - Math.exp(-30 * s)))) * Math.exp(-s / 0.16) + 0.3 * rnd() * Math.exp(-s / 0.004);
const snare = () => {
  let lp = 0;
  return (s) => {
    const n = rnd();
    lp += (n - lp) * 0.25;
    return (n - lp) * 0.9 * Math.exp(-s / 0.11) + 0.5 * Math.sin(TAU * 190 * s) * Math.exp(-s / 0.045);
  };
};
const hat = () => {
  let lp = 0;
  return (s) => {
    const n = rnd();
    lp += (n - lp) * 0.6;
    return (n - lp) * Math.exp(-s / 0.028);
  };
};
const crash = (dec = 1.3) => {
  let lp = 0;
  const fr = [3150, 4210, 5320, 6870, 7940];
  return (s) => {
    const n = rnd();
    lp += (n - lp) * 0.55;
    let m = 0;
    for (const f of fr) m += Math.sign(Math.sin(TAU * f * s)) * 0.08;
    return ((n - lp) + m) * Math.exp(-s / dec) * Math.min(1, s / 0.002);
  };
};

// ─── melody: one chord per note landing, held until the next note of the same song
for (let h = 0; h < HITS.length; h++) {
  const hit = HITS[h];
  if (hit.kind !== "note") continue;
  const song = SONGS[hit.song];
  let next = null;
  for (let j = h + 1; j < HITS.length; j++)
    if (HITS[j].kind === "note") {
      next = HITS[j];
      break;
    }
  const dur = next && next.song === hit.song ? (next.t - hit.t) * 0.9 : 0.55;
  if (song.pad === "snare") {
    for (const m of hit.chord) add(lead, hit.t, 2.6, piano(hz(m)), 0.5 / hit.chord.length ** 0.5);
    continue;
  }
  // guitar register: melodies above G4 drop an octave, riffs stay where the transcription puts them
  const reg = (m) => (m >= 67 ? m - 12 : m);
  const [low, ...upper] = hit.chord;
  guitar(hit.t, hz(reg(low)), dur, upper.length ? 0.32 : 0.42, true);
  for (const m of upper) guitar(hit.t, hz(reg(m)), dur, 0.26, false);
}

// ─── a punk beat under every song, on its own tempo
SPANS.forEach((sp, k) => {
  const s = SONGS[k];
  const beat = 60 / (s.bpm * TEMPO);
  const fast = s.bpm >= 140;
  for (let b = 0; sp.start + b * beat <= sp.end + 0.6 * beat; b++) {
    const t = sp.start + b * beat;
    if (s.pad === "snare") {
      // marching snare: soft eighths, accent on the beat, bass drum on 1
      if (b % 4 === 0) add(drums, t, 0.4, kick, 0.55);
      add(drums, t, 0.25, snare(), 0.32);
      add(drums, t + beat / 2, 0.25, snare(), 0.14);
      continue;
    }
    if (fast) {
      add(drums, t, 0.4, kick, 0.7); // kick on every beat, snare on the "and": the punk skank beat
      add(drums, t + beat / 2, 0.3, snare(), 0.42);
    } else {
      if (b % 2 === 0) add(drums, t, 0.4, kick, 0.7);
      else add(drums, t, 0.3, snare(), 0.45);
      if (b % 4 === 3) add(drums, t + beat / 2, 0.4, kick, 0.45);
    }
    add(drums, t, 0.06, hat(), 0.12);
    add(drums, t + beat / 2, 0.06, hat(), 0.09);
  }
  add(drums, sp.start, 1.6, crash(1.1), 0.22); // every song comes in on a crash
});

// ─── effects (all quiet)
const tap = (s) => rnd() * Math.exp(-s / 0.006);
for (const hit of HITS) {
  if (hit.kind === "note") add(sfx, hit.t, 0.04, tap, 0.03);
  if (hit.kind === "rebound" || hit.kind === "bounce" || hit.kind === "settle") add(sfx, hit.t, 0.04, tap, 0.012 * Math.min(1, hit.v / 3));
  if (hit.kind === "cymbal") add(drums, hit.t, 2.2, crash(0.9), 0.24);
}
// the intro speaker: a kick on every thump and a big one on the launch, stick clicks counting in
for (const c of THUMPS) add(drums, c, 0.4, kick, 0.45);
add(drums, LAUNCH_HIT.t, 0.5, kick, 0.75);
const b0 = 60 / (SONGS[0].bpm * TEMPO);
for (let n = 4; n >= 1; n--) add(sfx, SPANS[0].start - n * b0, 0.05, (s) => Math.sin(TAU * 2400 * s) * Math.exp(-s / 0.012) + 0.4 * rnd() * Math.exp(-s / 0.004), 0.07);
// subscribe stomp: click + two-note ding
add(sfx, CTA_HIT.t, 0.03, (s) => rnd() * Math.exp(-s / 0.004), 0.22);
for (const [m, d] of [[84, 0.06], [88, 0.2]]) add(sfx, CTA_HIT.t + d, 1.6, (s) => Math.sin(TAU * hz(m) * s) * Math.exp(-s / 0.7) + 0.4 * Math.sin(TAU * hz(m) * 2.76 * s) * Math.exp(-s / 0.25), 0.11);
// the end: one last chord on the stage + crash
guitar(FINAL_HIT.t, hz(40), 2.4, 0.42);
add(drums, FINAL_HIT.t, 3, crash(1.6), 0.28);
add(drums, FINAL_HIT.t, 0.5, kick, 0.8);
// reveal pop
for (const sp of SPANS) add(sfx, sp.reveal, 0.12, (s) => Math.sin(TAU * (900 + 1400 * s) * s) * Math.exp(-s / 0.03), 0.04);

// ─── room: four feedback combs on a send
const dry = new Float32Array(N);
for (let i = 0; i < N; i++) dry[i] = lead[i] + 0.66 * drums[i] + sfx[i];
const wet = new Float32Array(N);
for (const [d, g] of [[0.0297, 0.7], [0.0371, 0.68], [0.0411, 0.66], [0.0437, 0.64]]) {
  const k = Math.round(d * SR), c = new Float32Array(N);
  for (let i = 0; i < N; i++) c[i] = dry[i] * 0.25 + (i >= k ? c[i - k] * g : 0);
  for (let i = 0; i < N; i++) wet[i] += c[i];
}
const out = new Float32Array(N);
for (let i = 0; i < N; i++) out[i] = dry[i] + 0.1 * wet[i];
const fade = Math.round(1.5 * SR);
for (let i = 0; i < fade; i++) out[N - 1 - i] *= i / fade;
const peak = out.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
const g = 0.89 / peak;
const buf = Buffer.alloc(44 + N * 2);
buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 2, 4); buf.write("WAVEfmt ", 8);
buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
buf.write("data", 36); buf.writeUInt32LE(N * 2, 40);
for (let i = 0; i < N; i++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, out[i] * g)) * 32767), 44 + i * 2);
fs.mkdirSync("public/vz02", { recursive: true });
fs.writeFileSync("public/vz02/mix.wav", buf);
const pk = (b, m = 1) => 20 * Math.log10(b.reduce((mx, x) => Math.max(mx, Math.abs(x)), 0) * g * m);
console.log(`wrote public/vz02/mix.wav ${(N / SR).toFixed(1)}s · melody peak ${pk(lead).toFixed(1)} dB · drums ${pk(drums, 0.66).toFixed(1)} dB · sfx ${pk(sfx).toFixed(1)} dB`);
// then: ffmpeg -y -i public/vz02/mix.wav -af loudnorm=I=-14:TP=-1.5:LRA=11 -ar 44100 public/vz02/mix-norm.wav
