/**
 * Skills: the golfer's build. Every golfer starts with 1 in each of six skills and 3 points to
 * spend; another point comes with every 1,500 rep earned over a career (rep spent in the Pro Shop
 * still counts). Each skill runs from 1 to 10.
 *
 * Unlike the performance ratings (career.ts, shown as "form"), skills change the ball. They do it
 * openly: every effect is a fixed number shown on the card, applied to the shot's inputs before the
 * engine sees them (or, for Recovery, passed to it as ShotContext.lieReliefMil). Level 1 is the
 * game as it always played, so a golfer with no points spent hits exactly the shots they did
 * before skills existed. See DECISIONS D-43.
 */
import type { SwingOutcome } from "./swing";

export const SKILLS = ["power", "accuracy", "ballControl", "recovery", "putting", "consistency"] as const;
export type Skill = (typeof SKILLS)[number];
export type Build = Record<Skill, number>;

export const SKILL_LABELS: Record<Skill, string> = {
  power: "POWER",
  accuracy: "ACCURACY",
  ballControl: "BALL CONTROL",
  recovery: "RECOVERY",
  putting: "PUTTING",
  consistency: "CONSISTENCY",
};

export const MAX_LEVEL = 10;
export const START_POINTS = 3;
export const REP_PER_POINT = 1500;

/** What each skill gives at level 10 (it grows evenly from nothing at level 1). */
export const AT_TEN = {
  /** Power: extra carry on full shots, as a share of the club's full carry. */
  carry: 0.08,
  /** Accuracy: how much less a mis-hit full shot is pushed and curved. */
  straighter: 0.3,
  /** Ball Control: how much more the chosen draw or fade bends, and the strike point bites or runs. */
  shaping: 0.4,
  /** Ball Control: how much more the roll and spin put on in the air do. */
  airSpin: 0.3,
  /** Recovery: share of a bad lie's loss taken back (rough and sand). */
  lieRelief: 0.4,
  /** Putting: how much less a pulled or pushed putt is off line. */
  puttLine: 0.35,
  /** Consistency: how much less distance a poor strike loses. */
  strike: 0.35,
};

export const STARTER_BUILD: Build = { power: 1, accuracy: 1, ballControl: 1, recovery: 1, putting: 1, consistency: 1 };

const level = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? Math.max(1, Math.min(MAX_LEVEL, Math.round(value))) : 1);

/** A build from whatever was stored (a career's `skills`, in SKILLS order): anything missing or odd is level 1. */
export function buildOf(stored: unknown): Build {
  const list = Array.isArray(stored) ? stored : [];
  const build = { ...STARTER_BUILD };
  SKILLS.forEach((skill, i) => (build[skill] = level(list[i])));
  return build;
}

/** A build as it is stored on the career. */
export const storedBuild = (build: Build): number[] => SKILLS.map((skill) => build[skill]);

/** Points a golfer has had in all: the starting three, and one per 1,500 rep earned. */
export const pointsEarned = (repEarned: number): number => START_POINTS + Math.floor(Math.max(0, repEarned) / REP_PER_POINT);
export const pointsSpent = (build: Build): number => SKILLS.reduce((sum, skill) => sum + build[skill] - 1, 0);
/** Points still to spend (never below nothing, even for a build stored before the rules changed). */
export const pointsLeft = (build: Build, repEarned: number): number => Math.max(0, pointsEarned(repEarned) - pointsSpent(build));
/** The career rep total at which the next point comes. */
export const nextPointAt = (repEarned: number): number => (Math.floor(Math.max(0, repEarned) / REP_PER_POINT) + 1) * REP_PER_POINT;

/** 0 at level 1, 1 at level 10. */
export const share = (lvl: number): number => (level(lvl) - 1) / (MAX_LEVEL - 1);

/** Power: extra carry in metres on a full shot with a club whose full carry is `fullCarry` metres. */
export const powerCarry = (build: Build, fullCarry: number): number => fullCarry * AT_TEN.carry * share(build.power);
/** Ball Control: multiplier on the chosen shape and strike point, and on spin put on in the air. */
export const shapingScale = (build: Build): number => 1 + AT_TEN.shaping * share(build.ballControl);
export const airSpinScale = (build: Build): number => 1 + AT_TEN.airSpin * share(build.ballControl);
/** Recovery: lie relief for the engine, 0–1000. */
export const lieRelief = (build: Build): number => Math.round(1000 * AT_TEN.lieRelief * share(build.recovery));

/**
 * The swing as the skills shape it: Accuracy (full shots) or Putting (putts) shrinks the errors in
 * the path and the face, and Consistency shrinks what a poor strike costs. A clean, straight swing is
 * left as it is.
 */
export function shapeSwing(outcome: SwingOutcome, build: Build, putter: boolean): SwingOutcome {
  const line = 1 - (putter ? AT_TEN.puttLine * share(build.putting) : AT_TEN.straighter * share(build.accuracy));
  const strike = 1 - AT_TEN.strike * share(build.consistency);
  return {
    powerMil: outcome.powerMil,
    pathCdeg: Math.round(outcome.pathCdeg * line),
    faceCdeg: Math.round(outcome.faceCdeg * line),
    strikeMil: Math.round(1000 - (1000 - outcome.strikeMil) * strike),
  };
}

const pct = (x: number): string => `${Math.round(x * 100)}%`;

/** What a skill gives at a level, as written on the card. */
export function skillNote(skill: Skill, lvl: number): string {
  const s = share(lvl);
  if (s === 0)
    return {
      power: "SPEND TO HIT IT FURTHER",
      accuracy: "SPEND FOR STRAIGHTER MIS-HITS",
      ballControl: "SPEND FOR MORE SHAPE AND SPIN",
      recovery: "SPEND TO ESCAPE ROUGH AND SAND",
      putting: "SPEND FOR TRUER PUTTS",
      consistency: "SPEND SO BAD STRIKES COST LESS",
    }[skill];
  switch (skill) {
    case "power":
      return `+${(AT_TEN.carry * s * 100).toFixed(1)}% CARRY`;
    case "accuracy":
      return `MIS-HITS CURVE ${pct(AT_TEN.straighter * s)} LESS`;
    case "ballControl":
      return `+${pct(AT_TEN.shaping * s)} SHAPE · +${pct(AT_TEN.airSpin * s)} SPIN`;
    case "recovery":
      return `${pct(AT_TEN.lieRelief * s)} LESS LOST FROM ROUGH AND SAND`;
    case "putting":
      return `PUTTS ${pct(AT_TEN.puttLine * s)} TRUER`;
    case "consistency":
      return `BAD STRIKES LOSE ${pct(AT_TEN.strike * s)} LESS`;
  }
}
