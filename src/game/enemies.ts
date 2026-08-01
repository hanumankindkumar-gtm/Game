import { TAU, clamp, rand } from "./utils";
import { GROUND_Y, WORLD_W } from "./level";
import { sfx } from "./audio";
import type { Game } from "./game";

export type EnemyType = "slime" | "bat" | "skeleton" | "knight" | "boss";

interface Cfg {
  w: number;
  h: number;
  hp: number;
  dmg: number;
  speed: number;
  score: number;
}

const CFG: Record<EnemyType, Cfg> = {
  slime: { w: 30, h: 24, hp: 6, dmg: 8, speed: 100, score: 100 },
  bat: { w: 26, h: 18, hp: 5, dmg: 7, speed: 108, score: 150 },
  skeleton: { w: 26, h: 40, hp: 12, dmg: 12, speed: 56, score: 250 },
  knight: { w: 30, h: 46, hp: 22, dmg: 15, speed: 64, score: 400 },
  boss: { w: 96, h: 80, hp: 115, dmg: 18, speed: 72, score: 2500 },
};

const GRAV = 2200;

export class Enemy {
  type: EnemyType;
  x: number;
  y: number;
  w: number;
  h: number;
  vx = 0;
  vy = 0;
  hp: number;
  maxHp: number;
  dmg: number;
  speed: number;
  score: number;
  facing = 1;
  spawnT: number;
  flash = 0;
  dead = false;
  deathT = 0;
  onGround = false;
  state = "idle";
  stateT = 0;
  attackCd = 0;
  hitDone = false;
  mini = false;
  seed = Math.random() * TAU;
  private throwCd = 0;
  private miniTimer = 6;
  private spitTimer = 3;
  enraged = false;

  constructor(type: EnemyType, x: number, y: number, g: Game, mini = false) {
    const c = CFG[type];
    const hard = g.difficulty === "hard";
    this.type = type;
    this.x = x;
    this.y = y;
    this.mini = mini;
    const scale = mini ? 0.55 : type === "boss" ? 1 : 1;
    this.w = c.w * scale;
    this.h = c.h * scale;
    this.hp = (c.hp * (mini ? 0.5 : 1) * (hard ? 1.55 : 1)) | 0;
    this.maxHp = this.hp;
    this.dmg = c.dmg * (mini ? 0.75 : 1) * (hard ? 1.4 : 1);
    this.speed = c.speed * (mini ? 1.1 : 1);
    this.score = mini ? 50 : c.score;
    this.spawnT = type === "boss" ? 1.0 : 0.6;
    if (type === "boss") sfx.boss();
  }

  get isBoss(): boolean {
    return this.type === "boss";
  }

  update(dt: number, g: Game): void {
    this.flash = Math.max(0, this.flash - dt);

    if (this.spawnT > 0) {
      this.spawnT -= dt;
      if (Math.random() < 0.35)
        g.particles.ember(this.x + rand(-14, 14), this.y - this.h * 0.5, "#b06aff", rand(20, 60));
      return;
    }

    if (this.dead) {
      this.deathT += dt;
      this.vy += GRAV * 0.4 * dt;
      this.y += this.vy * dt;
      if (this.y > GROUND_Y + 20) this.y = GROUND_Y + 20;
      return;
    }

    this.attackCd = Math.max(0, this.attackCd - dt);
    this.throwCd = Math.max(0, this.throwCd - dt);
    const p = g.player;
    const dx = p.x - this.x;
    this.facing = dx >= 0 ? 1 : -1;

    switch (this.type) {
      case "slime":
        this.updateSlime(dt, g);
        break;
      case "bat":
        this.updateBat(dt, g);
        break;
      case "skeleton":
        this.updateSkeleton(dt, g);
        break;
      case "knight":
        this.updateKnight(dt, g);
        break;
      case "boss":
        this.updateBoss(dt, g);
        break;
    }

    // gravity + ground for ground units
    if (this.type !== "bat") {
      this.vy += GRAV * dt;
      if (this.vy > 900) this.vy = 900;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (this.y >= GROUND_Y) {
        if (!this.onGround && this.vy > 380 && this.type === "slime")
          g.particles.dust(this.x, this.y, 4);
        this.y = GROUND_Y;
        this.vy = 0;
        this.onGround = true;
      } else {
        this.onGround = false;
      }
      this.x = clamp(this.x, this.w / 2 + 14, WORLD_W - this.w / 2 - 14);
    } else {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.y = clamp(this.y, 110, GROUND_Y - 14);
      this.x = clamp(this.x, 24, WORLD_W - 24);
    }

    // contact damage
    if (
      p.alive &&
      p.x + p.w / 2 > this.x - this.w / 2 &&
      p.x - p.w / 2 < this.x + this.w / 2 &&
      p.y > this.y - this.h &&
      p.y - p.h < this.y
    ) {
      // Stomp check
      if (p.vy > 0 && p.y - p.vy * dt <= this.y - this.h + 16 && !this.isBoss) {
        p.vy = -550;
        p.onGround = false;
        // Apply stomp damage (base heavy dmg * player multiplier)
        this.hurt(15 * p.baseDmgMult, 0, 0, g);
        sfx.hit();
        g.particles.ring(this.x, this.y - this.h, "#ffffff", 40, 0.3);
        g.shakeAdd(2);
      } else {
        g.damagePlayer(this.dmg, this.x);
      }
    }
  }

