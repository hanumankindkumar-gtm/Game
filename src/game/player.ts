import { TAU, clamp, easeInOut, easeOutCubic, lerp, rr } from "./utils";
import { GROUND_Y, WORLD_W } from "./level";
import { sfx } from "./audio";
import type { Game } from "./game";
import type { Enemy } from "./enemies";
import type { SaveData } from "./highscores";

export const SWORDS = [
  { name: "Iron Sword", cost: 0, dmgMult: 1.0, c1: "#f2f7fb", c2: "#b9c8d8", trim: "#f2c14e" },
  { name: "Steel Sword", cost: 150, dmgMult: 1.5, c1: "#e2e8f0", c2: "#94a3b8", trim: "#cbd5e1" },
  { name: "Silver Sword", cost: 500, dmgMult: 2.2, c1: "#ffffff", c2: "#e0e7ff", trim: "#38bdf8" },
  { name: "Golden Blade", cost: 1000, dmgMult: 3.0, c1: "#ffefb3", c2: "#d4af37", trim: "#fbbf24" },
  { name: "Legendary Sword", cost: 2250, dmgMult: 4.5, c1: "#b3ffef", c2: "#14b8a6", trim: "#2dd4bf" },
];

export const HP_LEVELS = [
  { hp: 100, cost: 0 },
  { hp: 120, cost: 200 },
  { hp: 150, cost: 450 },
  { hp: 200, cost: 800 },
  { hp: 250, cost: 1500 },
];

export type PlayerState =
  | "idle"
  | "run"
  | "jump"
  | "fall"
  | "attack"
  | "dash"
  | "hurt"
  | "dead";

const W = 26;
const H = 44;
const RUN = 305;
const ACCEL = 2600;
const AIR_ACCEL = 1700;
const FRICTION = 2400;
const GRAV = 2350;
const MAXFALL = 950;
const JUMP = -840;
const DJUMP = -700;
const COYOTE = 0.1;
const JBUF = 0.13;

const ATTACKS = {
  light: { total: 0.24, as: 0.06, ae: 0.16, dmg: 2, kb: 290, range: 75, shake: 1.6, hs: 0.028 },
  heavy: { total: 0.44, as: 0.16, ae: 0.3, dmg: 5, kb: 470, range: 90, shake: 4.5, hs: 0.06 },
  air: { total: 0.34, as: 0.08, ae: 0.2, dmg: 3, kb: 330, range: 80, shake: 2.6, hs: 0.04 },
} as const;

type AttackKind = keyof typeof ATTACKS;

const approach = (v: number, t: number, m: number): number =>
  v < t ? Math.min(v + m, t) : Math.max(v - m, t);

export class Player {
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  w = W;
  h = H;
  facing = 1;
  hp = 100;
  maxHp = 100;
  mana = 60;
  maxMana = 100;
  onGround = false;
  private coyote = 0;
  private jumpBuf = 0;
  private jumpsUsed = 0;
  private jumpCut = false;
  state: PlayerState = "idle";
  stateT = 0;
  attackType: AttackKind = "light";
  private hitSet = new Set<Enemy>();
  private dashDir = 1;
  dashCd = 0;
  private magicCd = 0;
  iframes = 0;
  private flashT = 0;
  alive = true;
  private runPhase = 0;
  private animT = 0;
  private prevVy = 0;
  
