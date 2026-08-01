/** Procedural WebAudio sound engine — no assets needed. */

type AC = AudioContext;

class SFX {
  private ctx: AC | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private windSrc: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;
  private windLfo: OscillatorNode | null = null;
  muted = false;

  /** Must be called from a user gesture. */
  ensure(): void {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    const len = Math.floor(this.ctx.sampleRate * 1);
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.5, this.ctx.currentTime, 0.02);
    }
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    slideTo?: number,
    delay = 0
  ): void {
    if (!this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(freq, 1), t0);
    if (slideTo !== undefined)
      o.frequency.exponentialRampToValueAtTime(Math.max(slideTo, 1), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.03);
  }

  private noise(
    dur: number,
    vol: number,
    freq: number,
    q = 1,
    delay = 0,
    slideTo?: number
  ): void {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.setValueAtTime(Math.max(freq, 20), t0);
    if (slideTo !== undefined)
      f.frequency.exponentialRampToValueAtTime(Math.max(slideTo, 20), t0 + dur);
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.03);
  }

  // ---------- effects ----------
  click(): void {
    this.tone(540, 0.07, "square", 0.1, 720);
  }
  slash(heavy = false): void {
    if (heavy) {
      this.noise(0.2, 0.34, 900, 1, 0, 150);
      this.tone(90, 0.2, "square", 0.18, 40);
    } else {
      this.noise(0.12, 0.24, 1900, 1, 0, 420);
      this.tone(230, 0.09, "sawtooth", 0.07, 95);
    }
  }
  hit(): void {
    this.noise(0.08, 0.28, 640, 1.4);
    this.tone(170, 0.09, "square", 0.13, 70);
  }
  kill(): void {
    this.noise(0.2, 0.3, 520, 1, 0, 90);
    this.tone(140, 0.16, "triangle", 0.26, 40);
    this.tone(70, 0.22, "sine", 0.26, 30);
  }
  hurt(): void {
    this.tone(300, 0.24, "sawtooth", 0.2, 85);
    this.noise(0.22, 0.22, 420, 1, 0, 110);
  }
  jump(): void {
    this.tone(260, 0.1, "square", 0.09, 460);
  }
  doubleJump(): void {
    this.tone(340, 0.1, "square", 0.09, 580);
  }
  land(): void {
    this.noise(0.06, 0.2, 320, 1.2);
  }
  dash(): void {
    this.noise(0.16, 0.2, 1500, 2.2, 0, 480);
  }
  gem(): void {
    this.tone(880, 0.09, "sine", 0.15, 1320);
    this.tone(1320, 0.12, "sine", 0.13, 1760, 0.055);
  }
  heart(): void {
    this.tone(520, 0.1, "sine", 0.14, 780);
    this.tone(780, 0.16, "sine", 0.14, 1040, 0.09);
  }
  fireball(): void {
    this.noise(0.18, 0.18, 950, 1, 0, 210);
    this.tone(300, 0.16, "sawtooth", 0.1, 90);
  }
  boom(): void {
    this.noise(0.32, 0.36, 320, 1, 0, 60);
    this.tone(72, 0.3, "sine", 0.3, 30);
  }
  wave(): void {
    this.tone(392, 0.1, "triangle", 0.16);
    this.tone(523, 0.1, "triangle", 0.16, undefined, 0.09);
    this.tone(659, 0.22, "triangle", 0.16, undefined, 0.18);
  }
  perfect(): void {
    this.tone(523, 0.1, "sine", 0.16);
    this.tone(659, 0.1, "sine", 0.16, undefined, 0.08);
    this.tone(784, 0.2, "sine", 0.16, undefined, 0.16);
  }
  boss(): void {
    this.tone(110, 0.7, "sawtooth", 0.24, 52);
    this.noise(0.6, 0.26, 210, 1, 0, 55);
  }
  combo(n: number): void {
    this.tone(560 + n * 34, 0.07, "square", 0.09);
  }
  portal(): void {
    this.noise(0.5, 0.16, 640, 2, 0, 1300);
    this.tone(190, 0.5, "sine", 0.1, 620);
  }
  gameover(): void {
    this.tone(440, 0.32, "triangle", 0.18, 210);
    this.tone(210, 0.55, "triangle", 0.18, 105, 0.28);
  }
  bone(): void {
    this.noise(0.1, 0.14, 1200, 1.5, 0, 700);
  }
  splash(): void {
    this.noise(0.16, 0.2, 380, 1, 0, 140);
  }
  swordCharge(): void {
    this.tone(200, 0.25, "sawtooth", 0.08, 420);
  }

  // ---------- ambient wind ----------
  startWind(): void {
    if (!this.ctx || !this.master || !this.noiseBuf || this.windSrc) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 380;
    const g = this.ctx.createGain();
    g.gain.value = 0.045;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.13;
    const lfoG = this.ctx.createGain();
    lfoG.gain.value = 170;
    lfo.connect(lfoG);
    lfoG.connect(f.frequency);
    lfo.start();
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start();
    this.windSrc = src;
    this.windGain = g;
    this.windLfo = lfo;
  }

  stopWind(): void {
    if (this.windSrc && this.windGain && this.ctx) {
      const g = this.windGain;
      g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
      const src = this.windSrc;
      const lfo = this.windLfo;
      window.setTimeout(() => {
        try {
          src.stop();
          lfo?.stop();
        } catch {
          /* already stopped */
        }
      }, 700);
      this.windSrc = null;
      this.windGain = null;
      this.windLfo = null;
    }
  }
}

export const sfx = new SFX();
