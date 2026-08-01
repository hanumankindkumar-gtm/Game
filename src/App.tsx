import { useEffect, useRef, useState, useCallback } from "react";
import { Game, type GameState, type RunStats } from "./game/game";
import {
  loadScores,
  loadSettings,
  saveSettings,
  saveScore,
  loadSaveData,
  saveSaveData,
  type ScoreEntry,
  type Settings,
  type SaveData,
} from "./game/highscores";
import { HP_LEVELS, SWORDS } from "./game/player";
import { sfx } from "./game/audio";
import {
  TitleScreen,
  PauseScreen,
  GameOverScreen,
  TouchControls,
  ShopScreen,
  RotateOverlay,
} from "./ui/screens";

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const [screen, setScreen] = useState<GameState | "shop">("menu");
  const [stats, setStats] = useState<RunStats | null>(null);
  const [scores, setScores] = useState<ScoreEntry[]>(() => loadScores());
  const [settings, setSettingsState] = useState<Settings>(() => loadSettings());
  const [saveData, setSaveDataState] = useState<SaveData>(() => loadSaveData());
  const [name, setName] = useState("");
  const [savedIndex, setSavedIndex] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);
  const [isTouch, setIsTouch] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);
  const [showRotate, setShowRotate] = useState(false);

  // --- Detect touch, orientation, safe-area ---
  useEffect(() => {
    const coarse =
      window.matchMedia("(pointer: coarse)").matches ||
      "ontouchstart" in window ||
      navigator.maxTouchPoints > 0;
    setIsTouch(coarse);

    const checkOrientation = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const portrait = h > w;
      setIsPortrait(portrait);
      // Show rotate overlay only when playing on touch device in portrait
      // Requirement: landscape primary, display professional Rotate Device screen in portrait
      const shouldShowRotate = coarse && portrait && window.matchMedia("(max-width: 1024px)").matches;
      // We will let playing state control this via effect below, but store base portrait
      if (document.body) {
        document.documentElement.style.setProperty("--is-portrait", portrait ? "1" : "0");
      }
      return shouldShowRotate;
    };

    checkOrientation();

    const onResize = () => {
      checkOrientation();
    };

    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    if ((window as any).visualViewport) {
      (window as any).visualViewport.addEventListener("resize", onResize);
      (window as any).visualViewport.addEventListener("scroll", onResize);
    }

    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
      if ((window as any).visualViewport) {
        (window as any).visualViewport.removeEventListener("resize", onResize);
        (window as any).visualViewport.removeEventListener("scroll", onResize);
      }
    };
  }, []);

  // Update rotate overlay visibility based on screen state + orientation
  useEffect(() => {
    if (!isTouch) {
      setShowRotate(false);
      return;
    }
    // Show in portrait when playing or in menu? spec says if user opens game in portrait display rotate screen
    // Show only during playing for best UX, but also optionally in menu we still allow — we show transparent hint
    // For strict requirement, show whenever portrait regardless, except shop? We'll show for playing state mainly.
    if (screen === "playing" && isPortrait) {
      setShowRotate(true);
    } else if (screen === "menu" && isPortrait && window.innerWidth < 700) {
      // Could show small hint but not full overlay in menu; we use full overlay for playing only to allow menu interaction
      setShowRotate(false);
    } else {
      setShowRotate(false);
    }
  }, [isPortrait, isTouch, screen]);

  // --- Game init ---
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = new Game(canvas, {
      onState: (s, st) => {
        setScreen(s);
        if (st) {
          setStats(st);
          setSavedIndex(null);
          setSaved(false);
          setName("");
          if (st.coins > 0) {
            setSaveDataState((prev) => {
              const next = { ...prev, coins: prev.coins + st.coins };
              saveSaveData(next);
              return next;
            });
          }
        }
      },
    });
    game.init();
    gameRef.current = game;

    return () => game.destroy();
  }, []);

  // --- Browser & PWA behaviour: prevent interfering gestures ---
  useEffect(() => {
    // Prevent scrolling, pull-to-refresh, pinch-zoom, double-tap zoom, context menus, text selection
    const prevent = (e: Event) => {
      // Allow input fields
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      e.preventDefault();
    };

    const onTouchMove = (e: TouchEvent) => {
      // Prevent page scrolling and pull-to-refresh
      if (e.touches.length > 1) {
        e.preventDefault(); // prevent pinch-zoom
      } else {
        // For single touch, prevent only if not inside an input
        const target = e.target as HTMLElement | null;
        if (target && target.closest("input, textarea, [data-allow-scroll]")) return;
        // Don't prevent if it's a game canvas touch? We want to prevent scroll but allow game input
        // Since game uses pointer events, we still prevent default scroll behavior
        if (target && target.tagName === "CANVAS") {
          e.preventDefault();
        } else if (target && target.closest(".touch-layer, .arcade-btn, .joy-base")) {
          e.preventDefault();
        } else {
          // Prevent pull-to-refresh globally
          const scrollTop = window.scrollY || document.documentElement.scrollTop;
          if (scrollTop <= 0) e.preventDefault();
        }
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest("input, textarea")) return;
      e.preventDefault();
    };

    const onSelectStart = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      e.preventDefault();
    };

    const onDragStart = (e: DragEvent) => e.preventDefault();

    // Double-tap zoom prevention
    let lastTouchEnd = 0;
    const onTouchEnd = (e: TouchEvent) => {
      const now = Date.now();
      if (now - lastTouchEnd <= 300) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    };

    // Pinch-zoom via gesture
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) e.preventDefault();
    };

    document.addEventListener("touchmove", onTouchMove, { passive: false });
    document.addEventListener("contextmenu", onContextMenu);
    document.addEventListener("selectstart", onSelectStart);
    document.addEventListener("dragstart", onDragStart);
    document.addEventListener("touchend", onTouchEnd, { passive: false });
    document.addEventListener("wheel", onWheel, { passive: false });
    document.addEventListener("gesturestart", prevent as any, { passive: false } as any);
    document.addEventListener("gesturechange", prevent as any, { passive: false } as any);
    document.addEventListener("gestureend", prevent as any, { passive: false } as any);

    // Prevent overscroll
    document.documentElement.style.overscrollBehavior = "none";
    document.body.style.overscrollBehavior = "none";

    return () => {
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("contextmenu", onContextMenu);
      document.removeEventListener("selectstart", onSelectStart);
      document.removeEventListener("dragstart", onDragStart);
      document.removeEventListener("touchend", onTouchEnd);
      document.removeEventListener("wheel", onWheel);
      document.removeEventListener("gesturestart", prevent as any);
      document.removeEventListener("gesturechange", prevent as any);
      document.removeEventListener("gestureend", prevent as any);
    };
  }, []);

  const enterFullscreenAndLock = useCallback(async () => {
    try {
      const de: any = document.documentElement;
      if (de.requestFullscreen && !document.fullscreenElement) {
        await de.requestFullscreen({ navigationUI: "hide" } as any).catch(() => {});
      }
      // Try immersive sticky via keyboard lock? Not needed
      // Orientation lock to landscape for native feel
      const scr: any = window.screen;
      const orientation = scr?.orientation || (screen as any).orientation;
      if (orientation && orientation.lock) {
        await orientation.lock("landscape").catch(() => {
          // Some browsers require fullscreen first; try again after delay
        });
      }
    } catch {
      // Silently fail — not critical
    }
  }, []);

  const play = useCallback((): void => {
    sfx.ensure();
    sfx.click();
    enterFullscreenAndLock();
    // Prevent address bar resizing by scrolling to top
    window.scrollTo(0, 0);
    if ((window as any).visualViewport) {
      // Trigger resize to use new viewport size
      setTimeout(() => window.dispatchEvent(new Event("resize")), 50);
    }
    gameRef.current?.start(saveData);
  }, [saveData, enterFullscreenAndLock]);

  const toggleSound = (): void => {
    setSettingsState((s) => {
      const next = { ...s, sound: !s.sound };
      saveSettings(next);
      sfx.setMuted(!next.sound);
      sfx.click();
      return next;
    });
  };

  const setDifficulty = (d: "normal" | "hard"): void => {
    sfx.click();
    setSettingsState((s) => {
      const next = { ...s, difficulty: d };
      saveSettings(next);
      gameRef.current?.setDifficulty(d);
      return next;
    });
  };

  const submitScore = (): void => {
    if (!stats) return;
    sfx.click();
    const entry: ScoreEntry = {
      name: name.trim() || "HERO",
      score: stats.score,
      wave: stats.wave,
      kills: stats.kills,
      date: Date.now(),
    };
    const list = saveScore(entry);
    setScores(list);
    setSavedIndex(list.findIndex((e) => e.date === entry.date));
    setSaved(true);
  };

  const buyHp = () => {
    const next = HP_LEVELS[saveData.hpLevel + 1];
    if (next && saveData.coins >= next.cost) {
      sfx.click();
      setSaveDataState((prev) => {
        const nextSave = { ...prev, coins: prev.coins - next.cost, hpLevel: prev.hpLevel + 1 };
        saveSaveData(nextSave);
        return nextSave;
      });
    }
  };

  const buySword = () => {
    const next = SWORDS[saveData.swordLevel + 1];
    if (next && saveData.coins >= next.cost) {
      sfx.click();
      setSaveDataState((prev) => {
        const nextSave = { ...prev, coins: prev.coins - next.cost, swordLevel: prev.swordLevel + 1 };
        saveSaveData(nextSave);
        return nextSave;
      });
    }
  };

  const g = gameRef.current;

  return (
    <div className="game-root no-select bg-abyss">
      <canvas
        ref={canvasRef}
        className="game-canvas"
      />

      {/* Professional mobile touch controls — auto-detect touch devices */}
      {isTouch && g && screen === "playing" && !showRotate && <TouchControls input={g.input} />}

      {/* Rotate overlay for portrait */}
      {showRotate && <RotateOverlay onDismiss={() => setShowRotate(false)} />}

      {screen === "menu" && (
        <TitleScreen
          scores={scores}
          onPlay={play}
          difficulty={settings.difficulty}
          onDifficulty={setDifficulty}
          sound={settings.sound}
          onSound={toggleSound}
          onShop={() => {
            sfx.click();
            setScreen("shop");
          }}
          isPortrait={isPortrait}
        />
      )}

      {screen === "shop" && (
        <ShopScreen
          saveData={saveData}
          onBuyHp={buyHp}
          onBuySword={buySword}
          onClose={() => {
            sfx.click();
            setScreen("menu");
          }}
        />
      )}

      {screen === "paused" && (
        <PauseScreen
          onResume={() => {
            sfx.click();
            enterFullscreenAndLock();
            gameRef.current?.resume();
          }}
          onRestart={() => {
            sfx.click();
            gameRef.current?.start(saveData);
          }}
          onMenu={() => {
            sfx.click();
            gameRef.current?.toMenu();
          }}
          sound={settings.sound}
          onSound={toggleSound}
        />
      )}

      {screen === "gameover" && stats && (
        <GameOverScreen
          stats={stats}
          scores={scores}
          savedIndex={savedIndex}
          name={name}
          setName={setName}
          onSubmit={submitScore}
          saved={saved}
          onRetry={() => {
            sfx.click();
            enterFullscreenAndLock();
            gameRef.current?.start(saveData);
          }}
          onMenu={() => {
            sfx.click();
            gameRef.current?.toMenu();
          }}
        />
      )}
    </div>
  );
}
