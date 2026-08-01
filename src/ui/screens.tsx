import { useState, useRef, useCallback, useEffect } from "react";
import type { Input, Action } from "../game/input";
import { fmt, formatTime } from "../game/utils";
import type { ScoreEntry, SaveData } from "../game/highscores";
import type { RunStats } from "../game/game";
import { SWORDS, HP_LEVELS } from "../game/player";

/* ------------------------------------------------------------------ bits */

function Key({ children }: { children: React.ReactNode }) {
  return <kbd className="key">{children}</kbd>;
}

export function ScoreTable({
  scores,
  me,
}: {
  scores: ScoreEntry[];
  me?: number;
}) {
  if (scores.length === 0)
    return (
      <div className="py-8 text-center text-sm tracking-widest text-white/45 uppercase">
        No heroes yet — be the first.
      </div>
    );
  return (
    <div className="flex flex-col gap-1.5">
      {scores.map((s, i) => (
        <div key={`${s.date}-${i}`} className={`score-row ${me === i ? "me" : ""}`}>
          <span className="w-7 text-center font-display font-bold text-gold/80">
            {i + 1}
          </span>
          <span className="flex-1 truncate text-sm font-semibold tracking-[0.18em] text-emerald-100 uppercase">
            {s.name}
          </span>
          <span className="hidden text-xs text-white/45 sm:inline">W{s.wave}</span>
          <span className="font-bold text-ember">{fmt(s.score)}</span>
        </div>
      ))}
    </div>
  );
}

function Stat({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="rounded-xl border border-emerald-300/15 bg-black/25 px-2 py-3">
      <div className={`font-display font-black text-gold ${big ? "text-3xl" : "text-xl"}`}>
        {value}
      </div>
      <div className="mt-1 text-[10px] font-semibold tracking-[0.22em] text-white/55 uppercase">
        {label}
      </div>
    </div>
  );
}

