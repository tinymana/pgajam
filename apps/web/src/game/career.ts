/**
 * Session career stats and the attribute dots they drive.
 *
 * As the brief requires, dots describe what the player has actually done;
 * they never change the physics. This is a local, lightweight stand-in for
 * the persistent career tracker (Phase 4).
 */
export interface CareerStats {
  rounds: number;
  holes: number;
  totalToPar: number;
  bestRoundToPar: number | null;
  longestDrive: number; // yards
  driveCount: number;
  driveTotal: number;
  fairwayChances: number;
  fairwaysHit: number;
  greensInRegulation: number;
  putts: number;
  recoveryChances: number;
  recoveries: number;
  birdies: number;
  /** Two under par. (Saves from before albatrosses were counted separately may include them here.) */
  eagles: number;
  albatrosses: number;
  holesInOne: number;
  pars: number;
  bogeys: number;
  /** Double bogey or worse. */
  doubles: number;
  /** Longest putt holed, in feet. */
  longestPutt: number;
  /** Perfect swings, ever. They earn the Touch trait (traits.ts). */
  perfects: number;
  holeScores: number[]; // score to par per hole, most recent last
  /** One number per finished round, most recent last, at most twenty: see roundDifferential. */
  differentials: number[];
  /** The golfer's skill build, one level per skill in skills.ts's SKILLS order (read it with buildOf). */
  skills: number[];
}

export const EMPTY_CAREER: CareerStats = {
  rounds: 0,
  holes: 0,
  totalToPar: 0,
  bestRoundToPar: null,
  longestDrive: 0,
  driveCount: 0,
  driveTotal: 0,
  fairwayChances: 0,
  fairwaysHit: 0,
  greensInRegulation: 0,
  putts: 0,
  recoveryChances: 0,
  recoveries: 0,
  birdies: 0,
  eagles: 0,
  albatrosses: 0,
  holesInOne: 0,
  pars: 0,
  bogeys: 0,
  doubles: 0,
  longestPutt: 0,
  perfects: 0,
  holeScores: [],
  differentials: [],
  skills: [1, 1, 1, 1, 1, 1],
};

// --- Handicap index ----------------------------------------------------------------
//
// A golfer's overall ranking number, in the spirit of the World Handicap System but sized for
// arcade rounds of three, six or nine holes. Lower is better; better than scratch shows as "+".

/**
 * What one round says about a golfer: strokes over par, scaled up to eighteen holes, and eased
 * by a stroke and a half for each step the course is harder than average (difficulty 3 of 5).
 */
export function roundDifferential(toPar: number, holes: number, difficulty: number): number {
  return (toPar * 18) / Math.max(1, holes) - (difficulty - 3) * 1.5;
}

/** Rounds needed before an index is given. */
export const INDEX_ROUNDS = 3;

/**
 * The handicap index: of the last twenty rounds, the best two in every five are averaged and
 * taken at 96%. Null until INDEX_ROUNDS rounds have been played.
 */
export function handicapIndex(c: CareerStats): number | null {
  const recent = c.differentials.slice(-20);
  if (recent.length < INDEX_ROUNDS) return null;
  const best = [...recent].sort((a, b) => a - b).slice(0, Math.max(1, Math.ceil(recent.length * 0.4)));
  const index = (best.reduce((a, b) => a + b, 0) / best.length) * 0.96;
  return Math.max(-9.9, Math.min(54, Math.round(index * 10) / 10));
}

/** How an index is written: "12.4", or "+2.4" for a golfer better than scratch. */
export function formatIndex(index: number | null): string {
  if (index === null) return "—";
  return index < 0 ? `+${(-index).toFixed(1)}` : index.toFixed(1);
}

const PHOTO_KEY = "teejam:photo";

/** The golfer's own profile picture, as a small JPEG data address, or null. Kept on this device only. */
export function loadPhoto(initials: string): string | null {
  try {
    const value = window.localStorage.getItem(`${PHOTO_KEY}:${initials}`);
    return value && value.startsWith("data:image/") ? value : null;
  } catch {
    return null;
  }
}

