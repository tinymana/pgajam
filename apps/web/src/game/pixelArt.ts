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

/** Three-tone dithered fill: light from the upper left. */
function shade(x: number, y: number, light: number, tones: readonly [RGB, RGB, RGB]): RGB {
  const t = light + (bayer(x, y) - 0.5) * 0.45;
  return t > 0.62 ? tones[2] : t > 0.3 ? tones[1] : tones[0];
}

const LEAF_TONES: readonly (readonly [RGB, RGB, RGB])[] = [
  [
    [14, 74, 38],
    [30, 122, 48],
    [86, 184, 64],
  ],
  [
    [18, 86, 60],
    [28, 132, 78],
    [70, 190, 110],
  ],
];
const TRUNK: readonly [RGB, RGB, RGB] = [
  [70, 40, 22],
  [112, 68, 34],
  [150, 98, 52],
];

/** A round-crowned tree: clustered blobs of foliage on a trunk. */
export function drawOakSprite(seed: number): HTMLCanvasElement {
  const s = new Sprite(48, 64);
  const rand = lcg(seed);
  for (let y = 40; y < 63; y++) for (let x = 21; x < 27; x++) s.set(x, y, shade(x, y, (x - 20) / 7, TRUNK));
  const blobs: [number, number, number][] = [[24, 22, 15]];
  for (let i = 0; i < 6; i++) blobs.push([12 + rand() * 24, 12 + rand() * 24, 7 + rand() * 6]);
  const tones = LEAF_TONES[seed % LEAF_TONES.length]!;
  for (let y = 1; y < 50; y++) {
    for (let x = 1; x < 47; x++) {
      let best = -1;
      for (const [bx, by, br] of blobs) {
        const d = Math.hypot(x - bx, y - by) / br;
        if (d < 1) best = Math.max(best, 1 - d);
      }
      if (best < 0) continue;
      const light = 0.55 - (x - 24) / 60 - (y - 22) / 44 + best * 0.25;
      s.set(x, y, shade(x, y, light, tones));
    }
  }
  s.outline();
  return s.toCanvas();
}

/** A conifer: stacked triangular tiers. */
export function drawPineSprite(seed: number): HTMLCanvasElement {
  const s = new Sprite(48, 64);
  for (let y = 52; y < 63; y++) for (let x = 22; x < 26; x++) s.set(x, y, shade(x, y, (x - 21) / 5, TRUNK));
  const tones = LEAF_TONES[(seed + 1) % LEAF_TONES.length]!;
  const tiers: [number, number, number][] = [
    [2, 22, 9],
    [14, 36, 14],
    [28, 54, 19],
  ];
  for (const [top, bottom, half] of tiers) {
    for (let y = top; y < bottom; y++) {
      const w = Math.round(((y - top) / (bottom - top)) * half) + 1;
      for (let x = 24 - w; x < 24 + w; x++) {
        const light = 0.5 - (x - 24) / (half * 1.6) - ((y - top) / (bottom - top)) * 0.35;
        s.set(x, y, shade(x, y, light, tones));
      }
    }
  }
  s.outline();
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
  const pw = 8;
  const fh = 24;
  const s = new Sprite(people * pw, fh * 2);
  const rand = lcg(77);
  for (let p = 0; p < people; p++) {
    const shirt = SHIRTS[Math.floor(rand() * SHIRTS.length)]!;
    const skin = SKINS[Math.floor(rand() * SKINS.length)]!;
    const hair = HAIR[Math.floor(rand() * HAIR.length)]!;
    const dark: RGB = [shirt[0] * 0.6, shirt[1] * 0.6, shirt[2] * 0.6];
    const tall = Math.floor(rand() * 3);
    for (let frame = 0; frame < 2; frame++) {
      const x = p * pw;
      const y = frame * fh + 5 - tall + (frame === 1 ? -1 : 0);
      // head
      s.rect(x + 2, y + 1, 4, 4, skin);
      s.rect(x + 2, y, 4, 2, hair);
      // torso
      s.rect(x + 1, y + 5, 6, 8, shirt);
      s.rect(x + 5, y + 5, 2, 8, dark);
      // arms: down at the sides, or thrown up
      if (frame === 0) {
        s.rect(x, y + 6, 1, 5, shirt);
        s.rect(x + 7, y + 6, 1, 5, dark);
      } else {
        s.rect(x, y, 1, 6, skin);
        s.rect(x + 7, y, 1, 6, skin);
      }
      // legs down to the bottom of the frame
      s.rect(x + 1, y + 13, 6, frame * fh + fh - (y + 13), [36, 40, 70]);
    }
  }
  s.outline();
  return s.toCanvas();
}

/** Distant ridges and treeline, as a tiling silhouette for the horizon. */
export function drawHorizonStrip(): HTMLCanvasElement {
  const w = 256;
  const h = 64;
  const s = new Sprite(w, h);
  const rand = lcg(4242);
  const ridge = (count: number, base: number, amp: number): number[] => {
    const pts = Array.from({ length: count + 1 }, () => rand());
    pts[count] = pts[0]!; // tile seamlessly
    return Array.from({ length: w }, (_, x) => {
      const f = (x / w) * count;
      const i = Math.floor(f);
      const t = f - i;
      const e = t * t * (3 - 2 * t);
      return base - ((pts[i] ?? 0) + ((pts[i + 1] ?? 0) - (pts[i] ?? 0)) * e) * amp;
    });
  };
  const far = ridge(5, 40, 34);
  const near = ridge(11, 54, 16);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      if (y >= (near[x] ?? 0)) {
        const lit = bayer(x, y) < 0.3 + ((y - (near[x] ?? 0)) / 30) * 0.2;
        s.set(x, y, lit ? [34, 112, 60] : [20, 82, 50]);
      } else if (y >= (far[x] ?? 0)) {
        const depth = (y - (far[x] ?? 0)) / 30;
        s.set(x, y, bayer(x, y) < 0.25 + depth * 0.5 ? [120, 150, 214] : [86, 112, 190]);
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