  private updateSlime(dt: number, g: Game): void {
    const p = g.player;
    const dist = Math.hypot(p.x - this.x, 0);
    this.stateT += dt;
    if (this.state === "idle") {
      this.vx *= 1 - Math.min(1, dt * 6);
      if (this.stateT > 0.22) {
        this.state = "squash";
        this.stateT = 0;
      }
    } else if (this.state === "squash") {
      this.vx *= 0.8;
      if (this.stateT > 0.24) {
        this.state = "hop";
        this.stateT = 0;
        const dir = this.facing;
        this.vx = dir * this.speed * rand(1, 1.35);
        this.vy = -rand(300, 390);
        if (this.mini) this.vy -= 40;
      }
    } else if (this.state === "hop") {
      if (this.onGround) {
        this.state = "idle";
        this.stateT = 0;
        this.vx *= 0.4;
      }
    }
    void dist;
    void g;
  }

  private updateBat(dt: number, g: Game): void {
    const p = g.player;
    const tx = p.x;
    const ty = p.y - p.h * 0.6 + Math.sin(g.time * 3 + this.seed) * 26;
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const sp = this.speed * 1.15;
    this.vx = (dx / d) * sp;
    this.vy = (dy / d) * sp + Math.sin(g.time * 6 + this.seed) * 30;
    void dt;
  }

  private updateSkeleton(dt: number, g: Game): void {
    const p = g.player;
    const dist = Math.hypot(p.x - this.x, p.y - this.y);
    const playerHigh = p.y < GROUND_Y - 70;
    this.stateT += dt;

    if (this.state === "windup") {
      this.vx *= 1 - Math.min(1, dt * 10);
      if (this.stateT > 0.38) {
        this.state = "swing";
        this.stateT = 0;
        this.hitDone = false;
        sfx.slash();
      }
    } else if (this.state === "swing") {
      this.vx *= 0.6;
      if (!this.hitDone) {
        const hx = this.x + this.facing * 20;
        if (Math.abs(p.x - hx) < 34 && p.y > this.y - 52 && p.y < this.y + 4) {
          g.damagePlayer(this.dmg, this.x);
          this.hitDone = true;
        }
        if (this.stateT > 0.12) this.hitDone = true;
      }
      if (this.stateT > 0.2) {
        this.state = "recover";
        this.stateT = 0;
      }
    } else if (this.state === "recover") {
      this.vx *= 1 - Math.min(1, dt * 8);
      if (this.stateT > 0.26) {
        this.state = "walk";
        this.attackCd = 1.25;
      }
    } else {
      // walk
      if (this.state !== "walk") {
        this.state = "walk";
        this.stateT = 0;
      }
      this.vx = this.facing * this.speed;
      if (this.attackCd <= 0) {
        if (dist < 92 && !playerHigh) {
          this.state = "windup";
          this.stateT = 0;
          this.vx = 0;
          sfx.swordCharge();
        } else if ((playerHigh || dist > 130) && this.throwCd <= 0) {
          this.throwCd = 2.4;
          g.addEnemyProjectile({
            x: this.x + this.facing * 14,
            y: this.y - this.h * 0.55,
            vx: this.facing * rand(70, 110),
            vy: -430,
            grav: 720,
            r: 5,
            dmg: this.dmg * 0.8,
            color: "#d8d0b8",
            from: "enemy",
          });
          sfx.bone();
        }
      }
    }
  }

