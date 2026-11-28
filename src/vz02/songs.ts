// Vibealiz3D #02 — "Guess the 10 punk songs" (16:9, 60 fps, ~1:50). Songs, the punk prop each one is played on,
// and the whole timeline with REAL ball physics: one constant gravity for every hop, landings solved so each arc
// lands exactly on its note, held notes make the ball bounce back off its pad (each rebound REST × the impact)
// and settle, transitions bounce off a crash cymbal. Pure data + math, no imports: make-audio.mjs imports it too.
// Song choice: videos/vibealiz/research/punk-2026-11-28.md (most streamed punk on Spotify + the G-note meme).
// Hooks: transcribed from pianoletternotes.blogspot.com letter notes (see the research file), 1 letter column = a 16th.
// Notes: "E5/1" = E5 for one beat, "A#3+C#4/0.5" = two notes at once (riff + top line), "R/0.5" = rest.

export type Pad = "cab" | "pedal" | "tv" | "snare" | "case" | "skate" | "tape" | "stud" | "can" | "phone" | "amp" | "vinyl";
export type Level = "EASY" | "MEDIUM" | "HARD" | "LEGEND";

export type Song = {
  title: string;
  band: string;
  bpm: number;
  notes: string;
  pad: Pad;
  level: Level;
  accent: string; // neon / HUD colour of the world
  colors: string[]; // prop palette
  tint: string; // light tint on the graffiti wall
  neon: string; // neon sign on the wall (never a spoiler)
  caption?: [number, string]; // [seconds after the song starts, line]
  power?: boolean; // riff songs: every note is a power chord on its root (default: the melody rides a power chord too)
};

const rep = (s: string, n: number) => Array(n).fill(s).join(" ");
const IDIOT = "G#4/0.5 G#4/0.5 G#4/0.5 C#5/1 C#5/0.5 C#5/0.5 F#4/1 F#4/0.5 C#5/1 G#4/1 F#4/1";
const HOLIDAY = "F3/1 F3/0.75 F3/0.25 C#3/1 C#3/0.75 C#3/0.25 G#3/1 G#3/0.75 G#3/0.25 D#3/1 D#3/0.75 D#3/0.25";
const BOP = "C#4/0.5 E4/0.5 E4/0.5 E4/0.5 D4/0.5 C#4/1";

