/**
 * Procedurally drawn pixel art: every sprite in the game is generated here,
 * pixel by pixel, so the look is original and nothing is imported.
 *
 * Style rules (16-bit arcade): small canvases, a handful of flat colours per
 * sprite, ordered dithering instead of smooth shading, and a hard black
 * outline around every cut-out.
 */
type RGB = readonly [number, number, number];

/** 4×4 Bayer matrix, values 0–15. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const bayer = (x: number, y: number): number => ((BAYER[(y & 3) * 4 + (x & 3)] ?? 0) + 0.5) / 16;

/** Small deterministic generator so sprites are identical on every load. */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0), s / 4294967296);
}

class Sprite {
  readonly data: Uint8ClampedArray;
  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.data = new Uint8ClampedArray(width * height * 4);
  }
  set(x: number, y: number, c: RGB): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const k = (y * this.width + x) * 4;
    this.data[k] = c[0];
    this.data[k + 1] = c[1];
    this.data[k + 2] = c[2];
    this.data[k + 3] = 255;
  }
  solid(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
    return (this.data[(y * this.width + x) * 4 + 3] ?? 0) > 0;
  }
  rect(x: number, y: number, w: number, h: number, c: RGB): void {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c);
  }
  /** Black outline on every empty pixel that touches a filled one. */
  outline(c: RGB = [8, 8, 16]): void {
    const edge: [number, number][] = [];
    for (let y = 0; y < this.height; y++)
      for (let x = 0; x < this.width; x++)
        if (!this.solid(x, y) && (this.solid(x - 1, y) || this.solid(x + 1, y) || this.solid(x, y - 1) || this.solid(x, y + 1))) edge.push([x, y]);
    for (const [x, y] of edge) this.set(x, y, c);
  }
  toCanvas(): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    canvas.width = this.width;
    canvas.height = this.height;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const image = ctx.createImageData(this.width, this.height);
      image.data.set(this.data);
      ctx.putImageData(image, 0, 0);
    }
    return canvas;
  }
}

/** Dithered fill across any number of tones, dark to light. Light comes from the upper left. */
function shade(x: number, y: number, light: number, tones: readonly RGB[]): RGB {
  const t = Math.min(0.999, Math.max(0, light + (bayer(x, y) - 0.5) * (0.9 / tones.length)));
  return tones[Math.floor(t * tones.length)] ?? tones[0]!;
}

const OUTLINE: RGB = [18, 30, 22];

/** Natural foliage ramps, dark to light: deciduous, conifer, olive scrub. */
const LEAVES: readonly (readonly RGB[])[] = [
  [
    [22, 48, 28],
    [34, 72, 36],
    [52, 98, 44],
    [80, 128, 56],
    [118, 158, 76],
  ],
  [
    [16, 40, 34],
    [24, 60, 44],
    [36, 84, 54],
    [56, 108, 66],
    [88, 136, 84],
  ],
  [
    [50, 58, 30],
    [74, 84, 40],
    [102, 112, 54],
    [134, 142, 74],
    [168, 172, 100],
  ],
];
const BARK: readonly RGB[] = [
  [46, 32, 22],
  [74, 52, 34],
  [104, 76, 50],
  [136, 104, 72],
];

/** A broad-crowned tree: an irregular canopy of overlapping clumps on a forked trunk. */
export function drawOakSprite(seed: number): HTMLCanvasElement {
  const s = new Sprite(64, 80);
  const rand = lcg(seed * 7919 + 13);
  for (let y = 46; y < 79; y++) {
    const w = y > 72 ? 5 : 3;
    for (let x = 32 - w; x < 32 + w; x++) s.set(x, y, shade(x, y, (x - 28) / 9, BARK));
  }
  const clumps: [number, number, number][] = [[32, 26, 17]];
  for (let i = 0; i < 9; i++) clumps.push([14 + rand() * 36, 12 + rand() * 30, 7 + rand() * 7]);
  const tones = LEAVES[seed % 2 === 0 ? 0 : 1]!;
  for (let y = 1; y < 58; y++) {
    for (let x = 1; x < 63; x++) {
      let depth = -1;
      let lift = 0;
      for (const [cx, cy, r] of clumps) {
        const d = Math.hypot(x - cx, (y - cy) * 1.08) / r;
        if (d < 1 && 1 - d > depth) {
          depth = 1 - d;
          lift = (cy - y) / r; // top of a clump catches the light
        }
      }
      if (depth < 0) continue;
      if (depth < 0.12 && rand() < 0.35) continue; // ragged edge
      const light = 0.42 + lift * 0.3 - (x - 32) / 90 - (y - 26) / 80 + depth * 0.12;
      s.set(x, y, shade(x, y, light, tones));
    }
  }
  s.outline(OUTLINE);
  return s.toCanvas();
}