export function savePhoto(initials: string, photo: string | null): void {
  try {
    if (photo) window.localStorage.setItem(`${PHOTO_KEY}:${initials}`, photo);
    else window.localStorage.removeItem(`${PHOTO_KEY}:${initials}`);
  } catch {
    // Storage full or unavailable: the picture then lasts for this visit only.
  }
}

export interface Attributes {
  power: number;
  accuracy: number;
  ballControl: number;
  recovery: number;
  putting: number;
  consistency: number;
}

const dots = (value: number): number => Math.max(1, Math.min(10, Math.round(value)));
/** Pull a rating toward the middle until there is enough evidence behind it. */
const settle = (rating: number, samples: number, needed: number): number => (rating * samples + 5 * needed) / (samples + needed);
const scale = (value: number, low: number, high: number): number => 1 + (9 * (value - low)) / (high - low);

/** Ten-dot ratings from demonstrated performance. New players start in the middle. */
export function attributes(c: CareerStats): Attributes {
  const rookie = 5;
  const avgDrive = c.driveCount ? c.driveTotal / c.driveCount : 0;
  let spread = 0;
  if (c.holeScores.length >= 3) {
    const mean = c.holeScores.reduce((a, b) => a + b, 0) / c.holeScores.length;
    spread = Math.sqrt(c.holeScores.reduce((a, b) => a + (b - mean) * (b - mean), 0) / c.holeScores.length);
  }
  return {
    power: c.driveCount ? dots(settle(scale(avgDrive * 0.6 + c.longestDrive * 0.4, 190, 300), c.driveCount, 2)) : rookie,
    accuracy: c.fairwayChances ? dots(settle(scale(c.fairwaysHit / c.fairwayChances, 0.15, 0.95), c.fairwayChances, 4)) : rookie,
    ballControl: c.holes ? dots(settle(scale(c.greensInRegulation / c.holes, 0.1, 0.9), c.holes, 6)) : rookie,
    recovery: c.recoveryChances ? dots(settle(scale(c.recoveries / c.recoveryChances, 0.1, 0.8), c.recoveryChances, 4)) : rookie,
    putting: c.holes ? dots(settle(scale(2.6 - c.putts / c.holes, 0, 1.3), c.holes, 6)) : rookie,
    consistency: c.holeScores.length >= 3 ? dots(settle(scale(2.2 - spread, 0, 1.9), c.holeScores.length, 6)) : rookie,
  };
}

/** What a golfer is best at, which names them and gives them a small edge. */
export type Strength = "power" | "accuracy" | "ballControl" | "recovery" | "putting" | "consistency" | "touch" | "vision";

export interface Identity {
  /** Null for a rookie, who has not played enough to have a strength. */
  strength: Strength | null;
  nickname: string;
  /** The edge their strength gives them, as written on the card. Empty for a rookie. */
  buff: string;
}

/**
 * The edges, as numbers, so the game and the card cannot disagree. See DECISIONS D-32: unlike the
 * attribute dots themselves, a golfer's leading strength does change play, by a small fixed amount.
 */
export const BUFF = {
  /** The Bomber: extra carry on full shots, yards. */
  powerYards: 5,
  /** The Surgeon and Silk Hands: sweet spot this many times wider. */
  sweet: 1.1,
  /** The Flag Hunter: roll and spin put on in the air count for this much more. */
  spin: 1.15,
  /** The Escape Artist: sweet spot this many times wider from rough and sand. */
  recoverySweet: 1.25,
  /** The Closer and The Owl: the putting line reaches this much further (as a share of the way to the hole). */
  line: 0.15,
  /** The Metronome: the click meter's accuracy sweep runs at this share of its speed. */
  meter: 0.9,
};

