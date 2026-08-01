import { TAU, clamp, lerp, rand, choice, fmt } from "./utils";
import {
  WORLD_W,
  GROUND_Y,
  VIEW_H,
  buildLevel,
  drawBackdrop,
  drawPlatforms,
  drawDecor,
} from "./level";
import { Player } from "./player";
import { Enemy, type EnemyType } from "./enemies";
import { Particles } from "./particles";
import { Input } from "./input";
import { sfx } from "./audio";
import {
  loadSettings,
  bestScore,
  saveScore,
  qualifies as scoreQualifies,
  type SaveData,
} from "./highscores";

export type GameState = "menu" | "playing" | "paused" | "gameover";

export interface RunStats {
  score: number;
  wave: number;
  kills: number;
  maxCombo: number;
  time: number;
  best: number;
  qualifies: boolean;
  coins: number;
}

export interface GameCallbacks {
  onState: (s: GameState, stats?: RunStats) => void;
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  grav: number;
  r: number;
  dmg: number;
  color: string;
  from: "player" | "enemy";
  life: number;
}

interface Pickup {
  kind: "gem" | "heart" | "coin";
  x: number;
  y: number;
  taken: boolean;
  phase: number;
  val: number;
}

const STEP = 1 / 60;

const ENEMY_COLOR: Record<EnemyType, string> = {
  slime: "#3fbf6e",
  bat: "#b06aff",
  skeleton: "#e8e4d8",
  knight: "#8b5cf6",
  boss: "#f2c14e",
};

export class Game {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  cb: GameCallbacks;
  state: GameState = "menu";

  input = new Input();
  particles = new Particles();
  player!: Player;
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  pickups: Pickup[] = [];
  platforms: ReturnType<typeof buildLevel>["platforms"] = [];
  decors: ReturnType<typeof buildLevel>["decors"] = [];

  difficulty: "normal" | "hard" = "normal";
  saveData!: SaveData;
  time = 0;

  camX = 0;
  vw = 960;
  vh = VIEW_H;
  shake = 0;
  hitstop = 0;
  timescale = 1;
  private slowmoT = 0;

  // run stats
  score = 0;
  combo = 0;
  comboTimer = 0;
  maxCombo = 0;
  private comboPop = 0;
  kills = 0;
  runCoins = 0;
  wave = 0;
  waveState: "idle" | "intermission" | "active" = "idle";
  private waveTimer = 0;
  private spawnBudget = 0;
  private spawnTimer = 0;
  maxAlive = 8;
  runTime = 0;
  waveHurt = false;
  bossWave = false;
  private best = 0;
  banner: { main: string; sub: string; t: number; dur: number } | null = null;

  private dpr = 1;
  private scale = 1;
  private skyGrad: CanvasGradient | null = null;
  private vignette: CanvasGradient | null = null;
  private lowHpGrad: CanvasGradient | null = null;

  private raf = 0;
  private last = 0;
  private acc = 0;
  private destroyed = false;
  private ro: ResizeObserver;

  private onCtx = (e: Event): void => e.preventDefault();
  private onVis = (): void => {
    if (document.hidden && this.state === "playing") this.pause();
  };
  private onVV = (): void => this.resize();

  private resize = (): void => {
    // Intelligent canvas scaling: true full-screen, preserve internal resolution, avoid black bars, sharp pixels
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const vv = (window as any).visualViewport as VisualViewport | undefined;
    const cssW = vv ? vv.width : parent.clientWidth || window.innerWidth || 1;
    const cssH = vv ? vv.height : parent.clientHeight || window.innerHeight || 1;
    const w = Math.max(1, cssW);
    const h = Math.max(1, cssH);

    const rawDpr = window.devicePixelRatio || 1;
    this.dpr = Math.min(rawDpr, 2.2);

    const needW = Math.max(1, Math.floor(w * this.dpr));
    const needH = Math.max(1, Math.floor(h * this.dpr));
    if (this.canvas.width !== needW || this.canvas.height !== needH) {
      this.canvas.width = needW;
      this.canvas.height = needH;
    }

    // Base scale on height to preserve VIEW_H gameplay resolution
    this.scale = h / VIEW_H;
    this.vw = w / this.scale;
    if (this.vw < 400) {
      this.scale = w / 400;
      this.vw = 400;
      this.vh = h / this.scale;
    } else {
      this.vh = VIEW_H;
    }

    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;

    this.buildGradients(w, h);

    const ctx: any = this.ctx;
    ctx.imageSmoothingEnabled = false;
    if (ctx.webkitImageSmoothingEnabled) ctx.webkitImageSmoothingEnabled = false;
    if (ctx.mozImageSmoothingEnabled) ctx.mozImageSmoothingEnabled = false;
  };

