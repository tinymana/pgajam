/**
 * All sound is synthesised in the browser: no audio files, nothing borrowed.
 * The announcer uses the browser's built-in speech as a stand-in until the
 * voice production approach is decided (D-10).
 */
/** The soundtrack, served beside the game from public/music. */
const MUSIC = [
  { file: "vinyl-break", title: "VINYL BREAK" },
  { file: "halfway-to-midnight", title: "HALFWAY TO MIDNIGHT" },
  { file: "ghost-in-the-pines", title: "GHOST IN THE PINES" },
  { file: "back-nine", title: "BACK NINE" },
  { file: "the-devils-approach", title: "THE DEVIL'S APPROACH" },
];

/** Recorded announcer takes, by file name without extension. Empty until the studio's recordings are added. */
/** Recorded sound effects in assets/sfx, by file name without its extension. */
const SFX_FILES = import.meta.glob<string>("../assets/sfx/*.mp3", { eager: true, import: "default" });
const SFX: Record<string, string> = {};
for (const path of Object.keys(SFX_FILES)) SFX[path.slice(path.lastIndexOf("/") + 1, -4)] = SFX_FILES[path]!;

const VOICE_FILES = import.meta.glob<string>("../assets/vo/*.{mp3,ogg,wav,m4a}", { eager: true, import: "default" });
const VOICE: Record<string, string> = {};
for (const path of Object.keys(VOICE_FILES)) VOICE[path.slice(path.lastIndexOf("/") + 1, path.lastIndexOf("."))] = VOICE_FILES[path]!;