/** A conifer: drooping tiers that narrow to a point. */
export function drawPineSprite(seed: number): HTMLCanvasElement {
  const s = new Sprite(64, 80);
  const rand = lcg(seed * 104729 + 7);
  for (let y = 66; y < 79; y++) for (let x = 30; x < 34; x++) s.set(x, y, shade(x, y, (x - 29) / 5, BARK));
  const tones = LEAVES[1]!;
  const tiers = 6;
  for (let tier = 0; tier < tiers; tier++) {
    const top = 2 + tier * 10;
    const bottom = top + 18;
    const half = 6 + tier * 3.6;
    for (let y = top; y < bottom && y < 70; y++) {
      const f = (y - top) / (bottom - top);
      const w = Math.round(f * half + (rand() - 0.5) * 2) + 1;
      for (let x = 32 - w; x < 32 + w; x++) {
        const light = 0.5 - (x - 32) / (half * 2.2) - f * 0.45 + (tier % 2) * 0.05;
        s.set(x, y, shade(x, y, light, tones));
      }
    }
  }
  s.outline(OUTLINE);
  return s.toCanvas();
}

/** A saguaro-style cactus with one or two arms. */
export function drawCactusSprite(seed: number): HTMLCanvasElement {
  const s = new Sprite(64, 80);
  const rand = lcg(seed * 31337 + 3);
  const tones: readonly RGB[] = [
    [30, 62, 40],
    [44, 88, 54],
    [64, 116, 68],
    [98, 148, 90],
  ];
  const column = (cx: number, top: number, bottom: number, w: number): void => {
    for (let y = top; y < bottom; y++) {
      const round = y < top + w ? Math.round(w - Math.sqrt(Math.max(0, w * w - (y - top - w) * (y - top - w)))) : 0;
      for (let x = cx - w + round; x < cx + w - round; x++) {
        const rib = (x - cx + 20) % 3 === 0 ? -0.18 : 0;
        s.set(x, y, shade(x, y, 0.55 - (x - cx) / (w * 2.4) + rib, tones));
      }
    }
  };
  column(32, 10, 79, 6);
  const arms = 1 + Math.floor(rand() * 2);
  for (let i = 0; i < arms; i++) {
    const side = i === 0 ? -1 : 1;
    const elbow = 38 + Math.floor(rand() * 14);
    const reach = 13 + Math.floor(rand() * 4);
    for (let x = 0; x < reach; x++) for (let y = elbow; y < elbow + 7; y++) s.set(32 + side * (6 + x), y, shade(32 + side * x, y, 0.45, tones));
    column(32 + side * (6 + reach), elbow - 16 - Math.floor(rand() * 8), elbow + 7, 4);
  }
  s.outline(OUTLINE);
  return s.toCanvas();
}

/** Low desert scrub, or a boulder. */
export function drawScrubSprite(seed: number, rock: boolean): HTMLCanvasElement {
  const s = new Sprite(64, 80);
  const rand = lcg(seed * 2749 + 5);
  const tones: readonly RGB[] = rock
    ? [
        [96, 62, 44],
        [136, 90, 62],
        [176, 122, 86],
        [208, 158, 116],
      ]
    : LEAVES[2]!;
  const clumps: [number, number, number][] = [];
  for (let i = 0; i < (rock ? 3 : 7); i++) clumps.push([16 + rand() * 32, 56 + rand() * 14, (rock ? 12 : 7) + rand() * 7]);
  for (let y = 36; y < 79; y++) {
    for (let x = 1; x < 63; x++) {
      let depth = -1;
      let lift = 0;
      for (const [cx, cy, r] of clumps) {
        const d = Math.hypot(x - cx, y - cy) / r;
        if (d < 1 && 1 - d > depth) {
          depth = 1 - d;
          lift = (cy - y) / r;
        }
      }
      if (depth < 0) continue;
      if (!rock && depth < 0.15 && rand() < 0.4) continue;
      s.set(x, y, shade(x, y, 0.45 + lift * 0.35 - (x - 32) / 100, tones));
    }
  }
  s.outline(rock ? [40, 24, 18] : OUTLINE);
  return s.toCanvas();
}