export const SONGS: Song[] = [
  {
    title: "AMERICAN IDIOT", band: "GREEN DAY", bpm: 186, pad: "pedal", level: "EASY", accent: "#ffd21f", colors: ["#ffd21f", "#2ec4ff", "#ff5a36", "#7cff4f", "#c86bff"], tint: "#fff1cc", neon: "LOUD", power: true,
    notes: `${rep(IDIOT, 4)} G#4/2`,
    caption: [3.0, "EVERYONE KNOWS THIS ONE"],
  },
  {
    title: "THE KIDS AREN'T ALRIGHT", band: "THE OFFSPRING", bpm: 100, pad: "can", level: "EASY", accent: "#2effa8", colors: ["#ff2e88", "#2ec4ff", "#ffd21f", "#2effa8", "#ff7a1f", "#f2f2f2"], tint: "#d2ffe9", neon: "DIY",
    notes:
      "A#3/0.5 A#3+C#4/0.5 A#3/0.5 A#3+C#4/0.5 A#3/0.5 A#3/0.5 A#3+C4/0.5 A#3/0.5 A#3+C4/0.5 A#3/0.5 A#3+C4/0.5 A#3+C4/0.5 A#3+C#4/0.5 " +
      "A#3/1 F#3/0.5 F#3/0.5 F#3+C#4/0.5 F#3/0.5 F#3+C#4/0.5 F#3/0.5 F#3/0.5 F#3+C4/0.5 F#3/0.5 F#3+C4/0.5 F#3/0.5 " +
      "F#3+C4/0.5 F#3+C4/0.5 F#3+C#4/0.5 F#3/1",
    caption: [2.6, "SAY IT BEFORE THE TIMER"],
  },
  {
    title: "BOULEVARD OF BROKEN DREAMS", band: "GREEN DAY", bpm: 167, pad: "case", level: "EASY", accent: "#2ee6ff", colors: ["#16171a", "#1e2024"], tint: "#d2f6ff", neon: "FAST",
    notes: "F5/0.5 D#5/1 C#5/1 D#5/1 C#5/0.5 D#5/1.5 F5/1 D#5/1 C#5/0.5 A#4/2.5 A#4/1 C5/1 C#5/1 G#5/1 F5/2 D#5/1 C#5/1 D#5/1 C#5/0.5 D#5/1.5 F5/1 D#5/1 C#5/0.5 A#4/2",
  },
  {
    title: "SHOULD I STAY OR SHOULD I GO", band: "THE CLASH", bpm: 113, pad: "phone", level: "MEDIUM", accent: "#ff2d2d", colors: ["#c8141c", "#a80f16"], tint: "#ffd6d6", neon: "RIOT",
    notes:
      "F#4/0.5 D4/0.5 D4/0.5 F#4/0.5 D4/0.5 D4/0.5 C4/0.5 D4/1.5 D4/0.5 D4/0.5 D4/0.5 F#4/0.5 D4/0.5 F#4/0.5 F#4/0.5 D4/1.5 " +
      "A4/0.5 A4/0.5 A4/0.5 C5/0.5 A4/0.5 A4/0.5 A4/1.5 A4/0.5 G4/0.5 F#4/0.5 D4/2",
  },
  {
    title: "BASKET CASE", band: "GREEN DAY", bpm: 170, pad: "tape", level: "MEDIUM", accent: "#ff9a1f", colors: ["#ff9a1f", "#f2efe6", "#2b2b2f", "#3ad1c4"], tint: "#ffe6c8", neon: "OI!",
    notes: "B4/1.5 A4/0.5 G#4/0.5 A4/1 B4/3.5 D#5/1 E5/1 D#5/1 C#5/0.5 B4/1 G#4/2",
  },
  {
    title: "YOU'RE GONNA GO FAR, KID", band: "THE OFFSPRING", bpm: 170, pad: "skate", level: "MEDIUM", accent: "#9dff2e", colors: ["#ff3fa4", "#2ec4ff", "#ffd21f", "#9dff2e", "#ff7a1f"], tint: "#e6ffd2", neon: "WILD",
    notes:
      "E4/0.5 E4/0.5 D4/0.5 C4/0.25 C4/1.25 C4/0.5 D4/0.5 E4/0.5 E4/0.5 D4/0.5 C4/0.25 C4/1.25 " +
      "C4/0.5 D4/0.5 D4/0.5 E4/0.5 E4/0.5 E4/0.5 E4/1 E4/0.5 E4/0.5 F4/0.5 E4/0.5 " +
      "D4/0.5 C4/0.5 E4/0.5 D4/1 D4/0.5 E4/0.5 E4/0.5 D4/0.5 C4/0.25 C4/1.25 C4/2",
    caption: [2.4, "ONLY REAL FANS GET THIS"],
  },
  {
    title: "HOLIDAY", band: "GREEN DAY", bpm: 146, pad: "tv", level: "HARD", accent: "#ff3b30", colors: ["#2a2622", "#3a332c"], tint: "#ffd9cf", neon: "NOISE", power: true,
    notes: `${rep(HOLIDAY, 3)} F3/2`,
  },
  {
    title: "IN TOO DEEP", band: "SUM 41", bpm: 100, pad: "stud", level: "HARD", accent: "#ff4fd8", colors: ["#141416", "#1b1b1e"], tint: "#ffd6f2", neon: "MOSH",
    notes:
      "B4/0.25 B4/0.25 B4/0.5 B4/0.5 E5/0.5 B4/0.5 G#5/0.5 B4/1 B4/0.25 B4/0.25 B4/0.5 B4/0.5 A4/0.5 G#4/0.5 A4/0.5 B4/1 " +
      "B4/0.25 B4/0.25 B4/0.5 B4/0.5 E5/0.5 B4/0.5 G#5/0.5 B4/1 B4/0.25 B4/0.25 B4/0.5 B4/0.5 A4/0.5 G#4/0.5 F#4/0.5 E4/2",
  },
  {
    title: "BLITZKRIEG BOP", band: "RAMONES", bpm: 177, pad: "cab", level: "HARD", accent: "#ff2e88", colors: ["#1b1b1e", "#232327"], tint: "#ffd6e8", neon: "1976",
    notes: `A3/1 A3/1.5 ${BOP} E4/2 ${BOP} E4/2 ${BOP} E4/2 ${BOP} A3/2`,
    caption: [2.8, "THE SONG THAT STARTED IT ALL"],
  },
  {
    title: "WELCOME TO THE BLACK PARADE", band: "MY CHEMICAL ROMANCE", bpm: 80, pad: "snare", level: "LEGEND", accent: "#dfe6ff", colors: ["#0e0e10", "#f2f2f2"], tint: "#e6ebff", neon: "ENCORE",
    notes: "G5/0.5 G5/1 C5/0.5 F#5/1 B5/0.5 B4/0.5 E5/0.5 E5/1 A4/0.5 D5/1.5 D5/1.5 D5/0.5 G5/0.75 D5/0.75 G5/0.5 F#5/0.75 D5/2",
    caption: [0.6, "ONE NOTE. NAME IT."],
  },
];