  private updateKnight(dt: number, g: Game): void {
    const p = g.player;
    const dist = Math.hypot(p.x - this.x, p.y - this.y);
    this.stateT += dt;

    if (this.state === "telegraph") {
      this.vx *= 1 - Math.min(1, dt * 12);
      if (this.stateT > 0.34) {
        this.state = "charge";
        this.stateT = 0;
        this.vx = this.facing * 440;
        sfx.dash();
        g.particles.dust(this.x, this.y, 6, this.facing);
      }
    } else if (this.state === "charge") {
      this.vx = this.facing * 440;
      if (this.stateT > 0.48 || this.onGround === false) {
        this.state = "recover";
        this.stateT = 0;
        this.vx *= 0.3;
      }
    } else if (this.state === "recover") {
      this.vx *= 1 - Math.min(1, dt * 6);
      if (this.stateT > 0.35) {
        this.state = "walk";
        this.attackCd = 1.5;
      }
    } else {
      if (this.state !== "walk") {
        this.state = "walk";
        this.stateT = 0;
      }
      this.vx = this.facing * this.speed;
      if (this.attackCd <= 0 && dist < 150) {
        this.state = "telegraph";
        this.stateT = 0;
        this.vx = 0;
        sfx.swordCharge();
      }
    }
  }

  private updateBoss(dt: number, g: Game): void {
    const p = g.player;
    if (!this.enraged && this.hp < this.maxHp * 0.5) {
      this.enraged = true;
      g.particles.burst(this.x, this.y - this.h / 2, "#ff8b8b", 14, 300);
      g.shakeAdd(5);
    }
    this.stateT += dt;

    // minis
    this.miniTimer -= dt;
    const minis = g.enemies.filter((e) => e.mini && !e.dead).length;
    if (this.miniTimer <= 0 && minis < 4) {
      this.miniTimer = this.enraged ? 5 : 8;
      g.spawnEnemy("slime", this.x + rand(-40, 40), this.y - 10, true);
      g.particles.ring(this.x, this.y, "#b06aff", 40, 0.4);
    }

    // spit when enraged
    this.spitTimer -= dt;
    if (this.enraged && this.spitTimer <= 0) {
      this.spitTimer = 3;
      const dx = p.x - this.x;
      const dy = p.y - this.y;
      const d = Math.hypot(dx, dy) || 1;
      g.addEnemyProjectile({
        x: this.x,
        y: this.y - this.h * 0.6,
        vx: (dx / d) * 260,
        vy: (dy / d) * 260 - 120,
        grav: 260,
        r: 9,
        dmg: this.dmg * 0.7,
        color: "#7ef0b0",
        from: "enemy",
      });
      sfx.splash();
    }

    if (this.state === "squash") {
      this.vx *= 1 - Math.min(1, dt * 8);
      if (this.stateT > (this.enraged ? 0.4 : 0.6)) {
        this.state = "leap";
        this.stateT = 0;
        this.vy = -640;
        this.vx = this.facing * this.speed * rand(0.9, 1.3);
        sfx.jump();
        g.particles.dust(this.x, this.y, 8);
      }
    } else if (this.state === "leap") {
      // steer slightly toward player
      this.vx += Math.sign(p.x - this.x) * 160 * dt;
      if (this.onGround) {
        this.state = "recover";
        this.stateT = 0;
        // shockwave
        g.particles.ring(this.x, this.y - 6, "#7ef0b0", this.enraged ? 160 : 120, 0.5);
        g.particles.burst(this.x, this.y - 8, "#3fbf6e", 12, 220);
        g.shakeAdd(this.enraged ? 11 : 8);
        g.hitstopAdd(0.05);
        sfx.splash();
        if (
          Math.abs(p.x - this.x) < (this.enraged ? 170 : 130) &&
          p.y > this.y - 90
        ) {
          g.damagePlayer(this.dmg * 1.2, this.x);
        }
      }
    } else if (this.state === "recover") {
      this.vx *= 1 - Math.min(1, dt * 4);
      if (this.stateT > 0.45) {
        this.state = "idle";
        this.stateT = 0;
      }
    } else {
      // idle: edge toward player slowly
      if (this.state !== "idle") {
        this.state = "idle";
        this.stateT = 0;
      }
      this.vx = this.facing * this.speed * 0.45;
      if (this.stateT > (this.enraged ? 0.4 : 0.7)) {
        this.state = "squash";
        this.stateT = 0;
      }
    }
  }

