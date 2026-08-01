import { TAU, rand, randInt } from "./utils";

export const WORLD_W = 3200;
export const GROUND_Y = 500;
export const VIEW_H = 540;

export interface Platform {
  x: number;
  y: number;
  w: number;
  h: number;
  solid: boolean; // ground = solid, floats = one-way
}

export interface Decor {
  x: number;
  y: number;
  kind: string;
  s: number;
  front: boolean;
  seed: number;
}

export interface GemSpot {
  x: number;
  y: number;
}

export function buildLevel(): {
  platforms: Platform[];
  decors: Decor[];
  gems: GemSpot[];
} {
  const platforms: Platform[] = [
    { x: 0, y: GROUND_Y, w: WORLD_W, h: 90, solid: true },
    // floating islands
    { x: 480, y: 434, w: 150, h: 24, solid: false },
    { x: 720, y: 356, w: 118, h: 24, solid: false },
    { x: 960, y: 430, w: 170, h: 24, solid: false },
    { x: 1260, y: 340, w: 132, h: 24, solid: false },
    { x: 1500, y: 424, w: 158, h: 24, solid: false },
    { x: 1780, y: 330, w: 124, h: 24, solid: false },
    { x: 2030, y: 418, w: 166, h: 24, solid: false },
    { x: 2320, y: 348, w: 120, h: 24, solid: false },
    { x: 2560, y: 428, w: 150, h: 24, solid: false },
    { x: 2830, y: 352, w: 120, h: 24, solid: false },
    // low hop platforms
    { x: 640, y: 470, w: 96, h: 20, solid: false },
    { x: 1160, y: 466, w: 104, h: 20, solid: false },
    { x: 1680, y: 470, w: 100, h: 20, solid: false },
    { x: 2200, y: 468, w: 104, h: 20, solid: false },
    { x: 2720, y: 470, w: 96, h: 20, solid: false },
  ];

  const decors: Decor[] = [];
  const push = (x: number, y: number, kind: string, s: number, front: boolean) =>
    decors.push({ x, y, kind, s, front, seed: rand(0, TAU) });

  // background trees
  for (let x = 70; x < WORLD_W; x += randInt(170, 300))
    push(x, GROUND_Y, "tree", rand(0.85, 1.4), false);
  // mid bushes
  for (let x = 110; x < WORLD_W; x += randInt(140, 260))
    push(x, GROUND_Y, "bush", rand(0.7, 1.15), false);
  // front rocks / bushes / mushrooms / flowers
  for (let x = 60; x < WORLD_W; x += randInt(110, 240)) {
    const r = Math.random();
    if (r < 0.4) push(x, GROUND_Y, "rock", rand(0.7, 1.3), true);
    else if (r < 0.7) push(x, GROUND_Y, "bush", rand(0.8, 1.3), true);
    else if (r < 0.88) push(x, GROUND_Y, "mushroom", rand(0.8, 1.2), true);
    else push(x, GROUND_Y, "flower", rand(0.9, 1.2), true);
  }
  // torches on some floating platforms
  const torchPts: Array<[number, number]> = [
    [505, 434],
    [940, 430],
    [1520, 424],
    [2560, 428],
  ];
  for (const [x, y] of torchPts) push(x, y, "torch", 1, true);

  const gems: GemSpot[] = [];
  const floaters = platforms.filter((p) => !p.solid);
  for (const p of floaters) {
    const n = p.w > 140 ? 3 : p.w > 110 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      gems.push({ x: p.x + (p.w / (n + 1)) * (i + 1), y: p.y - 14 });
    }
  }
  for (let x = 200; x < WORLD_W; x += randInt(240, 420)) {
    gems.push({ x, y: GROUND_Y - 12 });
  }

  return { platforms, decors, gems };
}

// ---------------------------------------------------------------------------
// Backdrop rendering (parallax, all drawn inside the world transform)
// ---------------------------------------------------------------------------

interface Ridge {
  pts: number[];
  tileW: number;
  base: number;
  amp: number;
  color: string;
}

function makeRidge(
  tileW: number,
  base: number,
  amp: number,
  n: number,
  color: string
): Ridge {
  const pts: number[] = [];
  for (let i = 0; i < n; i++) {
    pts.push(i === 0 || i === n - 1 ? base : base - rand(0, amp));
  }
  return { pts, tileW, base, amp, color };
}

const ridgeFar = makeRidge(640, 360, 130, 20, "#0b2b22");
const ridgeMid = makeRidge(520, 410, 110, 18, "#0d3a2a");