// ─────────────── physics constants (world units; ball radius 0.17)
export const FPS = 60;
export const G = 20; // ONE gravity for every hop, cymbal, rebound and settle bounce
export const BR = 0.17;
export const BALL_Z = 0.25; // the ball travels on this depth plane; every prop is built around its landing spot
export const AMIN = 0.2; // lowest apex of a hop above its take-off pad
export const AMAX = 1.0; // highest apex (keeps the ball in frame): longer hops land lower instead
export const TMAX = 0.8; // a gap longer than this bounces back off the pad and settles first, then hops on
export const REST = 0.5; // coefficient of restitution: every bounce-back leaves at REST × the impact speed

// ─────────────── timeline
export const TEMPO = 0.94; // a touch slower than the records: easier to recognise
export const INTRO = 3.3; // first landing (title card before it)
export const TRANSITION = 1.36; // last note → next song's first note, with a crash cymbal halfway
export const CTA_AFTER = 4; // index of the song after which the ball stomps the 3D SUBSCRIBE pedal
export const CTA_HOP = 0.9;
export const CTA_LEAVE = 0.8;
export const OUTRO_HOP = 1.0;
export const OUTRO = 8.5; // score card time after landing on the stage

const NAMES: Record<string, number> = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11 };
export const midi = (n: string) => {
  const m = n.match(/^([A-G]#?)(\d)$/);
  if (!m) throw new Error("bad note " + n);
  return 12 * (Number(m[2]) + 1) + NAMES[m[1]];
};

// hold = the ball sat still on its pad since the previous landing (no arc), and takes off now
export type Kind = "launch" | "note" | "rebound" | "hold" | "cymbal" | "cta" | "bounce" | "final" | "settle";
export type Hit = {
  t: number; // landing time (s)
  x: number;
  y: number; // top surface the ball lands on
  song: number; // -1 = special
  i: number; // index of the note inside its song (rebounds keep their note's index)
  midi: number; // top note (-1 = no note)
  chord: number[]; // every note sounding on this landing, low to high
  kind: Kind;
  v: number; // impact speed (units/s) — drives squash, pad spring, sparks and the tap volume
};
export type SongSpan = { start: number; end: number; reveal: number };

/** apex above take-off for a hop of T seconds: natural (G·T²/8) inside [AMIN, AMAX], and always landing on the way down */
const apex = (T: number) => Math.min(AMAX, 0.3 * G * T * T, Math.max(AMIN, (G * T * T) / 8));
export const hopDy = (T: number) => (Math.sqrt(2 * G * apex(T)) - (G * T) / 2) * T;
export const hopDx = (T: number) => 0.66 + 1.25 * Math.min(1.1, T);
export const BEAT0 = 60 / (SONGS[0].bpm * TEMPO);
/** the intro speaker kicks the ball onto the first pad 1.5 beats before the first note (a level hop) */
export const LAUNCH_T = INTRO - 1.5 * BEAT0;
/** before that it thumps on every beat; the resting ball jumps a little each time */
export const THUMPS = Array.from({ length: 8 }, (_, n) => LAUNCH_T - (8 - n) * BEAT0).filter((x) => x > 0.03);

export const { HITS, SPANS, CTA_HIT, FINAL_HIT, LAUNCH_HIT, DURATION } = (() => {
  type Ev = { t: number; kind: Kind; song: number; i: number; chord: number[]; inPlace?: boolean };
  const ev: Ev[] = [];
  ev.push({ t: LAUNCH_T, kind: "launch", song: -1, i: 0, chord: [] }); // the intro speaker kicks the ball off
  const spans: SongSpan[] = [];
  let t = INTRO;
  SONGS.forEach((s, si) => {
    const beat = 60 / (s.bpm * TEMPO);
    const notes: { n: string; d: number }[] = [];
    for (const [n, d] of s.notes.trim().split(/\s+/).map((k) => k.split("/"))) {
      if (n === "R") notes[notes.length - 1].d += Number(d);
      else notes.push({ n, d: Number(d) });
    }
    const start = t;
    notes.forEach((n, i) => {
      ev.push({ t, kind: "note", song: si, i, chord: n.n.split("+").map(midi).sort((a, b) => a - b) });
      const gap = n.d * beat;
      if (i < notes.length - 1 && gap > TMAX) {
        // held note: the ball really bounces back off its pad (REST × the impact speed, again and again) and
        // settles; whatever time is left it sits still, then the pad throws it to the next note
        const Tin = t - ev[ev.length - 2].t;
        let v = Math.abs(Math.sqrt(2 * G * apex(Tin)) - G * Tin) * REST, u = t;
        while ((2 * v) / G >= 0.07 && u + (2 * v) / G - t <= gap - 0.45) {
          u += (2 * v) / G;
          ev.push({ t: u, kind: "rebound", song: si, i, chord: [], inPlace: true });
          v *= REST;
        }
        const Th = Math.min(0.7, t + gap - u);
        if (t + gap - Th > u + 0.01) ev.push({ t: t + gap - Th, kind: "hold", song: si, i, chord: [], inPlace: true });
      }
      if (i < notes.length - 1) t += gap;
    });
    spans.push({ start, end: t, reveal: start + (t - start) * 0.58 });
    if (si === CTA_AFTER) {
      t += CTA_HOP;
      ev.push({ t, kind: "cta", song: -1, i: 0, chord: [] });
      // two real bounces on the pressed pedal (speed × REST each), then the pedal's spring throws the ball on
      let vin = Math.abs(Math.sqrt(2 * G * apex(CTA_HOP)) - G * CTA_HOP);
      for (let j = 0; j < 2; j++) {
        vin *= REST;
        t += (2 * vin) / G;
        ev.push({ t, kind: "bounce", song: -1, i: j, chord: [], inPlace: true });
      }
      t += CTA_LEAVE;
    } else if (si < SONGS.length - 1) {
      ev.push({ t: t + TRANSITION / 2, kind: "cymbal", song: -1, i: si, chord: [] });
      t += TRANSITION;
    }
  });
  t += OUTRO_HOP;
  ev.push({ t, kind: "final", song: -1, i: 0, chord: [] });
  // the ball settles on the stage: every bounce REST × the impact speed, until it rests
  let vin = Math.abs(Math.sqrt(2 * G * apex(OUTRO_HOP)) - G * OUTRO_HOP);
  for (let j = 0; j < 7; j++) {
    vin *= REST;
    const T = (2 * vin) / G;
    if (T < 0.03) break;
    t += T;
    ev.push({ t, kind: "settle", song: -1, i: j, chord: [], inPlace: true });
  }

  // positions: every hop of T seconds moves hopDx(T) on and hopDy(T) up/down; in-place bounces stay
  const hits: Hit[] = [];
  let x = 0, y = 0;
  ev.forEach((e, n) => {
    let v = 0;
    if (n > 0) {
      const T = e.t - ev[n - 1].t;
      const dy = e.inPlace ? 0 : hopDy(T);
      if (!e.inPlace) x += hopDx(T);
      y += dy;
      const vy0 = dy / T + (G * T) / 2;
      v = e.kind === "hold" ? 0 : Math.abs(vy0 - G * T);
    }
    hits.push({ t: e.t, x, y, song: e.song, i: e.i, midi: e.chord.length ? e.chord[e.chord.length - 1] : -1, chord: e.chord, kind: e.kind, v });
  });
  const fin = hits.find((h) => h.kind === "final") as Hit;
  return {
    HITS: hits,
    SPANS: spans,
    CTA_HIT: hits.find((h) => h.kind === "cta") as Hit,
    FINAL_HIT: fin,
    LAUNCH_HIT: hits[0],
    DURATION: Math.ceil((fin.t + OUTRO) * 10) / 10,
  };
})();

export const FRAMES = Math.round(DURATION * FPS);