  constructor(canvas: HTMLCanvasElement, cb: GameCallbacks) {
    this.canvas = canvas;
    this.cb = cb;
    const ctx =
      (canvas.getContext("2d", { alpha: false, desynchronized: true } as any) as CanvasRenderingContext2D) ||
      (canvas.getContext("2d") as CanvasRenderingContext2D);
    if (!ctx) throw new Error("no 2d context");
    this.ctx = ctx;
    (ctx as any).imageSmoothingEnabled = false;
    this.ro = new ResizeObserver(this.resize);
  }

  init(): void {
    const s = loadSettings();
    this.difficulty = s.difficulty;
    sfx.setMuted(!s.sound);
    this.input.attach();
    this.canvas.addEventListener("contextmenu", this.onCtx);
    window.addEventListener("visibilitychange", this.onVis);
    window.addEventListener("resize", this.resize);
    window.addEventListener("orientationchange", this.resize);
    if ((window as any).visualViewport) {
      (window as any).visualViewport.addEventListener("resize", this.onVV);
      (window as any).visualViewport.addEventListener("scroll", this.onVV);
    }
    this.ro.observe(this.canvas.parentElement ?? this.canvas);
    this.resize();
    this.rebuildLevel();
    this.player = new Player(400, GROUND_Y - 30);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
    if (document.fonts) {
      void document.fonts.load('900 40px "Cinzel"').catch(() => undefined);
      void document.fonts.load('800 30px "Rajdhani"').catch(() => undefined);
    }
  }

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.input.detach();
    window.removeEventListener("visibilitychange", this.onVis);
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("orientationchange", this.resize);
    if ((window as any).visualViewport) {
      (window as any).visualViewport.removeEventListener("resize", this.onVV);
      (window as any).visualViewport.removeEventListener("scroll", this.onVV);
    }
    this.canvas.removeEventListener("contextmenu", this.onCtx);
    this.ro.disconnect();
    sfx.stopWind();
  }

  private rebuildLevel(): void {
    const { platforms, decors, gems } = buildLevel();
    this.platforms = platforms;
    this.decors = decors;
    this.pickups = gems.map((g) => ({ kind: "gem", x: g.x, y: g.y, taken: false, phase: rand(0, TAU), val: 25 }));
  }

  private buildGradients(w: number, h: number): void {
    const g = this.ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#030806");
    g.addColorStop(0.42, "#0a2419");
    g.addColorStop(0.74, "#123127");
    g.addColorStop(1, "#0c291f");
    this.skyGrad = g;
    const v = this.ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.75);
    v.addColorStop(0, "rgba(0,0,0,0)");
    v.addColorStop(1, "rgba(0,0,0,0.42)");
    this.vignette = v;
    const l = this.ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.72);
    l.addColorStop(0, "rgba(255,40,40,0)");
    l.addColorStop(1, "rgba(255,30,30,0.4)");
    this.lowHpGrad = l;
  }

  // ------------------------------------------------------------------ public
  start(save: SaveData): void {
    this.saveData = save;
    sfx.ensure();
    sfx.startWind();
    this.resetRun();
    this.state = "playing";
    this.waveState = "intermission";
    this.waveTimer = 0.5;
    this.banner = { main: "WAVE 1", sub: "", t: 0, dur: 1.4 };
    this.cb.onState("playing");
    this.input.clear();
  }

  pause(): void {
    if (this.state !== "playing") return;
    this.state = "paused";
    sfx.stopWind();
    this.input.clear();
    this.cb.onState("paused");
  }

  resume(): void {
    if (this.state !== "paused") return;
    this.state = "playing";
    sfx.startWind();
    this.input.clear();
    this.cb.onState("playing");
  }

  toMenu(): void {
    this.state = "menu";
    sfx.stopWind();
    this.input.clear();
    this.cb.onState("menu");
  }

  gameOver(): void {
    this.state = "gameover";
    sfx.stopWind();
    const best = this.best;
    const stats: RunStats = {
      score: this.score,
      wave: this.wave,
      kills: this.kills,
      maxCombo: this.maxCombo,
      time: this.runTime,
      best,
      qualifies: scoreQualifies(this.score),
      coins: this.runCoins,
    };
    this.input.clear();
    this.cb.onState("gameover", stats);
  }

  saveScore(name: string): void {
    saveScore({
      name: name.trim() || "HERO",
      score: this.score,
      wave: this.wave,
      kills: this.kills,
      date: Date.now(),
    });
  }

  setDifficulty(d: "normal" | "hard"): void {
    this.difficulty = d;
  }

  // ------------------------------------------------------------ game helpers
  addScore(n: number): void {
    this.score += n;
  }

  shakeAdd(n: number): void {
    this.shake = Math.min(17, this.shake + n);
  }

  hitstopAdd(s: number): void {
    this.hitstop = Math.max(this.hitstop, s);
  }

  slowmoTo(scale: number, dur: number): void {
    this.timescale = scale;
    this.slowmoT = dur;
  }

  damagePlayer(dmg: number, fromX: number): void {
    this.waveHurt = true;
    this.player.hurt(dmg, fromX, this);
  }

  castFireball(p: Player): void {
    this.projectiles.push({
      x: p.x + p.facing * 20,
      y: p.y - p.h * 0.55,
      vx: p.facing * 560,
      vy: 0,
      grav: 0,
      r: 8,
      dmg: 5,
      color: "#ffb347",
      from: "player",
      life: 1.3,
    });
    sfx.fireball();
    this.shakeAdd(1);
  }

  addEnemyProjectile(pr: Omit<Projectile, "life">): void {
    this.projectiles.push({ ...pr, life: 4 });
  }

  spawnEnemy(type: EnemyType, x: number, y: number, mini: boolean): void {
    const e = new Enemy(type, x, y, this, mini);
    this.enemies.push(e);
    sfx.portal();
    if (type === "boss") {
      this.shakeAdd(5);
      this.particles.ring(x, y - 40, "#b06aff", 180, 0.7);
    }
  }

  killEnemy(e: Enemy): void {
    if (e.dead) return;
    e.dead = true;
    e.vx = 0;
    e.vy = -220;
    this.kills++;
    this.combo++;
    this.comboPop = 1;
    this.comboTimer = 3;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    const mult = Math.min(this.combo, 20);
    const pts = e.score * mult;
    this.addScore(pts);
    this.player.manaAdd(6);
    const r = Math.random();
    if (r < 0.25) this.pickups.push({ kind: "heart", x: e.x, y: e.y - e.h / 2, taken: false, phase: rand(0, TAU), val: 18 });
    else if (r < 0.6) this.pickups.push({ kind: "coin", x: e.x, y: e.y - e.h / 2, taken: false, phase: rand(0, TAU), val: rand(15, 30) | 0 });
    else if (r < 0.8) this.pickups.push({ kind: "gem", x: e.x, y: e.y - e.h / 2, taken: false, phase: rand(0, TAU), val: 25 });
    const color = ENEMY_COLOR[e.type];
    this.particles.burst(e.x, e.y - e.h / 2, e.isBoss ? "#f2c14e" : color, e.isBoss ? 30 : 12, e.isBoss ? 430 : 300);
    this.particles.ring(e.x, e.y - e.h / 2, color, e.isBoss ? 170 : 62, 0.45);
    this.particles.text(e.x, e.y - e.h - 12, `+${fmt(pts)}`, "#ffe9b0", 16, true);
    this.shakeAdd(e.isBoss ? 14 : 3.5);
    this.hitstopAdd(e.isBoss ? 0.09 : 0.035);
    sfx.kill();
    if (this.combo > 1 && this.combo % 5 === 0) sfx.combo(this.combo);
    if (e.isBoss) this.slowmoTo(0.3, 1.2);
  }

  // -------------------------------------------------------------------- loop
  private loop = (t: number): void => {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.loop);
    const rawDt = Math.min((t - this.last) / 1000, 0.05);
    this.last = t;
    if (this.hitstop > 0) {
      this.hitstop -= rawDt;
    } else {
      this.acc += rawDt * this.timescale;
      let guard = 0;
      while (this.acc >= STEP && guard < 4) {
        this.update(STEP);
        this.acc -= STEP;
        guard++;
      }
    }
    this.render();
  };

  private update(dt: number): void {
    this.time += dt;
    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t > this.banner.dur) this.banner = null;
    }
    if (this.slowmoT > 0) {
      this.slowmoT -= dt;
      this.timescale = lerp(this.timescale, 1, dt * 2.2);
    } else {
      this.timescale = lerp(this.timescale, 1, dt * 2);
    }
    this.shake = Math.max(0, this.shake - dt * 26);

    switch (this.state) {
      case "menu":
        this.updateMenu(dt);
        break;
      case "playing":
        this.updatePlay(dt);
        break;
      case "gameover":
        this.updateGameOver(dt);
        break;
      case "paused":
        break;
    }
    this.particles.update(dt);

    // global key handling
    if (this.state === "menu" && this.input.consume("confirm")) this.start(this.saveData);
    if (this.state === "gameover") {
      if (this.input.consume("restart") || this.input.consume("confirm")) this.start(this.saveData);
    }
    if (this.state === "playing" && this.input.consume("pause")) this.pause();
    else if (this.state === "paused" && this.input.consume("pause")) this.resume();
  }

  private updateMenu(dt: number): void {
    this.camX = clamp(900 + Math.sin(this.time * 0.06) * 700, 0, WORLD_W - this.vw);
    if (Math.random() < dt * 2)
      this.particles.ember(rand(this.camX, this.camX + this.vw), rand(200, 420), "#9ff2c0", -rand(20, 60));
  }

  private updateGameOver(dt: number): void {
    // keep particles & camera settling
    this.camX = lerp(this.camX, this.player.x - this.vw * 0.4, Math.min(1, dt * 2));
    void dt;
  }

  private updatePlay(dt: number): void {
    this.runTime += dt;
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    this.comboPop = Math.max(0, this.comboPop - dt * 3);

    this.player.update(dt, this);

    if (this.player.alive) {
      for (const e of this.enemies) e.update(dt, this);
      this.updateProjectiles(dt);
    } else {
      for (const e of this.enemies) if (e.spawnT > 0) e.update(dt, this);
    }
    this.enemies = this.enemies.filter((e) => !(e.dead && e.deathT > 0.55));

    this.updatePickups(dt);
    this.player.manaAdd(4.5 * dt);
    this.updateWave(dt);

    const target = this.player.x + this.player.facing * 46 + this.player.vx * 0.05;
    this.camX = lerp(
      this.camX,
      clamp(target, 0, Math.max(0, WORLD_W - this.vw)),
      Math.min(1, dt * 7)
    );

    if (!this.player.alive && this.player.stateT > 1.6) this.gameOver();
  }

  // ------------------------------------------------------------------- waves
  private updateWave(dt: number): void {
    if (this.waveState === "intermission") {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) this.startWave();
    } else if (this.waveState === "active") {
      if (this.spawnBudget > 0) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          this.spawnEnemy(this.pickType(), this.pickSpawnX(), GROUND_Y, false);
          this.spawnBudget--;
          this.spawnTimer = rand(0.4, 0.9) * (this.difficulty === "hard" ? 0.75 : 1);
        }
      }
      if (
        this.spawnBudget <= 0 &&
        (this.enemies.length === 0 || this.enemies.every((e) => e.dead))
      ) {
        this.clearWave();
      }
    }
  }

  private startWave(): void {
    this.wave++;
    this.waveHurt = false;
    for (const g of this.pickups) g.taken = false;
    const isBoss = this.wave % 5 === 0;
    if (isBoss) {
      this.bossWave = true;
      this.waveState = "active";
      this.spawnBudget = 0;
      const bx = clamp(this.player.x + (Math.random() < 0.5 ? -280 : 280), 220, WORLD_W - 220);
      this.spawnEnemy("boss", bx, GROUND_Y - 10, false);
      this.banner = { main: "BOSS", sub: "THE SLIME KING AWAKENS", t: 0, dur: 2.4 };
      sfx.boss();
    } else {
      this.spawnBudget = 3 + Math.floor(this.wave * 1.4) + (this.difficulty === "hard" ? 1 : 0);
      this.maxAlive = Math.min(6 + this.wave, 15);
      this.waveState = "active";
      this.spawnTimer = 0.7;
      this.banner = { main: `WAVE ${this.wave}`, sub: "", t: 0, dur: 1.5 };
      sfx.wave();
    }
    if (this.wave === 1) {
      this.spawnEnemy("slime", clamp(this.player.x - 150, 80, WORLD_W - 80), GROUND_Y, false);
      this.spawnEnemy("slime", clamp(this.player.x + 170, 80, WORLD_W - 80), GROUND_Y, false);
      this.spawnBudget = Math.max(0, this.spawnBudget - 2);
    }
  }

  private clearWave(): void {
    const bonus = 150 + this.wave * 50;
    const perfect = !this.waveHurt;
    this.addScore(bonus);
    let sub = `+${fmt(bonus)}`;
    if (perfect) {
      this.addScore(250);
      sub += `   PERFECT +250`;
      sfx.perfect();
    }
    this.banner = {
      main: this.bossWave ? "BOSS SLAIN!" : "WAVE CLEARED",
      sub,
      t: 0,
      dur: 2.0,
    };
    this.player.heal(12);
    this.bossWave = false;
    this.waveState = "intermission";
    this.waveTimer = 2.1;
  }

  private pickType(): EnemyType {
    const n = this.wave;
    const pool: EnemyType[] = ["slime"];
    if (n >= 2) pool.push("slime", "bat");
    if (n >= 3) pool.push("bat", "skeleton");
    if (n >= 4) pool.push("skeleton");
    if (n >= 6) pool.push("knight");
    if (n >= 8) pool.push("skeleton", "knight");
    if (n >= 10) pool.push("knight", "bat");
    return choice(pool);
  }

  private pickSpawnX(): number {
    const side = Math.random() < 0.5 ? -1 : 1;
    let x = this.camX + (side < 0 ? -46 : this.vw + 46) + rand(-30, 30);
    if (Math.abs(x - this.player.x) < 190) x = this.player.x + side * 270;
    return clamp(x, 70, WORLD_W - 70);
  }

  // ------------------------------------------------------------ projectiles
  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.vy += pr.grav * dt;
      let dead = pr.life <= 0 || pr.x < -60 || pr.x > WORLD_W + 60;
      if (pr.grav > 0 && pr.y > GROUND_Y - pr.r) {
        this.particles.burst(pr.x, GROUND_Y - 4, pr.color, 6, 160);
        this.particles.ring(pr.x, GROUND_Y - 4, pr.color, 26, 0.3);
        sfx.splash();
        dead = true;
      }
      if (!dead && pr.from === "player") {
        if (Math.random() < 0.7) this.particles.ember(pr.x, pr.y, "#ffcf7a", 0);
        for (const e of this.enemies) {
          if (e.dead) continue;
          if (
            Math.abs(pr.x - e.x) < e.w / 2 + pr.r &&
            pr.y > e.y - e.h - pr.r &&
            pr.y < e.y + pr.r
          ) {
            e.hurt(pr.dmg, Math.sign(pr.vx) * 230, -90, this);
            this.particles.burst(pr.x, pr.y, "#ffb347", 9, 260);
            this.shakeAdd(2.5);
            sfx.boom();
            dead = true;
            break;
          }
        }
      } else if (!dead && pr.from === "enemy") {
        const p = this.player;
        if (
          p.alive &&
          Math.abs(pr.x - p.x) < p.w / 2 + pr.r &&
          pr.y > p.y - p.h - pr.r &&
          pr.y < p.y + pr.r
        ) {
          this.damagePlayer(pr.dmg, pr.x);
          dead = true;
        }
      }
      if (dead) this.projectiles.splice(i, 1);
    }
  }

  // ----------------------------------------------------------------- pickups
  private updatePickups(dt: number): void {
    const p = this.player;
    for (const g of this.pickups) {
      if (g.taken) continue;
      g.phase += dt * 2;
      const dx = p.x - g.x;
      const dy = p.y - p.h * 0.5 - g.y;
      const d = Math.hypot(dx, dy);
      if (d < 95 && d > 1) {
        g.x += (dx / d) * 430 * dt;
        g.y += (dy / d) * 430 * dt;
      }
      if (d < 26) {
        g.taken = true;
        if (g.kind === "heart") {
          p.heal(g.val);
          this.particles.text(g.x, g.y, `+${g.val}`, "#ff8b8b", 15, true);
          this.particles.burst(g.x, g.y, "#ff6b6b", 8, 180);
        } else if (g.kind === "coin") {
          this.runCoins += g.val;
          sfx.gem();
          this.particles.text(g.x, g.y, `+${g.val} AKD`, "#ffd54a", 16, true);
          this.particles.burst(g.x, g.y, "#f2c14e", 8, 180);
        } else {
          this.addScore(g.val);
          p.manaAdd(4);
          sfx.gem();
          this.particles.text(g.x, g.y, `+${g.val}`, "#9ff2c0", 13);
          this.particles.burst(g.x, g.y, "#7ef0b0", 6, 160);
        }
      }
    }
  }

  // ------------------------------------------------------------------- reset
  private resetRun(): void {
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.kills = 0;
    this.wave = 0;
    this.runTime = 0;
    this.waveHurt = false;
    this.bossWave = false;
    this.banner = null;
    this.enemies = [];
    this.projectiles = [];
    this.particles.clear();
    this.best = bestScore();
    this.rebuildLevel();
    this.player.reset(400, GROUND_Y - 30, this.saveData);
    this.camX = clamp(400 - this.vw / 2, 0, Math.max(0, WORLD_W - this.vw));
    this.shake = 0;
    this.hitstop = 0;
    this.timescale = 1;
    this.slowmoT = 0;
    this.waveState = "idle";
  }

  // ------------------------------------------------------------------ render
  private render(): void {
    const { ctx } = this;
    const dpr = this.dpr;
    (ctx as any).imageSmoothingEnabled = false;
    ctx.setTransform(dpr * this.scale, 0, 0, dpr * this.scale, 0, 0);
    const shX = this.shake > 0 ? rand(-1, 1) * this.shake : 0;
    const shY = this.shake > 0 ? rand(-1, 1) * this.shake * 0.6 : 0;

    drawBackdrop(ctx, this.camX, this.vw, this.vh, this.time, this.skyGrad);

    ctx.save();
    ctx.translate(-this.camX + shX, shY);

    drawPlatforms(ctx, this.platforms, this.time);
    drawDecor(ctx, this.decors, this.time, false);

    // shadows for ground enemies
    for (const e of this.enemies) {
      if (e.type === "bat" || e.dead || e.spawnT > 0) continue;
      const distY = GROUND_Y - e.y;
      const alpha = clamp(0.3 - distY * 0.004, 0.06, 0.3);
      ctx.fillStyle = `rgba(0,0,0,${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(e.x, GROUND_Y + 3, e.w * 0.5, 4.5, 0, 0, TAU);
      ctx.fill();
    }
    for (const e of this.enemies) e.draw(ctx, this.time);

    this.drawPickups(ctx);
    for (const pr of this.projectiles) this.drawProjectile(ctx, pr);

    if (this.state !== "menu") this.player.draw(ctx);

    this.particles.draw(ctx);
    drawDecor(ctx, this.decors, this.time, true);
    ctx.restore();

    // screen space
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = this.canvas.width / dpr;
    const h = this.canvas.height / dpr;
    if (this.vignette) {
      ctx.fillStyle = this.vignette;
      ctx.fillRect(0, 0, w, h);
    }
    if (
      this.state === "playing" &&
      this.player.alive &&
      this.player.hp < this.player.maxHp * 0.3 &&
      this.lowHpGrad
    ) {
      const pulse = 0.75 + Math.sin(this.time * 6) * 0.25;
      ctx.globalAlpha = pulse;
      ctx.fillStyle = this.lowHpGrad;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
    if (this.state === "playing") this.drawHUD(ctx, w, h);
    if (this.banner && this.state !== "menu") this.drawBanner(ctx, w, h);
  }

  private drawPickups(ctx: CanvasRenderingContext2D): void {
    for (const g of this.pickups) {
      if (g.taken) continue;
      const bob = Math.sin(this.time * 2.4 + g.phase) * 3;
      const y = g.y + bob;
      if (g.kind === "gem") {
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = "rgba(126,240,176,0.16)";
        ctx.beginPath();
        ctx.arc(g.x, y, 11, 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = "#7ef0b0";
        ctx.beginPath();
        ctx.moveTo(g.x, y - 6.5);
        ctx.lineTo(g.x + 4.4, y);
        ctx.lineTo(g.x, y + 6.5);
        ctx.lineTo(g.x - 4.4, y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#eafff4";
        ctx.beginPath();
        ctx.moveTo(g.x, y - 2.6);
        ctx.lineTo(g.x + 1.8, y);
        ctx.lineTo(g.x, y + 2.6);
        ctx.lineTo(g.x - 1.8, y);
        ctx.closePath();
        ctx.fill();
      } else if (g.kind === "heart") {
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = "rgba(255,90,90,0.16)";
        ctx.beginPath();
        ctx.arc(g.x, y, 11, 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = "#ff5a5a";
        ctx.beginPath();
        ctx.arc(g.x - 3.4, y - 1.6, 3.6, 0, TAU);
        ctx.arc(g.x + 3.4, y - 1.6, 3.6, 0, TAU);
        ctx.moveTo(g.x - 6.6, y - 0.6);
        ctx.lineTo(g.x, y + 6.6);
        ctx.lineTo(g.x + 6.6, y - 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.5)";
        ctx.beginPath();
        ctx.arc(g.x - 2, y - 2.6, 1.3, 0, TAU);
        ctx.fill();
      } else if (g.kind === "coin") {
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = "rgba(242,193,78,0.16)";
        ctx.beginPath();
        ctx.arc(g.x, y, 11, 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = "#f2c14e";
        ctx.beginPath();
        ctx.ellipse(g.x, y, 6, 8, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = "#ffdf80";
        ctx.beginPath();
        ctx.ellipse(g.x, y, 3.4, 5.6, 0, 0, TAU);
        ctx.fill();
      }
    }
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, pr: Projectile): void {
    if (pr.from === "player") {
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = "rgba(255,170,70,0.35)";
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.r * 2.3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#ffcf7a";
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#fff6dd";
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.r * 0.45, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
    } else {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.rotate(Math.atan2(pr.vy, pr.vx));
      ctx.fillStyle = "#d8d0b8";
      ctx.beginPath();
      ctx.ellipse(0, 0, pr.r * 1.8, pr.r * 0.55, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#f2ecdc";
      ctx.beginPath();
      ctx.arc(-pr.r * 1.2, 0, pr.r * 0.5, 0, TAU);
      ctx.arc(pr.r * 1.2, 0, pr.r * 0.5, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------- HUD
  private drawHUD(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    // Safe area aware padding
    const safeTop = 8 + (parseInt(getComputedStyle(document.documentElement).getPropertyValue("--safe-top") || "0") || 0);
    const safeLeft = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--safe-left") || "0") || 0;
    const safeRight = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--safe-right") || "0") || 0;
    const pad = 12 + safeTop * 0.1;
    const leftPad = 16 + safeLeft * 0.2;
    const rightPad = 16 + safeRight * 0.2;
    const bw = Math.min(260, w * 0.36);
    const bh = 18;
    const p = this.player;

    this.bar(ctx, leftPad, pad, bw, bh, p.hp / p.maxHp, "#3ad07a", "#9ff2c0", "HP");
    this.bar(ctx, leftPad, pad + bh + 6, bw * 0.78, 10, p.mana / p.maxMana, "#4d8dff", "#9fd4ff", "MP");
    ctx.fillStyle = "rgba(255,255,255,0.86)";
    ctx.font = "700 13px Rajdhani, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`${Math.ceil(p.hp)}/${p.maxHp}`, leftPad + bw + 10, pad + 13);

    // right stats
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(255,233,176,0.7)";
    ctx.font = "600 12px Rajdhani, sans-serif";
    ctx.fillText("SCORE", w - rightPad, pad + 10);
    ctx.fillStyle = "#ffe9b0";
    ctx.font = "800 28px Rajdhani, sans-serif";
    ctx.fillText(fmt(this.score), w - rightPad, pad + 36);
    ctx.fillStyle = "rgba(220,240,230,0.86)";
    ctx.font = "700 14px Rajdhani, sans-serif";
    ctx.fillText(`WAVE ${this.wave}`, w - rightPad, pad + 54);
    ctx.fillStyle = "rgba(220,240,230,0.52)";
    ctx.font = "600 12px Rajdhani, sans-serif";
    ctx.fillText(`${this.kills} KILLS  •  BEST ${fmt(this.best)}`, w - rightPad, pad + 70);

    // combo
    if (this.combo >= 2 && this.comboTimer > 0) {
      const cx = w / 2;
      const pop = 1 + this.comboPop * 0.55;
      ctx.save();
      ctx.translate(cx, 40);
      ctx.scale(pop, pop);
      ctx.textAlign = "center";
      ctx.font = "900 28px Cinzel, serif";
      ctx.fillStyle = "#ffd54a";
      ctx.shadowColor = "rgba(255,213,74,0.7)";
      ctx.shadowBlur = 14;
      ctx.fillText(`×${this.combo}`, 0, 0);
      ctx.shadowBlur = 0;
      ctx.restore();
      this.bar(ctx, cx - 60, 54, 120, 5, this.comboTimer / 3, "#ffd54a", "#ffe9b0", "");
    }

    // boss bar
    const boss = this.enemies.find((e) => e.isBoss && !e.dead && e.spawnT <= 0);
    if (boss) {
      const bw2 = Math.min(360, w * 0.42);
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffd9d9";
      ctx.font = "800 14px Rajdhani, sans-serif";
      ctx.fillText("SLIME KING", w / 2, 86);
      this.bar(ctx, w / 2 - bw2 / 2, 94, bw2, 12, boss.hp / boss.maxHp, "#ff5a5a", "#ffb3b3", "");
    }

    // early hint - anchored above touch controls safe zone
    if (this.wave === 1 && this.runTime < 8 && this.player.alive) {
      const coarse = window.matchMedia("(pointer: coarse)").matches;
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(220,240,230,0.70)";
      ctx.font = "600 12px Rajdhani, sans-serif";
      ctx.fillText(
        coarse
          ? "JOYSTICK MOVE • ATTACK / JUMP / MAGIC / DASH • DOWN TO DROP"
          : "A/D MOVE • S DOWN • SPACE JUMP (×2) • J ATTACK • K HEAVY • SHIFT DASH • E FIREBALL",
        w / 2,
        h - 20
      );
    }
    void h;
  }

  private bar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    ratio: number,
    c1: string,
    c2: string,
    label: string
  ): void {
    ctx.fillStyle = "rgba(4,12,9,0.72)";
    rr(ctx, x, y, w, h, h / 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 1;
    ctx.stroke();
    const r = clamp(ratio, 0, 1);
    if (r > 0.01) {
      const g = ctx.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, c2);
      g.addColorStop(1, c1);
      ctx.fillStyle = g;
      rr(ctx, x + 1.5, y + 1.5, (w - 3) * r, h - 3, (h - 3) / 2);
      ctx.fill();
    }
    if (label) {
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.font = "700 10px Rajdhani, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(label, x + 7, y + h - 3.5);
    }
  }

  private drawBanner(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const b = this.banner;
    if (!b) return;
    const p = b.t / b.dur;
    const alpha = p < 0.12 ? p / 0.12 : p > 0.82 ? Math.max(0, (1 - p) / 0.18) : 1;
    const scale = 1 + (1 - Math.min(1, p * 2.4)) * 0.35;
    ctx.save();
    ctx.translate(w / 2, h * 0.32);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;
    ctx.textAlign = "center";
    ctx.font = "900 42px Cinzel, serif";
    ctx.shadowColor = "rgba(242,193,78,0.6)";
    ctx.shadowBlur = 20;
    ctx.fillStyle = "#ffe9b0";
    ctx.fillText(b.main, 0, 0);
    ctx.shadowBlur = 0;
    if (b.sub) {
      ctx.font = "700 16px Rajdhani, sans-serif";
      ctx.fillStyle = "#9ff2c0";
      ctx.fillText(b.sub, 0, 26);
    }
    ctx.restore();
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
