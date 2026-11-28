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
  eagles: number;
  holeScores: number[]; // score to par per hole, most recent last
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
  holeScores: [],
};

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

export function nickname(c: CareerStats): string {
  if (c.holes < 3) return "THE ROOKIE";
  const a = attributes(c);
  const ranked: [string, number][] = [
    ["THE BOMBER", a.power],
    ["THE SURGEON", a.accuracy],
    ["THE FLAG HUNTER", a.ballControl],
    ["THE ESCAPE ARTIST", a.recovery],
    ["THE CLOSER", a.putting],
    ["THE METRONOME", a.consistency],
  ];
  ranked.sort((x, y) => y[1] - x[1]);
  return ranked[0]?.[0] ?? "THE ROOKIE";
}

const KEY = "arcade-golf-career-v1";

export function loadCareer(initials: string): CareerStats {
  try {
    const raw = window.localStorage.getItem(`${KEY}:${initials}`);
    if (raw) return { ...EMPTY_CAREER, ...(JSON.parse(raw) as Partial<CareerStats>) };
  } catch {
    // Storage can be unavailable; the career is then per-session.
  }
  return { ...EMPTY_CAREER, holeScores: [] };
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
