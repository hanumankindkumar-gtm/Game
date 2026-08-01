export interface ScoreEntry {
  name: string;
  score: number;
  wave: number;
  kills: number;
  date: number;
}

export interface Settings {
  difficulty: "normal" | "hard";
  sound: boolean;
}

export interface SaveData {
  coins: number;
  hpLevel: number;
  swordLevel: number;
}

const SCORES_KEY = "swordmania.highscores.v1";
const SETTINGS_KEY = "swordmania.settings.v1";
const SAVE_KEY = "swordmania.save.v2";
export const MAX_SCORES = 8;

export function loadSaveData(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return JSON.parse(raw) as SaveData;
  } catch {}
  return { coins: 0, hpLevel: 0, swordLevel: 0 };
}

export function saveSaveData(d: SaveData): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(d));
  } catch {}
}

export function loadScores(): ScoreEntry[] {
  try {
    const raw = localStorage.getItem(SCORES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as ScoreEntry[];
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((e) => typeof e.score === "number")
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_SCORES);
  } catch {
    return [];
  }
}

export function qualifies(score: number): boolean {
  if (score <= 0) return false;
  const scores = loadScores();
  if (scores.length < MAX_SCORES) return true;
  return score > scores[scores.length - 1].score;
}

export function saveScore(entry: ScoreEntry): ScoreEntry[] {
  const scores = loadScores();
  scores.push(entry);
  scores.sort((a, b) => b.score - a.score);
  const next = scores.slice(0, MAX_SCORES);
  try {
    localStorage.setItem(SCORES_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable */
  }
  return next;
}

export function bestScore(): number {
  const s = loadScores();
  return s.length ? s[0].score : 0;
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { difficulty: "normal", sound: true };
    const s = JSON.parse(raw) as Partial<Settings>;
    return {
      difficulty: s.difficulty === "hard" ? "hard" : "normal",
      sound: s.sound !== false,
    };
  } catch {
    return { difficulty: "normal", sound: true };
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable */
  }
}