function drawRidge(
  ctx: CanvasRenderingContext2D,
  ridge: Ridge,
  par: number,
  camX: number,
  vw: number
): void {
  const off = ((camX * par) % ridge.tileW + ridge.tileW) % ridge.tileW;
  ctx.fillStyle = ridge.color;
  for (let x = -off - ridge.tileW; x < vw + ridge.tileW; x += ridge.tileW) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y + 40);
    for (let i = 0; i < ridge.pts.length; i++) {
      const px = x + (i / (ridge.pts.length - 1)) * ridge.tileW;
      ctx.lineTo(px, ridge.pts[i]);
    }
    ctx.lineTo(x + ridge.tileW, GROUND_Y + 40);
    ctx.closePath();
    ctx.fill();
  }
}

function drawTreeSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  color: string
): void {
  ctx.fillStyle = color;
  const h = 150 * s;
  // layered canopy
  for (let i = 0; i < 3; i++) {
    const cy = y - h * (0.35 + i * 0.3);
    const r = h * (0.42 - i * 0.1);
    ctx.beginPath();
    ctx.moveTo(x, cy - r);
    ctx.lineTo(x - r, cy + r * 0.6);
    ctx.lineTo(x + r, cy + r * 0.6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillRect(x - 5 * s, y - h * 0.34, 10 * s, h * 0.36);
}

export function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  camX: number,
  vw: number,
  vh: number,
  time: number,
  skyGrad: CanvasGradient | null
): void {
  // sky (screen space, drawn by caller in screen transform — here we paint a
  // full-height rect in world coords, which is equivalent since sky is flat)
  if (skyGrad) {
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, vw, vh);
  }
  // deep soil below the ground so tall/narrow viewports never show gaps
  ctx.fillStyle = "#191209";
  ctx.fillRect(0, GROUND_Y, vw, vh - GROUND_Y + 60);

  // stars
  for (let i = 0; i < 46; i++) {
    const sx = (i * 173.3 + 40 - camX * 0.05) % vw;
    const sy = 18 + ((i * 97.7) % 170);
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * (0.7 + (i % 5) * 0.31) + i));
    ctx.globalAlpha = tw * 0.8;
    ctx.fillStyle = i % 7 === 0 ? "#ffe9b0" : "#d8f4e4";
    ctx.fillRect(sx, sy, i % 11 === 0 ? 2 : 1.4, i % 11 === 0 ? 2 : 1.4);
  }
  ctx.globalAlpha = 1;

  // moon
  const mx = vw * 0.76 - camX * 0.02;
  const my = 84;
  const mg = ctx.createRadialGradient(mx, my, 6, mx, my, 90);
  mg.addColorStop(0, "rgba(255,244,214,0.5)");
  mg.addColorStop(1, "rgba(255,244,214,0)");
  ctx.fillStyle = mg;
  ctx.fillRect(mx - 90, my - 90, 180, 180);
  ctx.fillStyle = "#f6efd8";
  ctx.beginPath();
  ctx.arc(mx, my, 26, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "rgba(190,180,150,0.4)";
  ctx.beginPath();
  ctx.arc(mx - 8, my - 5, 5, 0, TAU);
  ctx.arc(mx + 9, my + 8, 3.4, 0, TAU);
  ctx.arc(mx + 4, my - 12, 2.6, 0, TAU);
  ctx.fill();

  // ridges
  drawRidge(ctx, ridgeFar, 0.1, camX, vw);
  drawRidge(ctx, ridgeMid, 0.22, camX, vw);

  // mid forest strip (repeating tree silhouettes)
  const tile = 300;
  const off = ((camX * 0.38) % tile + tile) % tile;
  for (let x = -off - tile; x < vw + tile; x += tile) {
    drawTreeSilhouette(ctx, x + 40, GROUND_Y, 0.75, "#0c3326");
    drawTreeSilhouette(ctx, x + 180, GROUND_Y, 0.55, "#0b2c20");
  }

  // drifting mist
  ctx.fillStyle = "rgba(160,220,190,0.05)";
  for (let i = 0; i < 4; i++) {
    const myy = 330 + i * 42 + Math.sin(time * 0.16 + i * 2.1) * 12;
    const mxx = -((camX * 0.3 + time * 12 * (i % 2 ? 1 : -1) + i * 340) % (vw + 500));
    const w = 420 + i * 60;
    ctx.beginPath();
    ctx.ellipse(mxx + w / 2, myy, w / 2, 34, 0, 0, TAU);
    ctx.fill();
  }

  // fireflies
  for (let i = 0; i < 22; i++) {
    const fx = (i * 149.7 + 30 - camX * 0.6) % (vw + 80);
    const fy = 200 + ((i * 83.3) % 240);
    const ph = Math.sin(time * 1.6 + i * 1.7);
    const alpha = Math.max(0, ph) * 0.9;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = i % 3 === 0 ? "#ffe9a8" : "#9ff2c0";
    ctx.beginPath();
    ctx.arc(fx, fy + Math.sin(time * 0.8 + i) * 8, 2, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = alpha * 0.4;
    ctx.beginPath();
    ctx.arc(fx, fy + Math.sin(time * 0.8 + i) * 8, 6, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// Platforms & decor
// ---------------------------------------------------------------------------

export function drawPlatforms(
  ctx: CanvasRenderingContext2D,
  platforms: Platform[],
  time: number
): void {
  for (const p of platforms) {
    if (p.solid) {
      // ground
      const g = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
      g.addColorStop(0, "#2b1d12");
      g.addColorStop(0.25, "#3a2a1b");
      g.addColorStop(1, "#241810");
      ctx.fillStyle = g;
      ctx.fillRect(p.x, p.y, p.w, p.h);
      // grass cap
      ctx.fillStyle = "#2c8a50";
      ctx.fillRect(p.x, p.y, p.w, 12);
      ctx.fillStyle = "#37a962";
      ctx.fillRect(p.x, p.y, p.w, 5);
      // dirt speckles
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      for (let x = p.x + 18; x < p.x + p.w - 10; x += 43) {
        ctx.fillRect(x + ((x * 7) % 13), p.y + 22 + ((x * 13) % 24), 7, 5);
      }
      // grass tufts
      ctx.strokeStyle = "#3fbf6e";
      ctx.lineWidth = 2;
      for (let x = p.x + 12; x < p.x + p.w - 8; x += 26) {
        const hgt = 6 + ((x * 13) % 7);
        ctx.beginPath();
        ctx.moveTo(x, p.y);
        ctx.quadraticCurveTo(x - 3, p.y - hgt * 0.6, x - 4, p.y - hgt);
        ctx.moveTo(x, p.y);
        ctx.quadraticCurveTo(x + 3, p.y - hgt * 0.6, x + 4, p.y - hgt);
        ctx.stroke();
      }
    } else {
      // floating island
      const g = ctx.createLinearGradient(0, p.y, 0, p.y + p.h + 14);
      g.addColorStop(0, "#4b5a68");
      g.addColorStop(0.4, "#39454f");
      g.addColorStop(1, "#2a333b");
      ctx.fillStyle = g;
      rrPath(ctx, p.x, p.y, p.w, p.h, 8);
      ctx.fill();
      // hanging roots
      ctx.strokeStyle = "rgba(42,51,59,0.9)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const rx = p.x + p.w * (0.2 + i * 0.2);
        const len = 12 + ((rx * 7) % 14);
        ctx.beginPath();
        ctx.moveTo(rx, p.y + p.h);
        ctx.quadraticCurveTo(rx + 3, p.y + p.h + len * 0.6, rx + 1, p.y + p.h + len);
        ctx.stroke();
      }
      // moss + grass cap
      ctx.fillStyle = "#2c8a50";
      rrPath(ctx, p.x, p.y, p.w, 9, 6);
      ctx.fill();
      ctx.fillStyle = "#37a962";
      ctx.fillRect(p.x + 3, p.y, p.w - 6, 4);
      ctx.fillStyle = "rgba(63,191,110,0.35)";
      for (let x = p.x + 8; x < p.x + p.w - 6; x += 18) {
        ctx.beginPath();
        ctx.arc(x, p.y + 6, 3.4, 0, TAU);
        ctx.fill();
      }
      // torch glow handled by decor pass
      void time;
    }
  }
}

function rrPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rr2 = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr2, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr2);
  ctx.arcTo(x + w, y + h, x, y + h, rr2);
  ctx.arcTo(x, y + h, x, y, rr2);
  ctx.arcTo(x, y, x + w, y, rr2);
  ctx.closePath();
}

export function drawDecor(
  ctx: CanvasRenderingContext2D,
  decors: Decor[],
  time: number,
  front: boolean
): void {
  for (const d of decors) {
    if (d.front !== front) continue;
    const s = d.s;
    switch (d.kind) {
      case "tree":
        drawTreeSilhouette(ctx, d.x, d.y, s, "#071c14");
        // faint rim light
        ctx.fillStyle = "rgba(47,212,127,0.05)";
        ctx.beginPath();
        ctx.arc(d.x, d.y - 130 * s, 46 * s, 0, TAU);
        ctx.fill();
        break;
      case "bush": {
        ctx.fillStyle = "#0e2b1c";
        ctx.beginPath();
        ctx.arc(d.x, d.y - 14 * s, 16 * s, 0, TAU);
        ctx.arc(d.x + 14 * s, d.y - 8 * s, 12 * s, 0, TAU);
        ctx.arc(d.x - 14 * s, d.y - 8 * s, 12 * s, 0, TAU);
        ctx.fill();
        ctx.fillStyle = "rgba(47,212,127,0.18)";
        ctx.beginPath();
        ctx.arc(d.x - 5 * s, d.y - 18 * s, 4 * s, 0, TAU);
        ctx.fill();
        break;
      }
      case "rock": {
        ctx.fillStyle = "#22313c";
        ctx.beginPath();
        ctx.moveTo(d.x - 18 * s, d.y);
        ctx.lineTo(d.x - 10 * s, d.y - 14 * s);
        ctx.lineTo(d.x + 6 * s, d.y - 17 * s);
        ctx.lineTo(d.x + 18 * s, d.y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(140,170,190,0.18)";
        ctx.beginPath();
        ctx.moveTo(d.x - 10 * s, d.y - 14 * s);
        ctx.lineTo(d.x + 6 * s, d.y - 17 * s);
        ctx.lineTo(d.x + 2 * s, d.y);
        ctx.lineTo(d.x - 12 * s, d.y);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case "mushroom": {
        ctx.fillStyle = "#c9b7a0";
        ctx.fillRect(d.x - 3 * s, d.y - 12 * s, 6 * s, 12 * s);
        ctx.fillStyle = "#7a2c3c";
        ctx.beginPath();
        ctx.arc(d.x, d.y - 13 * s, 11 * s, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.55)";
        ctx.beginPath();
        ctx.arc(d.x - 4 * s, d.y - 17 * s, 2.4 * s, 0, TAU);
        ctx.fill();
        break;
      }
      case "flower": {
        const bob = Math.sin(time * 2 + d.seed) * 2 * s;
        ctx.strokeStyle = "#2c8a50";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.quadraticCurveTo(d.x + 3 * s, d.y - 8 * s, d.x, d.y - 13 * s + bob);
        ctx.stroke();
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = "rgba(255,190,120,0.9)";
        ctx.beginPath();
        ctx.arc(d.x, d.y - 15 * s + bob, 3.2 * s, 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
        break;
      }
      case "torch": {
        const fx = d.x;
        const fy = d.y;
        // post
        ctx.fillStyle = "#4a3826";
        ctx.fillRect(fx - 3, fy - 22, 6, 22);
        ctx.fillStyle = "#5c4630";
        ctx.fillRect(fx - 5, fy - 26, 10, 7);
        // flame
        const fl = 0.75 + 0.25 * Math.sin(time * 11 + d.seed);
        ctx.globalCompositeOperation = "lighter";
        const fg = ctx.createRadialGradient(fx, fy - 27, 2, fx, fy - 27, 34);
        fg.addColorStop(0, "rgba(255,190,90,0.55)");
        fg.addColorStop(1, "rgba(255,150,60,0)");
        ctx.fillStyle = fg;
        ctx.fillRect(fx - 34, fy - 62, 68, 70);
        ctx.fillStyle = "#ffcf6e";
        ctx.beginPath();
        ctx.moveTo(fx, fy - 24);
        ctx.quadraticCurveTo(fx + 7 * fl, fy - 34 * fl, fx, fy - 42 * fl);
        ctx.quadraticCurveTo(fx - 7 * fl, fy - 34 * fl, fx, fy - 24);
        ctx.fill();
        ctx.fillStyle = "#fff3c8";
        ctx.beginPath();
        ctx.moveTo(fx, fy - 25);
        ctx.quadraticCurveTo(fx + 3.4 * fl, fy - 31 * fl, fx, fy - 36 * fl);
        ctx.quadraticCurveTo(fx - 3.4 * fl, fy - 31 * fl, fx, fy - 25);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
        break;
      }
    }
  }
}