/** A puffy cumulus cloud, flat-bottomed, lit from above. */
export function drawCloudSprite(seed: number): HTMLCanvasElement {
  const s = new Sprite(96, 40);
  const rand = lcg(seed * 977 + 1);
  const tones: readonly RGB[] = [
    [176, 190, 214],
    [206, 216, 232],
    [232, 238, 246],
    [255, 255, 255],
  ];
  const puffs: [number, number, number][] = [];
  for (let i = 0; i < 8; i++) puffs.push([14 + rand() * 68, 20 + rand() * 8, 7 + rand() * 9]);
  for (let y = 1; y < 34; y++) {
    for (let x = 1; x < 95; x++) {
      let depth = -1;
      let lift = 0;
      for (const [cx, cy, r] of puffs) {
        const d = Math.hypot(x - cx, (y - cy) * 1.25) / r;
        if (d < 1 && 1 - d > depth) {
          depth = 1 - d;
          lift = (cy - y) / r;
        }
      }
      if (depth < 0 || y > 30) continue;
      s.set(x, y, shade(x, y, 0.5 + lift * 0.5, tones));
    }
  }
  return s.toCanvas();
}

const SHIRTS: RGB[] = [
  [230, 40, 40],
  [250, 210, 30],
  [40, 110, 240],
  [250, 250, 250],
  [40, 190, 90],
  [240, 120, 30],
  [190, 60, 220],
  [30, 30, 60],
];
const SKINS: RGB[] = [
  [244, 196, 150],
  [200, 140, 96],
  [140, 92, 60],
  [250, 214, 176],
  [96, 62, 42],
];
const HAIR: RGB[] = [
  [30, 22, 18],
  [90, 56, 24],
  [220, 180, 70],
  [200, 200, 205],
  [150, 40, 30],
];

/**
 * A strip of spectators, two animation frames stacked vertically:
 * top half standing, bottom half arms raised. Tiles horizontally.
 */
export function drawCrowdStrip(): HTMLCanvasElement {
  const people = 16;
  const pw = 12;
  const fh = 36;
  const s = new Sprite(people * pw, fh * 2);
  const rand = lcg(77);
  const tone = (c: RGB, k: number): RGB => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
  for (let p = 0; p < people; p++) {
    const shirt = SHIRTS[Math.floor(rand() * SHIRTS.length)]!;
    const skin = SKINS[Math.floor(rand() * SKINS.length)]!;
    const hair = HAIR[Math.floor(rand() * HAIR.length)]!;
    const hat = rand() < 0.45 ? SHIRTS[Math.floor(rand() * SHIRTS.length)]! : null;
    const legs: RGB = rand() < 0.5 ? [52, 58, 92] : [150, 132, 96];
    const tall = Math.floor(rand() * 4);
    for (let frame = 0; frame < 2; frame++) {
      const x = p * pw;
      const y = frame * fh + 7 - tall + (frame === 1 ? -2 : 0);
      const foot = frame * fh + fh;
      // head, lit from the left
      s.rect(x + 4, y, 5, 6, skin);
      s.rect(x + 7, y + 1, 2, 5, tone(skin, 0.78));
      s.rect(x + 4, y, 5, 2, hat ?? hair);
      if (hat) s.rect(x + 3, y + 2, 7, 1, tone(hat, 0.7));
      // torso
      s.rect(x + 2, y + 6, 8, 11, shirt);
      s.rect(x + 7, y + 6, 3, 11, tone(shirt, 0.68));
      s.rect(x + 2, y + 6, 2, 11, tone(shirt, 1.18));
      // arms
      if (frame === 0) {
        s.rect(x + 1, y + 7, 2, 8, tone(shirt, 0.9));
        s.rect(x + 9, y + 7, 2, 8, tone(shirt, 0.6));
        s.rect(x + 1, y + 15, 2, 2, skin);
        s.rect(x + 9, y + 15, 2, 2, tone(skin, 0.78));
      } else {
        s.rect(x + 1, y - 3, 2, 10, skin);
        s.rect(x + 9, y - 3, 2, 10, tone(skin, 0.78));
      }
      // legs
      s.rect(x + 3, y + 17, 6, foot - (y + 17), legs);
      s.rect(x + 6, y + 17, 3, foot - (y + 17), tone(legs, 0.7));
    }
  }
  s.outline([14, 14, 22]);
  return s.toCanvas();
}

