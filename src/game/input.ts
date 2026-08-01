export type Action =
  | "left"
  | "right"
  | "down"
  | "jump"
  | "attack"
  | "heavy"
  | "dash"
  | "magic"
  | "pause"
  | "confirm"
  | "restart";

const KEYMAP: Record<string, Action[]> = {
  ArrowLeft: ["left"],
  KeyA: ["left"],
  ArrowRight: ["right"],
  KeyD: ["right"],
  ArrowDown: ["down"],
  KeyS: ["down"],
  Space: ["jump"],
  KeyW: ["jump"],
  ArrowUp: ["jump"],
  KeyJ: ["attack"],
  KeyZ: ["attack"],
  KeyK: ["heavy"],
  KeyX: ["heavy"],
  ShiftLeft: ["dash"],
  ShiftRight: ["dash"],
  KeyL: ["dash"],
  KeyC: ["dash"],
  KeyE: ["magic"],
  KeyF: ["magic"],
  Escape: ["pause"],
  KeyP: ["pause"],
  Enter: ["confirm"],
  KeyR: ["restart"],
};

export class Input {
  left = false;
  right = false;
  down = false;
  jumpHeld = false;
  attackHeld = false;
  private q = new Map<Action, boolean>();
  private keys = new Set<string>();

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.isTyping(e.target)) return;
    const actions = KEYMAP[e.code];
    if (!actions) return;
    if (
      e.code === "Space" ||
      e.code.startsWith("Arrow") ||
      e.code.startsWith("Key")
    )
      e.preventDefault();
    if (!e.repeat) {
      for (const a of actions) this.press(a);
    }
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    if (this.isTyping(e.target)) return;
    const actions = KEYMAP[e.code];
    if (!actions) return;
    for (const a of actions) this.release(a);
    this.keys.delete(e.code);
  };

  private isTyping(target: EventTarget | null): boolean {
    const el = target as HTMLElement | null;
    return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA");
  }

  attach(): void {
    window.addEventListener("keydown", this.onKeyDown, { passive: false });
    window.addEventListener("keyup", this.onKeyUp);
  }

  detach(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
  }

  press(a: Action): void {
    switch (a) {
      case "left":
        this.left = true;
        break;
      case "right":
        this.right = true;
        break;
      case "down":
        this.down = true;
        break;
      case "jump":
        this.jumpHeld = true;
        break;
      case "attack":
        this.attackHeld = true;
        break;
      default:
        break;
    }
    if (this.q.get(a)) return; // keep a single buffered press
    this.q.set(a, true);
  }

  release(a: Action): void {
    switch (a) {
      case "left":
        this.left = false;
        break;
      case "right":
        this.right = false;
        break;
      case "down":
        this.down = false;
        break;
      case "jump":
        this.jumpHeld = false;
        break;
      case "attack":
        this.attackHeld = false;
        break;
      default:
        break;
    }
  }

  /** Used by touch buttons to hold movement/jump. */
  setHeld(a: Action, down: boolean): void {
    if (down) this.press(a);
    else this.release(a);
  }

  consume(a: Action): boolean {
    const v = this.q.get(a) ?? false;
    this.q.set(a, false);
    return v;
  }

  clear(): void {
    this.q.clear();
    this.left = false;
    this.right = false;
    this.down = false;
    this.jumpHeld = false;
    this.attackHeld = false;
    this.keys.clear();
  }
}