  hurt(dmg: number, kx: number, ky: number, g: Game): void {
    if (this.dead) return;
    this.hp -= dmg;
    this.flash = 0.12;
    const kbScale = this.isBoss ? 0.18 : 1;
    this.vx += kx * 0.32 * kbScale;
    this.vy = ky * 0.5 * kbScale + this.vy * 0.4;
    g.particles.sparks(this.x, this.y - this.h / 2, "#ffe9b0", 5, 250);
    g.particles.text(
      this.x,
      this.y - this.h - 4,
      `${dmg}`,
      dmg >= 5 ? "#ffd54a" : "#fff6dd",
      dmg >= 5 ? 19 : 15,
      dmg >= 5
    );
    sfx.hit();
    if (this.hp <= 0) {
      this.hp = 0;
      g.killEnemy(this);
    }
  }

  // -------------------------------------------------------------------------
  draw(ctx: CanvasRenderingContext2D, time: number): void {
    if (this.spawnT > 0) {
      this.drawPortal(ctx, time);
      return;
    }
    ctx.save();
    ctx.translate(this.x, this.y);
    if (this.dead) {
      ctx.globalAlpha = Math.max(0, 1 - this.deathT * 1.4);
      ctx.rotate(this.deathT * 2);
    }
    switch (this.type) {
      case "slime":
        this.drawSlime(ctx, time);
        break;
      case "bat":
        this.drawBat(ctx, time);
        break;
      case "skeleton":
        this.drawSkeleton(ctx, time);
        break;
      case "knight":
        this.drawKnight(ctx, time);
        break;
      case "boss":
        this.drawBoss(ctx, time);
        break;
    }
    ctx.restore();
  }