  swordLevel = 0;
  baseDmgMult = 1.0;
  swordColors = { c1: "#f2f7fb", c2: "#b9c8d8", trim: "#f2c14e" };

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }

  reset(x: number, y: number, save: SaveData): void {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    
    this.maxHp = HP_LEVELS[save.hpLevel].hp;
    this.hp = this.maxHp;
    this.swordLevel = save.swordLevel;
    const sw = SWORDS[save.swordLevel];
    this.baseDmgMult = sw.dmgMult;
    this.swordColors = { c1: sw.c1, c2: sw.c2, trim: sw.trim };

    this.mana = 60;
    this.iframes = 0;
    this.alive = true;
    this.state = "idle";
    this.stateT = 0;
    this.dashCd = 0;
    this.onGround = false;
    this.hitSet.clear();
  }

  heal(n: number): void {
    if (!this.alive) return;
    const before = this.hp;
    this.hp = clamp(this.hp + n, 0, this.maxHp);
    if (this.hp > before) sfx.heart();
  }

  manaAdd(n: number): void {
    this.mana = clamp(this.mana + n, 0, this.maxMana);
  }

  update(dt: number, g: Game): void {
    this.animT += dt;
    this.flashT = Math.max(0, this.flashT - dt);
    this.iframes = Math.max(0, this.iframes - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.magicCd = Math.max(0, this.magicCd - dt);
    this.coyote = Math.max(0, this.coyote - dt);
    this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    this.prevVy = this.vy;

    if (!this.alive) {
      this.stateT += dt;
      this.vy += GRAV * dt;
      this.y += this.vy * dt;
      this.x = clamp(this.x, this.w / 2 + 10, WORLD_W - this.w / 2 - 10);
      if (this.y > GROUND_Y + 60) this.y = GROUND_Y + 60;
      return;
    }

    if (g.input.consume("jump")) this.jumpBuf = JBUF;
    const dir = (g.input.right ? 1 : 0) - (g.input.left ? 1 : 0);

    // ---------- hurt ----------
    if (this.state === "hurt") {
      this.stateT += dt;
      this.move(dt, g);
      if (this.stateT > 0.34) this.state = this.onGround ? "idle" : "fall";
      return;
    }

    // ---------- dash ----------
    if (this.state === "dash") {
      this.stateT += dt;
      this.vx = this.dashDir * 640;
      this.vy = 0;
      if (Math.random() < 0.55)
        g.particles.ember(this.x - this.facing * 8, this.y - 20, "#9ff2c0", 0);
      if (this.stateT > 0.16) {
        this.state = this.onGround ? "idle" : "fall";
        this.vx *= 0.3;
      }
      this.move(dt, g);
      return;
    }

    // ---------- attack ----------
    if (this.state === "attack") {
      this.stateT += dt;
      const cfg = ATTACKS[this.attackType];
      this.vx *= 1 - Math.min(1, dt * 7);
      if (this.stateT >= cfg.as && this.stateT <= cfg.ae) this.performHit(g);
      if (this.stateT >= cfg.total) this.state = this.onGround ? "idle" : "fall";
      if (!this.onGround) this.vy += GRAV * dt;
      this.move(dt, g);
      return;
    }

    // ---------- magic / attacks / dash triggers ----------
    if (g.input.consume("magic") && this.mana >= 25 && this.magicCd <= 0) {
      g.castFireball(this);
      this.mana -= 25;
      this.magicCd = 0.5;
    }
    const atk = g.input.consume("attack");
    const heavy = g.input.consume("heavy");
    if (atk || heavy) {
      this.startAttack(g, heavy ? "heavy" : this.onGround ? "light" : "air");
    }
    if (g.input.consume("dash") && this.dashCd <= 0) {
      this.startDash(g);
    }

    // ---------- movement ----------
    if (dir !== 0) this.facing = dir;
    const target = dir * RUN;
    if (this.onGround) {
      this.vx = dir !== 0 ? approach(this.vx, target, ACCEL * dt) : approach(this.vx, 0, FRICTION * dt);
    } else {
      if (dir !== 0) this.vx = approach(this.vx, target, AIR_ACCEL * dt);
    }
    this.vx = clamp(this.vx, -RUN, RUN);

    // ---------- jumping ----------
    if (this.jumpBuf > 0) {
      if (this.onGround || this.coyote > 0) {
        this.vy = JUMP;
        this.onGround = false;
        this.coyote = 0;
        this.jumpBuf = 0;
        this.jumpsUsed = 1;
        this.jumpCut = false;
        this.state = "jump";
        sfx.jump();
        g.particles.dust(this.x, this.y, 6);
      } else if (this.jumpsUsed < 2) {
        this.vy = DJUMP;
        this.jumpBuf = 0;
        this.jumpsUsed = 2;
        this.jumpCut = false;
        this.state = "jump";
        sfx.doubleJump();
        g.particles.ring(this.x, this.y, "#9ff2c0", 26, 0.3);
      }
    }
    if (!g.input.jumpHeld && this.vy < 0 && !this.jumpCut && this.jumpsUsed > 0) {
      this.vy *= 0.42;
      this.jumpCut = true;
    }
    if (this.onGround) this.jumpCut = false;

    // ---------- state from motion ----------
    if (this.onGround) this.state = Math.abs(this.vx) > 24 ? "run" : "idle";
    else this.state = this.vy < 0 ? "jump" : "fall";

    this.move(dt, g);
  }

  private startAttack(g: Game, kind: AttackKind): void {
    this.state = "attack";
    this.stateT = 0;
    this.attackType = kind;
    this.hitSet.clear();
    const hx = this.x + this.facing * 24;
    const hy = this.y - this.h * 0.55;
    if (kind === "heavy") {
      sfx.slash(true);
      g.particles.slash(hx, hy, this.facing, true);
      g.shakeAdd(2);
      g.hitstopAdd(0.02);
    } else {
      sfx.slash();
      g.particles.slash(hx, hy, this.facing, false);
    }
    if (kind === "air") this.vy = Math.max(this.vy, 0) + 430;
  }

  private startDash(g: Game): void {
    this.state = "dash";
    this.stateT = 0;
    this.dashDir = this.facing;
    this.dashCd = 0.45;
    this.iframes = Math.max(this.iframes, 0.2);
    sfx.dash();
    g.shakeAdd(1.6);
    g.particles.dust(this.x, this.y, 8, this.dashDir);
  }

  private performHit(g: Game): void {
    const cfg = ATTACKS[this.attackType];
    const hy = this.y - (this.attackType === "air" ? this.h * 0.22 : this.h * 0.55);
    const hh = cfg.range * 0.85;
    
    // Robust AABB - spans from slightly behind the player to the full range in front
    const hitL = this.facing === 1 ? this.x - 10 : this.x - cfg.range;
    const hitR = this.facing === 1 ? this.x + cfg.range : this.x + 10;
    const hitT = hy - hh / 2;
    const hitB = hy + hh / 2;

    const dmg = cfg.dmg * this.baseDmgMult;

    for (const e of g.enemies) {
      if (e.dead || this.hitSet.has(e)) continue;
      const enL = e.x - e.w / 2;
      const enR = e.x + e.w / 2;
      const enT = e.y - e.h;
      const enB = e.y;

      if (hitL < enR && hitR > enL && hitT < enB && hitB > enT) {
        this.hitSet.add(e);
        e.hurt(
          dmg,
          this.facing * cfg.kb,
          this.attackType === "air" ? -270 : this.attackType === "heavy" ? -150 : 0,
          g
        );
        this.manaAdd(2);
        if (this.attackType === "air") this.vy = -390;
        g.hitstopAdd(cfg.hs);
        g.shakeAdd(cfg.shake);
        g.particles.sparks(e.x, e.y - e.h / 2, "#ffe9b0", 7, 280);
      }
    }
  }

  private move(dt: number, g: Game): void {
    if (this.state !== "dash") {
      this.vy += GRAV * dt;
      if (this.vy > MAXFALL) this.vy = MAXFALL;
    }
    const prevBottom = this.y;
    const wasAir = !this.onGround;
    this.x += this.vx * dt;
    for (const p of g.platforms) {
      if (!p.solid) continue;
      if (
        this.x + this.w / 2 > p.x &&
        this.x - this.w / 2 < p.x + p.w &&
        this.y > p.y &&
        this.y - this.h < p.y + p.h
      ) {
        if (this.vx > 0) this.x = p.x - this.w / 2 - 0.01;
        else if (this.vx < 0) this.x = p.x + p.w + this.w / 2 + 0.01;
        this.vx = 0;
      }
    }
    this.x = clamp(this.x, this.w / 2 + 10, WORLD_W - this.w / 2 - 10);

    this.y += this.vy * dt;
    const prevGround = this.onGround;
    this.onGround = false;
    for (const p of g.platforms) {
      const horiz =
        this.x + this.w / 2 > p.x + 2 && this.x - this.w / 2 < p.x + p.w - 2;
      if (!horiz) continue;
      // Down input allows dropping through one-way platforms — crucial for mobile D-pad Down control
      if (!p.solid && g.input.down) continue;
      if (p.solid) {
        if (this.vy > 0 && prevBottom <= p.y + 16 && this.y >= p.y) {
          this.y = p.y;
          this.vy = 0;
          this.onGround = true;
        } else if (this.vy < 0 && this.y - this.h < p.y + p.h && this.y - this.h >= p.y) {
          this.y = p.y + p.h + this.h;
          this.vy = 0;
        }
      } else if (this.vy > 0 && prevBottom <= p.y + 8 && this.y >= p.y) {
        this.y = p.y;
        this.vy = 0;
        this.onGround = true;
      }
    }

    // Extra: if standing on one-way platform and holding down, nudge through
    if (g.input.down && this.onGround) {
      // check if current ground is non-solid
      const onOneWay = g.platforms.some(
        (p) =>
          !p.solid &&
          this.x + this.w / 2 > p.x + 2 &&
          this.x - this.w / 2 < p.x + p.w - 2 &&
          Math.abs(this.y - p.y) < 2
      );
      if (onOneWay) {
        this.y += 4;
        this.onGround = false;
        this.coyote = 0;
      }
    }

    if (this.onGround) {
      this.coyote = COYOTE;
      this.jumpsUsed = 0;
      if (wasAir && this.prevVy > 460) {
        g.particles.dust(this.x, this.y, 5);
        sfx.land();
        g.shakeAdd(1);
      }
      void prevGround;
    }
  }

  hurt(dmg: number, fromX: number, g: Game): void {
    if (this.iframes > 0 || !this.alive || this.state === "dash") return;
    this.hp -= dmg;
    this.iframes = 0.95;
    this.flashT = 0.2;
    this.state = "hurt";
    this.stateT = 0;
    const dir = fromX < this.x ? 1 : -1;
    this.vx = dir * 300;
    this.vy = -250;
    g.shakeAdd(7);
    g.hitstopAdd(0.05);
    sfx.hurt();
    g.particles.sparks(this.x, this.y - this.h / 2, "#ff6b6b", 9, 320);
    g.particles.text(this.x, this.y - this.h - 6, `-${dmg}`, "#ff9b9b", 18, true);
    if (this.hp <= 0) {
      this.hp = 0;
      this.die(g);
    }
  }

  private die(g: Game): void {
    if (!this.alive) return;
    this.alive = false;
    this.state = "dead";
    this.stateT = 0;
    this.vy = -560;
    this.vx = 0;
    sfx.gameover();
    g.particles.burst(this.x, this.y - this.h / 2, "#ff6b6b", 22, 360);
    g.particles.ring(this.x, this.y - this.h / 2, "#ff8b8b", 130, 0.6);
    g.shakeAdd(13);
    g.hitstopAdd(0.1);
    g.slowmoTo(0.25, 1.3);
  }

  // -------------------------------------------------------------------------
  draw(ctx: CanvasRenderingContext2D): void {
    const t = this.animT;
    const flash = this.flashT > 0;
    const armor = flash ? "#ffffff" : "#c9d6e4";
    const armorDark = flash ? "#eef3f8" : "#8ea3ba";
    const trim = flash ? "#fff" : "#f2c14e";

    // run phase
    if (this.onGround) this.runPhase += Math.abs(this.vx) * 0.055;
    const idleBob = Math.sin(t * 2.4) * 1.2;
    const bob = this.onGround && Math.abs(this.vx) < 20 ? idleBob : 0;

    const legA1 = this.onGround
      ? Math.sin(this.runPhase) * 0.65
      : this.vy < 0
        ? -0.5
        : 0.45;
    const legA2 = this.onGround
      ? Math.sin(this.runPhase + Math.PI) * 0.65
      : this.vy < 0
        ? 0.25
        : -0.35;

    const lean = clamp(this.vx / 1000, -0.22, 0.22) * (this.onGround ? 1 : 0.5);

    let swordA = -0.55;
    let bodyLean = lean;
    if (this.state === "run") swordA = -0.9 + Math.sin(this.runPhase) * 0.14;
    else if (this.state === "jump") swordA = -1.25;
    else if (this.state === "fall") swordA = -1.35;
    else if (this.state === "attack") {
      const cfg = ATTACKS[this.attackType];
      const p = this.stateT / cfg.total;
      if (this.attackType === "heavy") {
        swordA =
          p < 0.36
            ? lerp(-0.5, -2.9, easeInOut(p / 0.36))
            : lerp(-2.9, 1.15, easeOutCubic((p - 0.36) / 0.5));
        bodyLean = p > 0.36 ? 0.26 : -0.16;
      } else if (this.attackType === "light") {
        swordA =
          p < 0.25
            ? lerp(-0.5, -2.5, easeInOut(p / 0.25))
            : lerp(-2.5, 0.95, easeOutCubic((p - 0.25) / 0.6));
        bodyLean = p > 0.25 ? 0.2 : -0.12;
      } else {
        swordA =
          p < 0.2 ? lerp(-1.3, -2.6, p / 0.2) : lerp(-2.6, 1.5, (p - 0.2) / 0.65);
        bodyLean = 0.22;
      }
    } else if (this.state === "dash") {
      swordA = -1.7;
      bodyLean = 0.3;
    } else if (this.state === "hurt") {
      swordA = -1.9;
      bodyLean = -0.2;
    } else if (this.state === "dead") {
      swordA = -2.4;
      bodyLean = 0.45;
    }

    ctx.save();
    ctx.translate(this.x, this.y + bob);
    ctx.scale(this.facing, 1);
    ctx.rotate(bodyLean);

    // shadow
    const shAlpha =
      this.y > GROUND_Y - 120 ? clamp(0.32 - (GROUND_Y - this.y) * 0.002, 0.05, 0.32) : 0.05;
    ctx.fillStyle = `rgba(0,0,0,${shAlpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(0, 3, 15, 4.4, 0, 0, TAU);
    ctx.fill();

    // cape
    ctx.fillStyle = "#8e2440";
    ctx.beginPath();
    ctx.moveTo(-2, -H * 0.82);
    ctx.quadraticCurveTo(
      -14,
      -H * 0.6 + Math.sin(t * 5) * 2,
      -16 - Math.abs(this.vx) * 0.03,
      -H * 0.34 + Math.sin(t * 6) * 3
    );
    ctx.quadraticCurveTo(-13, -H * 0.4, -6, -H * 0.44);
    ctx.closePath();
    ctx.fill();

    // back arm + shield
    ctx.strokeStyle = armorDark;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-7, -H * 0.62);
    ctx.lineTo(-13, -H * 0.56);
    ctx.stroke();
    ctx.fillStyle = "#2f3b4a";
    ctx.beginPath();
    ctx.arc(-15.5, -H * 0.56, 8.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#1d2632";
    ctx.beginPath();
    ctx.arc(-15.5, -H * 0.56, 6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = trim;
    ctx.beginPath();
    ctx.arc(-15.5, -H * 0.56, 2.4, 0, TAU);
    ctx.fill();

    // legs
    this.leg(ctx, -4, -H * 0.62, legA1, armor, armorDark);
    this.leg(ctx, 4, -H * 0.62, legA2, armor, armorDark);

    // torso
    ctx.fillStyle = armor;
    rr(ctx, -10, -H * 0.92, 20, 21, 5);
    ctx.fill();
    ctx.strokeStyle = trim;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-6, -H * 0.8);
    ctx.lineTo(6, -H * 0.8);
    ctx.stroke();
    ctx.fillStyle = "#4a3826";
    ctx.fillRect(-10, -H * 0.3, 20, 4.4);
    ctx.fillStyle = "#2fd47f";
    ctx.fillRect(-2.5, -H * 0.33, 5, 6);
    ctx.fillStyle = "#2fd47f";
    ctx.beginPath();
    ctx.moveTo(0, -H * 0.78);
    ctx.lineTo(3.2, -H * 0.71);
    ctx.lineTo(0, -H * 0.64);
    ctx.lineTo(-3.2, -H * 0.71);
    ctx.closePath();
    ctx.fill();

    // head + helmet
    ctx.fillStyle = armor;
    ctx.beginPath();
    ctx.arc(0, -H * 0.94, 7.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = armorDark;
    ctx.beginPath();
    ctx.arc(0, -H * 0.97, 8, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#12203a";
    rr(ctx, 1.5, -H * 1.0, 7, 3.4, 1.6);
    ctx.fill();
    ctx.fillStyle = "#2fd47f";
    ctx.fillRect(3, -H * 0.99, 4.4, 1.4);
    ctx.strokeStyle = "#c22c50";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -H * 1.03);
    ctx.quadraticCurveTo(-6, -H * 1.12 + Math.sin(t * 4) * 2, -11, -H * 1.05 + Math.sin(t * 4.5) * 3);
    ctx.stroke();

    // front arm + sword
    const bladeGlow = this.attackType === "heavy" && this.state === "attack";
    ctx.save();
    ctx.translate(6, -H * 0.66);
    ctx.rotate(swordA);
    ctx.strokeStyle = armor;
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(9, 0);
    ctx.stroke();
    ctx.strokeStyle = "#3a2a1c";
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(16, 0);
    ctx.stroke();
    ctx.fillStyle = this.swordColors.trim;
    rr(ctx, 10, -3.4, 6, 7, 2);
    ctx.fill();
    const blade = ctx.createLinearGradient(16, 0, 46, 0);
    if (bladeGlow) {
      blade.addColorStop(0, "#c8f7dd");
      blade.addColorStop(1, "#7ef0b0");
    } else {
      blade.addColorStop(0, this.swordColors.c1);
      blade.addColorStop(1, this.swordColors.c2);
    }
    ctx.fillStyle = blade;
    ctx.beginPath();
    ctx.moveTo(16, -2.6);
    ctx.lineTo(43, -1);
    ctx.lineTo(46, 0);
    ctx.lineTo(43, 1);
    ctx.lineTo(16, 2.6);
    ctx.closePath();
    ctx.fill();
    if (bladeGlow) {
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = "rgba(126,240,176,0.85)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(17, -2.4);
      ctx.lineTo(44, -0.8);
      ctx.stroke();
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.restore();

    ctx.restore();
  }

  private leg(
    ctx: CanvasRenderingContext2D,
    hx: number,
    hy: number,
    ang: number,
    color: string,
    dark: string
  ): void {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(ang);
    ctx.fillStyle = color;
    rr(ctx, -2.6, -1, 5.2, 14, 2.6);
    ctx.fill();
    ctx.fillStyle = dark;
    rr(ctx, -3.2, 12, 6.4, 4.4, 2);
    ctx.fill();
    ctx.restore();
  }
}