function HowTo() {
  const rows: Array<[string, string]> = [
    ["◀ ▶ / A D", "Move"],
    ["▼ / S + Jump", "Drop through platform"],
    ["SPACE / W", "Jump (double jump)"],
    ["J / Z", "Light attack"],
    ["K / X", "Heavy attack"],
    ["SHIFT / L", "Dash (i-frames)"],
    ["E / F", "Fireball (mana)"],
    ["P / ESC", "Pause"],
  ];
  return (
    <div className="anim-fade mx-auto mt-6 max-w-md rounded-xl border border-emerald-300/20 bg-black/40 p-4 text-left lg:mx-0">
      <div className="grid grid-cols-1 gap-x-8 gap-y-2 text-sm text-emerald-50/90 sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={v} className="flex items-center gap-2">
            <Key>{k}</Key>
            <span className="text-white/70">{v}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 border-t border-emerald-300/15 pt-3 text-xs leading-relaxed text-white/55">
        💡 Chain kills to raise your <b className="text-gold">combo ×multiplier</b>.
        Dash grants invincibility. Heavy hits stagger. Every 5th wave a{" "}
        <b className="text-red-300">boss</b> arrives. Clear waves untouched for a{" "}
        <b className="text-verdant">PERFECT bonus</b>. Use <b className="text-gold">Down + Jump</b> on mobile joystick to drop.
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- title screen */

export function TitleScreen({
  scores,
  onPlay,
  difficulty,
  onDifficulty,
  sound,
  onSound,
  onShop,
  isPortrait,
}: {
  scores: ScoreEntry[];
  onPlay: () => void;
  difficulty: "normal" | "hard";
  onDifficulty: (d: "normal" | "hard") => void;
  sound: boolean;
  onSound: () => void;
  onShop: () => void;
  isPortrait?: boolean;
}) {
  const [showHow, setShowHow] = useState(false);
  return (
    <div className="absolute inset-0 z-20 overflow-y-auto bg-gradient-to-b from-black/65 via-black/40 to-black/75 p-4" style={{ paddingTop: "max(16px, env(safe-area-inset-top))", paddingBottom: "max(16px, env(safe-area-inset-bottom))", paddingLeft: "max(16px, env(safe-area-inset-left))", paddingRight: "max(16px, env(safe-area-inset-right))" }}>
      <div className="mx-auto grid min-h-full w-full max-w-5xl items-center gap-8 py-6 lg:grid-cols-[1.15fr_1fr]">
        <div className="anim-fade-up text-center lg:text-left">
          <div className="mb-3 text-xs font-semibold tracking-[0.5em] text-emerald-300/80">
            AK AI PROJECTS PRESENTS
          </div>
          <h1 className="font-display leading-none font-black">
            <span className="title-glow block text-6xl text-[#ffe9b0] md:text-8xl">
              SWORD
            </span>
            <span className="subtitle-glow mt-1 block text-5xl text-[#7ef0b0] md:text-7xl">
              MANIA
            </span>
          </h1>
          <p className="mt-4 text-sm font-semibold tracking-[0.28em] text-emerald-100/80 uppercase">
            A 2.5D Action-Adventure RPG
          </p>

          {isPortrait && (
            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-amber-300/25 bg-amber-900/30 px-3 py-1.5 text-[11px] font-bold tracking-widest text-amber-200/90 uppercase">
              <span>↻</span> ROTATE TO LANDSCAPE FOR BEST EXPERIENCE
            </div>
          )}

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
            <button className="btn-fantasy anim-pulse-glow text-lg" onClick={onPlay}>
              ⚔️ Enter the Fray
            </button>
            <button className="btn-fantasy !from-amber-600 !to-amber-900 !border-amber-400" onClick={onShop}>
              💰 Shop
            </button>
            <button className="btn-ghost" onClick={onSound}>
              {sound ? "🔊 Sound" : "🔇 Muted"}
            </button>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 lg:justify-start">
            <span className="mr-1 text-xs tracking-[0.2em] text-white/50 uppercase">
              Difficulty
            </span>
            <button
              className={`btn-ghost ${difficulty === "normal" ? "active" : ""}`}
              onClick={() => onDifficulty("normal")}
            >
              Normal
            </button>
            <button
              className={`btn-ghost ${difficulty === "hard" ? "active" : ""}`}
              onClick={() => onDifficulty("hard")}
            >
              Hard
            </button>
            <button className="btn-ghost" onClick={() => setShowHow((v) => !v)}>
              {showHow ? "Hide Controls" : "Controls"}
            </button>
          </div>

          {showHow && <HowTo />}

          <p className="mt-6 text-xs tracking-[0.25em] text-white/35 uppercase">
            Press <Key>ENTER</Key> to start • Full-screen native mobile supported
          </p>
        </div>

        <div className="panel anim-fade-up rounded-2xl p-5" style={{ animationDelay: "120ms" }}>
          <h2 className="mb-3 font-display text-sm font-bold tracking-[0.2em] text-gold">
            🏆 Hall of Heroes
          </h2>
          <ScoreTable scores={scores} />
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ pause screen */

export function PauseScreen({
  onResume,
  onRestart,
  onMenu,
  sound,
  onSound,
}: {
  onResume: () => void;
  onRestart: () => void;
  onMenu: () => void;
  sound: boolean;
  onSound: () => void;
}) {
  return (
    <div className="anim-fade absolute inset-0 z-20 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[3px]" style={{ paddingTop: "max(16px, env(safe-area-inset-top))", paddingBottom: "max(16px, env(safe-area-inset-bottom))" }}>
      <div className="panel anim-banner w-[min(92vw,400px)] rounded-2xl p-8 text-center">
        <h2 className="title-glow font-display text-4xl font-black tracking-widest text-[#ffe9b0]">
          PAUSED
        </h2>
        <div className="mt-7 flex flex-col gap-3">
          <button className="btn-fantasy" onClick={onResume}>
            ▶ Resume
          </button>
          <button className="btn-ghost" onClick={onRestart}>
            ↻ Restart Run
          </button>
          <button className="btn-ghost" onClick={onSound}>
            {sound ? "🔊 Sound On" : "🔇 Sound Off"}
          </button>
          <button className="btn-ghost" onClick={onMenu}>
            ✕ Main Menu
          </button>
        </div>
        <p className="mt-5 text-xs tracking-[0.2em] text-white/40">
          <Key>ESC</Key> or <Key>P</Key> to resume
        </p>
      </div>
    </div>
  );
}

/* --------------------------------------------------------- game over screen */

export function GameOverScreen({
  stats,
  scores,
  savedIndex,
  name,
  setName,
  onSubmit,
  saved,
  onRetry,
  onMenu,
}: {
  stats: RunStats;
  scores: ScoreEntry[];
  savedIndex: number | null;
  name: string;
  setName: (n: string) => void;
  onSubmit: () => void;
  saved: boolean;
  onRetry: () => void;
  onMenu: () => void;
}) {
  return (
    <div className="anim-fade absolute inset-0 z-20 overflow-y-auto bg-gradient-to-b from-red-950/40 via-black/60 to-black/85 p-4" style={{ paddingTop: "max(16px, env(safe-area-inset-top))", paddingBottom: "max(16px, env(safe-area-inset-bottom))", paddingLeft: "max(16px, env(safe-area-inset-left))", paddingRight: "max(16px, env(safe-area-inset-right))" }}>
      <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col justify-center gap-4 py-6">
        <div className="panel anim-banner rounded-2xl p-6 md:p-8">
          <div className="text-center">
            <div className="text-5xl">💀</div>
            <h2
              className="mt-2 font-display text-4xl font-black text-[#ff8b8b] md:text-5xl"
              style={{ textShadow: "0 0 26px rgba(255,90,90,.5)" }}
            >
              YOU FELL
            </h2>
            <p className="mt-1 text-xs tracking-[0.28em] text-emerald-100/60 uppercase">
              The darkness spreads across the kingdom…
            </p>
          </div>

          <div className="mt-7 grid grid-cols-2 gap-3 text-center md:grid-cols-6">
            <Stat label="Score" value={fmt(stats.score)} big />
            <Stat label="Wave" value={String(stats.wave)} />
            <Stat label="Kills" value={String(stats.kills)} />
            <Stat label="Max Combo" value={`×${stats.maxCombo}`} />
            <Stat label="Survived" value={formatTime(stats.time)} />
            <Stat label="AKD Found" value={String(stats.coins)} />
          </div>

          {stats.qualifies && !saved && (
            <div className="mt-6 flex flex-col items-stretch justify-center gap-3 sm:flex-row">
              <input
                className="field max-w-[240px] sm:mx-0 mx-auto"
                value={name}
                onChange={(e) => setName(e.target.value.toUpperCase().replace(/[^A-Z0-9 ]/g, "").slice(0, 10))}
                placeholder="YOUR NAME"
                maxLength={10}
                autoFocus
              />
              <button className="btn-fantasy" onClick={onSubmit}>
                🏆 Save Score
              </button>
            </div>
          )}
          {saved && (
            <div className="anim-fade mt-6 text-center text-sm font-semibold tracking-[0.22em] text-[#9ff2c0] uppercase">
              ✓ Enshrined in the Hall of Heroes
            </div>
          )}

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <button className="btn-fantasy" onClick={onRetry}>
              ⚔️ Fight Again
            </button>
            <button className="btn-ghost" onClick={onMenu}>
              Main Menu
            </button>
          </div>
          <p className="mt-4 text-center text-xs tracking-[0.2em] text-white/40">
            <Key>R</Key> or <Key>ENTER</Key> to restart
          </p>
        </div>

        <div className="panel anim-fade rounded-2xl p-5" style={{ animationDelay: "140ms" }}>
          <h3 className="mb-3 font-display text-sm font-bold tracking-[0.2em] text-gold">
            🏆 Hall of Heroes
          </h3>
          <ScoreTable scores={scores} me={savedIndex ?? undefined} />
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- shop screen */

export function ShopScreen({
  saveData,
  onBuyHp,
  onBuySword,
  onClose,
}: {
  saveData: SaveData;
  onBuyHp: () => void;
  onBuySword: () => void;
  onClose: () => void;
}) {
  const currentHp = HP_LEVELS[saveData.hpLevel];
  const nextHp = HP_LEVELS[saveData.hpLevel + 1];
  const currentSword = SWORDS[saveData.swordLevel];
  const nextSword = SWORDS[saveData.swordLevel + 1];

  return (
    <div className="anim-fade absolute inset-0 z-30 overflow-y-auto bg-black/85 p-4 backdrop-blur-sm" style={{ paddingTop: "max(16px, env(safe-area-inset-top))", paddingBottom: "max(16px, env(safe-area-inset-bottom))", paddingLeft: "max(16px, env(safe-area-inset-left))", paddingRight: "max(16px, env(safe-area-inset-right))" }}>
      <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col items-center justify-center py-6">
        <div className="panel w-full rounded-2xl p-6 md:p-10">
          <div className="flex items-center justify-between border-b border-emerald-300/15 pb-4">
            <h2 className="title-glow font-display text-4xl font-black text-[#ffe9b0]">
              MERCHANT
            </h2>
            <div className="text-right">
              <div className="text-xs font-semibold tracking-widest text-emerald-100/60 uppercase">
                Your Wealth
              </div>
              <div className="font-display text-3xl font-bold text-gold">
                {fmt(saveData.coins)} <span className="text-lg text-gold/60">AKD</span>
              </div>
            </div>
          </div>

          <div className="mt-8 grid gap-8 md:grid-cols-2">
            {/* Health Upgrades */}
            <div className="rounded-xl border border-emerald-300/10 bg-black/40 p-5">
              <h3 className="mb-2 font-display text-xl font-bold text-red-300">
                ❤️ Vitality Upgrade
              </h3>
              <p className="text-sm text-emerald-50/70">
                Increase your maximum health to survive longer in the arena.
              </p>
              <div className="mt-4 flex items-center justify-between border-t border-emerald-300/10 pt-4">
                <div>
                  <div className="text-xs tracking-widest text-white/40 uppercase">Current</div>
                  <div className="font-bold text-white">{currentHp.hp} HP</div>
                </div>
                {nextHp ? (
                  <div className="text-right">
                    <button
                      className="btn-fantasy !px-4 !py-2 !text-sm disabled:opacity-50 disabled:grayscale"
                      disabled={saveData.coins < nextHp.cost}
                      onClick={onBuyHp}
                    >
                      Buy {nextHp.hp} HP ({nextHp.cost} AKD)
                    </button>
                  </div>
                ) : (
                  <div className="text-sm font-bold text-gold">MAX LEVEL</div>
                )}
              </div>
            </div>

            {/* Sword Upgrades */}
            <div className="rounded-xl border border-emerald-300/10 bg-black/40 p-5">
              <h3 className="mb-2 font-display text-xl font-bold text-blue-300">
                ⚔️ Weapon Upgrade
              </h3>
              <p className="text-sm text-emerald-50/70">
                Forge a sharper blade to deal more damage to the corrupted.
              </p>
              <div className="mt-4 flex items-center justify-between border-t border-emerald-300/10 pt-4">
                <div>
                  <div className="text-xs tracking-widest text-white/40 uppercase">Current</div>
                  <div className="font-bold text-white">{currentSword.name}</div>
                </div>
                {nextSword ? (
                  <div className="text-right flex flex-col items-end gap-1">
                    <button
                      className="btn-fantasy !px-4 !py-2 !text-sm disabled:opacity-50 disabled:grayscale"
                      disabled={saveData.coins < nextSword.cost}
                      onClick={onBuySword}
                    >
                      Buy {nextSword.name} ({nextSword.cost} AKD)
                    </button>
                  </div>
                ) : (
                  <div className="text-sm font-bold text-gold">MAX LEVEL</div>
                )}
              </div>
            </div>
          </div>

          <div className="mt-10 text-center">
            <button className="btn-ghost" onClick={onClose}>
              ✕ Return to Title
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- rotate overlay */

export function RotateOverlay({ onDismiss }: { onDismiss?: () => void }) {
  return (
    <div className="rotate-overlay">
      <div className="rotate-icon">📱↻</div>
      <div className="rotate-title">Rotate Device</div>
      <div className="rotate-sub">
        Sword Mania is designed for landscape mode. Please rotate your device horizontally for a true native Android game experience with full-screen and professional touch controls.
      </div>
      <div className="rotate-hint">Immersive Full-Screen • Safe-Area Aware • 60 FPS</div>
      {onDismiss && (
        <button className="btn-ghost mt-2" onClick={onDismiss}>
          Dismiss
        </button>
      )}
      <div className="mt-3 flex items-center gap-2 text-[11px] tracking-widest text-white/40 uppercase">
        <span className="inline-block h-2 w-8 rounded-full bg-white/20" style={{ transform: "rotate(90deg)" }} />
        <span>Landscape Primary</span>
        <span className="inline-block h-2 w-14 rounded-full bg-emerald-300/30" />
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- professional touch controls
   - Left: fixed virtual joystick containing Left, Right, Down (if required)
   - Right: Jump, Shoot (Magic), Attack, Heavy, Dash
   - Fixed to screen, never overlap gameplay, reposition, spacing, no blurry, multi-touch, 60 FPS, low latency
*/

function useHaptic() {
  return useCallback((ms = 12) => {
    try {
      if ("vibrate" in navigator) (navigator as any).vibrate(ms);
    } catch {}
  }, []);
}

function ArcadeButton({
  action,
  input,
  icon,
  label,
  size = "md",
  variant,
  active,
  setActive,
}: {
  action: Action;
  input: Input;
  icon: string;
  label?: string;
  size?: "sm" | "md" | "lg" | "xl";
  variant?: string;
  active: boolean;
  setActive: (v: boolean) => void;
}) {
  const ptrId = useRef<number | null>(null);
  const haptic = useHaptic();

  const onDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      ptrId.current = e.pointerId;
      input.setHeld(action, true);
      if (action === "jump" || action === "attack" || action === "heavy") {
        input.press(action);
      }
      setActive(true);
      haptic(action === "attack" ? 18 : action === "heavy" ? 24 : 10);
    },
    [action, input, setActive, haptic]
  );

  const onUp = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (ptrId.current !== null && e.pointerId !== ptrId.current) return;
      e.preventDefault();
      input.setHeld(action, false);
      setActive(false);
      ptrId.current = null;
    },
    [action, input, setActive]
  );

  const onCancel = useCallback(() => {
    input.setHeld(action, false);
    setActive(false);
    ptrId.current = null;
  }, [action, input, setActive]);

  return (
    <button
      className={`arcade-btn ${size} ${variant ?? ""} ${action} ${active ? "pressed" : ""}`}
      onPointerDown={onDown}
      onPointerUp={onUp}
      onPointerCancel={onCancel}
      onPointerLeave={onCancel}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={label || action}
      data-action={action}
    >
      <span style={{ pointerEvents: "none", filter: active ? "brightness(1.2)" : undefined }}>{icon}</span>
    </button>
  );
}

function VirtualJoystick({ input }: { input: Input }) {
  const baseRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef<HTMLDivElement>(null);
  const activeId = useRef<number | null>(null);
  const [active, setActive] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const haptic = useHaptic();

  // Thresholds for professional feel — prevent accidental touches
  const THRESH_X = 0.28;
  const THRESH_DOWN = 0.45;

  const updateFromPoint = useCallback(
    (clientX: number, clientY: number) => {
      const base = baseRef.current;
      if (!base) return;
      const rect = base.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const maxR = rect.width / 2 - (stickRef.current ? stickRef.current.offsetWidth / 2 : 28) - 4;
      const dist = Math.hypot(dx, dy);
      let nx = dx;
      let ny = dy;
      if (dist > maxR) {
        const ang = Math.atan2(dy, dx);
        nx = Math.cos(ang) * maxR;
        ny = Math.sin(ang) * maxR;
      }
      setOffset({ x: nx, y: ny });

      // Normalize -1..1
      const normX = maxR > 0 ? nx / maxR : 0;
      const normY = maxR > 0 ? ny / maxR : 0;

      // Left / Right
      if (normX > THRESH_X) {
        input.setHeld("right", true);
        input.setHeld("left", false);
      } else if (normX < -THRESH_X) {
        input.setHeld("left", true);
        input.setHeld("right", false);
      } else {
        input.setHeld("left", false);
        input.setHeld("right", false);
      }

      // Down if required — maps to drop through platforms
      if (normY > THRESH_DOWN) {
        input.setHeld("down", true);
      } else {
        input.setHeld("down", false);
      }
    },
    [input]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      activeId.current = e.pointerId;
      setActive(true);
      haptic(8);
      updateFromPoint(e.clientX, e.clientY);
    },
    [haptic, updateFromPoint]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (activeId.current !== e.pointerId) return;
      e.preventDefault();
      updateFromPoint(e.clientX, e.clientY);
    },
    [updateFromPoint]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (activeId.current !== e.pointerId) return;
      e.preventDefault();
      activeId.current = null;
      setActive(false);
      setOffset({ x: 0, y: 0 });
      input.setHeld("left", false);
      input.setHeld("right", false);
      input.setHeld("down", false);
    },
    [input]
  );

  // Clean-up on unmount
  useEffect(() => {
    return () => {
      input.setHeld("left", false);
      input.setHeld("right", false);
      input.setHeld("down", false);
    };
  }, [input]);

  return (
    <div
      ref={baseRef}
      className={`joy-base ${active ? "active" : ""}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="joy-dir left">◀</span>
      <span className="joy-dir right">▶</span>
      <span className="joy-dir down">▼</span>
      <div
        ref={stickRef}
        className="joy-stick"
        style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
      >
        <span style={{ fontSize: "10px", opacity: 0.9 }}>◉</span>
      </div>
    </div>
  );
}

export function TouchControls({ input }: { input: Input }) {
  const [pressed, setPressed] = useState<Record<string, boolean>>({});

  const setActive = useCallback((action: Action, v: boolean) => {
    setPressed((s) => ({ ...s, [action]: v }));
  }, []);

  return (
    <div className="touch-layer" aria-hidden={false}>
      {/* Left Side Controls — fixed virtual joystick containing Left, Right, Down */}
      <div className="touch-left-cluster">
        <VirtualJoystick input={input} />
        <div className="ml-1 mt-1 hidden items-center gap-1 rounded-full border border-white/10 bg-black/30 px-2 py-0.5 text-[9px] font-bold tracking-widest text-white/50 uppercase md:flex">
          <span>MOVE</span>
          <span className="opacity-40">•</span>
          <span>DOWN TO DROP</span>
        </div>
      </div>

      {/* Right Side Controls — Jump, Shoot (Magic), Attack, Heavy, Dash */}
      <div className="touch-right-cluster">
        {/* Top row: Magic + Dash */}
        <div className="touch-right-row">
          <ArcadeButton
            action="magic"
            input={input}
            icon="✦"
            label="Magic Shoot"
            size="sm"
            variant="magic"
            active={!!pressed["magic"]}
            setActive={(v) => setActive("magic", v)}
          />
          <ArcadeButton
            action="dash"
            input={input}
            icon="⚡"
            label="Dash"
            size="sm"
            active={!!pressed["dash"]}
            setActive={(v) => setActive("dash", v)}
          />
        </div>

        {/* Bottom row: Heavy + Attack + Jump — reachable with right thumb, proper spacing */}
        <div className="touch-right-row">
          <ArcadeButton
            action="heavy"
            input={input}
            icon="💥"
            label="Heavy Attack"
            size="md"
            active={!!pressed["heavy"]}
            setActive={(v) => setActive("heavy", v)}
          />
          <ArcadeButton
            action="attack"
            input={input}
            icon="⚔️"
            label="Attack"
            size="xl"
            variant="attack"
            active={!!pressed["attack"]}
            setActive={(v) => setActive("attack", v)}
          />
          <ArcadeButton
            action="jump"
            input={input}
            icon="⤒"
            label="Jump"
            size="lg"
            variant="jump"
            active={!!pressed["jump"]}
            setActive={(v) => setActive("jump", v)}
          />
        </div>
      </div>
    </div>
  );
}