export interface HorizonStyle {
  /** Far range: shadow and lit colours. */
  far: [RGB, RGB];
  /** Near band (treeline, dunes or scrub): shadow and lit colours. */
  near: [RGB, RGB];
  /** How tall the far range stands, 0–1, and how jagged it is. */
  farHeight: number;
  farPeaks: number;
  nearHeight: number;
  /** Flat-topped mesas instead of peaks. */
  mesas: boolean;
}

/** Distant ridges and a nearer band, as a tiling silhouette for the horizon. */
export function drawHorizonStrip(style: HorizonStyle): HTMLCanvasElement {
  const w = 256;
  const h = 64;
  const s = new Sprite(w, h);
  const rand = lcg(4242);
  const ridge = (count: number, base: number, amp: number, flat: boolean): number[] => {
    const pts = Array.from({ length: count + 1 }, () => rand());
    pts[count] = pts[0]!; // tile seamlessly
    return Array.from({ length: w }, (_, x) => {
      const f = (x / w) * count;
      const i = Math.floor(f);
      let t = f - i;
      if (flat) t = t < 0.35 ? 0 : t > 0.65 ? 1 : (t - 0.35) / 0.3; // plateaus with steep sides
      const e = t * t * (3 - 2 * t);
      return base - ((pts[i] ?? 0) + ((pts[i + 1] ?? 0) - (pts[i] ?? 0)) * e) * amp;
    });
  };
  const far = ridge(style.farPeaks, 44, 40 * style.farHeight, style.mesas);
  const near = ridge(13, 56, 18 * style.nearHeight, false);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      if (y >= (near[x] ?? 0)) {
        const lit = bayer(x, y) < 0.3 + ((y - (near[x] ?? 0)) / 30) * 0.2;
        s.set(x, y, lit ? style.near[1] : style.near[0]);
      } else if (y >= (far[x] ?? 0)) {
        const depth = (y - (far[x] ?? 0)) / 30;
        const slope = (far[Math.min(w - 1, x + 2)] ?? 0) - (far[x] ?? 0);
        s.set(x, y, bayer(x, y) < 0.3 + depth * 0.35 - slope * 0.08 ? style.far[1] : style.far[0]);
      }
    }
  }
  return s.toCanvas();
}

/** The player's portrait: a big-headed golfer in a cap, drawn at 32×32. */
export function drawPortrait(): HTMLCanvasElement {
  const s = new Sprite(32, 32);
  const skin: readonly [RGB, RGB, RGB] = [
    [170, 108, 70],
    [224, 160, 112],
    [250, 204, 160],
  ];
  const red: readonly [RGB, RGB, RGB] = [
    [150, 20, 24],
    [220, 44, 36],
    [255, 110, 80],
  ];
  const gold: readonly [RGB, RGB, RGB] = [
    [190, 130, 10],
    [250, 200, 30],
    [255, 240, 130],
  ];
  // shoulders
  for (let y = 24; y < 32; y++) for (let x = 4; x < 28; x++) if (Math.hypot((x - 16) / 13, (y - 33) / 10) < 1) s.set(x, y, shade(x, y, 0.6 - (x - 10) / 30, red));
  // head
  for (let y = 6; y < 27; y++) for (let x = 6; x < 26; x++) if (Math.hypot((x - 16) / 9.5, (y - 16) / 10.5) < 1) s.set(x, y, shade(x, y, 0.75 - (x - 9) / 26 - (y - 8) / 50, skin));
  // cap and brim
  for (let y = 3; y < 13; y++) for (let x = 5; x < 27; x++) if (Math.hypot((x - 16) / 10.5, (y - 13) / 10) < 1) s.set(x, y, shade(x, y, 0.8 - (x - 8) / 26, gold));
  s.rect(15, 12, 14, 2, gold[1]);
  s.rect(15, 14, 13, 1, gold[0]);
  // eyes, brows, grin
  const ink: RGB = [16, 12, 24];
  s.rect(11, 16, 2, 3, ink);
  s.rect(19, 16, 2, 3, ink);
  s.rect(11, 16, 1, 1, [255, 255, 255]);
  s.rect(19, 16, 1, 1, [255, 255, 255]);
  s.rect(11, 22, 10, 1, ink);
  s.rect(12, 23, 8, 2, [255, 255, 255]);
  s.rect(12, 25, 8, 1, ink);
  s.outline();
  return s.toCanvas();
}
