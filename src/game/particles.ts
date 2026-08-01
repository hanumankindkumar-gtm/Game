import { TAU, clamp, rand } from "./utils";

export type PKind =
  | "dot"
  | "spark"
  | "glow"
  | "square"
  | "text"
  | "arc"
  | "ring"
  | "leaf";

export interface P {
  kind: PKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  grav: number;
  drag: number;
  rot: number;
  vrot: number;
  text?: string;
  r0?: number;
  a0?: number;
  a1?: number;
  bold?: boolean;
}

const MAX = 760;

export class Particles {
  list: P[] = [];

  private push(p: Partial<P>): void {
    if (this.list.length >= MAX) this.list.shift();
    this.list.push({
      kind: "dot",
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0.5,
      maxLife: 0.5,
      size: 3,
      color: "#fff",
      grav: 0,
      drag: 0,
      rot: 0,
      vrot: 0,
      ...p,
    });
  }

  clear(): void {
    this.list.length = 0;
  }

  update(dt: number): void {
    const l = this.list;
    for (let i = l.length - 1; i >= 0; i--) {
      const p = l[i];
      p.life -= dt;
      if (p.life <= 0) {
        l[i] = l[l.length - 1];
        l.pop();
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.grav * dt;
      if (p.drag > 0) {
        const f = Math.max(0, 1 - p.drag * dt);
        p.vx *= f;
        p.vy *= f;
      }
      p.rot += p.vrot * dt;
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const p of this.list) {
      const t = p.life / p.maxLife;
      switch (p.kind) {
        case "dot": {
          ctx.globalAlpha = t;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.4 + t * 0.6), 0, TAU);
          ctx.fill();
          break;
        }
        case "square": {
          ctx.globalAlpha = t;
          ctx.fillStyle = p.color;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          const s = p.size * t;
          ctx.fillRect(-s / 2, -s / 2, s, s);
          ctx.restore();
          break;
        }
        case "spark": {
          ctx.globalAlpha = t;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1, p.size * 0.4 * t);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
          ctx.stroke();
          break;
        }
        case "glow": {
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = t * 0.9;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 1.6, 0, TAU);
          ctx.fill();
          ctx.globalAlpha = t;
          ctx.fillStyle = "#fff";
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.55, 0, TAU);
          ctx.fill();
          ctx.globalCompositeOperation = "source-over";
          break;
        }
        case "leaf": {
          ctx.globalAlpha = t * 0.8;
          ctx.fillStyle = p.color;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.5, 0, 0, TAU);
          ctx.fill();
          ctx.restore();
          break;
        }
        case "text": {
          ctx.globalAlpha = clamp(t * 1.6, 0, 1);
          ctx.font = `${p.bold ? "800" : "700"} ${p.size}px Rajdhani, sans-serif`;
          ctx.textAlign = "center";
          ctx.lineWidth = 4;
          ctx.strokeStyle = "rgba(0,0,0,0.55)";
          ctx.strokeText(p.text ?? "", p.x, p.y);
          ctx.fillStyle = p.color;
          ctx.fillText(p.text ?? "", p.x, p.y);
          break;
        }
        case "arc": {
          const r = p.r0 ?? 20;
          const a0 = p.a0 ?? 0;
          const a1 = p.a1 ?? TAU;
          const prog = 1 - t;
          ctx.globalAlpha = t;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size * (0.5 + t);
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, a0 + prog * (a1 - a0) * 0.85, a0 + prog * (a1 - a0));
          ctx.stroke();
          ctx.globalAlpha = t * 0.7;
          ctx.lineWidth = p.size * 0.35;
          ctx.strokeStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, a0 + prog * (a1 - a0) * 0.9, a0 + prog * (a1 - a0));
          ctx.stroke();
          break;
        }
        case "ring": {
          const prog = 1 - t;
          ctx.globalAlpha = t;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1.5, 5 * t);
          ctx.beginPath();
          ctx.arc(p.x, p.y, (p.r0 ?? 10) + prog * p.size, 0, TAU);
          ctx.stroke();
          break;
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  // ---------- emitters ----------
  slash(x: number, y: number, dir: number, heavy: boolean, color = "#eafcff"): void {
    const r = heavy ? 52 : 38;
    const a0 = dir > 0 ? -2.4 : Math.PI - 1.2;
    const a1 = dir > 0 ? 0.9 : Math.PI + 2.4;
    this.push({
      kind: "arc",
      x,
      y,
      life: heavy ? 0.3 : 0.22,
      maxLife: heavy ? 0.3 : 0.22,
      size: heavy ? 11 : 7,
      color,
      r0: r,
      a0,
      a1,
    });
    this.push({
      kind: "arc",
      x,
      y,
      life: heavy ? 0.2 : 0.13,
      maxLife: heavy ? 0.2 : 0.13,
      size: heavy ? 16 : 10,
      color: "#7ef0b0",
      r0: r * 0.82,
      a0,
      a1,
    });
  }

  ring(x: number, y: number, color: string, size = 90, life = 0.4): void {
    this.push({ kind: "ring", x, y, life, maxLife: life, size, color, r0: 6 });
  }

  text(x: number, y: number, str: string, color = "#fff", size = 16, bold = false): void {
    this.push({
      kind: "text",
      x,
      y: y - 6,
      vx: rand(-14, 14),
      vy: -70,
      life: 0.85,
      maxLife: 0.85,
      size,
      color,
      text: str,
      bold,
      drag: 1.6,
    });
  }

  sparks(x: number, y: number, color: string, n: number, speed = 220): void {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const s = rand(speed * 0.3, speed);
      this.push({
        kind: "spark",
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: rand(0.15, 0.4),
        maxLife: 0.4,
        size: rand(2, 4),
        color,
        drag: 3,
      });
    }
  }

  burst(x: number, y: number, color: string, n: number, speed = 260): void {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const s = rand(speed * 0.25, speed);
      this.push({
        kind: i % 3 === 0 ? "glow" : "dot",
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 60,
        life: rand(0.3, 0.7),
        maxLife: 0.7,
        size: rand(2, 5),
        color,
        grav: 420,
        drag: 1.2,
      });
    }
  }

  dust(x: number, y: number, n: number, dir = 0): void {
    for (let i = 0; i < n; i++) {
      this.push({
        kind: "dot",
        x: x + rand(-8, 8),
        y: y + rand(-4, 2),
        vx: -dir * rand(30, 90) + rand(-30, 30),
        vy: rand(-60, -10),
        life: rand(0.25, 0.5),
        maxLife: 0.5,
        size: rand(2, 5),
        color: "rgba(190,210,190,0.8)",
        drag: 2,
      });
    }
  }

  ember(x: number, y: number, color: string, vy = -40): void {
    this.push({
      kind: "glow",
      x: x + rand(-3, 3),
      y: y + rand(-3, 3),
      vx: rand(-8, 8),
      vy,
      life: rand(0.4, 1),
      maxLife: 1,
      size: rand(1.5, 3),
      color,
      drag: 0.4,
    });
  }

  leaves(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++) {
      this.push({
        kind: "leaf",
        x: x + rand(-16, 16),
        y: y + rand(-6, 6),
        vx: rand(-60, 60),
        vy: rand(-160, -60),
        life: rand(0.6, 1.1),
        maxLife: 1.1,
        size: rand(3, 6),
        color: rand(0, 1) > 0.5 ? "#3fbf6e" : "#2d8f52",
        grav: 260,
        drag: 0.6,
        rot: rand(0, TAU),
        vrot: rand(-6, 6),
      });
    }
  }
}