  private drawPortal(ctx: CanvasRenderingContext2D, time: number): void {
    const p = 1 - this.spawnT / (this.isBoss ? 1.0 : 0.6);
    const ry = (this.h * 0.7 + 14) * (0.4 + p * 0.6);
    const rx = ry * 0.42;
    ctx.save();
    ctx.translate(this.x, this.y - this.h * 0.4);
    ctx.globalAlpha = 0.75;
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rx * 2.2);
    g.addColorStop(0, "rgba(176,106,255,0.85)");
    g.addColorStop(1, "rgba(176,106,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 2.2, ry * 1.4, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(216,180,255,0.9)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, time * 3, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 0.6, ry * 0.6, -time * 4, 0, TAU);
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private drawSlime(ctx: CanvasRenderingContext2D, time: number): void {
    const s = this.mini ? 0.55 : 1;
    let sx = 1;
    let sy = 1;
    if (this.state === "squash") {
      sx = 1.35;
      sy = 0.72;
    } else if (!this.onGround) {
      sx = 0.88;
      sy = 1.18;
    } else {
      sy = 1 + Math.sin(time * 4 + this.seed) * 0.05;
      sx = 1.05;
    }
    const w = this.w * sx;
    const h = this.h * sy;
    const flash = this.flash > 0;
    const body = flash ? "#ffffff" : this.isBoss ? (this.enraged ? "#b03a3a" : "#2f9e5f") : "#3fbf6e";
    const bodyD = flash ? "#eef3f8" : this.isBoss ? (this.enraged ? "#7a2424" : "#1e7a45") : "#1e7a45";

    ctx.scale(s, s);
    // shadow handled in game
    const g = ctx.createLinearGradient(0, -h, 0, 0);
    g.addColorStop(0, body);
    g.addColorStop(1, bodyD);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, -h / 2, w / 2, h / 2, 0, 0, TAU);
    ctx.fill();
    // outline
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();
    // gloss
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    ctx.beginPath();
    ctx.ellipse(-w * 0.18, -h * 0.68, w * 0.14, h * 0.12, -0.5, 0, TAU);
    ctx.fill();
    // eyes
    const look = this.facing * 2;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.ellipse(-w * 0.12 + look * 0.4, -h * 0.55, 4, 5, 0, 0, TAU);
    ctx.ellipse(w * 0.14 + look * 0.4, -h * 0.55, 4, 5, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#14181f";
    ctx.beginPath();
    ctx.arc(-w * 0.12 + look * 0.8, -h * 0.55, 2, 0, TAU);
    ctx.arc(w * 0.14 + look * 0.8, -h * 0.55, 2, 0, TAU);
    ctx.fill();
    // mouth
    ctx.strokeStyle = "rgba(0,0,0,0.5)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -h * 0.34, 5, 0.2, Math.PI - 0.2);
    ctx.stroke();

    if (this.isBoss) {
      // crown
      ctx.fillStyle = "#f2c14e";
      ctx.beginPath();
      ctx.moveTo(-12, -h);
      ctx.lineTo(-12, -h - 10);
      ctx.lineTo(-6, -h - 4);
      ctx.lineTo(0, -h - 12);
      ctx.lineTo(6, -h - 4);
      ctx.lineTo(12, -h - 10);
      ctx.lineTo(12, -h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ff5a5a";
      ctx.beginPath();
      ctx.arc(0, -h - 9, 1.8, 0, TAU);
      ctx.arc(-6, -h - 7, 1.4, 0, TAU);
      ctx.arc(6, -h - 7, 1.4, 0, TAU);
      ctx.fill();
      // angry brows
      ctx.strokeStyle = "#14181f";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-10, -h * 0.72);
      ctx.lineTo(-2, -h * 0.62);
      ctx.moveTo(10, -h * 0.72);
      ctx.lineTo(2, -h * 0.62);
      ctx.stroke();
      // cracks when hurt
      if (this.hp < this.maxHp * 0.6) {
        ctx.strokeStyle = "rgba(0,0,0,0.4)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-8, -h * 0.4);
        ctx.lineTo(-2, -h * 0.28);
        ctx.lineTo(-6, -h * 0.16);
        ctx.moveTo(8, -h * 0.5);
        ctx.lineTo(2, -h * 0.34);
        ctx.stroke();
      }
      // goo drip
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(10, -2 + Math.sin(time * 5) * 2, 2.4, 0, TAU);
      ctx.fill();
    }
  }

  private drawBat(ctx: CanvasRenderingContext2D, time: number): void {
    const flap = Math.sin(time * 18 + this.seed) * 0.85;
    const flash = this.flash > 0;
    ctx.fillStyle = flash ? "#ffffff" : "#5b3a7a";
    // wings
    ctx.save();
    ctx.scale(this.facing, 1);
    ctx.beginPath();
    ctx.moveTo(-2, -6);
    ctx.quadraticCurveTo(-10 - flap * 6, -16, -20 - flap * 8, -8);
    ctx.quadraticCurveTo(-14 - flap * 5, -4, -12, 2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(2, -6);
    ctx.quadraticCurveTo(10 + flap * 6, -16, 20 + flap * 8, -8);
    ctx.quadraticCurveTo(14 + flap * 5, -4, 12, 2);
    ctx.closePath();
    ctx.fill();
    // body
    ctx.fillStyle = flash ? "#fff" : "#4a2f66";
    ctx.beginPath();
    ctx.ellipse(0, -3, 7, 9, 0, 0, TAU);
    ctx.fill();
    // ears
    ctx.beginPath();
    ctx.moveTo(-4, -12);
    ctx.lineTo(-5, -17);
    ctx.lineTo(-1, -13);
    ctx.closePath();
    ctx.moveTo(4, -12);
    ctx.lineTo(5, -17);
    ctx.lineTo(1, -13);
    ctx.closePath();
    ctx.fill();
    // eyes
    ctx.fillStyle = "#ff5a5a";
    ctx.beginPath();
    ctx.arc(-2.6, -4, 1.7, 0, TAU);
    ctx.arc(2.6, -4, 1.7, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  private drawSkeleton(ctx: CanvasRenderingContext2D, time: number): void {
    const flash = this.flash > 0;
    const bone = flash ? "#fff" : "#e8e4d8";
    const boneD = flash ? "#fff" : "#b9b3a2";
    const telegraph = this.state === "windup";
    const swing = this.state === "swing";
    const walk = Math.sin(time * 9 + this.seed) * 0.5;

    ctx.scale(this.facing, 1);
    // shadow handled in game
    ctx.strokeStyle = bone;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    // legs
    ctx.beginPath();
    ctx.moveTo(-3, -12);
    ctx.lineTo(-4 - walk * 3, -3);
    ctx.moveTo(3, -12);
    ctx.lineTo(4 + walk * 3, -3);
    ctx.stroke();
    // pelvis
    ctx.fillStyle = bone;
    ctx.beginPath();
    ctx.ellipse(0, -13, 6, 3.4, 0, 0, TAU);
    ctx.fill();
    // spine + ribs
    ctx.strokeStyle = bone;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(0, -26);
    ctx.stroke();
    ctx.strokeStyle = boneD;
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const ry = -17 - i * 3;
      ctx.beginPath();
      ctx.moveTo(-5, ry);
      ctx.quadraticCurveTo(0, ry + 2, 5, ry);
      ctx.stroke();
    }
    // skull
    ctx.fillStyle = bone;
    ctx.beginPath();
    ctx.arc(0, -30, 7, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#14181f";
    ctx.beginPath();
    ctx.arc(-2.4, -30.5, 1.8, 0, TAU);
    ctx.arc(2.4, -30.5, 1.8, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#ff5a5a";
    ctx.beginPath();
    ctx.arc(-2.4, -30.5, 0.9, 0, TAU);
    ctx.arc(2.4, -30.5, 0.9, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#1a1a1a";
    ctx.fillRect(-2.4, -27.4, 4.8, 2);
    // arms + bone club
    const armA = telegraph ? -2.2 : swing ? -1.1 : 0.9 + walk;
    ctx.save();
    ctx.translate(2, -24);
    ctx.rotate(armA);
    ctx.strokeStyle = bone;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();
    // bone club
    ctx.fillStyle = bone;
    ctx.beginPath();
    ctx.arc(13, 0, 3.4, 0, TAU);
    ctx.arc(17, 0, 3, 0, TAU);
    ctx.fill();
    ctx.restore();
    // telegraph glow
    if (telegraph) {
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `rgba(255,90,90,${0.25 + Math.sin(time * 14) * 0.15})`;
      ctx.beginPath();
      ctx.arc(0, -26, 16, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
    }
  }

  private drawKnight(ctx: CanvasRenderingContext2D, time: number): void {
    const flash = this.flash > 0;
    const armor = flash ? "#fff" : "#3a4150";
    const armorD = flash ? "#fff" : "#232831";
    const trim = flash ? "#fff" : "#8b5cf6";
    const telegraph = this.state === "telegraph";
    const charge = this.state === "charge";
    const walk = Math.sin(time * 8 + this.seed) * 0.5;

    ctx.scale(this.facing, 1);
    // legs
    ctx.strokeStyle = armorD;
    ctx.lineWidth = 5.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-4, -20);
    ctx.lineTo(-5 - walk * 3, -6);
    ctx.moveTo(4, -20);
    ctx.lineTo(5 + walk * 3, -6);
    ctx.stroke();
    // torso
    ctx.fillStyle = armor;
    rr(ctx, -11, -40, 22, 24, 5);
    ctx.fill();
    ctx.strokeStyle = trim;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-6, -32);
    ctx.lineTo(6, -32);
    ctx.stroke();
    ctx.fillStyle = "#4a3826";
    ctx.fillRect(-11, -21, 22, 4.4);
    // head
    ctx.fillStyle = armor;
    ctx.beginPath();
    ctx.arc(0, -44, 8, 0, TAU);
    ctx.fill();
    ctx.fillStyle = armorD;
    ctx.beginPath();
    ctx.arc(0, -46, 8.4, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    // red plume
    ctx.strokeStyle = "#c22c50";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -52);
    ctx.quadraticCurveTo(-7, -60 + Math.sin(time * 5) * 2, -12, -56);
    ctx.stroke();
    // visor glow
    ctx.fillStyle = "#ff5a5a";
    ctx.fillRect(2, -47, 6, 2.4);
    // sword
    const swordA = charge ? -2.6 : telegraph ? -2.3 : 0.7 + walk * 0.2;
    ctx.save();
    ctx.translate(6, -30);
    ctx.rotate(swordA);
    ctx.strokeStyle = armor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(9, 0);
    ctx.stroke();
    ctx.fillStyle = "#f2c14e";
    rr(ctx, 9, -3, 5, 6, 2);
    ctx.fill();
    const blade = ctx.createLinearGradient(14, 0, 40, 0);
    blade.addColorStop(0, "#cfd8e4");
    blade.addColorStop(1, "#93a3b8");
    ctx.fillStyle = blade;
    ctx.beginPath();
    ctx.moveTo(14, -2.2);
    ctx.lineTo(38, -0.8);
    ctx.lineTo(41, 0);
    ctx.lineTo(38, 0.8);
    ctx.lineTo(14, 2.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    if (telegraph) {
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `rgba(139,92,246,${0.2 + Math.sin(time * 15) * 0.12})`;
      ctx.beginPath();
      ctx.arc(0, -26, 24, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
    }
  }

  private drawBoss(ctx: CanvasRenderingContext2D, time: number): void {
    this.drawSlime(ctx, time);
  }
}

function rr(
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