const IDENTITIES: Record<Strength, { nickname: string; buff: string }> = {
  power: { nickname: "THE BOMBER", buff: `+${BUFF.powerYards} YDS CARRY` },
  accuracy: { nickname: "THE SURGEON", buff: "+10% SWEET SPOT" },
  ballControl: { nickname: "THE FLAG HUNTER", buff: "+15% ROLL AND SPIN" },
  recovery: { nickname: "THE ESCAPE ARTIST", buff: "+25% SWEET SPOT FROM ROUGH AND SAND" },
  putting: { nickname: "THE CLOSER", buff: "LONGER PUTTING LINE" },
  consistency: { nickname: "THE METRONOME", buff: "10% SLOWER CLICK METER" },
  touch: { nickname: "SILK HANDS", buff: "+10% SWEET SPOT" },
  vision: { nickname: "THE OWL", buff: "LONGER PUTTING LINE" },
};

/**
 * Who a golfer is: their best rating names them and gives them its edge. The six attribute dots
 * are out of ten; Touch is out of ten and Vision out of five (counted double), so all eight can
 * be compared. A tie goes to the one listed first. Needs three holes played.
 */
export function identity(c: CareerStats, touch: number, vision: number): Identity {
  if (c.holes < 3) return { strength: null, nickname: "THE ROOKIE", buff: "" };
  const a = attributes(c);
  const ranked: [Strength, number][] = [
    ["power", a.power],
    ["accuracy", a.accuracy],
    ["ballControl", a.ballControl],
    ["recovery", a.recovery],
    ["putting", a.putting],
    ["consistency", a.consistency],
    ["touch", touch],
    ["vision", vision * 2],
  ];
  let best = ranked[0]!;
  for (const entry of ranked) if (entry[1] > best[1]) best = entry;
  return { strength: best[0], ...IDENTITIES[best[0]] };
}

const KEY = "arcade-golf-career-v1";

/** A career from whatever was stored (on the device or the server): anything missing starts at nothing. */
export function careerFrom(stored: unknown): CareerStats {
  const career: CareerStats = { ...EMPTY_CAREER, holeScores: [], differentials: [], skills: [...EMPTY_CAREER.skills] };
  if (typeof stored !== "object" || stored === null) return career;
  const given = stored as Record<string, unknown>;
  // Only fields a career has, and only of the kind it has them, are taken.
  for (const key of Object.keys(career) as (keyof CareerStats)[]) {
    const value = given[key];
    const mine = career[key];
    if (Array.isArray(mine) ? Array.isArray(value) : value !== undefined && (typeof value === typeof mine || mine === null || value === null)) (career as unknown as Record<string, unknown>)[key] = value;
  }
  return career;
}

export function loadCareer(initials: string): CareerStats {
  try {
    const raw = window.localStorage.getItem(`${KEY}:${initials}`);
    if (raw) return careerFrom(JSON.parse(raw));
  } catch {
    // Storage can be unavailable; the career is then per-session.
  }
  return { ...EMPTY_CAREER, holeScores: [], differentials: [], skills: [...EMPTY_CAREER.skills] };
}

export function saveCareer(initials: string, career: CareerStats): void {
  try {
    window.localStorage.setItem(`${KEY}:${initials}`, JSON.stringify(career));
  } catch {
    // Ignore: see loadCareer.
  }
}

export interface BoardEntry {
  initials: string;
  toPar: number;
  strokes: number;
}

const BOARD_KEY = "arcade-golf-board-v1";

/** Best rounds played on this machine, for the attract screen. */
export function loadBoard(): BoardEntry[] {
  try {
    const raw = window.localStorage.getItem(BOARD_KEY);
    if (raw) return JSON.parse(raw) as BoardEntry[];
  } catch {
    // No storage: the board simply starts empty.
  }
  return [];
}

export function saveBoard(board: BoardEntry[]): void {
  try {
    window.localStorage.setItem(BOARD_KEY, JSON.stringify(board));
  } catch {
    // Ignore: see loadBoard.
  }
}
