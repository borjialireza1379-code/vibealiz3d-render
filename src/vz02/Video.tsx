// Vibealiz3D #02 — Guess the 12 punk songs (16:9, 60 fps, ~2 min). A studded ball hops through a punk club: a black
// brick wall covered in xerox flyers, stickers, spray tags and neon signs; every song is played on its own punk prop
// (stompboxes, road cases, skateboards, spray cans, cassettes, phone booths, CRT TVs, studded tiles, amp heads, records,
// speaker cabinets, marching snares). Real physics: one gravity, restitution bounces, rolling spin, squash on impact.
// Ransom-note HUD. Sound: public/vz02/mix-norm.wav (make-audio.mjs). Cloud (no GPU): --gl=swangle.
// Check stills: VZ02LOOK (one frame per moment in LOOK_T, frame 0 = the video's first frame).
import { ThreeCanvas } from "@remotion/three";
import { useFrame, useThree } from "@react-three/fiber";
import { BloomEffect, ChromaticAberrationEffect, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";
import React, { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { AbsoluteFill, Html5Audio, cancelRender, continueRender, delayRender, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { BALL_Z, BR, CTA_HIT, DURATION, FINAL_HIT, FPS, FRAMES, G, HITS, INTRO, LAUNCH_HIT, SONGS, SPANS, THUMPS, TRANSITION, type Hit } from "./songs.ts";
import { ballAt, camAt, land, lastIndex, songAt, trackAt } from "./motion.ts";

export const VZ02_FPS = FPS;
export const VZ02_FRAMES = FRAMES;
const mid = (k: number, u = 0.4) => SPANS[k].start + (SPANS[k].end - SPANS[k].start) * u;
/** check stills: the first frame, a few worlds, the subscribe stomp and the outro */
export const LOOK_T = [0, mid(0), mid(2), mid(3), CTA_HIT.t + 0.3, mid(SONGS.length - 1, 0.7), FINAL_HIT.t + 3];
const NS = SONGS.length;

const WALL_Z = -1.9;
const V3 = THREE.Vector3;
const clamp01 = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const rng = (seed: number) => {
  let s = Math.floor(seed) % 2147483646 || 7;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

// ─────────────── fonts (unique family names, so no system font can stand in)
const FONT_FILES: [string, string][] = [
  ["VzAnton", "fonts/Anton-Regular.ttf"],
  ["VzBebas", "fonts/BebasNeue-Regular.ttf"],
  ["VzType", "fonts/CourierPrime-Bold.ttf"],
  ["VzSketch", "fonts/CabinSketch-Bold.ttf"],
  ["VzChakra", "fonts/ChakraPetch-Bold.ttf"],
  ["VzHand", "fonts/PatrickHand-Regular.ttf"],
  ["VzSerif", "fonts/PlayfairDisplay.ttf"],
  ["VzFrak", "fonts/UnifrakturMaguntia-Book.ttf"],
];

// ─────────────── canvas textures (built once, after the fonts are in)
type Ctx = CanvasRenderingContext2D;
const canvas = (w: number, h: number, draw: (g: Ctx, w: number, h: number) => void) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!, w, h);
  return c;
};
const tex = (w: number, h: number, draw: (g: Ctx, w: number, h: number) => void, wrap = false) => {
  const t = new THREE.CanvasTexture(canvas(w, h, draw));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
const fitFont = (g: Ctx, text: string, family: string, size: number, maxW: number) => {
  let s = size;
  g.font = `${s}px ${family}`;
  while (g.measureText(text).width > maxW && s > 10) {
    s -= 4;
    g.font = `${s}px ${family}`;
  }
  return s;
};

const PAPERS = ["#d9d3c3", "#cfc9b9", "#e2dccc", "#c4beaf"]; // plain xerox paper only (bright flyers stole the eye)
const SPRAY = ["#ff2e88", "#2ee6ff", "#9dff2e", "#ffd21f", "#ff7a1f", "#b06bff", "#f4f1ea"];
const HEADS = ["GIG", "LOUD!", "NO RULES", "ALL AGES", "TONITE", "D.I.Y.", "RIOT", "FREE SHOW", "MOSH PIT", "BAND WANTED", "NOISE", "STAGE DIVE"];
const SUBS = [
  ["SAT · 9PM · BASEMENT", "NO COVER"],
  ["ALL AGES · $5", "BRING FRIENDS"],
  ["3 BANDS · 1 NIGHT", "EARPLUGS ADVISED"],
  ["FRI · DOORS 8", "LOUD FAST RULES"],
];
const SLOGANS = ["PUNK'S NOT DEAD", "LOUD FAST RULES", "DIY OR DIE", "TURN IT UP", "NO RULES", "STAGE DIVE", "OI! OI! OI!", "NOISE NOT WAR"];
const STICKS = ["OI!", "XXX", "777", "!!!", "DIY", "#1", "NO", "SK8", "X", "A"];

const WALL_W = 32, WALL_H = 16; // world units one wall texture covers (it repeats)
function drawWall(g: Ctx, W: number, H: number, seed: number) {
  const r = rng(seed);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  // draws at (x, y) and at the wrapped copies, so the texture tiles without seams
  const place = (x: number, y: number, ext: number, fn: (X: number, Y: number) => void) => {
    for (const dx of [-W, 0, W])
      for (const dy of [-H, 0, H]) {
        const X = x + dx, Y = y + dy;
        if (X + ext < 0 || X - ext > W || Y + ext < 0 || Y - ext > H) continue;
        fn(X, Y);
      }
  };
  // painted-black brick
  g.fillStyle = "#0c0b0e";
  g.fillRect(0, 0, W, H);
  const rows = 44, cols = 28, bh = H / rows, bw = W / cols;
  for (let row = 0; row < rows; row++)
    for (let c = -1; c < cols; c++) {
      const x = c * bw + (row % 2) * (bw / 2), y = row * bh;
      g.fillStyle = `hsl(${255 + r() * 25},${5 + r() * 6}%,${12 + r() * 7}%)`;
      g.fillRect(x + 3, y + 3, bw - 6, bh - 6);
      g.fillStyle = "rgba(255,255,255,0.045)";
      g.fillRect(x + 3, y + 3, bw - 6, 3);
      g.fillStyle = "rgba(0,0,0,0.28)";
      g.fillRect(x + 3, y + bh - 7, bw - 6, 4);
    }
  // grime
  for (let i = 0; i < 46; i++) {
    const x = r() * W, y = r() * H, rad = 90 + r() * 380, a = 0.12 + r() * 0.28;
    place(x, y, rad, (X, Y) => {
      const gr = g.createRadialGradient(X, Y, 0, X, Y, rad);
      gr.addColorStop(0, `rgba(0,0,0,${a})`);
      gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr;
      g.fillRect(X - rad, Y - rad, rad * 2, rad * 2);
    });
  }
  // xerox flyers
  const poster = (count: number) => {
    for (let i = 0; i < count; i++) {
      const w = (1.6 + r() * 1.2) * 128, h = w * (1.28 + r() * 0.22);
      const x = r() * W, y = r() * H, rot = (r() - 0.5) * 0.16;
      const paper = pick(PAPERS), head = pick(HEADS), sub = pick(SUBS), s = 1 + Math.floor(r() * 1e6);
      place(x, y, h, (X, Y) => {
        const lr = rng(s);
        g.save();
        g.translate(X, Y);
        g.rotate(rot);
        g.beginPath();
        g.moveTo(-w / 2, -h / 2);
        g.lineTo(w / 2, -h / 2);
        for (let yy = -h / 2; yy < h / 2; yy += 14) g.lineTo(w / 2 - lr() * 6, yy);
        for (let xx = w / 2; xx > -w / 2; xx -= 12) g.lineTo(xx, h / 2 - lr() * 24);
        g.lineTo(-w / 2, h / 2 - 12);
        g.closePath();
        g.shadowColor = "rgba(0,0,0,0.6)";
        g.shadowBlur = 14;
        g.shadowOffsetX = 5;
        g.shadowOffsetY = 8;
        g.fillStyle = paper;
        g.fill();
        g.shadowColor = "transparent";
        g.save();
        g.clip();
        for (let k = 0; k < 260; k++) {
          g.fillStyle = `rgba(0,0,0,${lr() * 0.14})`;
          g.fillRect(-w / 2 + lr() * w, -h / 2 + lr() * h, 1 + lr() * 4, 1 + lr() * 4);
        }
        // halftone "photo"
        const hx = -w * 0.4, hy = -h / 2 + h * 0.34, hw = w * 0.8, hh = h * 0.36, cell = 9, kind = Math.floor(lr() * 3);
        g.fillStyle = "#111";
        for (let yy = 0; yy < hh; yy += cell)
          for (let xx = 0; xx < hw; xx += cell) {
            const u = xx / hw, v = yy / hh;
            let d = kind === 0 ? 1 - Math.hypot(u - 0.5, v - 0.55) * 1.9 : kind === 1 ? 0.5 + 0.5 * Math.sin(u * 9 + v * 5) * Math.cos(v * 7) : Math.abs(u - 0.5) + Math.abs(v - 0.5) < 0.42 ? 0.9 : 0.12;
            d = Math.max(0, Math.min(1, d));
            if (d > 0.05) {
              g.beginPath();
              g.arc(hx + xx, hy + yy, cell * 0.56 * Math.sqrt(d), 0, Math.PI * 2);
              g.fill();
            }
          }
        const size = fitFont(g, head, "VzAnton", Math.min(h * 0.22, 140), w * 0.86);
        g.textAlign = "center";
        g.textBaseline = "alphabetic";
        g.fillText(head, 0, -h / 2 + size * 1.08 + 8);
        g.font = `${Math.round(w * 0.072)}px VzType`;
        g.fillText(sub[0], 0, hy + hh + w * 0.11);
        g.fillText(sub[1], 0, hy + hh + w * 0.2);
        g.restore();
        g.fillStyle = "rgba(214,210,196,0.62)";
        for (const sx of [-1, 1]) {
          g.save();
          g.translate(sx * w * 0.42, -h / 2 + 4);
          g.rotate(sx * 0.55 + (lr() - 0.5) * 0.3);
          g.fillRect(-w * 0.13, -12, w * 0.26, 24);
          g.restore();
        }
        g.restore();
      });
    }
  };
  poster(3);
  // stickers (a few: the wall stays calm so the eye stays on the ball and its path)
  for (let i = 0; i < 12; i++) {
    const x = r() * W, y = r() * H, s = (0.22 + r() * 0.34) * 128, rot = (r() - 0.5) * 0.9;
    // no off-white round stickers: on the dark wall they read as a second ball
    const round = r() < 0.35, bg = round ? pick(SPRAY.slice(0, 6)) : pick(SPRAY), txt = pick(STICKS), dark = r() < 0.5;
    place(x, y, s, (X, Y) => {
      g.save();
      g.translate(X, Y);
      g.rotate(rot);
      g.fillStyle = bg;
      g.shadowColor = "rgba(0,0,0,0.5)";
      g.shadowBlur = 4;
      g.shadowOffsetY = 2;
      if (round) {
        g.beginPath();
        g.arc(0, 0, s / 2, 0, Math.PI * 2);
        g.fill();
      } else g.fillRect(-s / 2, -s * 0.32, s, s * 0.64);
      g.shadowColor = "transparent";
      g.fillStyle = dark ? "#111" : "#fff";
      g.textAlign = "center";
      g.textBaseline = "middle";
      fitFont(g, txt, "VzAnton", s * 0.46, s * 0.8);
      g.fillText(txt, 0, s * 0.03);
      g.restore();
    });
  }
  // spray tags with drips
  for (let i = 0; i < 2; i++) {
    const x = r() * W, y = r() * H, sc = 0.7 + r() * 0.5, col = pick(SPRAY), s = 1 + Math.floor(r() * 1e6);
    place(x, y, 420 * sc, (X, Y) => {
      const lr = rng(s);
      g.save();
      g.translate(X, Y);
      g.lineCap = "round";
      g.lineJoin = "round";
      const pts: [number, number][] = [];
      let px = -300 * sc;
      for (let k = 0; k < 7; k++) {
        pts.push([px, (lr() - 0.5) * 180 * sc]);
        px += (70 + lr() * 70) * sc;
      }
      const path = () => {
        g.beginPath();
        g.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length - 1; k++) g.quadraticCurveTo(pts[k][0], pts[k][1] - 60 * sc * (k % 2 ? 1 : -1), (pts[k][0] + pts[k + 1][0]) / 2, (pts[k][1] + pts[k + 1][1]) / 2);
      };
      // matte, half-faded paint (no glow: glowing tags read like neon and pull the eye off the ball)
      g.strokeStyle = col;
      g.globalAlpha = 0.06;
      g.lineWidth = 40 * sc;
      path();
      g.stroke();
      g.globalAlpha = 0.42;
      g.lineWidth = 15 * sc;
      path();
      g.stroke();
      g.fillStyle = col;
      for (let k = 0; k < 5; k++) {
        const p = pts[1 + Math.floor(lr() * (pts.length - 2))], dx = (lr() - 0.5) * 20, len = (30 + lr() * 120) * sc;
        g.fillRect(p[0] + dx - 2, p[1], 4, len);
        g.beginPath();
        g.arc(p[0] + dx, p[1] + len, 3.6, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    });
  }
  // one circle-A
  for (let i = 0; i < 1; i++) {
    const x = r() * W, y = r() * H, R = 70 + r() * 70, col = pick(SPRAY), rot = (r() - 0.5) * 0.5;
    place(x, y, R * 1.3, (X, Y) => {
      g.save();
      g.translate(X, Y);
      g.rotate(rot);
      g.strokeStyle = col;
      g.lineCap = "round";
      g.globalAlpha = 0.4;
      g.lineWidth = R * 0.13;
      g.beginPath();
      g.arc(0, 0, R, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.moveTo(-R * 0.78, R * 0.78);
      g.lineTo(0, -R * 1.18);
      g.lineTo(R * 0.78, R * 0.78);
      g.moveTo(-R * 0.9, R * 0.14);
      g.lineTo(R * 0.9, R * 0.14);
      g.stroke();
      g.restore();
    });
  }
  // stencil slogans (sprayed through a stencil: speckled, with bridges)
  for (let i = 0; i < 2; i++) {
    const text = pick(SLOGANS), size = 90 + r() * 70, col = pick(SPRAY), rot = (r() - 0.5) * 0.12, x = r() * W, y = r() * H, s = 1 + Math.floor(r() * 1e6);
    const layer = canvas(Math.ceil(size * text.length * 0.62 + 60), Math.ceil(size * 1.35), (lg, lw, lh) => {
      const lr = rng(s);
      lg.font = `${size}px VzAnton`;
      lg.fillStyle = col;
      lg.textAlign = "center";
      lg.textBaseline = "middle";
      lg.fillText(text, lw / 2, lh / 2);
      lg.globalCompositeOperation = "destination-out";
      for (let k = 0; k < (lw * lh) / 60; k++) lg.fillRect(lr() * lw, lr() * lh, 1 + lr() * 3, 1 + lr() * 3);
      for (let bx = 30; bx < lw; bx += size * 0.33 + lr() * 20) lg.fillRect(bx, lh * (0.35 + lr() * 0.3), 5, 10);
    });
    place(x, y, layer.width / 2, (X, Y) => {
      g.save();
      g.translate(X, Y);
      g.rotate(rot);
      g.globalAlpha = 0.38;
      g.drawImage(layer, -layer.width / 2, -layer.height / 2);
      g.restore();
    });
  }
  // push the whole wall back: darker and lower in contrast than the props in front of it
  g.fillStyle = "rgba(10,9,12,0.38)";
  g.fillRect(0, 0, W, H);
  // dust
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(255,255,255,${0.02 + r() * 0.05})`;
    g.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2);
  }
}

const neonTex = (word: string, color: string) =>
  tex(1024, 320, (g, W, H) => {
    const size = fitFont(g, word, "VzBebas", 240, W - 140);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    const y = H / 2 + size * 0.05;
    g.strokeStyle = color;
    g.shadowColor = color;
    g.shadowBlur = 46;
    g.lineWidth = 18;
    g.strokeText(word, W / 2, y);
    g.shadowBlur = 16;
    g.lineWidth = 10;
    g.strokeText(word, W / 2, y);
    g.shadowBlur = 0;
    g.strokeStyle = "rgba(255,255,255,0.92)";
    g.lineWidth = 4;
    g.strokeText(word, W / 2, y);
  });

type Assets = Record<string, THREE.CanvasTexture> & { wall: THREE.CanvasTexture[]; neon: THREE.CanvasTexture[]; tv: THREE.CanvasTexture[]; stencil: THREE.CanvasTexture[]; tape: THREE.CanvasTexture[]; can: THREE.CanvasTexture[]; vinyl: THREE.CanvasTexture[]; word: THREE.CanvasTexture[]; cta: THREE.CanvasTexture[] };
let A: Assets = null as unknown as Assets;

function buildAssets(): Assets {
  const wall = [1, 2].map((v) => tex(4096, 2048, (g, W, H) => drawWall(g, W, H, v * 7919), true));
  const neon = SONGS.map((s) => neonTex(s.neon, s.accent));
  const cone = tex(256, 256, (g) => {
    const gr = g.createRadialGradient(128, 128, 10, 128, 128, 128);
    gr.addColorStop(0, "#050505");
    gr.addColorStop(0.5, "#202022");
    gr.addColorStop(1, "#0b0b0c");
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = "rgba(255,255,255,0.06)";
    for (let r = 30; r < 128; r += 9) {
      g.beginPath();
      g.arc(128, 128, r, 0, Math.PI * 2);
      g.stroke();
    }
  });
  const tv = [0, 1, 2].map((k) =>
    tex(160, 120, (g) => {
      const r = rng(31 + k * 97);
      for (let y = 0; y < 120; y += 2)
        for (let x = 0; x < 160; x += 2) {
          const v = Math.floor(40 + r() * 190) * (y % 4 ? 1 : 0.6);
          g.fillStyle = `rgb(${v},${v},${Math.min(255, v + 18)})`;
          g.fillRect(x, y, 2, 2);
        }
    }),
  );
  tv.forEach((t) => (t.magFilter = THREE.NearestFilter));
  const head = tex(512, 512, (g) => {
    const r = rng(5);
    g.fillStyle = "#ecebe4";
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(120,110,90,${r() * 0.07})`;
      g.beginPath();
      g.arc(r() * 512, r() * 512, 2 + r() * 10, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = "rgba(0,0,0,0.25)";
    g.lineWidth = 6;
    g.beginPath();
    g.arc(256, 256, 236, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = "#111";
    g.font = "330px VzAnton";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("G", 256, 270);
    g.fillStyle = "#ecebe4";
    for (let i = 0; i < 260; i++) g.fillRect(140 + r() * 230, 110 + r() * 300, 2 + r() * 4, 2 + r() * 4);
  });
  const stencil = ["FRAGILE", "STAGE LEFT", "BAND GEAR", "THIS SIDE UP", "TOUR 77"].map((w) =>
    tex(512, 128, (g, W, H) => {
      fitFont(g, w, "VzAnton", 96, W - 40);
      g.fillStyle = "rgba(240,240,232,0.92)";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(w, W / 2, H / 2 + 4);
      g.globalCompositeOperation = "destination-out";
      const r = rng(w.length * 17);
      for (let i = 0; i < 700; i++) g.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 3);
    }),
  );
  const grip = tex(256, 96, (g) => {
    const r = rng(9);
    g.fillStyle = "#121214";
    g.fillRect(0, 0, 256, 96);
    for (let i = 0; i < 1600; i++) {
      g.fillStyle = `rgba(255,255,255,${r() * 0.12})`;
      g.fillRect(r() * 256, r() * 96, 1, 1);
    }
  });
  const TAPE_TXT = ["MIX TAPE", "PUNK 77", "DEMO", "B-SIDES"];
  const tape = [0, 1, 2, 3].map((k) =>
    tex(512, 320, (g) => {
      const shell = ["#ff9a1f", "#f2efe6", "#2b2b2f", "#3ad1c4"][k];
      g.fillStyle = shell;
      g.fillRect(0, 0, 512, 320);
      g.fillStyle = "#f4efe0";
      g.fillRect(34, 24, 444, 200);
      g.fillStyle = ["#ff2e88", "#2ec4ff", "#ffd21f", "#9dff2e"][k];
      g.fillRect(34, 150, 444, 26);
      g.fillStyle = "#1a1a1a";
      g.font = "64px VzHand";
      g.textAlign = "left";
      g.fillText(TAPE_TXT[k], 58, 92);
      // window with the two reels
      g.fillStyle = "#151515";
      g.beginPath();
      g.roundRect(120, 112, 272, 72, 30);
      g.fill();
      for (const cx of [170, 342]) {
        g.fillStyle = "#5a3a22";
        g.beginPath();
        g.arc(cx, 148, 30, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#f4f4f0";
        g.beginPath();
        g.arc(cx, 148, 16, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#151515";
        for (let j = 0; j < 6; j++) {
          const a = (j / 6) * Math.PI * 2;
          g.fillRect(cx + Math.cos(a) * 9 - 3, 148 + Math.sin(a) * 9 - 3, 6, 6);
        }
      }
      g.fillStyle = "rgba(0,0,0,0.35)";
      for (const [x, y] of [[20, 20], [492, 20], [20, 300], [492, 300], [256, 290]]) {
        g.beginPath();
        g.arc(x, y, 7, 0, Math.PI * 2);
        g.fill();
      }
    }),
  );
  const can = (SONGS.find((s) => s.pad === "can") ?? SONGS[0]).colors.map((col, k) =>
    tex(512, 256, (g) => {
      g.fillStyle = col;
      g.fillRect(0, 0, 512, 256);
      g.fillStyle = "#f4f1ea";
      g.fillRect(0, 70, 512, 110);
      g.fillStyle = col;
      const r = rng(k + 3);
      for (let i = 0; i < 10; i++) {
        const x = r() * 512, len = 20 + r() * 70;
        g.fillRect(x, 66, 7, len);
        g.beginPath();
        g.arc(x + 3.5, 66 + len, 6, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = "#111";
      g.font = "54px VzAnton";
      g.textAlign = "center";
      g.fillText("SPRAY", 128, 150);
      g.fillText("SPRAY", 384, 150);
      g.fillStyle = "rgba(255,255,255,0.18)";
      g.fillRect(0, 0, 512, 6);
    }),
  );
  const booth = tex(256, 512, (g) => {
    g.fillStyle = "#c8141c";
    g.fillRect(0, 0, 256, 512);
    for (let row = 0; row < 8; row++)
      for (let col = 0; col < 3; col++) {
        const x = 18 + col * 76, y = 20 + row * 60;
        const gr = g.createLinearGradient(x, y, x + 64, y + 50);
        gr.addColorStop(0, "#26323a");
        gr.addColorStop(0.45, "#121a20");
        gr.addColorStop(0.55, "#3a4a54");
        gr.addColorStop(1, "#10161a");
        g.fillStyle = gr;
        g.fillRect(x, y, 68, 50);
      }
  });
  const boothSign = tex(512, 96, (g) => {
    g.fillStyle = "#f4f1e8";
    g.fillRect(0, 0, 512, 96);
    g.fillStyle = "#111";
    g.font = "64px VzType";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("PHONE", 256, 52);
  });
  const ampPanel = tex(512, 64, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, "#e3c57a");
    gr.addColorStop(0.5, "#c9a24e");
    gr.addColorStop(1, "#a8823a");
    g.fillStyle = gr;
    g.fillRect(0, 0, 512, 64);
    g.fillStyle = "#2a1e0c";
    g.font = "15px VzChakra";
    g.textAlign = "center";
    ["GAIN", "BASS", "MID", "TREBLE", "PRES", "VOL"].forEach((w, i) => g.fillText(w, 64 + i * 61, 58));
  });
  const ampGrille = tex(512, 160, (g) => {
    g.fillStyle = "#151515";
    g.fillRect(0, 0, 512, 160);
    g.strokeStyle = "rgba(200,170,100,0.18)";
    g.lineWidth = 1;
    for (let i = -160; i < 512; i += 5) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + 160, 160);
      g.stroke();
    }
    g.strokeStyle = "#c9a24e";
    g.lineWidth = 6;
    g.strokeRect(6, 6, 500, 148);
  });
  const vinyl = ["#ff2e88", "#ffd21f", "#2ee6ff"].map((lab) =>
    tex(512, 512, (g) => {
      g.fillStyle = "#08080a";
      g.fillRect(0, 0, 512, 512);
      for (let r = 250; r > 96; r -= 3) {
        g.strokeStyle = r % 2 ? "#141417" : "#0b0b0d";
        g.lineWidth = 2;
        g.beginPath();
        g.arc(256, 256, r, 0, Math.PI * 2);
        g.stroke();
      }
      g.fillStyle = lab;
      g.beginPath();
      g.arc(256, 256, 88, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#111";
      g.font = "34px VzAnton";
      g.textAlign = "center";
      g.fillText("SIDE A", 256, 222);
      g.font = "26px VzType";
      g.fillText("33 RPM", 256, 316);
      g.beginPath();
      g.arc(256, 256, 7, 0, Math.PI * 2);
      g.fill();
    }),
  );
  const word = ["FUZZ", "DRIVE", "BOOST", "DIST", "CHAOS"].map((w) =>
    tex(256, 96, (g, W, H) => {
      fitFont(g, w, "VzChakra", 64, W - 20);
      g.fillStyle = "#fff";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(w, W / 2, H / 2);
    }),
  );
  const checker = tex(512, 64, (g) => {
    for (let x = 0; x < 16; x++)
      for (let y = 0; y < 2; y++) {
        g.fillStyle = (x + y) % 2 ? "#f2f0ea" : "#111";
        g.fillRect(x * 32, y * 32, 32, 32);
      }
  }, true);
  const cta = [false, true].map((done) =>
    tex(1024, 256, (g, W, H) => {
      g.fillStyle = "#fff";
      g.textBaseline = "middle";
      g.textAlign = "center";
      const text = done ? "SUBSCRIBED" : "SUBSCRIBE";
      const s = fitFont(g, text, "VzAnton", 170, W - (done ? 260 : 120));
      g.fillText(text, done ? W / 2 + 70 : W / 2, H / 2 + 8);
      if (done) {
        const x0 = W / 2 - g.measureText(text).width / 2 - 70;
        g.strokeStyle = "#fff";
        g.lineWidth = s * 0.16;
        g.lineCap = "round";
        g.lineJoin = "round";
        g.beginPath();
        g.moveTo(x0 - 60, H / 2);
        g.lineTo(x0 - 20, H / 2 + 44);
        g.lineTo(x0 + 50, H / 2 - 46);
        g.stroke();
      }
    }),
  );
  return { wall, neon, cone, tv, head, stencil, grip, tape, can, booth, boothSign, ampPanel, ampGrille, vinyl, word, checker, cta } as unknown as Assets;
}

let loading: Promise<Assets> | null = null;
const loadAssets = () =>
  (loading ??= Promise.all(FONT_FILES.map(([family, file]) => new FontFace(family, `url('${staticFile(file)}')`).load().then((f) => document.fonts.add(f)))).then(() => (A = buildAssets())));

const useAssets = () => {
  const [handle] = useState(() => delayRender("vz02 fonts + textures"));
  const [ready, setReady] = useState(() => A !== null);
  useEffect(() => {
    if (ready) {
      continueRender(handle);
      return;
    }
    loadAssets()
      .then(() => setReady(true))
      .catch((e) => cancelRender(e));
  }, [ready, handle]);
  return ready;
};

// ─────────────── shared geometry
const RB = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 3, r);
const lathe = (pts: number[][], seg = 48) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
const GEO = {
  cab: RB(0.72, 0.5, 0.6, 0.035),
  cabBig: RB(1.05, 0.8, 0.72, 0.04),
  cone: new THREE.CircleGeometry(0.155, 40),
  surround: new THREE.TorusGeometry(0.165, 0.02, 10, 48),
  dust: new THREE.SphereGeometry(0.05, 20, 12),
  corner: new THREE.BoxGeometry(0.06, 0.06, 0.06),
  piping: new THREE.BoxGeometry(1, 0.014, 0.014),
  pedal: RB(0.5, 0.2, 0.72, 0.04),
  foot: new THREE.CylinderGeometry(0.07, 0.076, 0.06, 28),
  knob: new THREE.CylinderGeometry(0.045, 0.05, 0.05, 20),
  led: new THREE.SphereGeometry(0.022, 12, 8),
  plane: new THREE.PlaneGeometry(1, 1),
  tv: RB(0.8, 0.56, 0.6, 0.05),
  rod: new THREE.CylinderGeometry(0.008, 0.008, 0.5, 6),
  tvKnob: new THREE.CylinderGeometry(0.03, 0.03, 0.03, 16),
  shell: new THREE.CylinderGeometry(0.3, 0.3, 0.3, 48, 1, true),
  hoop: new THREE.TorusGeometry(0.302, 0.018, 10, 56),
  lug: new THREE.CylinderGeometry(0.008, 0.008, 0.28, 6),
  head: new THREE.CircleGeometry(0.295, 48),
  case: new THREE.BoxGeometry(0.74, 0.44, 0.66),
  edgeX: new THREE.BoxGeometry(0.76, 0.03, 0.03),
  edgeY: new THREE.BoxGeometry(0.03, 0.46, 0.03),
  ballCorner: new THREE.SphereGeometry(0.03, 12, 8),
  latch: new THREE.BoxGeometry(0.09, 0.05, 0.02),
  deck: RB(0.6, 0.032, 0.25, 0.014),
  tail: RB(0.18, 0.032, 0.25, 0.014),
  truck: new THREE.BoxGeometry(0.06, 0.05, 0.2),
  wheel: new THREE.CylinderGeometry(0.04, 0.04, 0.045, 18),
  tape: RB(0.8, 0.1, 0.52, 0.03),
  tile: RB(0.7, 0.14, 0.7, 0.05),
  stud: new THREE.ConeGeometry(0.042, 0.06, 4),
  stitch: new THREE.BoxGeometry(1, 0.006, 0.014),
  can: new THREE.CylinderGeometry(0.155, 0.155, 0.52, 36, 1, true),
  canTop: new THREE.SphereGeometry(0.155, 36, 12, 0, Math.PI * 2, 0, Math.PI / 2),
  canCap: new THREE.CylinderGeometry(0.135, 0.142, 0.13, 32),
  booth: new THREE.BoxGeometry(0.56, 1.5, 0.56),
  roof: RB(0.64, 0.07, 0.64, 0.02),
  amp: RB(0.84, 0.34, 0.5, 0.03),
  ampKnob: new THREE.CylinderGeometry(0.022, 0.025, 0.03, 16),
  plinth: RB(0.84, 0.07, 0.84, 0.02),
  platter: new THREE.CylinderGeometry(0.37, 0.37, 0.025, 48),
  record: new THREE.CylinderGeometry(0.36, 0.36, 0.012, 64),
  recordTop: new THREE.CircleGeometry(0.36, 64),
  arm: new THREE.BoxGeometry(0.018, 0.018, 1),
  pivot: new THREE.CylinderGeometry(0.04, 0.045, 0.05, 16),
  // crash cymbal: the ball lands at r = 0.2 (y = 0 there)
  cymbal: lathe([[0, 0.075], [0.035, 0.075], [0.06, 0.06], [0.085, 0.04], [0.14, 0.022], [0.2, 0], [0.3, -0.02], [0.4, -0.035], [0.46, -0.045]], 64),
  stand: new THREE.CylinderGeometry(0.014, 0.014, 4, 8),
  nut: new THREE.CylinderGeometry(0.026, 0.026, 0.05, 6),
  ctaBody: RB(1.7, 0.42, 1.25, 0.07),
  ctaFoot: new THREE.CylinderGeometry(0.2, 0.21, 0.1, 40),
  ctaLed: new THREE.SphereGeometry(0.06, 16, 12),
  stage: RB(2.6, 0.34, 1.5, 0.04),
  spark: new THREE.SphereGeometry(1, 8, 6),
  confetti: new THREE.BoxGeometry(1, 0.15, 0.6),
  cord: new THREE.CylinderGeometry(0.006, 0.006, 5, 5),
  bulb: new THREE.SphereGeometry(0.07, 16, 12),
  bulbCap: new THREE.CylinderGeometry(0.03, 0.03, 0.06, 10),
  ball: new THREE.SphereGeometry(BR, 48, 32),
  band: new THREE.TorusGeometry(BR, BR * 0.17, 14, 64),
  ballStud: new THREE.ConeGeometry(BR * 0.13, BR * 0.24, 10),
  bell: lathe([[0, 0.02], [0.33, 0], [0.31, 0.06], [0.25, 0.18], [0.21, 0.36], [0.18, 0.46], [0.11, 0.53], [0, 0.55]], 40),
};

// ─────────────── pad landings: a note pad reacts to its own note and to the rebounds on it
const PAD_LANDS: Record<number, number[]> = {};
HITS.forEach((h, i) => {
  if (h.kind === "rebound" || h.kind === "hold" || h.kind === "bounce" || h.kind === "settle") return;
  const l = [i];
  for (let j = i + 1; j < HITS.length && ["rebound", "hold", "bounce", "settle"].includes(HITS[j].kind); j++) if (HITS[j].kind !== "hold") l.push(j);
  PAD_LANDS[i] = l;
});
const springAmp = (v: number) => Math.min(0.06, 0.012 + 0.0045 * v);
const padState = (idx: number, t: number) => {
  const lands = PAD_LANDS[idx] ?? [idx];
  let j = -1;
  for (const li of lands) if (HITS[li].t <= t) j = li;
  const kn = t - HITS[idx].t;
  if (j < 0) return { hit: false, k: 9, kn, sink: 0, flash: 0, wob: 0 };
  const h = HITS[j], k = t - h.t;
  return {
    hit: true,
    k,
    kn,
    sink: springAmp(h.v) * Math.exp(-k / 0.09) * Math.cos(k * 30),
    flash: Math.exp(-kn / 0.22),
    wob: Math.exp(-k / 0.2) * Math.sin(k * 24) * Math.min(1, h.v / 8),
  };
};

// ─────────────── camera + look
const Rig: React.FC<{ t: number }> = ({ t }) => {
  const camera = useThree((s) => s.camera);
  useLayoutEffect(() => {
    const { pos, look, roll } = camAt(t);
    camera.position.copy(pos);
    camera.lookAt(look);
    camera.rotateZ(roll);
  }, [camera, t]);
  return null;
};

const Look: React.FC = () => {
  const { gl, scene, camera, size } = useThree();
  const composer = useMemo(() => {
    gl.toneMapping = THREE.NoToneMapping;
    const pm = new THREE.PMREMGenerator(gl);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.28;
    const c = new EffectComposer(gl, { frameBufferType: THREE.HalfFloatType, multisampling: 4 });
    c.addPass(new RenderPass(scene, camera));
    c.addPass(
      new EffectPass(
        camera,
        new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.0, luminanceSmoothing: 0.25, intensity: 0.95, radius: 0.7 }),
        new VignetteEffect({ darkness: 0.58, offset: 0.3 }),
        new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
      ),
    );
    c.addPass(new EffectPass(camera, new ChromaticAberrationEffect({ offset: new THREE.Vector2(0.0007, 0.0005), radialModulation: true, modulationOffset: 0.35 })));
    c.setSize(size.width, size.height);
    return c;
  }, [gl, scene, camera, size.width, size.height]);
  useFrame(() => composer.render(), 1);
  return null;
};

const Phys: React.FC<{ color: string; flash?: number; glow?: string; rough?: number; metal?: number; coat?: number; map?: THREE.Texture; base?: number; side?: THREE.Side }> = ({ color, flash = 0, glow, rough = 0.4, metal = 0, coat = 0.6, map, base = 0, side }) => (
  <meshPhysicalMaterial color={color} roughness={rough} metalness={metal} clearcoat={coat} clearcoatRoughness={0.2} emissive={glow ?? color} emissiveIntensity={base + flash} map={map} side={side ?? THREE.FrontSide} />
);
const Glow: React.FC<{ color: string; k: number }> = ({ color, k }) => <meshBasicMaterial color={new THREE.Color(color).multiplyScalar(k)} toneMapped={false} />;
const TOLEX = "#18181b";
const CHROME = "#d9dce2";

// ─────────────── the twelve punk props (origin = the landing spot on top, at the ball's depth)
type PadProps = { h: Hit; idx: number; t: number };
const NotePad: React.FC<PadProps> = ({ h, idx, t }) => {
  const s = SONGS[h.song];
  const { sink, flash, wob, hit } = padState(idx, t);
  const r = hash(idx);
  const col = s.colors[h.i % s.colors.length];
  let body: React.ReactNode = null;
  let rotY = 0;
  switch (s.pad) {
    case "cab": {
      const pump = hit ? 0.03 * flash : 0;
      body = (
        <>
          <mesh geometry={GEO.cab} position={[0, -0.25, 0]} castShadow receiveShadow>
            <Phys color={TOLEX} rough={0.85} coat={0.1} />
          </mesh>
          <mesh geometry={GEO.cone} position={[0, -0.25, 0.301]}>
            <meshStandardMaterial map={A.cone} roughness={0.8} />
          </mesh>
          <mesh geometry={GEO.surround} position={[0, -0.25, 0.302]}>
            <Phys color="#111" glow={s.accent} base={0.15} flash={3 * flash} rough={0.5} />
          </mesh>
          <mesh geometry={GEO.dust} position={[0, -0.25, 0.3 + pump]} scale={[1, 1, 0.45]}>
            <Phys color="#2a2a2e" metal={0.6} rough={0.3} />
          </mesh>
          <mesh geometry={GEO.piping} position={[0, -0.004, 0.3]} scale={[0.72, 1, 1]}>
            <meshStandardMaterial color="#e8e6e0" roughness={0.5} />
          </mesh>
          {[-1, 1].map((sx) =>
            [-0.03, -0.47].map((y) => (
              <mesh key={`${sx}${y}`} geometry={GEO.corner} position={[sx * 0.34, y, 0.28]}>
                <Phys color={CHROME} metal={1} rough={0.25} />
              </mesh>
            )),
          )}
        </>
      );
      break;
    }
    case "pedal": {
      const lit = hit ? 1 : 0;
      body = (
        <>
          <mesh geometry={GEO.pedal} position={[0, -0.16, -0.16]} castShadow receiveShadow>
            <Phys color={col} metal={0.5} rough={0.32} coat={0.8} flash={0.5 * flash} />
          </mesh>
          <mesh geometry={GEO.foot} position={[0, -0.03 - 0.025 * Math.max(0, sink / 0.03), 0]} castShadow>
            <Phys color={CHROME} metal={1} rough={0.2} />
          </mesh>
          {[-0.15, 0, 0.15].map((x, j) => (
            <mesh key={j} geometry={GEO.knob} position={[x, -0.035, -0.4]} rotation={[0, r * 6 + j, 0]} castShadow>
              <Phys color="#141414" rough={0.4} />
            </mesh>
          ))}
          <mesh geometry={GEO.led} position={[0.17, -0.05, -0.12]}>
            <Glow color={lit ? "#ff2a2a" : "#401010"} k={lit ? 3 + 4 * flash : 1} />
          </mesh>
          <mesh geometry={GEO.plane} position={[0, -0.0585, -0.24]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.34, 0.13, 1]}>
            <meshBasicMaterial map={A.word[h.i % A.word.length]} transparent toneMapped={false} color="#ffffff" />
          </mesh>
        </>
      );
      break;
    }
    case "tv": {
      const scr = new THREE.Color("#b9c4d0").lerp(new THREE.Color(s.accent), Math.min(1, flash * 1.4)).multiplyScalar(0.8 + 1.6 * flash);
      body = (
        <>
          <mesh geometry={GEO.tv} position={[0, -0.28, 0]} castShadow receiveShadow>
            <Phys color={col} rough={0.55} coat={0.3} />
          </mesh>
          <mesh geometry={GEO.plane} position={[-0.07, -0.28, 0.302]} scale={[0.52, 0.38, 1]}>
            <meshBasicMaterial map={A.tv[(Math.floor(t * 30) + idx) % 3]} color={scr} toneMapped={false} />
          </mesh>
          {[-0.2, -0.34].map((y, j) => (
            <mesh key={j} geometry={GEO.tvKnob} position={[0.31, y, 0.31]} rotation={[Math.PI / 2, 0, 0]}>
              <Phys color="#c9c4b8" rough={0.4} />
            </mesh>
          ))}
          {[-1, 1].map((sx) => (
            <mesh key={sx} geometry={GEO.rod} position={[sx * 0.12, 0.2, -0.36]} rotation={[-0.45, 0, -sx * 0.45]}>
              <Phys color={CHROME} metal={1} rough={0.3} />
            </mesh>
          ))}
        </>
      );
      break;
    }
    case "snare":
      body = (
        <>
          <mesh geometry={GEO.shell} position={[0, -0.16, 0]} castShadow receiveShadow>
            <Phys color={h.i % 2 ? "#0e0e10" : "#f2f2f2"} rough={0.25} coat={1} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={GEO.head} position={[0, -0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <meshStandardMaterial map={A.head} roughness={0.7} emissive={s.accent} emissiveIntensity={0.9 * flash} />
          </mesh>
          {[-0.004, -0.31].map((y, j) => (
            <mesh key={j} geometry={GEO.hoop} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <Phys color={CHROME} metal={1} rough={0.22} />
            </mesh>
          ))}
          {Array.from({ length: 10 }, (_, j) => (
            <mesh key={j} geometry={GEO.lug} position={[Math.cos((j / 10) * Math.PI * 2) * 0.318, -0.16, Math.sin((j / 10) * Math.PI * 2) * 0.318]}>
              <Phys color={CHROME} metal={1} rough={0.25} />
            </mesh>
          ))}
        </>
      );
      break;
    case "case":
      body = (
        <>
          <mesh geometry={GEO.case} position={[0, -0.22, 0]} castShadow receiveShadow>
            <Phys color={col} rough={0.55} coat={0.2} />
          </mesh>
          {[[-0.005, 0.33], [-0.005, -0.33], [-0.435, 0.33]].map(([y, z], j) => (
            <mesh key={j} geometry={GEO.edgeX} position={[0, y, z]}>
              <Phys color={CHROME} metal={1} rough={0.35} glow={s.accent} flash={j === 0 ? 2.2 * flash : 0} />
            </mesh>
          ))}
          {[-1, 1].map((sx) => (
            <mesh key={sx} geometry={GEO.edgeY} position={[sx * 0.37, -0.22, 0.33]}>
              <Phys color={CHROME} metal={1} rough={0.35} />
            </mesh>
          ))}
          {[-1, 1].map((sx) =>
            [-0.005, -0.435].map((y) => (
              <mesh key={`${sx}${y}`} geometry={GEO.ballCorner} position={[sx * 0.37, y, 0.33]}>
                <Phys color={CHROME} metal={1} rough={0.2} />
              </mesh>
            )),
          )}
          {[-0.22, 0.22].map((x) => (
            <mesh key={x} geometry={GEO.latch} position={[x, -0.1, 0.336]}>
              <Phys color={CHROME} metal={1} rough={0.3} />
            </mesh>
          ))}
          <mesh geometry={GEO.plane} position={[0, -0.27, 0.331]} scale={[0.6, 0.15, 1]}>
            <meshStandardMaterial map={A.stencil[idx % A.stencil.length]} transparent roughness={0.8} />
          </mesh>
        </>
      );
      break;
    case "skate": {
      rotY = (r - 0.5) * 0.7;
      const wheelCol = ["#f4f1ea", s.accent, "#ffd21f"][idx % 3];
      body = (
        <group rotation={[0, 0, 0.05 * wob]}>
          <mesh geometry={GEO.deck} position={[0, -0.016, 0]} castShadow receiveShadow>
            <Phys color={col} rough={0.5} coat={0.4} flash={0.6 * flash} />
          </mesh>
          {[-1, 1].map((sx) => (
            <mesh key={sx} geometry={GEO.tail} position={[sx * 0.37, 0.012, 0]} rotation={[0, 0, sx * 0.32]} castShadow receiveShadow>
              <Phys color={col} rough={0.5} coat={0.4} flash={0.6 * flash} />
            </mesh>
          ))}
          <mesh geometry={GEO.plane} position={[0, 0.0005, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.58, 0.23, 1]} receiveShadow>
            <meshStandardMaterial map={A.grip} roughness={0.95} />
          </mesh>
          {[-0.22, 0.22].map((x) => (
            <group key={x}>
              <mesh geometry={GEO.truck} position={[x, -0.058, 0]}>
                <Phys color={CHROME} metal={1} rough={0.3} />
              </mesh>
              {[-0.1, 0.1].map((z) => (
                <mesh key={z} geometry={GEO.wheel} position={[x, -0.085, z]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                  <Phys color={wheelCol} rough={0.5} />
                </mesh>
              ))}
            </group>
          ))}
        </group>
      );
      break;
    }
    case "tape":
      rotY = (r - 0.5) * 0.5;
      body = (
        <>
          <mesh geometry={GEO.tape} position={[0, -0.05, 0]} castShadow receiveShadow>
            <Phys color={col} rough={0.35} coat={0.8} />
          </mesh>
          <mesh geometry={GEO.plane} position={[0, 0.0008, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.76, 0.48, 1]} receiveShadow>
            <meshStandardMaterial map={A.tape[h.i % 4]} roughness={0.6} emissive={s.accent} emissiveIntensity={0.5 * flash} />
          </mesh>
        </>
      );
      break;
    case "stud":
      body = (
        <>
          <mesh geometry={GEO.tile} position={[0, -0.07, 0]} castShadow receiveShadow>
            <Phys color={col} rough={0.62} coat={0.35} />
          </mesh>
          {[[-0.27, -0.27], [0, -0.27], [0.27, -0.27], [-0.27, 0], [0.27, 0], [-0.27, 0.27], [0, 0.27], [0.27, 0.27]].map(([x, z], j) => (
            <mesh key={j} geometry={GEO.stud} position={[x, 0.03, z]} rotation={[0, Math.PI / 4, 0]} castShadow>
              <Phys color={CHROME} metal={1} rough={0.15} flash={0.3 * flash} glow={s.accent} />
            </mesh>
          ))}
          {[[0, -0.32, 0.6, 0], [0, 0.32, 0.6, 0], [-0.32, 0, 0.6, Math.PI / 2], [0.32, 0, 0.6, Math.PI / 2]].map(([x, z, l, ry], j) => (
            <mesh key={`s${j}`} geometry={GEO.stitch} position={[x, 0.002, z]} rotation={[0, ry, 0]} scale={[l, 1, 1]}>
              <Glow color={s.accent} k={0.8 + 3 * flash} />
            </mesh>
          ))}
        </>
      );
      break;
    case "can": {
      const k = h.i % A.can.length;
      const paint = s.colors[k];
      body = (
        <>
          <mesh geometry={GEO.can} position={[0, -0.39, 0]} castShadow receiveShadow>
            <meshPhysicalMaterial map={A.can[k]} roughness={0.3} metalness={0.4} clearcoat={0.8} emissive={s.accent} emissiveIntensity={0.25 * flash} />
          </mesh>
          <mesh geometry={GEO.canTop} position={[0, -0.13, 0]} scale={[1, 0.35, 1]} castShadow>
            <Phys color="#cfd2d8" metal={1} rough={0.3} />
          </mesh>
          <mesh geometry={GEO.canCap} position={[0, -0.065, 0]} castShadow receiveShadow>
            <Phys color={paint} rough={0.3} coat={0.9} flash={0.8 * flash} />
          </mesh>
        </>
      );
      break;
    }
    case "phone":
      body = (
        <>
          <mesh geometry={GEO.booth} position={[0, -0.82, 0]} castShadow receiveShadow>
            <Phys color={col} rough={0.45} coat={0.6} />
          </mesh>
          <mesh geometry={GEO.roof} position={[0, -0.035, 0]} castShadow receiveShadow>
            <Phys color={col} rough={0.45} coat={0.6} />
          </mesh>
          <mesh geometry={GEO.plane} position={[0, -0.78, 0.281]} scale={[0.46, 1.15, 1]}>
            <meshPhysicalMaterial map={A.booth} roughness={0.25} clearcoat={1} />
          </mesh>
          <mesh geometry={GEO.plane} position={[-0.281, -0.78, 0]} rotation={[0, -Math.PI / 2, 0]} scale={[0.46, 1.15, 1]}>
            <meshPhysicalMaterial map={A.booth} roughness={0.25} clearcoat={1} />
          </mesh>
          <mesh geometry={GEO.plane} position={[0, -0.15, 0.282]} scale={[0.46, 0.086, 1]}>
            <meshBasicMaterial map={A.boothSign} color={new THREE.Color("#ffffff").multiplyScalar(1.1 + 2.2 * flash)} toneMapped={false} />
          </mesh>
        </>
      );
      break;
    case "amp":
      body = (
        <>
          <mesh geometry={GEO.amp} position={[0, -0.17, 0]} castShadow receiveShadow>
            <Phys color={TOLEX} rough={0.85} coat={0.1} />
          </mesh>
          <mesh geometry={GEO.plane} position={[0, -0.06, 0.252]} scale={[0.8, 0.09, 1]}>
            <meshStandardMaterial map={A.ampPanel} metalness={0.6} roughness={0.35} />
          </mesh>
          {Array.from({ length: 6 }, (_, j) => (
            <mesh key={j} geometry={GEO.ampKnob} position={[-0.32 + j * 0.095, -0.055, 0.265]} rotation={[Math.PI / 2, 0, 0]}>
              <Phys color="#111" rough={0.4} />
            </mesh>
          ))}
          <mesh geometry={GEO.led} position={[0.355, -0.055, 0.262]} scale={1.3}>
            <Glow color={s.accent} k={1.2 + 4 * flash} />
          </mesh>
          <mesh geometry={GEO.plane} position={[0, -0.215, 0.252]} scale={[0.8, 0.2, 1]}>
            <meshStandardMaterial map={A.ampGrille} roughness={0.8} emissive={s.accent} emissiveIntensity={0.25 * flash} />
          </mesh>
        </>
      );
      break;
    case "vinyl": {
      const spin = t * 3.49 + r * 6;
      body = (
        <>
          <mesh geometry={GEO.plinth} position={[0, -0.0715, 0]} castShadow receiveShadow>
            <Phys color="#2c2c31" metal={0.7} rough={0.35} />
          </mesh>
          <mesh geometry={GEO.platter} position={[0, -0.0245, 0]}>
            <Phys color={CHROME} metal={1} rough={0.3} />
          </mesh>
          <group rotation={[0, -spin, 0]}>
            <mesh geometry={GEO.record} position={[0, -0.006, 0]} castShadow receiveShadow>
              <Phys color="#09090b" rough={0.25} coat={1} />
            </mesh>
            <mesh geometry={GEO.recordTop} position={[0, 0.0006, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <meshPhysicalMaterial map={A.vinyl[h.i % 3]} roughness={0.3} clearcoat={1} clearcoatRoughness={0.1} emissive={s.accent} emissiveIntensity={0.35 * flash} />
            </mesh>
          </group>
          <mesh geometry={GEO.pivot} position={[0.34, -0.012, -0.32]}>
            <Phys color={CHROME} metal={1} rough={0.25} />
          </mesh>
          <mesh geometry={GEO.arm} position={[0.3, 0.018, -0.25]} rotation={[0, 0.55, 0]} scale={[1, 1, 0.2]}>
            <Phys color={CHROME} metal={1} rough={0.25} />
          </mesh>
        </>
      );
      break;
    }
  }
  return (
    <group position={[h.x, h.y - sink, BALL_Z]} rotation={[0.03 * wob, rotY, 0]} dispose={null}>
      {body}
    </group>
  );
};

// crash cymbal on a stand (the stand runs down out of frame); it wobbles and keeps ringing after the ball hits it
const Cymbal: React.FC<{ h: Hit; t: number }> = ({ h, t }) => {
  const k = t - h.t;
  const w = k >= 0 ? Math.min(0.24, 0.02 * h.v) * Math.exp(-k / 0.8) : 0;
  return (
    <group position={[h.x - 0.2, h.y, BALL_Z]} dispose={null}>
      <group position={[0.2, 0, 0]} rotation={[0.08 + w * Math.sin(k * 9), 0, -w * Math.cos(k * 7.3)]}>
        <group position={[-0.2, 0, 0]}>
          <mesh geometry={GEO.cymbal} castShadow receiveShadow>
            <meshPhysicalMaterial color="#d4a24a" metalness={1} roughness={0.28} clearcoat={0.4} side={THREE.DoubleSide} emissive="#ffcf6a" emissiveIntensity={k >= 0 ? 0.6 * Math.exp(-k / 0.25) : 0} />
          </mesh>
          <mesh geometry={GEO.nut} position={[0, 0.1, 0]}>
            <Phys color={CHROME} metal={1} rough={0.3} />
          </mesh>
        </group>
      </group>
      <mesh geometry={GEO.stand} position={[0, -2.02, 0]}>
        <Phys color={CHROME} metal={1} rough={0.3} />
      </mesh>
    </group>
  );
};

// the intro speaker stack: the ball rests on top; the cone thumps on every beat and finally kicks the ball off
const IntroStack: React.FC<{ t: number }> = ({ t }) => {
  let pump = 0;
  for (const c of [...THUMPS, LAUNCH_HIT.t]) {
    const s = t - c;
    if (s >= 0 && s < 0.4) pump = Math.max(pump, Math.exp(-s / 0.07));
  }
  const h = LAUNCH_HIT;
  return (
    <group position={[h.x, h.y, BALL_Z]} dispose={null}>
      {[0, 1, 2].map((n) => (
        <group key={n} position={[0, -0.4 - n * 0.82, 0]}>
          <mesh geometry={GEO.cabBig} castShadow receiveShadow>
            <Phys color={TOLEX} rough={0.85} coat={0.1} />
          </mesh>
          {[-0.23, 0.23].map((x) => (
            <group key={x} position={[x, 0, 0.361]} scale={1.25}>
              <mesh geometry={GEO.cone}>
                <meshStandardMaterial map={A.cone} roughness={0.8} />
              </mesh>
              <mesh geometry={GEO.surround}>
                <Phys color="#111" glow="#ff2e88" base={0.2} flash={n === 0 ? 3 * pump : 0} rough={0.5} />
              </mesh>
              <mesh geometry={GEO.dust} position={[0, 0, n === 0 ? 0.02 * pump : 0]} scale={[1, 1, 0.45]}>
                <Phys color="#2a2a2e" metal={0.6} rough={0.3} />
              </mesh>
            </group>
          ))}
          <mesh geometry={GEO.piping} position={[0, 0.396, 0.36]} scale={[1.05, 1, 1]}>
            <meshStandardMaterial color="#e8e6e0" roughness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

// the giant SUBSCRIBE stompbox: the ball stomps the footswitch, the LED goes on, it turns grey and says SUBSCRIBED
const CtaPedal: React.FC<{ t: number }> = ({ t }) => {
  const h = CTA_HIT;
  const k = t - h.t;
  const on = k >= 0;
  const press = on ? 0.03 + 0.04 * Math.exp(-k / 0.05) : 0;
  const body = new THREE.Color("#ff2b2b").lerp(new THREE.Color("#6c6e75"), interpolate(k, [0.05, 0.4], [0, 1], clamp01));
  const swing = on ? 0.5 * Math.exp(-k / 0.9) * Math.sin(k * 11) : 0;
  return (
    <group position={[h.x, h.y, BALL_Z]} dispose={null}>
      <mesh geometry={GEO.ctaBody} position={[0, -0.27, -0.25]} castShadow receiveShadow>
        <Phys color={`#${body.getHexString()}`} metal={0.45} rough={0.3} coat={0.9} flash={on ? 0.5 * Math.exp(-k / 0.3) : 0} />
      </mesh>
      <mesh geometry={GEO.ctaFoot} position={[0, -0.05 - press, 0]} castShadow>
        <Phys color={CHROME} metal={1} rough={0.18} />
      </mesh>
      <mesh geometry={GEO.plane} position={[0, -0.27, 0.377]} scale={[1.4, 0.35, 1]}>
        <meshBasicMaterial map={A.cta[on ? 1 : 0]} transparent toneMapped={false} />
      </mesh>
      <mesh geometry={GEO.ctaLed} position={[0.62, -0.03, -0.6]}>
        <Glow color={on ? "#ff3030" : "#3a0c0c"} k={on ? 4 : 1} />
      </mesh>
      {[-0.45, 0, 0.45].map((x, j) => (
        <mesh key={j} geometry={GEO.knob} position={[x, -0.035, -0.62]} scale={1.8} castShadow>
          <Phys color="#141414" rough={0.4} />
        </mesh>
      ))}
      <group position={[-1.15, 4.6, -0.5]} rotation={[0, 0, swing]}>
        <mesh geometry={GEO.cord} position={[0, 0, 0]}>
          <meshStandardMaterial color="#333" />
        </mesh>
        <mesh geometry={GEO.bell} position={[0, -2.95, 0]} castShadow>
          <Phys color="#f2c14e" metal={1} rough={0.2} coat={0.5} flash={on ? 0.8 * Math.exp(-k / 0.5) : 0} />
        </mesh>
      </group>
    </group>
  );
};

// the final stage: checkered riser with a neon edge, speaker stacks either side
const Stage: React.FC<{ t: number }> = ({ t }) => {
  const h = FINAL_HIT;
  const k = t - h.t;
  const glow = k >= 0 ? 1.6 + 3 * Math.exp(-k / 0.5) : 1.6;
  return (
    <group position={[h.x, h.y, BALL_Z]} dispose={null}>
      <mesh geometry={GEO.stage} position={[0, -0.17, -0.2]} castShadow receiveShadow>
        <Phys color="#111114" rough={0.6} coat={0.3} />
      </mesh>
      <mesh geometry={GEO.plane} position={[0, -0.19, 0.552]} scale={[2.5, 0.24, 1]}>
        <meshStandardMaterial map={A.checker} roughness={0.6} />
      </mesh>
      <mesh geometry={GEO.piping} position={[0, -0.01, 0.56]} scale={[2.6, 1.8, 1.8]}>
        <Glow color="#b06bff" k={glow} />
      </mesh>
      {[-1.2, 1.2].map((x) =>
        [0.4, 1.22].map((y) => (
          <group key={`${x}${y}`} position={[x, y, -0.62]}>
            <mesh geometry={GEO.cabBig} castShadow receiveShadow>
              <Phys color={TOLEX} rough={0.85} coat={0.1} />
            </mesh>
            {[-0.23, 0.23].map((cx) => (
              <group key={cx} position={[cx, 0, 0.361]} scale={1.25}>
                <mesh geometry={GEO.cone}>
                  <meshStandardMaterial map={A.cone} roughness={0.8} />
                </mesh>
                <mesh geometry={GEO.surround}>
                  <Phys color="#111" glow="#b06bff" base={0.3} flash={k >= 0 ? 2 * Math.exp(-k / 0.4) : 0} rough={0.5} />
                </mesh>
              </group>
            ))}
          </group>
        )),
      )}
    </group>
  );
};

// sparks at every landing, paint droplets off the spray cans, gold dust off the cymbals, confetti at the stomp + finale
const Bursts: React.FC<{ t: number; i0: number }> = ({ t, i0 }) => {
  const out: React.ReactNode[] = [];
  for (let i = Math.max(0, i0 - 8); i <= i0; i++) {
    const h = HITS[i];
    const k = t - h.t;
    if (k < 0) continue;
    if (h.kind === "cta" || h.kind === "final") {
      if (k > 2.4) continue;
      for (let j = 0; j < 56; j++) {
        const a = hash(j * 3.1 + i) * Math.PI * 2;
        const v = new V3(Math.cos(a) * (1 + 2.4 * hash(j)), 4 + 3.5 * hash(j + 5), Math.sin(a) * 1.4);
        const p = land(h).addScaledVector(v, k);
        p.y -= 0.5 * 9 * k * k; // paper falls slower than the ball (air drag)
        out.push(
          <mesh key={`c${i}-${j}`} geometry={GEO.confetti} position={p} rotation={[k * 9 * hash(j + 1), k * 7 * hash(j + 2), k * 5]} scale={0.09 * (1 - k / 2.4)}>
            <Phys color={SONGS[j % SONGS.length].accent} flash={0.4} />
          </mesh>,
        );
      }
      continue;
    }
    const isCym = h.kind === "cymbal";
    if (!(h.kind === "note" || isCym) || k > 0.55) continue;
    const s = h.song >= 0 ? SONGS[h.song] : null;
    const paint = s?.pad === "can";
    const col = new THREE.Color(isCym ? "#ffd27a" : paint ? s.colors[h.i % s.colors.length] : s!.accent).multiplyScalar(paint ? 1.2 : 4);
    const n = paint ? 12 : 8;
    for (let j = 0; j < n; j++) {
      const a = (j / n) * Math.PI * 2 + i * 1.7;
      const sp = 1.4 + ((j * 37 + i * 11) % 7) * 0.25;
      const v = new V3(Math.cos(a) * sp * 0.8, 2.2 + Math.abs(Math.sin(a * 1.3)) * 1.6, Math.sin(a) * sp * 0.6);
      const p = land(h).add(new V3(0, -BR, 0)).addScaledVector(v, k);
      p.y -= 0.5 * G * k * k; // same gravity as the ball
      out.push(
        <mesh key={`${i}-${j}`} geometry={GEO.spark} position={p} scale={(paint ? 0.045 : 0.032) * (1 - k / 0.55)}>
          {paint ? <Phys color={`#${col.getHexString()}`} rough={0.2} coat={1} /> : <meshBasicMaterial color={col} toneMapped={false} />}
        </mesh>,
      );
    }
  }
  return <>{out}</>;
};

// the channel ball, punk edition: off-white with a black studded belt; rolls with its real spin, squashes on impact
const Ball: React.FC<{ t: number; i0: number }> = ({ t, i0 }) => {
  const p = ballAt(t);
  const h = i0 >= 0 ? HITS[i0] : null;
  const k = h ? t - h.t : 9;
  const impact = h && h.kind !== "hold" && h.kind !== "launch" ? h.v : 0;
  const sq = Math.min(0.3, 0.024 * impact) * Math.exp(-k / 0.028);
  const sink = impact ? springAmp(impact) * Math.exp(-k / 0.09) * Math.cos(k * 30) * Math.exp(-k / 0.025) : 0;
  const glow = h && h.kind === "note" ? Math.exp(-k / 0.3) : 0;
  const song = SONGS[Math.max(0, songAt(t))];
  const sxz = 1 / Math.sqrt(1 - sq);
  return (
    <group position={[p.x, p.y - sq * BR - sink, p.z]}>
      <group scale={[sxz, 1 - sq, sxz]}>
        <group rotation={[0, 0, -p.x / BR]}>
          <group rotation={[0.85, 0.25, 0]}>
            <mesh geometry={GEO.ball} castShadow>
              <meshPhysicalMaterial color="#f4f1ea" roughness={0.18} clearcoat={1} clearcoatRoughness={0.06} emissive={song.accent} emissiveIntensity={0.22 * glow} />
            </mesh>
            <mesh geometry={GEO.band}>
              <meshPhysicalMaterial color="#121214" roughness={0.5} clearcoat={0.5} />
            </mesh>
            {Array.from({ length: 10 }, (_, j) => {
              const a = (j / 10) * Math.PI * 2;
              return (
                <mesh key={j} geometry={GEO.ballStud} position={[Math.cos(a) * BR * 1.13, Math.sin(a) * BR * 1.13, 0]} rotation={[0, 0, a - Math.PI / 2]}>
                  <meshPhysicalMaterial color={CHROME} metalness={1} roughness={0.14} />
                </mesh>
              );
            })}
          </group>
        </group>
      </group>
      <pointLight color={song.accent} intensity={0.4 + 2.6 * glow} distance={2.4} decay={2} />
    </group>
  );
};

// per-song wall dressing: neon sign + bare bulbs hanging from the (unseen) ceiling
const SIGNS = SONGS.map((s, k) => {
  const hs = HITS.filter((h) => h.song === k && h.kind === "note");
  const x = (hs[0].x + hs[hs.length - 1].x) / 2 + 1.2;
  const y = hs.reduce((a, h) => a + h.y, 0) / hs.length + 1.95;
  return { x, y, k };
});

export const Scene: React.FC<{ t: number }> = ({ t }) => {
  const c = trackAt(t);
  const target = useMemo(() => new THREE.Object3D(), []);
  target.position.set(c.x, c.y, 0);
  const i0 = lastIndex(t);
  const h = i0 >= 0 ? HITS[i0] : null;
  const k = h ? t - h.t : 9;
  const kNow = Math.max(0, songAt(t));
  const song = SONGS[kNow];
  const near = (x: number, r: number) => Math.abs(x - c.x) < r;
  // the wall: two graffiti variants, world-anchored; songs alternate them, swapped at the crash cymbal
  const sw = SPANS.reduce((w, s, i) => {
    const target = i % 2;
    const at = s.start - TRANSITION / 2;
    const u = Math.min(1, Math.max(0, (t - at) / 0.25));
    return i === 0 ? target : w + (target - w) * u;
  }, 0);
  const tintFrom = new THREE.Color(SONGS[Math.max(0, kNow - 1)].tint);
  const tint = tintFrom.lerp(new THREE.Color(song.tint), kNow === 0 ? 1 : interpolate(t, [SPANS[kNow].start - TRANSITION / 2, SPANS[kNow].start], [0, 1], clamp01));
  const WW = 46, WH = 30;
  for (const w of A.wall) {
    w.repeat.set(WW / WALL_W, WH / WALL_H);
    w.offset.set((c.x - WW / 2) / WALL_W, (c.y - WH / 2) / WALL_H);
  }
  const flashNote = h && h.kind === "note" ? Math.exp(-k / 0.25) : 0;
  const pool2 = song.colors.find((x) => x !== song.accent && !x.startsWith("#1") && !x.startsWith("#0")) ?? "#7fb7ff";
  return (
    <>
      <Rig t={t} />
      <Look />
      <hemisphereLight args={["#aaa6c6", "#1c1620", 0.5]} />
      <primitive object={target} />
      <directionalLight
        castShadow
        color="#ffe9d6"
        position={[c.x - 3, c.y + 6, 7]}
        target={target}
        intensity={1.55}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-camera-near={1}
        shadow-camera-far={34}
        shadow-bias={-0.0005}
        shadow-radius={6}
      />
      <directionalLight color="#9fb4ff" position={[c.x + 7, c.y + 3, 1]} target={target} intensity={0.55} />
      <pointLight color={song.accent} position={[c.x - 2.6 + 0.8 * Math.sin(t * 0.4), c.y + 1.7, WALL_Z + 1.3]} intensity={4.5} distance={6} decay={2} />
      <pointLight color={pool2} position={[c.x + 3.8 + Math.cos(t * 0.35), c.y + 0.5, WALL_Z + 1.25]} intensity={3.2} distance={5.5} decay={2} />
      <pointLight color={h && h.song >= 0 ? SONGS[h.song].accent : "#ffffff"} position={[h ? h.x : 0, (h ? h.y : 0) + 0.55, BALL_Z + 0.45]} intensity={4.5 * flashNote} distance={3.2} decay={2} />
      <mesh position={[c.x, c.y, WALL_Z]} receiveShadow>
        <planeGeometry args={[WW, WH]} />
        <meshStandardMaterial map={A.wall[0]} color={tint} roughness={0.92} />
      </mesh>
      <mesh position={[c.x, c.y, WALL_Z + 0.004]} receiveShadow visible={sw > 0.002}>
        <planeGeometry args={[WW, WH]} />
        <meshStandardMaterial map={A.wall[1]} color={tint} roughness={0.92} transparent opacity={sw} />
      </mesh>
      {SIGNS.filter((s) => near(s.x, 13)).map((s) => {
        const flick = hash(Math.floor(t * 12) + s.k * 31) < 0.05 ? 0.25 : 1;
        return (
          <mesh key={`n${s.k}`} geometry={GEO.plane} position={[s.x, s.y + 0.3, WALL_Z + 0.05]} scale={[2.4, 0.75, 1]}>
            <meshBasicMaterial map={A.neon[s.k]} color={new THREE.Color("#ffffff").multiplyScalar(1.2 * flick)} transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
        );
      })}
      {near(LAUNCH_HIT.x, 14) && <IntroStack t={t} />}
      {HITS.map((hh, idx) => {
        if (!near(hh.x, 12)) return null;
        if (hh.kind === "note") return <NotePad key={idx} h={hh} idx={idx} t={t} />;
        if (hh.kind === "cymbal") return <Cymbal key={idx} h={hh} t={t} />;
        if (hh.kind === "cta") return <CtaPedal key="cta" t={t} />;
        if (hh.kind === "final") return <Stage key="final" t={t} />;
        return null;
      })}
      <Bursts t={t} i0={i0} />
      <Ball t={t} i0={i0} />
    </>
  );
};

// ─────────────── HUD: ransom-note letters, duct tape, spray paint
const RFONTS = ["VzAnton", "VzType", "VzBebas", "VzSerif", "VzChakra", "VzSketch"];
const RPAPER: [string, string][] = [["#f3eee2", "#111"], ["#111", "#f3eee2"], ["#ffd21f", "#111"], ["#ff4fa3", "#111"], ["#e9e4d4", "#c8141c"], ["#7fd3ff", "#111"], ["#c8141c", "#fff"], ["#f3eee2", "#111"]];
const LEVEL: Record<string, string> = { EASY: "#3ddc6a", MEDIUM: "#ffb02e", HARD: "#ff4f4f", LEGEND: "#c86bff" };
const pad2 = (n: number) => String(n).padStart(2, "0");

const Letter: React.FC<{ ch: string; i: number; seed: number; size: number; style?: React.CSSProperties }> = ({ ch, i, seed, size, style }) => {
  const [bg, fg] = RPAPER[Math.floor(hash(i * 3.7 + seed) * RPAPER.length)];
  const font = RFONTS[Math.floor(hash(i * 7.3 + seed * 13.1) * RFONTS.length)];
  const rot = (hash(i * 5.1 + seed * 2) - 0.5) * 12;
  const sc = 0.86 + hash(i + seed * 9) * 0.26;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        minWidth: size * 0.62,
        height: size * 1.12,
        fontFamily: font,
        fontSize: size * sc,
        lineHeight: 1,
        color: fg,
        background: bg,
        padding: `0 ${size * 0.08}px`,
        transform: `rotate(${rot}deg) translateY(${(hash(i * 2.2 + seed) - 0.5) * size * 0.14}px)`,
        clipPath: `polygon(${hash(i + 1) * 6}% 0, 100% ${hash(i + 2) * 7}%, ${100 - hash(i + 3) * 5}% 100%, 0 ${100 - hash(i + 4) * 8}%)`,
        ...style,
      }}
    >
      {ch}
    </span>
  );
};

const Ransom: React.FC<{ text: string; size: number; seed: number; fall?: number }> = ({ text, size, seed, fall = -1 }) => (
  <div style={{ display: "flex", gap: size * 0.07, alignItems: "center", justifyContent: "center", filter: "drop-shadow(0 6px 10px rgba(0,0,0,0.45))" }}>
    {[...text].map((ch, i) => {
      if (ch === " ") return <span key={i} style={{ width: size * 0.32 }} />;
      const s = fall - i * 0.025; // each letter drops on its own, with gravity
      const drop = s > 0 ? { transform: `translateY(${0.5 * 5200 * s * s}px) rotate(${(hash(i + seed) - 0.5) * 220 * s}deg)` } : undefined;
      return (
        <span key={i} style={{ display: "inline-block", ...drop }}>
          <Letter ch={ch} i={i} seed={seed} size={size} />
        </span>
      );
    })}
  </div>
);

const zig = (n: number) => {
  const l: string[] = [], r: string[] = [];
  for (let i = 0; i <= n; i++) {
    l.push(`${i % 2 ? 0 : 2.4}% ${(i / n) * 100}%`);
    r.push(`${i % 2 ? 100 : 97.6}% ${100 - (i / n) * 100}%`);
  }
  return `polygon(${[...l, ...r].join(",")})`;
};
const Tape: React.FC<{ text: string; color?: string; ink?: string; size?: number; rot?: number; font?: string }> = ({ text, color = "#cfccc3", ink = "#111", size = 40, rot = -2, font = "VzHand" }) => (
  <span style={{ display: "inline-block", filter: "drop-shadow(0 6px 8px rgba(0,0,0,0.45))", transform: `rotate(${rot}deg)` }}>
    <span
      style={{
        display: "inline-block",
        fontFamily: font,
        fontSize: size,
        lineHeight: 1.15,
        color: ink,
        letterSpacing: font === "VzHand" ? 1 : 2,
        padding: `${size * 0.16}px ${size * 0.9}px ${size * 0.1}px`,
        background: `repeating-linear-gradient(90deg, rgba(255,255,255,0.07) 0 2px, rgba(0,0,0,0.04) 2px 5px), linear-gradient(180deg, rgba(255,255,255,0.25), rgba(0,0,0,0.12)), ${color}`,
        clipPath: zig(10),
      }}
    >
      {text}
    </span>
  </span>
);

// long titles break into two lines at the space nearest the middle
const lines = (title: string) => {
  if (title.length <= 16) return [title];
  let best = -1;
  for (let i = 0; i < title.length; i++) if (title[i] === " " && (best < 0 || Math.abs(i - title.length / 2) < Math.abs(best - title.length / 2))) best = i;
  return best < 0 ? [title] : [title.slice(0, best), title.slice(best + 1)];
};
const Tiles: React.FC<{ title: string; t: number; reveal: number; seed: number }> = ({ title, t, reveal, seed }) => {
  const ls = lines(title);
  const size = Math.min(58, Math.floor(1000 / Math.max(...ls.map((l) => l.length))));
  let n = 0;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: size * 0.28, marginTop: 18, filter: "drop-shadow(3px 5px 0 rgba(0,0,0,0.55))" }}>
      {ls.map((line, li) => (
        <div key={li} style={{ display: "flex", gap: Math.max(3, size * 0.1), alignItems: "center" }}>
          {[...line].map((ch, j) => {
            const i = n++;
            if (ch === " ") return <span key={j} style={{ width: size * 0.36 }} />;
            const k = interpolate(t, [reveal + i * 0.035, reveal + i * 0.035 + 0.16], [0, 1], clamp01);
            const shown = k > 0.5;
            return (
              <span key={j} style={{ display: "inline-block", transform: `scaleY(${Math.abs(1 - 2 * k)})` }}>
                {shown ? <Letter ch={ch} i={i} seed={seed} size={size} /> : <Letter ch="?" i={i} seed={seed} size={size} style={{ background: "#1b1a1f", color: "#8a8494" }} />}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
};

const Countdown: React.FC<{ t: number; s: (typeof SPANS)[number]; accent: string }> = ({ t, s, accent }) => {
  const total = s.reveal - s.start;
  const left = Math.max(0, s.reveal - t);
  const p = 1 - left / total;
  const done = t >= s.reveal;
  const pop = done ? interpolate(t, [s.reveal, s.reveal + 0.12, s.reveal + 0.3], [1, 1.25, 1], clamp01) : 1;
  const R = 48, L = 2 * Math.PI * R;
  return (
    <div style={{ position: "absolute", right: 72, top: 44, width: 136, height: 136, transform: `scale(${pop}) rotate(-4deg)` }}>
      <svg width={136} height={136} viewBox="0 0 136 136">
        <defs>
          <filter id="spray" x="-20%" y="-20%" width="140%" height="140%">
            <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={2} seed={4} />
            <feDisplacementMap in="SourceGraphic" scale={7} />
          </filter>
        </defs>
        <circle cx={68} cy={68} r={R + 10} fill="#111114e8" />
        <circle cx={68} cy={68} r={R} fill="none" stroke="#ffffff1f" strokeWidth={10} />
        <circle cx={68} cy={68} r={R} fill="none" stroke={done ? LEVEL.EASY : accent} strokeWidth={10} strokeLinecap="round" strokeDasharray={`${L * (done ? 1 : p)} ${L}`} transform="rotate(-90 68 68)" filter="url(#spray)" />
        {done ? (
          <path d="M46 70 L61 85 L91 52" fill="none" stroke="#fff" strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" filter="url(#spray)" />
        ) : (
          <text x={68} y={84} textAnchor="middle" fontFamily="VzAnton" fontSize={48} fill="#fff">
            {Math.ceil(left)}
          </text>
        )}
      </svg>
    </div>
  );
};

// progress: one guitar pick per song
const PICK = "M14 1 C24 1 29 6 27 14 C25 23 18 32 14 35 C10 32 3 23 1 14 C-1 6 4 1 14 1 Z";
const Picks: React.FC<{ k: number; t: number }> = ({ k, t }) => (
  <div style={{ position: "absolute", top: 86, right: 236, display: "flex", gap: 10, alignItems: "center" }}>
    {SONGS.map((s, i) => {
      const cur = i === k;
      const done = i < k || (cur && t >= SPANS[i].reveal);
      const sc = cur ? 1.25 : 0.9;
      return (
        <svg key={i} width={28 * sc} height={36 * sc} viewBox="-2 -2 32 40" style={{ filter: "drop-shadow(0 3px 3px rgba(0,0,0,0.5))" }}>
          <path d={PICK} fill={done ? s.accent : cur ? "#f3eee2" : "#00000066"} stroke={cur ? s.accent : "#ffffff40"} strokeWidth={cur ? 3 : 1.5} />
        </svg>
      );
    })}
  </div>
);

const Caption: React.FC<{ text: string; t: number; at: number; dur?: number; color?: string; ink?: string }> = ({ text, t, at, dur = 2.0, color, ink }) => {
  const k = t - at;
  if (k < 0 || k > dur) return null;
  const a = interpolate(k, [0, 0.1, dur - 0.25, dur], [0, 1, 1, 0], clamp01);
  const sc = interpolate(k, [0, 0.1, 0.2], [0.6, 1.08, 1], clamp01);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 92, display: "flex", justifyContent: "center", opacity: a, transform: `scale(${sc})` }}>
      <Tape text={text} size={44} color={color} ink={ink} />
    </div>
  );
};

const Intro: React.FC<{ t: number }> = ({ t }) => {
  if (t > INTRO + 0.6) return null;
  const fall = t - (INTRO - 0.45);
  let beat = 0;
  for (const c of THUMPS) if (t >= c) beat = Math.exp(-(t - c) / 0.09);
  const tapeA = interpolate(t, [INTRO - 0.4, INTRO - 0.15], [1, 0], clamp01);
  return (
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 70 }}>
      <div style={{ transform: `scale(${1 + 0.025 * beat})`, display: "flex", flexDirection: "column", alignItems: "center", gap: 22 }}>
        <Ransom text={`GUESS ALL ${NS}`} size={84} seed={3} fall={fall} />
        <Ransom text="PUNK SONGS" size={168} seed={7} fall={fall - 0.08} />
        <div style={{ opacity: tapeA, marginTop: 8 }}>
          <Tape text={`ONLY REAL PUNKS GET ${NS}/${NS}`} color="#ff2e88" ink="#111" size={46} rot={-2.5} />
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Outro: React.FC<{ t: number }> = ({ t }) => {
  const at = FINAL_HIT.t + 0.6;
  if (t < at) return null;
  const pop = (d: number) => interpolate(t, [at + d, at + d + 0.16, at + d + 0.28], [0.4, 1.1, 1], clamp01);
  const a = interpolate(t, [at, at + 0.2], [0, 1], clamp01);
  return (
    <AbsoluteFill style={{ justifyContent: "center", paddingLeft: 110, paddingBottom: 40, opacity: a }}>
      <div style={{ alignSelf: "flex-start", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 20 }}>
        <div style={{ transform: `scale(${pop(0)})`, transformOrigin: "left center" }}>
          <Ransom text="HOW MANY" size={110} seed={11} />
        </div>
        <div style={{ transform: `scale(${pop(0.15)})`, transformOrigin: "left center" }}>
          <Ransom text="DID YOU GET?" size={110} seed={13} />
        </div>
        <div style={{ transform: `scale(${pop(0.45)})`, transformOrigin: "left center", marginTop: 14 }}>
          <Tape text={`COMMENT YOUR SCORE  __ / ${NS}`} color="#ffd21f" size={46} rot={-1.5} />
        </div>
        <div style={{ transform: `scale(${pop(0.75)})`, transformOrigin: "left center" }}>
          <Tape text="SUBSCRIBE FOR PART 2" color="#ff2b2b" ink="#fff" size={40} rot={1.5} font="VzAnton" />
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Hud: React.FC<{ t: number }> = ({ t }) => {
  const k = songAt(t);
  const song = k >= 0 ? SONGS[k] : null;
  const s = k >= 0 ? SPANS[k] : null;
  const inSong = song && s && t < FINAL_HIT.t + 0.5;
  const hudIn = interpolate(t, [INTRO - 0.3, INTRO + 0.05], [0, 1], clamp01);
  const bandIn = s ? interpolate(t, [s.reveal + 0.45, s.reveal + 0.65], [0, 1], clamp01) : 0;
  return (
    <AbsoluteFill>
      <Intro t={t} />
      {inSong && (
        <div style={{ position: "absolute", left: 72, top: 44, opacity: hudIn }}>
          <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
            <Tape text={`SONG ${pad2(k + 1)}/${SONGS.length}`} color={song.accent} size={30} rot={-2} font="VzAnton" />
            <span style={{ fontFamily: "VzAnton", fontSize: 26, letterSpacing: 4, color: LEVEL[song.level], border: `4px solid ${LEVEL[song.level]}`, borderRadius: 6, padding: "1px 12px", background: "#111114d8", transform: "rotate(4deg)" }}>{song.level}</span>
          </div>
          <Tiles title={song.title} t={t} reveal={s.reveal} seed={k * 5 + 1} />
          <div style={{ marginTop: 16, opacity: bandIn, transform: `translateX(${(1 - bandIn) * -20}px)` }}>
            <span style={{ fontFamily: "VzType", fontSize: 30, color: "#111", background: "#f3eee2", padding: "3px 14px", boxShadow: "3px 4px 0 rgba(0,0,0,0.5)" }}>— {song.band}</span>
          </div>
        </div>
      )}
      {inSong && t < s.end + 0.6 && <div style={{ opacity: hudIn }}><Countdown t={t} s={s} accent={song.accent} /></div>}
      {inSong && <div style={{ opacity: hudIn }}><Picks k={k} t={t} /></div>}
      {SONGS.map((sg, i) => (sg.caption ? <Caption key={i} text={sg.caption[1]} t={t} at={SPANS[i].start + sg.caption[0]} /> : null))}
      <Caption text="THE G NOTE. YOU KNEW IT." t={t} at={SPANS[SPANS.length - 1].reveal + 0.5} dur={2.2} color="#dfe6ff" />
      <Caption text="THE BALL SUBSCRIBED. YOUR TURN!" t={t} at={CTA_HIT.t + 0.25} dur={2.0} color="#ff2b2b" ink="#fff" />
      <Outro t={t} />
      <div style={{ position: "absolute", right: 34, bottom: 26, fontFamily: "VzChakra", fontSize: 26, color: "#ffffffcc", textShadow: "0 1px 4px #0008", letterSpacing: 1 }}>@Vibealiz3D</div>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 7, background: "#0000004d" }}>
        <div style={{ width: `${Math.min(1, t / DURATION) * 100}%`, height: "100%", background: song?.accent ?? "#ff2e88" }} />
      </div>
    </AbsoluteFill>
  );
};

// a static xerox grain over everything (no per-frame noise: keeps the file small)
const Grain: React.FC = () => (
  <AbsoluteFill style={{ pointerEvents: "none", mixBlendMode: "overlay", opacity: 0.1 }}>
    <svg width="100%" height="100%">
      <filter id="grain">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={9} stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width="100%" height="100%" filter="url(#grain)" />
    </svg>
  </AbsoluteFill>
);

const Frame: React.FC<{ t: number; audio?: boolean }> = ({ t, audio }) => {
  const ready = useAssets();
  const { width, height } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: "#121115" }}>
      {ready && (
        <>
          <ThreeCanvas width={width} height={height} shadows camera={{ fov: 32, near: 0.1, far: 90 }} gl={{ antialias: false, stencil: false }}>
            <Scene t={t} />
          </ThreeCanvas>
          <Grain />
          <Hud t={t} />
        </>
      )}
      {audio && <Html5Audio src={staticFile("vz02/mix-norm.wav")} />}
    </AbsoluteFill>
  );
};

export const VZ02: React.FC<{ silent?: boolean }> = ({ silent }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return <Frame t={frame / fps} audio={!silent} />;
};

export const VZ02LOOK: React.FC = () => {
  const frame = useCurrentFrame();
  return <Frame t={LOOK_T[Math.min(frame, LOOK_T.length - 1)]} />;
};
export const VZ02LOOK_FPS = FPS;
export const VZ02LOOK_FRAMES = LOOK_T.length;