/** The file name a line's recording goes by: lower case, words joined by hyphens, no punctuation. */
export function voiceFile(text: string): string {
  return text
    .toLowerCase()
    .replace(/'/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** How loud the soundtrack plays, and how loud it is under a heartbeat moment (0 to 1). */
const MUSIC_VOLUME = 0.3;
const MUSIC_HUSHED = 0.03;

const SOUND_KEY = "teejam:sound";

export class AudioKit {
  private voice: HTMLAudioElement | undefined;
  private music: HTMLAudioElement | undefined;
  private track = Math.floor(Math.random() * MUSIC.length);

  /** The soundtrack: the studio's tracks, played one after another, quietly, under everything else. */
  private startMusic(): void {
    if (this.music) return;
    const music = new Audio();
    music.volume = MUSIC_VOLUME;
    music.addEventListener("ended", () => this.nextTrack());
    this.music = music;
    this.playTrack();
  }

  private fadeTimer: number | undefined;

  /** Glides the music to a new level over about half a second, so it never cuts in or out. */
  private fadeMusic(level: number): void {
    window.clearInterval(this.fadeTimer);
    this.fadeTimer = window.setInterval(() => {
      const music = this.music;
      if (!music) return;
      const gap = level - music.volume;
      if (Math.abs(gap) < 0.01) {
        music.volume = level;
        window.clearInterval(this.fadeTimer);
        this.fadeTimer = undefined;
      } else {
        music.volume = Math.min(1, Math.max(0, music.volume + gap * 0.25));
      }
    }, 50);
  }

  private playTrack(): void {
    const music = this.music;
    if (!music) return;
    music.src = `${import.meta.env.BASE_URL}music/${MUSIC[this.track]!.file}.mp3`;
    if (!this.muted && this.musicOn) void music.play().catch(() => undefined);
  }

  /** Skips to the next track and returns its title. */
  nextTrack(): string {
    this.track = (this.track + 1) % MUSIC.length;
    this.playTrack();
    return MUSIC[this.track]!.title;
  }

  muted = false;
  // The player's sound settings (options menu), kept between visits. `muted` is the quick everything-off key.
  musicOn = true;
  effectsOn = true;
  announcerOn = true;

  constructor() {
    this.loadSettings();
  }

  /** Reads the saved sound settings. */
  loadSettings(): void {
    try {
      const saved = JSON.parse(window.localStorage.getItem(SOUND_KEY) ?? "null") as { music?: unknown; effects?: unknown; announcer?: unknown } | null;
      if (!saved) return;
      this.musicOn = saved.music !== false;
      this.effectsOn = saved.effects !== false;
      this.announcerOn = saved.announcer !== false;
    } catch {
      // Unreadable settings: everything stays on.
    }
  }

  /** Turns the music, the sound effects or the announcer on or off, and remembers it. */
  setChannel(channel: "music" | "effects" | "announcer", on: boolean): void {
    if (channel === "music") this.musicOn = on;
    else if (channel === "effects") this.effectsOn = on;
    else this.announcerOn = on;
    try {
      window.localStorage.setItem(SOUND_KEY, JSON.stringify({ music: this.musicOn, effects: this.effectsOn, announcer: this.announcerOn }));
    } catch {
      // Without storage the choice lasts for this visit.
    }
    if (!on && channel === "announcer") this.voice?.pause();
    this.setMuted(this.muted);
  }
  private ctx: AudioContext | undefined;
  private master: GainNode | undefined;
  private noiseBuffer: AudioBuffer | undefined;
  private heartbeatTimer: number | undefined;
  private crowd: GainNode | undefined;

  /** Must be called from a user gesture. Safe to call repeatedly. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      this.ctx = new Ctor();
    } catch {
      return;
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted || !this.effectsOn ? 0 : 0.6;
    this.master.connect(this.ctx.destination);
    const length = this.ctx.sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const channel = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) channel[i] = Math.random() * 2 - 1;
    this.startCrowd();
    this.startMusic();
    this.loadSamples();
  }

  private readonly samples: Record<string, AudioBuffer> = {};

  /** Decodes the recorded effects once, so they can be played the instant they are needed. */
  private loadSamples(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    for (const [name, url] of Object.entries(SFX)) {
      const bytes = url.startsWith("data:")
        ? Promise.resolve(Uint8Array.from(atob(url.slice(url.indexOf(",") + 1)), (c) => c.charCodeAt(0)).buffer)
        : fetch(url).then((response) => response.arrayBuffer());
      void bytes
        .then((data) => ctx.decodeAudioData(data))
        .then((buffer) => {
          this.samples[name] = buffer;
        })
        .catch(() => undefined);
    }
  }

  /** Plays a recorded effect. False if it is not there (not loaded yet, or no such file), so the caller can fall back. */
  private sample(name: string, volume: number, rate = 1): boolean {
    const { ctx, master } = this;
    const buffer = this.samples[name];
    if (!ctx || !master || !buffer) return false;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(master);
    source.start();
    return true;
  }

  private hitCount = 0;

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(muted || !this.effectsOn ? 0 : 0.6, this.ctx.currentTime, 0.02);
    if (this.music) {
      if (muted || !this.musicOn) this.music.pause();
      else void this.music.play().catch(() => undefined);
    }
  }

  private tone(freq: number, duration: number, type: OscillatorType, volume: number, slideTo?: number, delay = 0): void {
    const { ctx, master } = this;
    if (!ctx || !master) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  private noise(duration: number, freq: number, q: number, volume: number, sweepTo?: number, delay = 0, attack = 0.01): void {
    const { ctx, master, noiseBuffer } = this;
    if (!ctx || !master || !noiseBuffer) return;
    const t = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(freq, t);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t + duration);
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    source.connect(filter).connect(gain).connect(master);
    source.start(t);
    source.stop(t + duration + 0.05);
  }

  private startCrowd(): void {
    const { ctx, master, noiseBuffer } = this;
    if (!ctx || !master || !noiseBuffer) return;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 700;
    this.crowd = ctx.createGain();
    this.crowd.gain.value = 0.035;
    source.connect(filter).connect(this.crowd).connect(master);
    source.start();
  }

  /** 0 = hushed (clutch moment), 1 = normal murmur. */
  setCrowdLevel(level: number): void {
    if (this.crowd && this.ctx) this.crowd.gain.setTargetAtTime(0.008 + 0.03 * level, this.ctx.currentTime, 0.3);
  }

  blip(): void {
    this.tone(880, 0.06, "square", 0.08);
  }
  select(): void {
    this.tone(520, 0.07, "square", 0.1);
    this.tone(1040, 0.1, "square", 0.1, undefined, 0.06);
  }
  start(): void {
    [392, 523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.14, "square", 0.11, undefined, i * 0.07));
  }
  /** Rising pips for spin-back, falling for roll. */
  spinTap(taps: number): void {
    this.tone(taps > 0 ? 500 + taps * 180 : 500 + taps * 90, 0.09, "square", 0.13);
  }
  // Swing, strike, putt and cup use the studio's recordings; the synthesised versions below them
  // are only heard if a recording has not loaded.
  swing(power: number): void {
    if (this.sample("swing", 0.35 + 0.45 * power, 0.9 + 0.25 * power)) return;
    this.noise(0.22, 500, 1.2, 0.12 + 0.2 * power, 3200);
  }
  hit(power: number, putter: boolean): void {
    if (putter) {
      if (this.sample("putt", 0.5 + 0.4 * power)) return;
      this.tone(1400, 0.05, "triangle", 0.2);
      return;
    }
    // Full swings take the loud strikes in turn; chips and half shots take the softer ones.
    this.hitCount += 1;
    const full = power > 0.55;
    if (this.sample(full ? `hit-full-${(this.hitCount % 4) + 1}` : `hit-soft-${(this.hitCount % 3) + 1}`, full ? 0.75 + 0.25 * power : 0.5 + 0.5 * power)) return;
    this.noise(0.09, 2600, 0.7, 0.35 + 0.4 * power);
    this.tone(190, 0.16, "sine", 0.4 + 0.3 * power, 70);
    if (power > 0.9) this.tone(95, 0.3, "sawtooth", 0.18, 40);
  }
  bounce(strength: number): void {
    this.tone(150, 0.09, "sine", Math.min(0.3, 0.08 + strength * 0.25), 80);
  }
  splash(): void {
    this.noise(0.7, 1800, 0.6, 0.45, 300);
    this.tone(240, 0.3, "sine", 0.2, 60);
  }
  /** The ball going into leaves: a soft, falling hiss. */
  rustle(): void {
    this.noise(0.35, 5200, 0.8, 0.28, 1800, 0, 0.01);
    this.noise(0.2, 3000, 1.2, 0.16, 1200, 0.12, 0.01);
  }

  /** The ball on wood or rock: a hard, hollow knock. */
  knock(): void {
    this.tone(430, 0.09, "triangle", 0.4, 220);
    this.noise(0.04, 1800, 2, 0.35, 900, 0, 0.002);
  }

  /** The ball rattling the flagstick: a bright metallic ring over a dull knock. */
  clank(): void {
    this.tone(2350, 0.22, "triangle", 0.22, 2250);
    this.tone(3620, 0.14, "sine", 0.12, 3500);
    this.noise(0.03, 3000, 2, 0.3, 1800, 0, 0.002);
    this.tone(240, 0.08, "sine", 0.25, 160);
  }

  /** The ball dropping into the cup: a hollow knock on the liner, then a short rattle as it settles at the bottom. */
  cup(): void {
    if (this.sample("cup", 0.9)) return;
    const knocks = [0, 0.1, 0.17, 0.22, 0.255, 0.28];
    knocks.forEach((delay, i) => {
      const level = 0.5 * Math.pow(0.62, i);
      // The click of ball on plastic, and the cup ringing underneath it.
      this.noise(0.035, 2300 - i * 120, 2.5, level, 1500, delay, 0.002);
      this.tone(640 - i * 28, 0.07, "sine", level * 0.7, 420, delay);
      this.tone(205, 0.11, "sine", level * 0.55, 150, delay);
    });
  }
  cheer(level: number): void {
    this.noise(1.6 + level, 1100, 0.5, 0.12 + 0.16 * level, 2000, 0, 0.25);
    this.noise(1.2 + level, 2600, 0.8, 0.05 + 0.08 * level, 3400, 0.1, 0.3);
  }
  groan(): void {
    this.noise(0.9, 420, 1.2, 0.18, 200, 0, 0.15);
    this.tone(180, 0.5, "sawtooth", 0.07, 110);
  }
  fanfare(tier: number): void {
    const notes = tier >= 2 ? [523, 659, 784, 1046, 1318, 1568] : tier === 1 ? [523, 659, 784, 1046] : [523, 659];
    notes.forEach((f, i) => this.tone(f, 0.2, "square", 0.12, undefined, i * 0.09));
  }
  sad(): void {
    [392, 349, 311, 262].forEach((f, i) => this.tone(f, 0.22, "triangle", 0.14, undefined, i * 0.16));
  }
  ignite(): void {
    this.noise(1.1, 300, 0.5, 0.4, 5000, 0, 0.5);
    this.tone(110, 1.0, "sawtooth", 0.16, 880);
  }

  setHeartbeat(on: boolean): void {
    if (on === (this.heartbeatTimer !== undefined)) return;
    // Under the heartbeat the music drops to a murmur, and comes back when the moment has passed.
    this.fadeMusic(on ? MUSIC_HUSHED : MUSIC_VOLUME);
    if (!on) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = undefined;
      return;
    }
    const beat = (): void => {
      this.tone(62, 0.16, "sine", 0.7, 40);
      this.tone(56, 0.18, "sine", 0.55, 36, 0.24);
    };
    beat();
    this.heartbeatTimer = window.setInterval(beat, 900);
  }

  /**
   * Announcer line. Plays the recorded take for the line if there is one in
   * assets/vo (named as in docs/script.md); otherwise the line is shown on
   * screen only. There is no synthetic voice.
   */
  say(text: string): void {
    if (this.muted || !this.announcerOn) return;
    const url = VOICE[voiceFile(text)];
    if (!url) return;
    try {
      this.voice?.pause();
      this.voice = new Audio(url);
      void this.voice.play().catch(() => undefined);
    } catch {
      // A missing or blocked clip must never stop play.
    }
  }

  /** The announcer's welcome on the start screen (assets/vo/title-intro): the studio's own recording. */
  intro(): void {
    if (this.muted || !this.announcerOn) return;
    const url = VOICE["title-intro"];
    if (!url) return;
    try {
      this.voice?.pause();
      this.voice = new Audio(url);
      void this.voice.play().catch(() => undefined);
    } catch {
      // A missing or blocked clip must never stop play.
    }
  }

  dispose(): void {
    this.setHeartbeat(false);
    window.clearInterval(this.fadeTimer);
    void this.ctx?.close();
  }
}
