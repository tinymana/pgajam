import { SERVER, createTeeTime, myTeeTimes, openTeeTime, scoreTeeTime, skinsCard, skinsClose, type Skins, type TeeTime, type TeeTimeSummary, answerChallenge, board, challenges, changePin, feetInches, myPhoto, pinBoard, pinClaim, pinFinish, pinStart, profile, resume, saveProfile, outcome, postScore, reconcile, roundStart, saveHeld, dailyFinish, dailyStart, driveBoard, driveFinish, puttBoard, puttClaim, puttFinish, puttStart, wagerBack, wagerBoard, wagerStake, type WagerBoard, type WagerGame, type DailyBoard, type DriveBoard, type PuttBoard, online, ping, type OnlineGolfer, sendChallenge, setPhoto as sendPhoto, signIn, type BoardRow, type Challenge, type PinBoard, type RoundToBeat, type Save, type Server } from "./account";
import {
  BIOMES,
  CLUBS,
  ENGINE_VERSION,
  NO_MOMENTUM,
  Rng,
  SURFACE,
  SURFACE_NAMES,
  applyShot,
  bearingCdeg,
  buildLoop,
  courseYards,
  demoCourse,
  rangeLayout,
  rangeTerrain,
  puttingTerrain,
  distance,
  fullCarry,
  generateCourseSteps,
  GENERATOR_VERSION,
  hashString,
  isIceCold,
  momentumAfterHole,
  momentumAfterShot,
  momentumSweetScale,
  momentumCarryBonus,
  momentumLevel,
  planShot,
  puttDistance,
  scoreName,
  simulateShot,
  startHole,
  suggestClub,
  targetAlong,
  units,
  type BiomeId,
  type Club,
  type GeneratedCourse,
  type Environment,
  type HoleData,
  type HoleState,
  type MomentumLevel,
  type MomentumState,
  type Point2,
  type ShotInput,
  type ShotContext,
  type ShotEvent,
  type ShotResult,
  type Terrain,
} from "@pgajam/engine";
import { AudioKit } from "./audio";
import { BUFF, EMPTY_CAREER, attributes, careerFrom, formatIndex, handicapIndex, identity, loadBoard, loadCareer, loadPhoto, roundDifferential, type Identity, saveBoard, saveCareer, savePhoto, type Attributes, type BoardEntry, type CareerStats } from "./career";
import { pickLine, type LineKind } from "./lines";
import { SKY_SUN, SceneView } from "./SceneView";
import { Store } from "./store";
import { ClickMeter, SwingTracker, type SwingOutcome, isPerfect, readSwing } from "./swing";
import { loadVault, saveVault, type VaultEntry } from "./vault";
import { DAILY_HOLE, DAILY_NAMES, DRIVE_ACE, PUTT_ENTRY, PUTT_MIN_FEET, driveScore, gustOf, puttScore, puttShown, rangeOf, weeklyWind, type DailyKind } from "./dailies";
import { SKILLS, SKILL_LABELS, airSpinScale, buildOf, freeLeft, lieRelief, nextPrice, pointsSpent, powerCarry, shapeSwing, shapingScale, skillNote, storedBuild, type Build } from "./skills";

import { ITEMS, SLOTS, ballColor, ballTile, buy, cupLight, dropFor, equip, lineColor, owns, patternShop, newLocker, repairLocker, wardrobe, weekEnds, weekOf, type Item, type Loadout, type Locker, type Rarity, type Slot } from "./locker";

import { touchLevel, touchMeterSpeed, touchSweet, visionLevel, visionShare, type TraitLevel } from "./traits";
export type Phase = "loading" | "title" | "initials" | "pin" | "rival" | "card" | "menu" | "pinDone" | "locker" | "generating" | "intro" | "aim" | "flight" | "holeOut" | "summary" | "error";

declare const __BUILD__: string;

export type MenuId = "title" | "lobby" | "biome" | "course" | "vault" | "board" | "options" | "duels" | "pin" | "pause" | "play" | "compete" | "daily" | "dailyBoard" | "puttBet" | "puttBetAmount" | "dayStake" | "setupSex" | "setupHand" | "setupBody" | "setupRep" | "teeStart" | "teeLength" | "teeSkins" | "teeTime";
export interface MenuItem {
  label: string;
  /** On a panel menu: drawn as a small button under the panels instead of a panel (options). */
  small?: boolean;
  /** A count to flag on the item (dares waiting). */
  badge?: number;
  /** The picture for a panel menu, by name (see the panel art in Overlay). */
  art?: string;
  /** On the card menus (multiplayer, closest to the pin): whose row it is, for their picture. */
  who?: string;
  photo?: string | null;
  /** A short tag at the row's left: a rank, or DARE / WAITING / WON / LOST. */
  chip?: string;
  tone?: "gold" | "good" | "bad" | "plain";
  /** The row's figure, at its right. */
  score?: string;
  /** A line about the item, shown on the lobby's panels. */
  about?: string;
  detail?: string;
}
/** The locker's sections: this week's drop, then one per slot. */
export type LockerTab = Slot | "drop" | "patterns";
export interface LockerHud {
  slot: LockerTab;
  slots: { id: LockerTab; label: string }[];
  items: { id: string; name: string; price: number; owned: boolean; equipped: boolean; swatch: string[]; rarity: Rarity | null; kind: string; tile: number | null; gear: string | null }[];
  /** This week's drop: its name and how long it has left. Shown on the drop's tab. */
  drop: { name: string; left: string } | null;
  index: number;
  rep: number;
  /** What pressing the button does to the highlighted item. */
  action: string;
  canAct: boolean;
  /** The wheel's colour, while the colour-wheel aim line is highlighted and owned. */
  wheel: string | null;
}
export interface MenuState {
  id: MenuId;
  title: string;
  subtitle: string;
  items: MenuItem[];
  index: number;
  /** A picture for the screen: on the course screen, a photograph of the course itself. */
  image?: string;
}
export type Tone = "good" | "bad" | "fire" | "ice" | "big" | "neutral";
/** The skins antes a tee time can be played for (rep a hole). */
const SKINS_ANTES = [10, 25, 50, 100];
/** Rep for fixing a pitch mark on the green. */
const PITCH_MARK_REP = 50;
/** The challenges' names on the wager screens. */
const WAGER_NAMES: Record<WagerGame, string> = { pin: "CLOSEST TO THE PIN", drive: "LONGEST DRIVE", putt: "LONG PUTT" };
/** Set once a golfer has been through the first-time setup on this device. */
const SETUP_KEY = "teejam:setup";
/** The golfers' portraits, for the first-time setup's pick. */
const BODY_THUMBS = import.meta.glob<string>("../assets/gear/thumb/body-*.jpg", { eager: true, import: "default" });
/** Where the lifetime count of pitch marks fixed is kept (the easter egg). */
const MARKS_KEY = "teejam:marksFixed";
const MARK_LINES = ["PITCH MARK FIXED! KARMA +1", "GREENKEEPER APPROVED", "PITCH MARK FIXED! THE GREEN THANKS YOU", "SMOOTH AS GLASS"];
/** The golfer's portrait expressions, in atlas order (four across, three down). */
export const FACES = ["idle", "excited", "fire", "triumphant", "shocked", "angry", "focus", "palm", "wink", "defeated", "smug", "worried"] as const;
export type Face = (typeof FACES)[number];
const BAD_FACES: Face[] = ["angry", "palm", "shocked"];
const GOOD_FACES: Face[] = ["excited", "wink", "smug"];

export interface Callout {
  id: number;
  text: string;
  tone: Tone;
}

/** An online leaderboard as the screens show it. `rows` is null until it arrives; `offline` when it could not be had. */
export interface Leaders {
  course: string;
  name: string;
  week: boolean;
  rows: BoardRow[] | null;
  offline: boolean;
}

export interface HudState {
  phase: Phase;
  backend: string;
  engineVersion: string;
  error: string | null;
  /** Something went wrong behind the scenes (an uncaught error): shown small, for players to screenshot and report. */
  fault: string | null;
  /** When this copy of the game was built (UTC), for reports. */
  build: string;
  initials: string;
  /** The PIN screen: how many digits are in, and what to say. Null when it is not up. */
  pin: { digits: number; busy: boolean; message: string; offline: boolean; title: string } | null;
  /** The tag the golfer is signed in as, or null when playing on this device only. */
  account: string | null;
  /** The online board for the course just played (or being looked at). Null when there is no server. */
  leaders: Leaders | null;
  /** Choosing who to challenge: the tag typed so far and what to say. Null when that screen is not up. */
  /** The name (or tee time code) being typed in. `code`: a tee time's 4 digits rather than a friend's tag. */
  rival: { tag: string; busy: boolean; message: string; round: string; code: boolean } | null;
  /** Dares from other golfers waiting to be played. */
  dares: number;
  /** How the contest shot just played came out. Null except right after one. */
  pinResult: { title: string; note: string; line: string } | null;
  /** A line under the scoreboard while a contest shot is being played (closest to the pin). */
  contest: string | null;
  /** The challenge being played, or just finished, for the HUD and the final screen. */
  duel: { rival: string; rivalStrokes: number; rivalToPar: number; result: "won" | "lost" | "tied" | null } | null;
  nickname: string;
  /** The edge the golfer's leading strength gives them, as text. Empty for a rookie. */
  buff: string;
  /** Performance ratings ("form"): what the golfer has shown. They do not change the ball. */
  attributes: Attributes;
  /** The skill build (skills.ts): spent points, which do change the ball. */
  skills: { rows: { id: string; label: string; level: number; note: string; price: number | null; canTakeBack: boolean }[]; free: number; index: number };
  career: CareerStats;
  /** Earned traits: Touch (sweet spot) and Vision (putting line). */
  touch: TraitLevel;
  vision: TraitLevel;
  /** The golfer's handicap index as written on the card, or a dash before it is established. */
  handicap: string;
  /** The golfer's own profile picture (a data address), if they have added one. */
  photo: string | null;
  courseName: string;
  roundNumber: number;
  holeNumber: number;
  holeCount: number;
  par: number;
  holeYards: number;
  strokes: number;
  pars: number[];
  scores: (number | null)[];
  totalToPar: number;
  clubName: string;
  clubCarryYards: number;
  /** Every club in the bag with its full carry (0 for the putter), and which is in hand: for the club picker. */
  clubs: { name: string; carry: number }[];
  clubIndex: number;
  /** Yards to the pin, for marking the club that carries about that far. */
  toPinYards: number;
  isPutter: boolean;
  /** Which club picture to show. */
  clubKind: "driver" | "iron" | "wedge" | "putter";
  lie: string;
  toPin: string;
  elevation: string;
  /** Screen position of the distance tag above the flag, in percent; −1 when there is none to show. */
  pinTagX: number;
  pinTagY: number;
  windMph: number;
  /** Degrees clockwise from "straight ahead" that the wind is blowing toward. 0 = helping. */
  windRelative: number;
  swingStage: "idle" | "back" | "forward";
  swingBack: number;
  meterStage: "idle" | "power" | "accuracy";
  meterPower: number;
  meterAccuracy: number;
  /** Shot shaping held on the arrow keys: x −1 (draw) to 1 (fade), y −1 (roll) to 1 (spin). */
  spinX: number;
  spinY: number;
  /** True once power is set and the arrow keys are shaping the shot. */
  shaping: boolean;
  /** True while the hole flyover is playing. */
  flyover: boolean;
  /** True while the controls list is showing. */
  help: boolean;
  /** In-air spin taps on the current shot: −3 (full roll) to 3 (full spin back). */
  airSpin: number;
  /** True while the ball is in the air and taps still count. */
  airSpinOpen: boolean;
  topView: boolean;
  powerReadout: string;
  /** Rep total, and pop-ups for rep just earned. */
  rep: number;
  /** All the rep ever earned; `rep` is what is left to spend. */
  repEarned: number;
  /** Rep earned on the hole being played, shown on the hole-out card. */
  holeRep: number;
  /** The locker room screen, when it is open. */
  locker: LockerHud | null;
  popups: { id: number; text: string; why: string }[];
  /** Yards of a big drive being celebrated; 0 otherwise. */
  driveSplash: number;
  /** Sand or water being thrown across the screen, and a number that changes each time it starts. */
  screenFx: "sand" | "water" | null;
  screenFxId: number;
  /** Where the pin's distance sits on the power gauge, 0 to 1; −1 when out of reach. */
  powerTarget: number;
  /** What a full swing gives for this shot, as text. */
  powerFull: string;
  momentum: MomentumLevel;
  iceCold: boolean;
  boostOn: boolean;
  callout: Callout | null;
  /** The expression on the golfer's portrait right now. */
  face: Face;
  /** The stamp shown right after a swing. */
  stamp: "perfect" | "whoops" | null;
  /** Counts perfect swings this session: each new one flares the gauge gold (the overlay times the burst itself). */
  perfectBurst: number;
  /**
   * How the last swing was made, shown for a few seconds after it: where the push went
   * (-1 hard left to +1 hard right, 0 straight), how clean the strike was, and a line saying so.
   */
  swingRead: { path: number; strike: number; power: number; verdict: string; perfect: boolean } | null;
  /** Half-width of the accuracy sweet spot, 0 to 1. Wider while On Fire. */
  sweet: number;
  /** Full swings left On Fire. */
  fireShots: number;
  /** Perfect swings in a row. */
  perfectStreak: number;
  golfer3d: boolean;
  ticker: string | null;
  clutch: boolean;
  muted: boolean;
  holeOutTitle: string;
  holeOutDetail: string;
  holeOutTone: Tone;
  /** Local high-score board for the attract screen. */
  board: BoardEntry[];
  /** The menu on screen, if any. */
  menu: MenuState | null;
  /** False until the first key or click on the title screen. */
  titleAwake: boolean;
  /** Progress line while a course is being generated. */
  generating: string;
  biomeName: string;
}

const { YARD } = units;
const DEG = Math.PI / 180;
const yards = (m: number): number => m / YARD;
/** A fresh, short, typeable course seed. */
const newSeed = (): string => Math.floor(Date.now() % 2176782336 ^ (Math.random() * 2176782336))
  .toString(36)
  .toUpperCase()
  .replace("-", "")
  .padStart(6, "0");
const feet = (m: number): number => m / 0.3048;

interface ActiveShot {
  result: ShotResult;
  input: ShotInput;
  club: Club;
  time: number;
  speed: number;
  nextEvent: number;
  fromSurface: number;
  ballHidden: boolean;
  hazardCalled: boolean;
  pendingLaunchLine: LineKind | null;
  /** Everything needed to re-resolve the shot when the player adds spin in the air. */
  ctx: ShotContext;
  airSpin: number;
  /** When the ball first lands; in-air taps count until then. */
  landTime: number;
  /**
   * How this shot is filmed. Most are chased from behind. Now and then a longer shot cuts to a
   * camera waiting down the hole ("landing"), beside the pin ("green"), or off to one side ("side").
   */
  cam: FlightCam;
  /** Where that fixed camera stands, once the cut has happened. */
  camAt: [number, number, number] | null;
}
export type FlightCam = "chase" | "landing" | "green" | "side";

export class Game {
  readonly store: Store<HudState>;
  private view!: SceneView;
  private terrain!: Terrain;
  private readonly audio = new AudioKit();
  private readonly tracker = new SwingTracker();
  private readonly meter = new ClickMeter();
  private readonly keys = new Set<string>();
  private disposed = false;
  private lastFrame = 0;

  private phase: Phase = "loading";
  private error: string | null = null;
  private initials = "";
  // Accounts (account.ts). With no server the PIN screen never comes up and nothing leaves the device.
  private server: Server | null = accountsOff() ? null : SERVER;
  private session: { tag: string; token: string } | null = null;
  private pin = "";
  private pinBusy = false;
  private pinMessage = "";
  /** The server could not be reached; Enter again plays on this device only. */
  private pinOffline = false;
  /** What the PIN screen is for: signing in, or changing the PIN (the old one, then the new one). */
  private pinMode: "signin" | "old" | "new" = "signin";
  private pinOld = "";
  private profileSaving = false;
  private profileUnsaved = false;
  private saving = false;
  private unsaved = false;
  private leaders: Leaders | null = null;
  // Challenges (multiplayer): the last round finished this visit can be sent to a friend to beat.
  private lastRound: RoundToBeat | null = null;
  private duels: Challenge[] | null = null;
  private duelsOffline = false;
  /** The challenge being played (or, on the final screen, just played). */
  private duel: Challenge | null = null;
  private duelResult: "won" | "lost" | "tied" | null = null;
  private rival = "";
  /** Typing a tee time's code rather than a friend's tag. */
  private rivalCode = false;
  /** The signed-in golfer's tee times (null until loaded); "setup" before the server has 0010. */
  private teeTimes: TeeTimeSummary[] | "setup" | null = null;
  /** The tee time on screen. */
  private teeTime: TeeTime | null = null;
  /** The tee time being played: its round goes on its board. */
  private teeActive: TeeTime | null = null;
  /** A tee time being started: its course is being built, then it gets its code. */
  private teeCreate: { loops: number[]; skins: number } | null = null;
  /** The holes picked for a new tee time, while its game (stroke play or skins) is chosen. */
  private teeLoops: number[] = [0];
  private teeBiome: BiomeId | undefined = undefined;
  // The weekly closest to the pin.
  private pinBoardNow: PinBoard | null = null;
  private pinOfflineNow = false;
  /** A contest shot is in play. */
  private pinActive = false;
  /** The shot in play counts toward the week (a try was spent on the server). */
  private pinCounts = false;
  private pinReturnAt = 0;
  /** A finger down during the flight: where it started, to tell a swipe from a tap when it lifts. */
  private flightTouch: { id: number; y: number } | null = null;
  /** The contest shot just played: centimetres from the hole (null: missed the green) and whether it counted. */
  private pinLast: { cm: number | null; counts: boolean } = { cm: null, counts: false };
  private rivalBusy = false;
  private rivalMessage = "";
  private career: CareerStats = { ...EMPTY_CAREER, holeScores: [], differentials: [], skills: [...EMPTY_CAREER.skills] };
  private roundNumber = 0;
  private roundRng = Rng.fromString("round");
  /** The server's ticket for this round's score (see account.ts roundStart). */
  private roundTicket: Promise<number | null> = Promise.resolve(null);
  /** The seed the round's wind and bad-lie luck come from; a challenge carries it, so both golfers get the same. */
  private roundSeed = "round";
  private scores: (number | null)[] = [];
  private holeIndex = 0;
  private holeState!: HoleState;
  private env: Environment = { airDensity: 1.225, windX: 0, windZ: 0 };
  private windMph = 0;
  private windBearing = 0;
  private momentum: MomentumState = NO_MOMENTUM;
  private boostOn = true;
  /** Raw pointer-lock mouse input. Off by default: plain dragging works everywhere, including embedded frames. */
  private rawMouse = false;
  /** A finger on the screen while aiming: where it started, and whether it has turned out to be an aiming drag. */
  private aimDrag: { id: number; x: number; y: number; last: number; on: boolean } | null = null;
  /** A finger put down on the golfer in the Pro Shop, which may turn out to be a swipe between sections. */
  private lockerTouch: { id: number; x: number; y: number } | null = null;
  private spinX = 0;
  private spinY = 0;
  /** When the clubhouse last asked how many pin tries are left. */
  private pinCheckedAt = -Infinity;
  /** Who else is online (signed in and playing in the last three minutes), as last fetched. */
  private onlineNow: OnlineGolfer[] = [];
  /** When this golfer last told the server they are here, and as whom. */
  private pingedAt = -Infinity;
  private pingedAs: string | null = null;
  /** Where the closest-to-the-pin screen was opened from, for its BACK. */
  /** The daily challenge being played: its tries so far, and whether it counts. */
  private challenge: { kind: DailyKind; counts: boolean; id: number | null; shot: number; points: number[]; score: number | null; note: string; spot?: { x: number; z: number } } | null = null;
  /** The daily challenges' boards as last read, and which one is open. */
  private dailyBoards: Partial<Record<DailyKind, DailyBoard>> = {};
  /** This week's Longest Drive board with where each drive stopped, and the range's world record. */
  private driveBoardNow: DriveBoard | null = null;
  /** This week's Long Putt: the pot, the board with where each was putted from, and the golfer's bets. */
  private puttBoardNow: PuttBoard | null = null;
  /** Long Putt: picking the spot before the putt (arrows or drag move the ball round the cup). */
  private spotPick = false;
  private spotDrag: { x: number; y: number } | null = null;
  private spotMoved = false;
  /** A brand-new golfer's first-time setup is under way (D-71): sex, hand, golfer, skill points, then how rep works. */
  private setupActive = false;
  private setupSex: "him" | "her" = "him";
  /** Each challenge's wagers: today's pot and this week's backing (0013). */
  private wagers: Partial<Record<WagerGame, WagerBoard>> = {};
  /** The challenge a bet or stake is being placed on. */
  private betGame: WagerGame = "putt";
  /** Long Putt: the golfer being backed, while the stake is chosen. */
  private betOn: string | null = null;
  /** This try's wind on the range: the week's, and how hard it gusts for this drive. */
  private driveWind: { base: number; mph: number } | null = null;
  private dailyOffline = false;
  /** The server answers but has no daily challenges yet: its 0008 update has not been run. */
  private dailyNotSetUp = false;
  private dailyKind: DailyKind = "drive";
  /** Where the swinging pointer last was, to measure its moves (see onPointerMove). */
  private swingAt: { id: number; x: number; y: number } | null = null;
  /** The skill highlighted on the player card. */
  private skillIndex = 0;
  /** Levels put on since the card was opened, newest last, with the rep each cost: these can be taken back. */
  private skillsPlaced: { skill: string; paid: number }[] = [];
  private topView = false;
  /** Controls list: hidden unless asked for with H, to keep the screen clear. */
  private help = false;
  /** Hole flyover in progress: metres travelled along the hole, and the hole's remaining length. */
  private flyover: { travelled: number; length: number; hold: number } | null = null;
  private clubIndex = 0;
  private aimDeg = 0;
  private previewDirty = true;
  private preview: Point2 = { x: 0, z: 0 };
  private shot: ActiveShot | null = null;
  private follow = 0; // golfer follow-through animation, 0..1
  private introTime = 0;
  private holeOutTime = 0;
  private orbit = 0;
  /** This hole was a birdie or better: the hole-out opens on the golfer celebrating. */
  private celebrating = false;
  private greenHitThisHole = false;
  private roundPutts = 0;
  private holeOut = { title: "", detail: "", tone: "neutral" as Tone };
  private ticker: string | null = null;
  private callout: Callout | null = null;
  private calloutUntil = 0;
  private readonly calloutQueue: { text: string; tone: Tone; speak: boolean }[] = [];
  private calloutId = 0;
  /** A reaction on the portrait, held briefly after each announcer call. */
  /** The PERFECT! / WHOOPS! stamp after a swing. */
  private stamp: "perfect" | "whoops" | null = null;
  private swingRead: { path: number; strike: number; power: number; verdict: string; perfect: boolean } | null = null;
  private swingReadUntil = 0;
  private stampUntil = 0;
  private perfectBursts = 0;
  private pendingMomentum = false;
  /** Sprite golfer, or the studio's 3D model (G switches). */
  private golfer3d = true;
  /** Putting: the camera is at the hole, looking back along the putt (Z switches). */
  private holeZoom = false;
  /** How long an aim key has been held, for easing the turn rate. */
  private aimHeld = 0;
  private screenFx: "sand" | "water" | null = null;
  private screenFxId = 0;
  private screenFxUntil = 0;
  private menuOpenedAt = 0;
  /** The previewed flight as x, y, z triplets; empty for putts. */
  private previewPath: number[] = [];
  /** Rep points, earned for good play and kept between visits. */
  private rep = readRep();
  private holeRep = 0;
  /** All the rep ever earned, which spending in the locker does not reduce. */
  private repEarned = readRepEarned(this.rep);
  private locker: Locker = readLocker();
  private lockerSlot: LockerTab = "drop";
  private lockerIndex = 0;
  /** A camera placed by a test, held until released. */
  private heldCamera: number[] | null = null;
  private photo: string | null = null;
  /** A flight camera chosen by a test, used for every shot until cleared. */
  private forcedCam: FlightCam | null = null;
  private popups: { id: number; text: string; why: string; until: number }[] = [];
  private popupId = 0;
  /** A big drive's distance, shown large for a moment. */
  private driveSplash = 0;
  private driveSplashUntil = 0;
  /** Power that reaches the pin (see updateNeeded), refreshed a moment after the aim or club settles. */
  private needed = 1.5;
  private neededStale = true;
  private neededAt = -1;
  /** Left-handed golfer; remembered between visits. L switches. */
  private leftHanded = readHanded();
  private appliedHanded: boolean | null = null;
  /** Where the distance tag sits, in percent of the screen; −1 when hidden. */
  private pinTagX = -1;
  private pinTagY = -1;
  private reaction: Face | null = null;
  private reactionUntil = 0;
  private clock = 0;
  private dirty = true;
  private board: BoardEntry[] = loadBoard();
  private vault: VaultEntry[] = loadVault();
  /** The generated course being played, or null for the built-in demo course. */
  private course: GeneratedCourse | null = null;
  /** The holes of the current round, in order: which loop and which hole within it. */
  private roundHoles: { loop: number; hole: number }[] = [{ loop: 0, hole: 0 }];
  private roundPars: number[] = [];
  private menu: MenuState | null = null;
  private titleAwake = false;
  private afterInitials: "lobby" | "card" | "vault" | "duels" = "lobby";
  private generation: { steps: Generator<unknown, GeneratedCourse, void>; seed: string; biome: BiomeId | undefined } | null = null;
  private generatingText = "";

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly forceWebGL: boolean,
  ) {
    this.store = new Store<HudState>(this.snapshot());
  }

  private fault: string | null = null;

  /** Records an uncaught error for the on-screen report (the first one; later ones are usually knock-on). */
  private noteFault(error: unknown): void {
    if (this.fault) return;
    const text = error instanceof Error ? `${error.name}: ${error.message} @ ${(error.stack ?? "").split("\n").slice(1, 3).join(" ").trim()}` : String(error);
    this.fault = `${this.phase}/${this.menu?.id ?? "-"} · ${text}`.slice(0, 260);
    console.error("Tee Jam fault:", error);
    this.publish();
  }

  async init(): Promise<void> {
    try {
      this.terrain = demoCourse();
      // ?detail=low draws the lightest models everywhere: for slow machines, and for the automated play-through.
      if (new URLSearchParams(window.location.search).get("detail") === "low") SceneView.detail = "low";
      this.view = await SceneView.create(this.canvas, this.terrain, this.forceWebGL);
    } catch (error) {
      this.phase = "error";
      this.error = error instanceof Error ? error.message : String(error);
      this.publish();
      return;
    }
    if (this.disposed) {
      this.view.dispose();
      return;
    }
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    this.canvas.addEventListener("pointermove", this.onPointerMove);
    this.canvas.addEventListener("pointerup", this.onPointerUp);
    this.canvas.addEventListener("pointercancel", this.onPointerUp);
    this.canvas.addEventListener("contextmenu", this.onContextMenu);
    this.applyLook();
    // One bad frame must not stop the game: a throw inside the loop is caught, noted on screen
    // (see fault) so it can be reported, and the next frame carries on.
    this.view.start((time) => {
      try {
        this.frame(time);
      } catch (error) {
        this.noteFault(error);
      }
    });
    window.addEventListener("error", (event) => this.noteFault(event.error ?? event.message));
    window.addEventListener("unhandledrejection", (event) => this.noteFault(event.reason));
    this.openMenu("title");
    this.resumeSession();
  }

  /** A golfer who signed in on this device before is signed in again without being asked. */
  private resumeSession(): void {
    const server = this.server;
    const saved = readSession();
    if (!server || !saved) return;
    this.initials = saved.tag;
    this.loadGolfer();
    void resume(server, saved.token).then((result) => {
      if (this.initials !== saved.tag || this.session) return;
      if (result.state === "ok") this.adopt(saved.tag, saved.token, result.save, false);
      else if (result.state === "gone") {
        // Signed out from elsewhere, or the PIN was changed: ask again, unless a round is already under way.
        writeSession(null);
        if (this.phase === "title") this.initials = "";
      }
      this.publish();
    });
  }

  /** Reads this device's copy of the golfer whose initials are in. */
  private loadGolfer(): void {
    this.career = loadCareer(this.initials);
    this.photo = loadPhoto(this.initials);
    // Heat lasts only for the round it was earned in.
    this.momentum = NO_MOMENTUM;
    this.applyTouch();
  }

  /** Signed in (just now, or picked back up): settle device against server, and keep the session for next visit. */
  private adopt(tag: string, token: string, server: Save, created: boolean): void {
    this.session = { tag, token };
    writeSession(this.session);
    const device: Save = { rep: this.rep, repEarned: this.repEarned, locker: this.locker };
    const kept = reconcile(device, server, created, readOwner(), tag);
    if (kept.keep === "server") {
      this.rep = kept.save.rep;
      this.repEarned = kept.save.repEarned;
      this.locker = repairLocker(kept.save.locker);
      writeRep(this.rep);
      writeRepEarned(this.repEarned);
      writeLocker(this.locker);
      this.applyLook();
    }
    writeOwner(tag);
    // Whichever copy won, the server ends up with it.
    this.sync();
    this.loadGolfer();
    this.syncPhoto();
    this.syncProfile();
    this.claimPin();
    this.claimPutt();
    this.checkDares();
  }

  /** On signing in: are any dares waiting? */
  private checkDares(): void {
    const server = this.server;
    const session = this.session;
    if (!server || !session) return;
    void myTeeTimes(server, session.token).then((rows) => {
      if (this.session !== session || rows === null) return;
      this.teeTimes = rows;
      if (this.menu?.id === "duels") this.openMenu("duels", this.menu.index);
      this.publish();
    });
    void challenges(server, session.token).then((rows) => {
      if (this.session !== session || rows === null) return;
      this.duels = rows;
      const waiting = rows.filter((row) => row.open && !row.sent);
      if (waiting.length > 0) this.say(waiting.length === 1 ? `${waiting[0]!.from} DARES YOU · SEE MULTIPLAYER` : `${waiting.length} DARES WAITING · SEE MULTIPLAYER`, "good", false);
      this.publish();
    });
  }

  /** Career and heat: whichever of device and server has played more holes is kept, and the other is brought level. */
  private syncProfile(): void {
    const server = this.server;
    const session = this.session;
    if (!server || !session) return;
    void profile(server, session.token).then((held) => {
      if (this.session !== session || held === null) return;
      const theirs = held.career === null ? null : careerFrom(held.career);
      // The server's career wins if it has more holes on it, or as many and more skill points spent.
      if (theirs && (theirs.holes > this.career.holes || (theirs.holes === this.career.holes && pointsSpent(buildOf(theirs.skills)) > pointsSpent(this.build)))) {
        this.career = theirs;
        saveCareer(this.initials, theirs);
        this.applyTouch();
        this.publish();
      } else if (!theirs || this.career.holes > theirs.holes || pointsSpent(this.build) > pointsSpent(buildOf(theirs.skills))) this.pushProfile();
    });
  }

  /** Sends career and heat to the server when signed in. */
  private pushProfile(): void {
    const server = this.server;
    const session = this.session;
    if (!server || !session) return;
    if (this.profileSaving) {
      this.profileUnsaved = true;
      return;
    }
    this.profileSaving = true;
    this.profileUnsaved = false;
    void saveProfile(server, session.token, this.career, this.momentum).then(() => {
      this.profileSaving = false;
      if (this.profileUnsaved) this.pushProfile();
    });
  }

  /** Signs out (or just lets someone else take the controls): the next golfer is asked for initials. */
  private signOut(): void {
    this.session = null;
    writeSession(null);
    this.initials = "";
    this.duels = null;
    this.say("SIGNED OUT", "neutral", false);
    this.openMenu("title");
  }

  dispose(): void {
    this.disposed = true;
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("pointercancel", this.onPointerUp);
    this.canvas.removeEventListener("contextmenu", this.onContextMenu);
    this.audio.dispose();
    this.view?.dispose();
  }

  // --- Derived values ----------------------------------------------------------

  private get hole(): HoleData {
    return this.terrain.course.holes[this.roundHoles[this.holeIndex]?.hole ?? 0]!;
  }
  private get club(): Club {
    return CLUBS[this.clubIndex]!;
  }
  private get ball(): Point2 {
    return this.holeState.ball;
  }
  /**
   * What a full swing means for this shot. When the pin is well inside the club's reach (every
   * putt, and chips and pitches), a full swing is scaled to one and a half times the distance to
   * the pin, so short shots use the whole gauge and can be judged finely. Otherwise a full swing
   * is the club's full power.
   *
   * span: the share of the club's full power a full swing gives. target: where on the gauge
   * (0 to 1) the power for the pin's distance sits, or −1 if the pin is out of reach.
   */
  private get powerSpan(): { span: number; target: number; reach: number } {
    const club = this.club;
    const needed = this.needed;
    const reachAt = (power: number): number => (club.putter ? puttDistance(power * 1000) : fullCarry(club) * Math.pow(power, 1.35));
    if (needed * 1.5 >= 1) return { span: 1, target: needed <= 1 ? needed : -1, reach: reachAt(1) };
    const span = Math.max(club.putter ? 0.1 : 0.22, needed * 1.5);
    return { span, target: needed / span, reach: reachAt(span) };
  }

  /** Which of the four club models (and pictures) the current club uses. */
  private get clubKind(): "driver" | "iron" | "wedge" | "putter" {
    const id = this.club.id;
    return this.club.putter ? "putter" : /^(pw|gw|sw|lw)$/.test(id) ? "wedge" : id.endsWith("w") ? "driver" : "iron";
  }
  private get fireActive(): boolean {
    return this.boostOn && momentumLevel(this.momentum) === "fire" && !this.club.putter;
  }
  private get aimCdeg(): number {
    let cdeg = Math.round(this.aimDeg * 100);
    cdeg -= 36000 * Math.floor(cdeg / 36000);
    return cdeg;
  }
  private get isClutch(): boolean {
    if (this.phase !== "aim" && this.phase !== "flight") return false;
    const club = this.shot?.club ?? this.club;
    if (!club.putter) return false;
    return this.holeState.strokes + 1 <= this.hole.par - 1 && distance(this.ball, this.hole.pin) < 9;
  }

  // --- Flow ----------------------------------------------------------------------

  // --- Menus ----------------------------------------------------------------------

  private openMenu(id: MenuId, at = 0): void {
    this.menuOpenedAt = this.clock;
    const course = this.course;
    let menu: MenuState;
    const dares = (this.duels ?? []).filter((row) => row.open && !row.sent).length;
    const skillPoints = freeLeft(this.build);
    const dailyLeft = this.session ? (this.pinBoardNow?.left ?? 0) + (this.puttBoardNow?.left ?? 0) + (this.dailyBoards.drive?.left ?? 0) : 0;
    // Signed in, the clubhouse checks how many of today's pin tries are left (once a minute at most).
    if (id === "lobby" && this.server && this.session && this.clock - this.pinCheckedAt > 60) {
      this.pinCheckedAt = this.clock;
      const session = this.session;
      const server = this.server;
      void Promise.all([pinBoard(server, session.token), puttBoard(server, session.token), driveBoard(server, session.token, rangeOf(weekOf(Date.now()))), online(server, session.token)]).then(([pin, putt, drive, here]) => {
        if (this.session !== session) return;
        if (here !== null) this.onlineNow = here === "setup" ? [] : here;
        if (pin) this.pinBoardNow = pin;
        if (putt && putt !== "setup") this.puttBoardNow = putt;
        if (drive && drive !== "setup") {
          this.dailyBoards.drive = drive;
          this.driveBoardNow = drive;
        }
        if (this.menu?.id === "lobby" && this.phase === "menu") this.openMenu("lobby", this.menu.index);
      });
    }
    if (id === "title") {
      // The start screen has nothing to choose: any key or tap goes in. Coming back to it (signing out,
      // EXIT) the sound is already allowed, so the welcome plays as it opens.
      menu = { id, title: "", subtitle: "", index: 0, items: [] };
      if (this.titleAwake) this.audio.intro();
    } else if (id === "lobby") {
      // The clubhouse: everything in the game is reached from here.
      menu = {
        id,
        title: "CLUBHOUSE",
        subtitle: `${this.initials} · ${this.who.nickname}`,
        index: at,
        items: [
          { label: "PLAY", art: "quick", detail: "QUICK PLAY · COURSE PORTAL · COURSE VAULT", about: "Straight to the first tee, a brand new nine, or a course you kept." },
          { label: "COMPETE", art: "duel", detail: this.onlineNow.length > 0 ? `${this.onlineNow.length} ONLINE NOW · DARE THEM` : "MULTIPLAYER · LEADERBOARD", about: "See who's online and dare them to beat your round, and see who is top.", ...(dares > 0 ? { badge: dares } : {}) },
          {
            label: "MY CAREER",
            art: "career",
            detail: skillPoints > 0 ? `${skillPoints} FREE SKILL POINT${skillPoints === 1 ? "" : "S"} TO SPEND` : `HANDICAP ${formatIndex(handicapIndex(this.career))} · ${this.career.rounds} ROUNDS`,
            about: "Your card: build your skills with rep, see your stats, handicap, nickname and photo.",
            ...(skillPoints > 0 ? { badge: skillPoints } : {}),
          },
          { label: "PRO SHOP", art: "locker", detail: `THIS WEEK: ${dropFor(weekOf(Date.now())).name} · ${this.rep.toLocaleString()} REP`, about: "Spend your rep. Clothes, hats, chains, patterns, and this week's drop." },
          // The three daily challenges have a panel of their own on the main menu.
          {
            label: "DAILY CHALLENGES",
            art: "daily",
            detail: dailyLeft > 0 ? `${dailyLeft} ${dailyLeft === 1 ? "TRY" : "TRIES"} LEFT TODAY · WEEKLY REP` : "PIN · PUTT · LONGEST DRIVE · POTS AND BETS",
            about: "Closest to the Pin, Long Putt and Longest Drive. Five tries a day at each; the week's top three win rep.",
            ...(dailyLeft > 0 ? { badge: dailyLeft } : {}),
          },
          { label: "OPTIONS", small: true },
          { label: "EXIT" },
        ],
      };
    } else if (id === "play") {
      menu = {
        id,
        title: "PLAY",
        subtitle: "PICK YOUR COURSE",
        index: at,
        items: [
          { label: "QUICK PLAY", art: "quick", detail: "MANA SPRINGS · 3 HOLES", about: "Straight to the first tee. Three holes, a few minutes, bragging rights." },
          { label: "COURSE PORTAL", art: "mystery", detail: "GENERATE A BRAND NEW NINE", about: "A nine nobody has played before, built while you watch. Pick the country or let fate decide." },
          { label: "COURSE VAULT", art: "vault", detail: `${this.vault.length} SAVED`, about: "The courses you kept. Go back and settle the score." },
          { label: "BACK" },
        ],
      };
    } else if (id === "compete") {
      menu = {
        id,
        title: "COMPETE",
        subtitle: this.session ? `SIGNED IN AS ${this.session.tag}` : this.server ? "SIGN IN WITH A PIN TO COUNT" : "NOT AVAILABLE HERE",
        index: at,
        items: [
          { label: "MULTIPLAYER", art: "duel", detail: dares > 0 ? `${dares} ${dares === 1 ? "DARE" : "DARES"} WAITING` : "DARE A FRIEND TO BEAT YOUR ROUND", about: "Send a round to a friend. They play the same course in their own time. Fewest strokes wins.", ...(dares > 0 ? { badge: dares } : {}) },
          { label: "LEADERBOARD", art: "board", detail: this.server ? "QUICK PLAY · THIS WEEK AND ALL TIME" : "NOT AVAILABLE HERE", about: "Who is top on Mana Springs. Every round you finish signed in counts." },
          { label: "BACK" },
        ],
      };
    } else if (id === "daily") {
      const pin = weeklyPin();
      const left = (n: number | undefined): string => (this.session && n !== undefined ? `${n} ${n === 1 ? "TRY" : "TRIES"} LEFT TODAY · ` : "");
      menu = {
        id,
        title: "DAILY CHALLENGES",
        subtitle: "FIVE TRIES A DAY EACH · THE WEEK'S TOP THREE WIN 1,000 / 500 / 250 REP",
        index: at,
        items: [
          { label: "CLOSEST TO THE PIN", art: "ctp", detail: `${left(this.pinBoardNow?.left)}${pin.yards} YDS · ONE SHOT`, about: "One approach shot, the same for everyone. Nearest ball of the week wins.", ...(this.session && (this.pinBoardNow?.left ?? 0) > 0 ? { badge: this.pinBoardNow!.left } : {}) },
          { label: "LONG PUTT", art: "putt", detail: `${left(this.puttBoardNow?.left)}HORSE · POT ${(this.puttBoardNow?.pot ?? 1000).toLocaleString()} REP${this.puttBoardNow?.rows[0] && this.puttBoardNow.rows[0].score > 0 ? ` · TO BEAT ${this.puttBoardNow.rows[0].tag} ${puttShown(this.puttBoardNow.rows[0].score)}` : ""}`, about: "A giant green and a game of HORSE. Pick any spot, hole the longest putt of the week and take the whole pot. 100 rep to enter; back a golfer with rep and share the losers' bets if they win.", ...(this.session && (this.puttBoardNow?.left ?? 0) > 0 ? { badge: this.puttBoardNow!.left } : {}) },
          { label: "LONGEST DRIVE", art: "drive", detail: `${left(this.dailyBoards.drive?.left)}${rangeLayout(rangeOf(weekOf(Date.now()))).name}${this.driveBoardNow?.record ? ` · WR ${this.driveBoardNow.record.score >= DRIVE_ACE ? "ACE" : `${this.driveBoardNow.record.score} YDS`}` : ""}`, about: "This week's driving range: a tight fairway, a giant hill to clear, an obstacle course down the far side, and wild wind. Stop it on the fairway and every yard counts. Miss everything and there's a cup at the bottom for an ace.", ...(this.session && (this.dailyBoards.drive?.left ?? 0) > 0 ? { badge: this.dailyBoards.drive!.left } : {}) },
          { label: "BACK" },
        ],
      };
    } else if (id === "dailyBoard" && this.dailyKind === "putt") {
      const held = this.puttBoardNow;
      const left = held?.left ?? 0;
      menu = {
        id,
        title: "LONG PUTT · HORSE",
        subtitle: `PICK ANY SPOT · HOLE THE LONGEST PUTT · WINNER TAKES THE POT: ${(held?.pot ?? 1000).toLocaleString()} REP${held?.rolled ? ` (${held.rolled.toLocaleString()} ROLLED OVER)` : ""}`,
        index: at,
        items: [
          { label: "TAKE A PUTT", tone: "gold", detail: !this.server ? "PRACTICE" : !this.session ? "PRACTICE · SIGN IN WITH A PIN TO COUNT" : this.dailyNotSetUp ? "NOT ON THE SERVER YET · PRACTICE" : this.dailyOffline ? "CAN'T REACH THE SERVER · PRACTICE" : !held ? "LOADING" : left <= 0 ? "NO TRIES LEFT TODAY · PRACTICE" : this.rep < PUTT_ENTRY ? `NEEDS ${PUTT_ENTRY} REP TO ENTER · PRACTICE` : `${PUTT_ENTRY} REP INTO THE POT · ${left} ${left === 1 ? "TRY" : "TRIES"} LEFT TODAY` },
          ...this.wagerItems("putt", (held?.rows.length ?? 0) > 0),
          ...(held?.rows ?? []).map((row, n) => ({ label: `${n + 1}. ${row.tag}${row.tag === this.session?.tag ? " ◀" : ""}`, detail: `${puttShown(row.score)}${row.backing > 0 ? ` · ${row.backing.toLocaleString()} REP RIDING` : ""}`, who: row.tag, photo: row.photo, chip: String(n + 1), tone: n === 0 && row.score > 0 ? ("gold" as const) : ("plain" as const), score: puttShown(row.score) })),
          ...(held?.last ? [{ label: held.last.rolled ? "LAST WEEK: NOBODY HOLED ONE" : `LAST WEEK: ${held.last.tag}`, detail: held.last.rolled ? `${held.last.pot.toLocaleString()} REP ROLLED OVER` : `${puttShown(held.last.score)} · WON ${held.last.pot.toLocaleString()} REP`, chip: "LAST WEEK", tone: "good" as const, score: held.last.rolled ? "ROLLED" : `${held.last.pot.toLocaleString()} REP` }] : []),
          { label: "BACK" },
        ],
      };
    } else if (id === "setupSex") {
      menu = {
        id,
        title: `WELCOME, ${this.initials}`,
        subtitle: "LET'S BUILD YOUR GOLFER · STEP 1 OF 5 · WHO ARE YOU?",
        index: at,
        items: [{ label: "MALE" }, { label: "FEMALE" }],
      };
    } else if (id === "setupHand") {
      menu = {
        id,
        title: "WHICH WAY DO YOU SWING?",
        subtitle: "STEP 2 OF 5 · YOU CAN SWITCH ANY TIME WITH L",
        index: at,
        items: [{ label: "RIGHT-HANDED" }, { label: "LEFT-HANDED" }],
      };
    } else if (id === "setupBody") {
      const bodies = ITEMS.filter((item) => item.slot === "body" && item.id.startsWith(`body-${this.setupSex}`));
      menu = {
        id,
        title: "PICK YOUR GOLFER",
        subtitle: "STEP 3 OF 5 · CHANGE IT ANY TIME IN THE PRO SHOP",
        index: at,
        items: [...bodies.map((item, n) => ({ label: `GOLFER ${n + 1}`, photo: BODY_THUMBS[`../assets/gear/thumb/${item.id}.jpg`] ?? null, detail: item.id })), { label: "BACK" }],
      };
    } else if (id === "setupRep") {
      menu = {
        id,
        title: "HOW REP WORKS",
        subtitle: "STEP 5 OF 5 · REP IS THE GAME'S MONEY: EARN IT, WIN IT, BET IT, SPEND IT",
        index: at,
        items: [
          { label: "EARN REP ON THE COURSE", detail: "PAR 10 · BIRDIE 50 · EAGLE 150 · PERFECT SWINGS AND BIG DRIVES · A HOLE IN ONE PAYS 5,000" },
          { label: "WIN REP IN THE CHALLENGES", detail: "THE WEEK'S TOP THREE IN CLOSEST TO THE PIN AND LONGEST DRIVE WIN 1,000 / 500 / 250 · LONG PUTT'S WINNER TAKES THE WHOLE POT" },
          { label: "BET REP", detail: "STAKE REP IN ANY CHALLENGE'S DAILY POT: BEST TRY OF THE DAY TAKES IT · BACK A GOLFER FOR THE WEEK: IF THEY WIN, YOU SHARE THE LOSING BETS" },
          { label: "SPEND REP", detail: "GEAR IN THE PRO SHOP · SKILL LEVELS: MAXING YOUR GOLFER TAKES A LOT OF REP, SO PLAY OFTEN" },
          { label: "LET'S PLAY", tone: "gold" },
        ],
      };
    } else if (id === "puttBet") {
      const game = this.betGame;
      const rows =
        game === "pin" ? (this.pinBoardNow?.rows ?? []).map((row) => ({ tag: row.tag, photo: row.photo, shown: feetInches(row.cm) }))
        : game === "drive" ? (this.dailyBoards.drive?.rows ?? []).map((row) => ({ tag: row.tag, photo: row.photo, shown: row.score >= DRIVE_ACE ? "ACE" : `${row.score} YDS` }))
        : (this.puttBoardNow?.rows ?? []).map((row) => ({ tag: row.tag, photo: row.photo, shown: puttShown(row.score) }));
      const riding = (tag: string): number => this.wagers[game]?.backing.find((b) => b.tag === tag)?.amount ?? 0;
      menu = {
        id,
        title: `BACK A GOLFER · ${WAGER_NAMES[game]}`,
        subtitle: "IF THEY WIN THE WEEK, YOU GET YOUR STAKE BACK AND A SHARE OF EVERY LOSING BET · BETS CLOSE A DAY BEFORE THE WEEK ENDS",
        index: at,
        items: [...rows.map((row) => ({ label: row.tag, detail: `${row.shown}${riding(row.tag) > 0 ? ` · ${riding(row.tag).toLocaleString()} REP ON THEM` : ""}`, who: row.tag, photo: row.photo })), { label: "BACK" }],
      };
    } else if (id === "dayStake") {
      const stakes = [50, 100, 250, 500, 1000].filter((n) => n <= this.rep);
      const w = this.wagers[this.betGame];
      menu = {
        id,
        title: `TODAY'S POT · ${WAGER_NAMES[this.betGame]}`,
        subtitle: `STAKE REP ON TODAY'S ATTEMPT · THE BEST OF THE DAY AMONG EVERYONE WHO STAKED TAKES THE POT${w ? ` · POT ${w.pot.toLocaleString()} REP` : ""} · YOU HAVE ${this.rep.toLocaleString()}`,
        index: at,
        items: [...stakes.map((n) => ({ label: `STAKE ${n.toLocaleString()} REP`, tone: "gold" as const })), ...(stakes.length ? [] : [{ label: "NOT ENOUGH REP", detail: "EARN REP ON THE COURSE" }]), { label: "BACK" }],
      };
    } else if (id === "puttBetAmount") {
      const stakes = [100, 250, 500, 1000, 2500].filter((n) => n <= this.rep);
      menu = {
        id,
        title: `BACK ${this.betOn ?? ""}`,
        subtitle: `HOW MUCH REP? YOU HAVE ${this.rep.toLocaleString()}`,
        index: at,
        items: [...stakes.map((n) => ({ label: `${n.toLocaleString()} REP`, tone: "gold" as const })), ...(stakes.length ? [] : [{ label: "NOT ENOUGH REP", detail: "EARN REP ON THE COURSE" }]), { label: "BACK" }],
      };
    } else if (id === "dailyBoard") {
      const kind = this.dailyKind;
      const held = this.dailyBoards[kind];
      const left = held?.left ?? 0;
      const wind = weeklyWind(kind, weekOf(Date.now()));
      const shown = (score: number): string => (score >= DRIVE_ACE ? "ACE" : `${score} YDS`);
      const range = rangeLayout(rangeOf(weekOf(Date.now())));
      const record = kind === "drive" ? this.driveBoardNow?.record : null;
      menu = {
        id,
        title: kind === "drive" ? `${DAILY_NAMES[kind]} · ${range.name}` : DAILY_NAMES[kind],
        subtitle: `ONE DRIVE · EVERY YARD COUNTS ON THE FAIRWAY · WIND ${wind.mph} MPH AND GUSTING · RANGE ${rangeOf(weekOf(Date.now())) + 1} OF 12`,
        index: at,
        items: [
          { label: "TAKE THE SHOT", tone: "gold", detail: !this.server ? "PRACTICE" : !this.session ? "PRACTICE · SIGN IN WITH A PIN TO COUNT" : this.dailyNotSetUp ? "NOT ON THE SERVER YET · PRACTICE" : this.dailyOffline ? "CAN'T REACH THE SERVER · PRACTICE" : !held ? "LOADING" : left > 0 ? `${left} ${left === 1 ? "TRY" : "TRIES"} LEFT TODAY` : "NO TRIES LEFT TODAY · PRACTICE" },
          ...this.wagerItems("drive", (held?.rows.length ?? 0) > 0),
          ...(record ? [{ label: `WORLD RECORD: ${record.tag}`, detail: `${shown(record.score)} · ${range.name}`, who: record.tag, chip: "WR", tone: "gold" as const, score: shown(record.score) }] : []),
          ...(held?.rows ?? []).map((row, n) => ({ label: `${n + 1}. ${row.tag}${row.tag === this.session?.tag ? " ◀" : ""}`, detail: shown(row.score), who: row.tag, photo: row.photo, chip: String(n + 1), tone: n === 0 ? ("gold" as const) : ("plain" as const), score: shown(row.score) })),
          ...(held?.last ?? []).map((row) => ({ label: `LAST WEEK: ${row.tag}`, detail: `PLACE ${row.place} · WON ${row.rep.toLocaleString()} REP`, who: row.tag, chip: "LAST WEEK", tone: "good" as const, score: `${row.rep.toLocaleString()} REP` })),
          { label: "BACK" },
        ],
      };
    } else if (id === "pause") {
      menu = {
        id,
        title: "PAUSED",
        subtitle: "",
        index: at,
        items: [
          { label: "BACK TO THE SHOT" },
          { label: "QUIT", detail: this.pinActive ? (this.pinCounts ? "THIS TRY IS ALREADY SPENT" : "LEAVE THE PRACTICE SHOT") : this.duel ? `THE DARE FROM ${this.duel.from} STAYS OPEN` : "THIS ROUND WON'T COUNT" },
        ],
      };
    } else if (id === "pin") {
      const spec = weeklyPin();
      const held = this.pinBoardNow;
      const left = held?.left ?? 0;
      menu = {
        id,
        title: "CLOSEST TO THE PIN",
        subtitle: `${spec.yards} YDS · WIND ${spec.windMph} MPH · TOP THREE THIS WEEK WIN REP`,
        index: at,
        items: [
          { label: "TAKE THE SHOT", tone: "gold", detail: !this.server ? "PRACTICE" : !this.session ? "PRACTICE · SIGN IN WITH A PIN TO COUNT" : this.pinOfflineNow ? "CAN'T REACH THE SERVER · PRACTICE" : held === null ? "LOADING" : left > 0 ? `${left} ${left === 1 ? "TRY" : "TRIES"} LEFT TODAY` : "NO TRIES LEFT TODAY · PRACTICE" },
          ...this.wagerItems("pin", (held?.rows.length ?? 0) > 0),
          ...(held?.rows ?? []).map((row, n) => ({ label: `${n + 1}. ${row.tag}${row.tag === this.session?.tag ? " ◀" : ""}`, detail: feetInches(row.cm), who: row.tag, photo: row.photo, chip: String(n + 1), tone: n === 0 ? ("gold" as const) : ("plain" as const), score: feetInches(row.cm) })),
          ...(held?.last ? [{ label: `LAST WEEK: ${held.last.tag}`, detail: `${feetInches(held.last.cm)} · FIRST PLACE`, who: held.last.tag, chip: "LAST WEEK", tone: "good" as const, score: feetInches(held.last.cm) }] : []),
          { label: "BACK" },
        ],
      };
    } else if (id === "options") {
      const onOff = (on: boolean): string => (on ? "ON" : "OFF");
      menu = {
        id,
        title: "OPTIONS",
        subtitle: `ENTER SWITCHES ON AND OFF · M MUTES EVERYTHING · BUILD ${__BUILD__} UTC`,
        index: at,
        items: [
          { label: "MUSIC", detail: onOff(this.audio.musicOn) },
          { label: "SOUND EFFECTS", detail: onOff(this.audio.effectsOn) },
          { label: "ANNOUNCER", detail: onOff(this.audio.announcerOn) },
          { label: "SWINGS", detail: this.leftHanded ? "LEFT-HANDED" : "RIGHT-HANDED" },
          ...(this.session ? [{ label: "CHANGE PIN", detail: `SIGNED IN AS ${this.session.tag}` }, { label: "SIGN OUT", detail: "THE NEXT GOLFER ENTERS THEIR OWN INITIALS" }] : this.initials.length >= 3 ? [{ label: "SWITCH GOLFER", detail: `PLAYING AS ${this.initials}` }] : []),
          { label: "BACK" },
        ],
      };
    } else if (id === "board") {
      const leaders = this.leaders;
      const rows = leaders?.rows ?? [];
      const sign = (n: number): string => (n === 0 ? "E" : n > 0 ? `+${n}` : String(n));
      menu = {
        id,
        title: "LEADERBOARD",
        subtitle: !leaders ? "NO SERVER HERE" : leaders.offline ? "CAN'T REACH THE SERVER" : leaders.rows === null ? "LOADING" : rows.length === 0 ? "NOBODY YET · BE THE FIRST" : this.session ? `SIGNED IN AS ${this.session.tag}` : "SIGN IN TO GET ON THE BOARD",
        index: at,
        items: [
          { label: leaders?.week ? "THIS WEEK" : "ALL TIME", detail: `${(leaders?.name ?? "").toUpperCase()} · ENTER TO SWITCH` },
          ...rows.map((row, n) => ({ label: `${n + 1}. ${row.tag}${row.tag === this.session?.tag ? " ◀" : ""}`, detail: `${sign(row.toPar)} · ${row.strokes} STROKES` })),
          { label: "BACK" },
        ],
      };
    } else if (id === "biome") {
      menu = {
        id,
        title: "COURSE PORTAL",
        subtitle: "WHERE ARE WE PLAYING?",
        index: 0,
        items: [
          { label: "SURPRISE ME", art: "mystery", detail: "ANY COUNTRY", about: "Let the portal pick. Could be trees, dunes or cactus." },
          { label: "PARKLAND", art: "parkland", detail: "TREES · PONDS · LIGHT BREEZE", about: "Tree-lined fairways and water to carry. The gentlest wind of the three." },
          { label: "LINKS", art: "links", detail: "NO TREES · POT BUNKERS · BIG WIND", about: "Open ground by the sea. Nothing to stop the wind, and small deep bunkers." },
          { label: "DESERT", art: "desert", detail: "SAND WASTE · THIN AIR · BALL FLIES", about: "Green ribbons through sand and rock. The ball carries further up here." },
          { label: "BACK" },
        ],
      };
    } else if (id === "duels") {
      const sign = (n: number): string => (n === 0 ? "E" : n > 0 ? `+${n}` : String(n));
      const rows = this.duels ?? [];
      const last = this.lastRound;
      menu = {
        id,
        title: "MULTIPLAYER",
        subtitle: !this.server ? "NOT AVAILABLE HERE" : !this.session ? "SIGN IN WITH YOUR INITIALS AND PIN TO PLAY FRIENDS" : this.duelsOffline ? "CAN'T REACH THE SERVER" : this.duels === null ? "LOADING" : "SAME COURSE · YOUR OWN TIME · FEWEST STROKES WINS",
        index: at,
        items: [
          { label: "START A TEE TIME", tone: "gold", detail: this.teeTimes === "setup" ? "NEEDS THE SERVER UPDATE (0010)" : "PICK A COURSE · GET A CODE · SEND IT TO FRIENDS" },
          { label: "JOIN A TEE TIME", chip: "JOIN", tone: "gold", detail: "TYPE A FRIEND'S 4-DIGIT CODE" },
          // Tee times this golfer started or played this week.
          ...this.teeList().map((tee) => ({
            label: `TEE TIME ${tee.pin}`,
            detail: `${tee.name.toUpperCase()} · ${tee.holes}H · ${tee.of === 0 ? "NOBODY HAS PLAYED IT YET" : tee.place === null ? `${tee.bestTag} LEADS ${sign(tee.bestToPar ?? 0)}` : tee.place === 1 ? `YOU LEAD · ${tee.of} PLAYED` : `YOU'RE ${ordinal(tee.place)} OF ${tee.of} · ${tee.bestTag} LEADS ${sign(tee.bestToPar ?? 0)}`}`,
            chip: tee.place === 1 ? "1ST" : tee.place ? ordinal(tee.place) : "NEW",
            tone: tee.place === 1 ? ("good" as const) : ("plain" as const),
            score: tee.mineToPar === null ? "" : sign(tee.mineToPar),
          })),
          // Who's online: pick one to send them your last round.
          ...this.onlineNow.map((golfer) => ({
            label: `● ${golfer.tag}`,
            detail: `${golfer.doing || "ONLINE"} · ${last ? "ENTER TO DARE" : "PLAY A ROUND TO DARE THEM"}`,
            who: golfer.tag,
            chip: "ONLINE",
            tone: "good" as const,
          })),
          ...rows.map((row) => {
            const where = `${row.name.toUpperCase()} · ${row.holes}H`;
            const result = outcome(row);
            if (result === null)
              return row.sent
                ? { label: `WAITING ON ${row.to}`, detail: `${where} · YOUR ${sign(row.fromToPar)}`, who: row.to, chip: "WAITING", tone: "plain" as const, score: sign(row.fromToPar) }
                : { label: `▶ ${row.from} DARES YOU`, detail: `${where} · BEAT ${sign(row.fromToPar)} · ENTER TO PLAY`, who: row.from, chip: "DARE", tone: "gold" as const, score: sign(row.fromToPar) };
            const rival = row.sent ? row.to : row.from;
            const mine = row.sent ? row.fromToPar : (row.toToPar ?? 0);
            const theirs = row.sent ? (row.toToPar ?? 0) : row.fromToPar;
            return {
              label: result === "won" ? `WON vs ${rival}` : result === "lost" ? `LOST TO ${rival}` : `TIED ${rival}`,
              detail: `${where} · YOU ${sign(mine)} · ${rival} ${sign(theirs)}`,
              who: rival,
              chip: result === "won" ? "WON" : result === "lost" ? "LOST" : "TIED",
              tone: result === "won" ? ("good" as const) : result === "lost" ? ("bad" as const) : ("plain" as const),
              score: `${sign(mine)} / ${sign(theirs)}`,
            };
          }),
          { label: "BACK" },
        ],
      };
    } else if (id === "teeStart") {
      menu = {
        id,
        title: "START A TEE TIME",
        subtitle: "PICK THE COUNTRY · THE PORTAL BUILDS A FRESH COURSE",
        index: at,
        items: [
          { label: "SURPRISE ME", detail: "ANY COUNTRY" },
          { label: "PARKLAND", detail: "TREES · PONDS · LIGHT BREEZE" },
          { label: "LINKS", detail: "NO TREES · POT BUNKERS · BIG WIND" },
          { label: "DESERT", detail: "SAND WASTE · THIN AIR · BALL FLIES" },
          { label: "BACK" },
        ],
      };
    } else if (id === "teeLength") {
      menu = {
        id,
        title: "HOW MANY HOLES?",
        subtitle: "EVERYONE WITH THE CODE PLAYS THESE HOLES · SAME WIND · SAME LUCK",
        index: at,
        items: [{ label: "3 HOLES", detail: "QUICK · ABOUT 5 MINUTES" }, { label: "6 HOLES", detail: "ABOUT 10 MINUTES" }, { label: "9 HOLES", detail: "THE FULL COURSE" }, { label: "BACK" }],
      };
    } else if (id === "teeSkins") {
      const holes = this.teeLoops.length * 3;
      menu = {
        id,
        title: "STROKE PLAY OR SKINS?",
        subtitle: "SKINS: EVERYONE ANTES REP ON EVERY HOLE · THE LOWEST SCORE ALONE TAKES THE HOLE · A TIE CARRIES IT TO THE NEXT",
        index: at,
        items: [
          { label: "STROKE PLAY", detail: "LOWEST ROUND TOPS THE BOARD · NO REP ON IT" },
          ...SKINS_ANTES.map((ante) => ({ label: `SKINS · ${ante} REP A HOLE`, chip: "SKINS", tone: "gold" as const, detail: `${(ante * holes).toLocaleString()} REP TO PLAY ${holes} HOLES · YOUR FIRST ROUND IS YOUR CARD` })),
          { label: "BACK" },
        ],
      };
    } else if (id === "teeTime") {
      const sign = (n: number): string => (n === 0 ? "E" : n > 0 ? `+${n}` : String(n));
      const tee = this.teeTime;
      const mine = tee?.from === this.initials;
      const leader = tee?.board[0];
      const skins = tee?.skins ?? null;
      menu = {
        id,
        title: tee ? `TEE TIME ${tee.pin}` : "TEE TIME",
        subtitle: tee ? `${tee.name.toUpperCase()} · ${tee.holes} HOLES${skins ? ` · SKINS ${skins.ante} REP A HOLE` : ""} · ${mine ? "SEND THIS CODE TO FRIENDS" : `${tee.from}'S TEE TIME`} · ${tee.daysLeft} ${tee.daysLeft === 1 ? "DAY" : "DAYS"} LEFT` : "",
        index: at,
        items: [
          {
            label: "TEE OFF",
            tone: "gold",
            detail:
              skins && !skins.settled && !tee?.carded ? `ANTE ${(skins.ante * (tee?.holes ?? 0)).toLocaleString()} REP · THIS ROUND IS YOUR SKINS CARD`
              : tee?.played ? "PLAY AGAIN · YOUR BEST ROUND COUNTS" : leader ? `BEAT ${leader.tag} · ${sign(leader.toPar)}` : "BE FIRST ON THE BOARD",
          },
          { label: "SHARE THE CODE", chip: "SEND", tone: "gold", detail: `TEXT ${tee?.pin ?? ""} TO FRIENDS · THEY TAP JOIN A TEE TIME` },
          ...(skins ? this.skinsItems(skins, mine) : []),
          ...(tee?.board ?? []).filter((row) => !skins?.players.some((p) => p.tag === row.tag)).map((row, n) => ({ label: row.tag, who: row.tag, photo: row.photo, chip: String(n + 1), tone: row.tag === this.initials ? ("good" as const) : ("plain" as const), detail: `${row.strokes} STROKES`, score: sign(row.toPar) })),
          { label: "BACK" },
        ],
      };
    } else if (id === "vault") {
      menu = {
        id,
        title: "COURSE VAULT",
        subtitle: this.vault.length ? "PICK A COURSE TO REPLAY" : "EMPTY · STEP THROUGH THE COURSE PORTAL FIRST",
        index: 0,
        items: [
          ...this.vault.map((entry) => {
            const best = Object.entries(entry.best)
              .map(([length, score]) => `${length}H ${score === 0 ? "E" : score > 0 ? `+${score}` : score}`)
              .join(" ");
            return { label: entry.name.toUpperCase(), art: entry.biome, about: `Built ${new Date(entry.created).toLocaleDateString()}.`, detail: `${entry.biome.toUpperCase()} · PAR ${entry.par} · ${entry.yards} YDS${best ? ` · BEST ${best}` : ""}` };
          }),
          { label: "BACK" },
        ],
      };
    } else {
      const loop = (i: number): string => (course ? `PAR ${course.loops[i]?.par} · ${Math.round((course.loops[i]?.length ?? 0) / YARD)} YDS` : "");
      menu = {
        id,
        title: course?.name.toUpperCase() ?? "",
        subtitle: course ? `${BIOMES[course.biome].name.toUpperCase()} · PAR ${course.par} · ${courseYards(course)} YDS · DIFFICULTY ${course.difficulty}/5` : "",
        index: 0,
        items: [
          { label: "QUICK PLAY · FRONT THREE", detail: loop(0) },
          { label: "QUICK PLAY · MIDDLE THREE", detail: loop(1) },
          { label: "QUICK PLAY · BACK THREE", detail: loop(2) },
          { label: "CLUB CHALLENGE · 6 HOLES", detail: "FRONT + MIDDLE" },
          { label: "CHAMPIONSHIP · 9 HOLES", detail: "THE WHOLE COURSE" },
          { label: "BACK" },
        ],
      };
    }
    menu.index = Math.min(menu.index, menu.items.length - 1);
    this.menu = menu;
    this.phase = id === "title" ? "title" : "menu";
    this.view.setBall(0, 0, 0, false);
    this.view.setGolfer(0, 0, 0, false);
    this.view.setAim(0, 0, 0, 0, false, false);
    this.publish();
  }

  private menuMove(delta: number): void {
    const menu = this.menu;
    if (!menu) return;
    menu.index = (menu.index + delta + menu.items.length) % menu.items.length;
    this.audio.blip();
    this.publish();
  }

  /** Highlight a menu item without choosing it (the pointer moving over it). */
  /** Highlight a menu item by pointing at it. True if the highlight moved. */
  menuPoint(index: number): boolean {
    const menu = this.menu;
    if (!menu || this.phase !== "menu" || menu.index === index || index < 0 || index >= menu.items.length) return false;
    menu.index = index;
    this.audio.blip();
    this.publish();
    return true;
  }

  /** Choose a menu item (by keyboard on the highlighted one, or by clicking any). */
  menuActivate(index?: number): void {
    const menu = this.menu;
    if (!menu || (this.phase !== "menu" && this.phase !== "title")) return;
    if (this.phase === "title") return this.start();
    const i = index ?? menu.index;
    menu.index = i;
    const last = i === menu.items.length - 1;
    this.audio.select();
    switch (menu.id) {
      case "title":
        this.start();
        return;
      case "options":
        if (last) this.openMenu("lobby", 5);
        else {
          const channel = (["music", "effects", "announcer"] as const)[i];
          const chosen = menu.items[i]?.label;
          if (chosen === "SWINGS") {
            this.leftHanded = !this.leftHanded;
            writeHanded(this.leftHanded);
            this.audio.blip();
            this.openMenu("options", i);
          } else if (chosen === "SIGN OUT" || chosen === "SWITCH GOLFER") this.signOut();
          else if (chosen === "CHANGE PIN") {
            this.pinMode = "old";
            this.pin = "";
            this.pinOld = "";
            this.pinBusy = false;
            this.pinOffline = false;
            this.pinMessage = "";
            this.menu = null;
            this.phase = "pin";
          } else if (channel) {
            const on = channel === "music" ? this.audio.musicOn : channel === "effects" ? this.audio.effectsOn : this.audio.announcerOn;
            this.audio.setChannel(channel, !on);
            this.openMenu("options", i);
          }
        }
        break;
      case "lobby":
        if (i === 0) this.openMenu("play");
        else if (i === 1) this.openMenu("compete");
        else if (i === 2) this.toCard();
        else if (i === 3) this.openLocker();
        else if (i === 4) this.openMenu("daily");
        else if (i === 5) this.openMenu("options");
        else this.openMenu("title");
        break;
      case "play":
        if (i === 0) this.startDemoRound();
        else if (i === 1) this.openMenu("biome");
        else if (i === 2) this.openMenu("vault");
        else this.openMenu("lobby");
        break;
      case "compete":
        if (i === 0) this.openDuels();
        else if (i === 1) {
          this.showBoard(QUICK_PLAY_BOARD, "MANA SPRINGS", true);
          this.openMenu("board");
        } else this.openMenu("lobby", 1);
        break;
      case "daily":
        if (last) this.openMenu("lobby", 4);
        else if (i === 0) {
          this.openPin();
        } else this.openDaily(i === 1 ? "putt" : "drive");
        break;
      case "dailyBoard":
        if (last) this.menuBack();
        else if (i === 0) this.takeDaily();
        else this.wagerPick(this.dailyKind, this.menu?.items[i]?.label ?? "");
        break;
      case "setupSex":
        this.setupSex = i === 0 ? "him" : "her";
        this.audio.select();
        this.openMenu("setupHand");
        break;
      case "setupHand":
        this.leftHanded = i === 1;
        writeHanded(this.leftHanded);
        this.audio.select();
        this.openMenu("setupBody");
        break;
      case "setupBody": {
        if (last) {
          this.menuBack();
          break;
        }
        const body = this.menu?.items[i]?.detail;
        if (body) {
          this.locker = equip(this.locker, body);
          writeLocker(this.locker);
          this.sync();
          this.applyLook();
        }
        this.toCard();
        this.say("STEP 4 OF 5 · SPEND YOUR 3 FREE SKILL POINTS, THEN CARRY ON", "neutral", false);
        break;
      }
      case "setupRep":
        this.finishSetup();
        break;
      case "puttBet":
        if (last) this.menuBack();
        else {
          this.betOn = this.menu?.items[i]?.label ?? null;
          this.openMenu("puttBetAmount");
        }
        break;
      case "dayStake":
        if (last) this.menuBack();
        else this.placeStake(Number((this.menu?.items[i]?.label ?? "").replace(/[^0-9]/g, "")));
        break;
      case "puttBetAmount":
        if (last) this.menuBack();
        else this.placeBet(Number((this.menu?.items[i]?.label ?? "").replace(/[^0-9]/g, "")));
        break;
      case "pause":
        if (i === 0) this.resumeShot();
        else this.quitRound();
        break;
      case "pin":
        if (last) this.menuBack();
        else if (i === 0) this.takePinShot();
        else this.wagerPick("pin", this.menu?.items[i]?.label ?? "");
        break;
      case "board":
        if (last) this.menuBack();
        else if (i === 0 && this.leaders) {
          this.showBoard(this.leaders.course, this.leaders.name, !this.leaders.week);
          this.openMenu("board");
        }
        break;
      case "biome":
        if (last) this.menuBack();
        else this.beginGeneration(newSeed(), ([undefined, "parkland", "links", "desert"] as const)[i]);
        break;
      case "duels": {
        const tees = this.teeList();
        const tee = tees[i - 2];
        const here = this.onlineNow[i - 2 - tees.length];
        const row = (this.duels ?? [])[i - 2 - tees.length - this.onlineNow.length];
        if (last) this.menuBack();
        else if (i === 0) {
          if (!this.server || !this.session) this.say("SIGN IN WITH A PIN FIRST", "neutral", false);
          else this.openMenu("teeStart");
        } else if (i === 1) this.pickRival("", true);
        else if (tee) this.showTeeTime(tee.pin);
        else if (here) this.pickRival(here.tag);
        else if (row && row.open && !row.sent) this.playDuel(row);
        break;
      }
      case "teeStart":
        if (last) this.menuBack();
        else {
          this.teeBiome = ([undefined, "parkland", "links", "desert"] as const)[i];
          this.openMenu("teeLength");
        }
        break;
      case "teeLength":
        if (last) this.menuBack();
        else {
          this.teeLoops = i === 0 ? [0] : i === 1 ? [0, 1] : [0, 1, 2];
          this.openMenu("teeSkins");
        }
        break;
      case "teeSkins":
        if (last) this.menuBack();
        else {
          this.teeCreate = { loops: this.teeLoops, skins: i === 0 ? 0 : (SKINS_ANTES[i - 1] ?? 0) };
          this.beginGeneration(newSeed(), this.teeBiome);
        }
        break;
      case "teeTime": {
        const tee = this.teeTime;
        if (last || !tee) this.menuBack();
        else if (i === 0) this.playTeeTime(tee);
        else if (i === 1) this.shareTeeTime(tee);
        else if (this.menu?.items[i]?.label === "PAY OUT THE SKINS") this.payOutSkins(tee);
        break;
      }
      case "vault": {
        const entry = this.vault[i];
        if (last || !entry) this.menuBack();
        else this.beginGeneration(entry.seed, entry.biome);
        break;
      }
      case "course":
        if (last || !this.course) this.menuBack();
        else {
          const loops = i < 3 ? [i] : i === 3 ? [0, 1] : [0, 1, 2];
          this.startRound(loops.flatMap((loop) => [0, 1, 2].map((hole) => ({ loop, hole }))));
        }
        break;
      default:
        break;
    }
    this.publish();
  }

  /** Leave the career card, as pressing Start does. */
  cardContinue(): void {
    if (this.phase === "card") this.afterCard();
  }

  /** Sets (or, with null, removes) the golfer's own profile picture. Kept on this device only. */
  setPhoto(photo: string | null): void {
    if (photo !== null && !/^data:image\/(jpeg|png|webp);base64,/.test(photo)) return;
    this.photo = photo;
    savePhoto(this.initials, photo);
    this.pushPhoto();
    this.publish();
  }

  /** Sends the golfer's picture to the server (shrunk; it is shown small on the boards), or clears it there. */
  private pushPhoto(): void {
    const server = this.server;
    const session = this.session;
    if (!server || !session) return;
    const photo = this.photo;
    if (photo === null) return void sendPhoto(server, session.token, null);
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 128;
      canvas.getContext("2d")?.drawImage(image, 0, 0, 128, 128);
      void sendPhoto(server, session.token, canvas.toDataURL("image/jpeg", 0.8));
    };
    image.src = photo;
  }

  /** After signing in: a picture on this device goes up; with none here, the server's comes down. */
  private syncPhoto(): void {
    const server = this.server;
    const session = this.session;
    if (!server || !session) return;
    if (this.photo !== null) return this.pushPhoto();
    void myPhoto(server, session.token).then((photo) => {
      if (photo === null || this.session !== session || this.photo !== null) return;
      this.photo = photo;
      savePhoto(this.initials, photo);
      this.publish();
    });
  }

  // --- Locker room ------------------------------------------------------------------

  /** What the golfer is wearing right now: his loadout, with the highlighted locker item tried on. */
  private get look(): Loadout {
    if (this.phase !== "locker") return this.locker.equipped;
    const item = this.lockerItems()[this.lockerIndex];
    if (!item) return this.locker.equipped;
    // A pattern in the shop is shown every way it can be worn at once: polo, shorts and ball.
    if (this.lockerSlot === "patterns") return { ...this.locker.equipped, top: `${item.id}-top`, bottom: `${item.id}-shorts`, ball: `${item.id}-ball` };
    return { ...this.locker.equipped, [item.slot]: item.id };
  }

  /** The items on the locker's open tab. */
  private lockerItems(): Item[] {
    if (this.lockerSlot === "patterns") return patternShop();
    return this.lockerSlot === "drop" ? dropFor(weekOf(Date.now())).items : wardrobe(this.lockerSlot, this.locker.owned);
  }

  /** Shows the current look on the golfer, the ball and the aim line. */
  private applyLook(): void {
    const look = this.look;
    this.view.setOutfit(look);
    this.view.setBallColor(ballColor(look));
    this.view.setBallSkin(ballTile(look));
    this.view.setAimColor(lineColor(look, this.locker.lineColor));
    this.view.setCupLight(cupLight(look, this.locker.lineColor));
  }

  private openLocker(): void {
    this.menu = null;
    this.phase = "locker";
    this.lockerPick(this.lockerSlot);
    // He stands on the first tee of whichever course is loaded, driver in hand.
    const hole = this.terrain.course.holes[0];
    if (hole) {
      const to = hole.centerline[1] ?? hole.pin;
      if (this.appliedHanded !== this.leftHanded) {
        this.appliedHanded = this.leftHanded;
        this.view.setGolferHanded(this.leftHanded);
      }
      this.view.setGolferMood(null);
      this.view.setGolferClub("driver");
      this.view.setSwingPose(0);
      this.view.setGolfer(hole.tee.x, hole.tee.z, Math.atan2(to.z - hole.tee.z, to.x - hole.tee.x), true);
      this.view.setBall(hole.tee.x, this.terrain.height(hole.tee.x, hole.tee.z), hole.tee.z);
    }
    this.publish();
  }

  /** Open one of the locker's sections, on whatever is worn from it. */
  lockerPick(slot: LockerTab): void {
    if (this.phase !== "locker") return;
    this.lockerSlot = slot;
    this.lockerIndex = slot === "drop" || slot === "patterns" ? 0 : Math.max(0, this.lockerItems().findIndex((item) => item.id === this.locker.equipped[slot]));
    this.applyLook();
    this.publish();
  }

  /** Highlight an item, which tries it on. */
  lockerSelect(index: number): void {
    if (this.phase !== "locker") return;
    const count = this.lockerItems().length;
    this.lockerIndex = ((index % count) + count) % count;
    this.audio.blip();
    this.applyLook();
    this.publish();
  }

  /** A tap on an item: the first tap tries it on; a second tap on the same item wears it, if it is owned. Buying always takes the button. */
  lockerTap(index: number): void {
    if (this.phase !== "locker") return;
    const item = this.lockerItems()[index];
    if (index === this.lockerIndex && item && owns(this.locker.owned, item.id) && this.locker.equipped[item.slot] !== (/^pat-\d+$/.test(item.id) ? `${item.id}-top` : item.id)) this.lockerAct();
    else this.lockerSelect(index);
  }

  /** The next section (+1) or the one before (-1), round and round: the A and D keys, or a swipe across the golfer. */
  lockerTurn(step: number): void {
    if (this.phase !== "locker") return;
    const tabs: LockerTab[] = ["drop", "patterns", ...SLOTS.map((entry) => entry.id)];
    const at = tabs.indexOf(this.lockerSlot);
    this.lockerPick(tabs[(at + (step > 0 ? 1 : tabs.length - 1)) % tabs.length]!);
  }

  /** Wear the highlighted item, buying it with rep first if it is not owned. */
  lockerAct(): void {
    if (this.phase !== "locker") return;
    const item = this.lockerItems()[this.lockerIndex];
    if (!item) return;
    if (!owns(this.locker.owned, item.id)) {
      const result = buy(this.locker, this.rep, item.id, weekOf(Date.now()));
      if (!result.ok) {
        // The button already says how much is missing; a banner across the locker only gets in the way.
        this.audio.blip();
        return;
      }
      this.locker = result.locker;
      this.rep = result.rep;
      writeRep(this.rep);
      this.sync();
      this.audio.fanfare(1);
      this.say(this.lockerSlot === "patterns" ? `${item.name.toUpperCase()} ON! ALSO IN TOPS, BOTTOMS, HATS, SHOES, GLOVE AND BALL` : `${item.name.toUpperCase()} UNLOCKED`, "good", false);
    } else {
      this.audio.select();
    }
    // A pattern bought (or chosen) on the patterns tab goes on as a shirt, so it shows at once.
    this.locker = equip(this.locker, /^pat-\d+$/.test(item.id) ? `${item.id}-top` : item.id);
    writeLocker(this.locker);
    this.sync();
    this.applyLook();
    this.publish();
  }

  /** The colour picked on the aim line's colour wheel. */
  lockerWheel(color: string): void {
    if (!/^#[0-9a-f]{6}$/i.test(color)) return;
    this.locker = { ...this.locker, lineColor: color };
    writeLocker(this.locker);
    this.sync();
    this.applyLook();
    this.publish();
  }

  lockerClose(): void {
    if (this.phase !== "locker") return;
    this.openMenu("lobby", 3);
    this.applyLook();
  }

  private lockerHud(): LockerHud | null {
    if (this.phase !== "locker") return null;
    const items = this.lockerItems();
    const item = items[this.lockerIndex];
    const week = weekOf(Date.now());
    const left = Math.max(0, weekEnds(week) - Date.now());
    const days = Math.floor(left / 86_400_000);
    const hours = Math.floor((left % 86_400_000) / 3_600_000);
    const owned = item ? owns(this.locker.owned, item.id) : false;
    const shop = this.lockerSlot === "patterns";
    // On the patterns tab, an owned pattern is worn as a shirt straight from here.
    const worn = item ? this.locker.equipped[item.slot] === (shop ? `${item.id}-top` : item.id) : false;
    const short = item ? item.price - this.rep : 0;
    return {
      slot: this.lockerSlot,
      slots: [{ id: "drop", label: "THIS WEEK" }, { id: "patterns", label: "PATTERNS" }, ...SLOTS],
      drop: this.lockerSlot === "drop" ? { name: dropFor(week).name, left: days > 0 ? `${days}D ${hours}H` : `${hours}H ${Math.floor((left % 3_600_000) / 60_000)}M` } : null,
      items: items.map((entry) => ({
        id: entry.id,
        name: entry.name,
        price: entry.price,
        owned: owns(this.locker.owned, entry.id),
        equipped: this.locker.equipped[entry.slot] === (shop ? `${entry.id}-top` : entry.id),
        swatch: entry.swatch,
        tile: entry.tile ?? null,
        // The two golfers show their faces on their tiles.
        gear: entry.gear ?? (entry.slot === "body" ? entry.id : null),
        rarity: entry.rarity ?? null,
        kind: shop ? "" : (SLOTS.find((slot) => slot.id === entry.slot)?.label ?? ""),
      })),
      index: this.lockerIndex,
      rep: this.rep,
      action: shop && worn ? "WEARING AS A SHIRT" : shop && owned ? "WEAR AS A SHIRT" : worn ? "WEARING" : owned ? "WEAR IT" : short > 0 ? `NEED ${short.toLocaleString()} MORE REP` : `BUY · ${item?.price.toLocaleString()} REP`,
      canAct: !worn && (owned || short <= 0),
      wheel: item?.custom && owned ? this.locker.lineColor : null,
    };
  }

  private menuBack(): void {
    const id = this.menu?.id;
    if (id === "pause") return this.resumeShot();
    if (id === "lobby") this.openMenu("title");
    else if (id === "options") this.openMenu("lobby", 5);
    else if (id === "pin") this.openMenu("daily", 0);
    else if (id === "daily") this.openMenu("lobby", 4);
    else if (id === "dailyBoard") this.openMenu("daily", { putt: 1, drive: 2 }[this.dailyKind]);
    else if (id === "puttBet" || id === "dayStake") this.backToBoard();
    else if (id === "setupHand") this.openMenu("setupSex", this.setupSex === "him" ? 0 : 1);
    else if (id === "setupBody") this.openMenu("setupHand", this.leftHanded ? 1 : 0);
    else if (id === "setupSex" || id === "setupRep") return;
    else if (id === "puttBetAmount") this.openMenu("puttBet");
    else if (id === "play") this.openMenu("lobby");
    else if (id === "compete") this.openMenu("lobby", 1);
    else if (id === "biome" || id === "vault" || id === "course") this.openMenu("play", id === "vault" ? 2 : 1);
    else if (id === "duels" || id === "board") this.openMenu("compete", id === "duels" ? 0 : 1);
    else if (id === "teeStart" || id === "teeTime") this.openDuels();
    else if (id === "teeLength") this.openMenu("teeStart");
    else if (id === "teeSkins") this.openMenu("teeLength");
  }

  /** From the start screen: in to the clubhouse, by way of the initials when they are not known yet. */
  start(): void {
    if (this.phase !== "title") return;
    // The welcome plays as the player comes in: browsers only let sound start once they have pressed something.
    if (!this.titleAwake) this.audio.intro();
    this.wakeTitle();
    this.needInitials("lobby");
  }

  private wakeTitle(): void {
    this.audio.unlock();
    this.audio.start();
    this.titleAwake = true;
    this.publish();
  }

  /** Go on to `next`, asking for initials first if we do not have them yet. */
  private needInitials(next: "lobby" | "card" | "vault" | "duels"): void {
    this.afterInitials = next;
    if (this.initials.length >= 3) return this.afterCard(next === "card");
    this.initials = "";
    this.menu = null;
    this.phase = "initials";
    this.publish();
  }

  /** After the initials: the PIN, when there is a server to sign in to and we are not signed in as these initials. */
  private afterName(): void {
    while (this.initials.length < 3) this.initials += "A";
    if (!this.server || this.session?.tag === this.initials) return this.toCard();
    this.session = null;
    this.pinMode = "signin";
    this.pin = "";
    this.pinBusy = false;
    this.pinOffline = false;
    this.pinMessage = "";
    this.audio.select();
    this.phase = "pin";
    this.publish();
  }

  /** A key for the initials or PIN screen: from the keyboard, or from the on-screen pad on a phone. */
  keypad(key: string): void {
    if (this.phase === "pin") return this.pinKey(key);
    if (this.phase === "rival") return this.rivalKey(key);
    if (this.phase !== "initials") return;
    this.audio.unlock();
    if (/^[a-z]$/i.test(key) && this.initials.length < TAG_MAX) {
      this.initials += key.toUpperCase();
      this.audio.blip();
    } else if (key === "Backspace") {
      this.initials = this.initials.slice(0, -1);
      this.audio.blip();
    } else if (key === "Enter" && this.initials.length > 0) {
      this.afterName();
      return;
    }
    this.publish();
  }

  private pinKey(key: string): void {
    if (this.pinBusy) return;
    if (/^[0-9]$/.test(key) && this.pin.length < 4) {
      this.pin += key;
      this.pinMessage = "";
      this.pinOffline = false;
      this.audio.blip();
    } else if (key === "Backspace" && this.pin.length > 0) {
      this.pin = this.pin.slice(0, -1);
      this.audio.blip();
    } else if (key === "Escape" || key === "Backspace") {
      if (this.pinMode !== "signin") return this.openMenu("options");
      this.initials = "";
      this.phase = "initials";
    } else if (key === "Enter") {
      this.pinSubmit();
      return;
    }
    this.publish();
  }

  private pinSubmit(): void {
    const server = this.server;
    if (!server || this.pinBusy) return;
    // The server could not be reached last time: Enter again plays on this device without signing in.
    if (this.pinOffline) return this.toCard();
    if (this.pin.length < 4) return;
    if (this.pinMode === "old") {
      this.pinOld = this.pin;
      this.pin = "";
      this.pinMode = "new";
      this.audio.select();
      this.publish();
      return;
    }
    if (this.pinMode === "new") {
      const session = this.session;
      if (!session) return this.openMenu("options");
      this.pinBusy = true;
      this.pinMessage = "CHANGING";
      this.publish();
      void changePin(server, session.token, this.pinOld, this.pin).then((result) => {
        if (this.phase !== "pin") return;
        this.pinBusy = false;
        this.pin = "";
        this.pinOld = "";
        if (result === "ok") {
          this.say("PIN CHANGED", "good", false);
          this.openMenu("options");
          return;
        }
        this.pinMode = "old";
        this.pinMessage = result === "wrong-pin" ? "THAT WASN'T YOUR PIN · TRY AGAIN" : result === "locked" ? "TOO MANY TRIES · WAIT A FEW MINUTES" : result === "session" ? "SIGN IN AGAIN FIRST" : "CAN'T REACH THE SERVER · TRY AGAIN";
        this.publish();
      });
      return;
    }
    this.pinBusy = true;
    this.pinMessage = "CHECKING";
    this.publish();
    const tag = this.initials;
    void signIn(server, tag, this.pin).then((result) => {
      if (this.phase !== "pin" || this.initials !== tag) return;
      this.pinBusy = false;
      if (!result.ok) {
        this.pin = "";
        this.pinOffline = result.reason === "offline" || result.reason === "setup";
        this.pinMessage =
          result.reason === "wrong-pin" ? "WRONG PIN FOR THESE INITIALS"
          : result.reason === "locked" ? `TOO MANY TRIES · WAIT ${Math.max(1, Math.ceil((result.seconds ?? 300) / 60))} MIN`
          : result.reason === "offline" ? "CAN'T REACH THE SERVER · ENTER TO PLAY ON THIS DEVICE"
          : result.reason === "setup" ? "THE SERVER ISN'T SET UP YET · ENTER TO PLAY ON THIS DEVICE"
          : "THAT DID NOT WORK · TRY AGAIN";
        this.audio.blip();
        this.publish();
        return;
      }
      this.adopt(result.tag, result.token, { rep: result.rep, repEarned: result.repEarned, locker: result.locker }, result.created);
      // The setup's first screen says welcome (a callout too would sit on top of its title on a phone).
      if (result.created) return this.startSetup();
      this.toCard();
    });
  }

  /** The board's name for what is being played: the built-in course, or a generated one and the loops chosen. */
  private boardCourse(): { course: string; name: string } {
    const course = this.course;
    if (!course) return { course: QUICK_PLAY_BOARD, name: this.terrain?.course.name ?? "MANA SPRINGS" };
    const loops = [...new Set(this.roundHoles.map((entry) => entry.loop))].join("");
    return { course: `g${GENERATOR_VERSION}:${course.biome}:${course.seed}:${loops}`.slice(0, 80), name: course.name };
  }

  /** Fetches a course's online board and shows it when it arrives. */
  private showBoard(course: string, name: string, week: boolean): void {
    const server = this.server;
    if (!server) {
      this.leaders = null;
      return;
    }
    const asked: Leaders = { course, name, week, rows: null, offline: false };
    this.leaders = asked;
    void board(server, course, week).then((rows) => {
      // Something else has been asked for since.
      if (this.leaders !== asked) return;
      this.leaders = { ...asked, rows, offline: rows === null };
      if (this.menu?.id === "board") this.openMenu("board", this.menu.index);
      this.publish();
    });
  }

  /** A finished round goes on the course's board (when signed in), and the board is then shown. */
  private postRound(strokes: number, toPar: number): void {
    const server = this.server;
    if (!server) return;
    const { course, name } = this.boardCourse();
    const session = this.session;
    if (!session) return this.showBoard(course, name, false);
    this.leaders = { course, name, week: false, rows: null, offline: false };
    const ticket = this.roundTicket;
    this.roundTicket = Promise.resolve(null);
    void ticket.then((held) => postScore(server, session.token, course, this.roundHoles.length, strokes, toPar, held)).then(() => this.showBoard(course, name, false));
  }

  /** A round is over: it can now be sent as a challenge, it answers the challenge it was played for, and it goes on the board. */
  private finishRound(strokes: number, toPar: number): void {
    const { course, name } = this.boardCourse();
    const made = this.course;
    this.lastRound = {
      course,
      name,
      spec: made ? { kind: "gen", seed: made.seed, biome: made.biome, loops: [...new Set(this.roundHoles.map((entry) => entry.loop))], version: GENERATOR_VERSION, round: this.roundSeed } : { kind: "demo", round: this.roundSeed },
      holes: this.roundHoles.length,
      strokes,
      toPar,
    };
    const duel = this.duel;
    if (duel) {
      this.duelResult = strokes < duel.fromStrokes ? "won" : strokes > duel.fromStrokes ? "lost" : "tied";
      this.say(this.duelResult === "won" ? `YOU BEAT ${duel.from}!` : this.duelResult === "lost" ? `${duel.from} HOLDS ON` : `ALL SQUARE WITH ${duel.from}`, this.duelResult === "lost" ? "bad" : "good", false);
      if (this.server && this.session) void answerChallenge(this.server, this.session.token, duel.id, strokes, toPar);
      this.duels = null;
    }
    const tee = this.teeActive;
    if (tee) {
      const card = this.scores.map((score) => Math.max(1, Math.min(15, score ?? 15)));
      const target = this.teeLeader();
      if (target) this.duelResult = strokes < target.strokes ? "won" : strokes > target.strokes ? "lost" : "tied";
      const server = this.server;
      const session = this.session;
      if (server && session)
        void scoreTeeTime(server, session.token, tee.pin, strokes, toPar).then((result) => {
          if (!result.ok) return;
          tee.board = result.board;
          tee.played = true;
          this.teeTimes = null;
          this.handInSkins(tee, card);
          this.say(result.place === 1 ? (result.of > 1 ? `YOU LEAD TEE TIME ${tee.pin}!` : `FIRST ON TEE TIME ${tee.pin}`) : `${ordinal(result.place)} OF ${result.of} AT TEE TIME ${tee.pin}`, result.place === 1 ? "good" : "neutral", false);
          this.publish();
        });
    }
    this.postRound(strokes, toPar);
  }

  // --- Touch controls: everything the keys do while playing, for a phone ---

  /** A step of draw (-1) or fade (+1), before the swing. */
  shapeBy(direction: number): void {
    if (this.canShape) this.stepShape(direction);
    this.publish();
  }

  /** The views, for touch: fly down the hole and back, or look straight down on the shot. */
  viewBy(view: "flyover" | "top"): void {
    if (this.phase !== "aim" || this.tracker.stage !== "idle" || this.meter.stage !== "idle") return;
    if (view === "flyover") this.toggleFlyover();
    else if (!this.flyover) this.topView = !this.topView;
    this.dirty = true;
    this.publish();
  }

  /** Sets the shot shape outright, from full draw (-1) to full fade (+1), in the same thirds as the keys step through. */
  shapeTo(shape: number): void {
    if (!this.canShape) return;
    const next = Math.max(-1, Math.min(1, Math.round(shape * 3) / 3));
    if (next === this.spinX) return;
    this.spinX = next;
    this.audio.blip();
    this.previewDirty = true;
    this.dirty = true;
    this.publish();
  }

  /** Says when roll and spin are put on, for a golfer who tries to set them before the swing. */
  explainAirSpin(): void {
    if (this.phase !== "aim" || this.calloutQueue.some((line) => line.text.startsWith("ROLL AND SPIN"))) return;
    this.say("ROLL AND SPIN: SWIPE UP OR DOWN WHILE THE BALL IS IN THE AIR", "neutral", false);
    this.publish();
  }

  /** A tap of roll (-1) or spin back (+1), while the ball is in the air. */
  airSpinBy(direction: number): void {
    this.tapAirSpin(direction);
    this.publish();
  }

  /** Takes a club straight from the bag (the club picker). */
  clubPick(index: number): void {
    if (this.phase !== "aim" || this.tracker.stage !== "idle" || this.meter.stage !== "idle") return;
    this.changeClub(Math.max(0, Math.min(CLUBS.length - 1, index)) - this.clubIndex);
    this.publish();
  }

  /** A club longer (-1) or shorter (+1). */
  clubBy(direction: number): void {
    if (this.phase !== "aim" || this.tracker.stage !== "idle" || this.meter.stage !== "idle") return;
    this.changeClub(direction);
    this.publish();
  }

  /** Turns the aim left (-1) or right (+1) for as long as it is held; 0 lets go. */
  aimHold(direction: number): void {
    this.keys.delete("a");
    this.keys.delete("d");
    if (direction < 0) this.keys.add("a");
    else if (direction > 0) this.keys.add("d");
  }

  /** Pauses between shots: carry on, or quit to the lobby. */
  pause(): void {
    if (this.phase !== "aim") return;
    this.meter.cancel();
    this.tracker.cancel();
    this.audio.select();
    this.openMenu("pause");
    this.publish();
  }

  private resumeShot(): void {
    this.menu = null;
    this.phase = "aim";
    this.dirty = true;
    this.publish();
  }

  /** Leaves the round, contest shot or dare being played. Nothing about it is recorded. */
  private quitRound(): void {
    const server = this.server;
    const session = this.session;
    // A counted contest try that is walked away from is a miss.
    if (this.pinActive && this.pinCounts && server && session) void pinFinish(server, session.token, null);
    // A counted challenge walked away from keeps the points it has so far.
    const challenge = this.challenge;
    if (challenge?.counts && challenge.id !== null && challenge.score === null && server && session) void dailyFinish(server, session.token, challenge.id, challenge.points.reduce((a, b) => a + b, 0));
    if (challenge) {
      this.challenge = null;
      this.pinActive = false;
      this.duel = null;
      this.ticker = null;
      this.calloutQueue.length = 0;
      this.openDaily(challenge.kind);
      this.publish();
      return;
    }
    const contest = this.pinActive;
    this.pinActive = false;
    this.duel = null;
    this.duelResult = null;
    this.ticker = null;
    this.calloutQueue.length = 0;
    if (contest) this.openPin();
    else this.openMenu("lobby");
    this.publish();
  }

  // --- The weekly closest to the pin ---

  private pinResultHud(): { title: string; note: string; line: string } {
    const c = this.challenge;
    if (c) {
      const held = c.kind === "putt" ? this.puttBoardNow : this.dailyBoards[c.kind];
      const mine = held?.rows.find((row) => row.tag === this.session?.tag);
      const score = c.score ?? 0;
      const shown = (n: number): string => (c.kind === "putt" ? puttShown(n) : n >= DRIVE_ACE ? "ACE" : `${n} YDS`);
      return {
        title: c.kind === "drive" && score >= DRIVE_ACE ? "IN THE HOLE!" : c.kind === "putt" && score > 0 ? `HOLED! ${shown(score)}` : shown(score),
        note: c.note,
        line: c.counts ? `${mine ? `YOUR BEST THIS WEEK: ${shown(Math.max(mine.score, score))} · ` : ""}${held?.left ?? 0} ${(held?.left ?? 0) === 1 ? "TRY" : "TRIES"} LEFT TODAY` : "PRACTICE · IT DIDN'T COUNT",
      };
    }
    const { cm, counts } = this.pinLast;
    const mine = this.pinBoardNow?.rows.find((row) => row.tag === this.session?.tag);
    const left = this.pinBoardNow?.left ?? 0;
    return {
      title: cm === null ? "MISSED THE GREEN" : cm === 0 ? "IN THE HOLE!" : feetInches(cm),
      note: cm === null ? "ONLY A BALL THAT STOPS ON THE GREEN COUNTS" : cm === 0 ? "YOU CAN'T GET CLOSER THAN THAT" : "FROM THE PIN",
      line: counts ? `${mine ? `YOUR BEST THIS WEEK: ${feetInches(mine.cm)} · ` : ""}${left} ${left === 1 ? "TRY" : "TRIES"} LEFT TODAY` : "PRACTICE SHOT · IT DIDN'T COUNT",
    };
  }

  /** The contest menu, with this week's board fetched fresh. */
  private openPin(at = 0): void {
    this.pinActive = false;
    this.openMenu("pin", at);
    this.fetchWagers("pin");
    const server = this.server;
    if (!server) return;
    const session = this.session;
    void pinBoard(server, session?.token ?? null).then((held) => {
      this.pinBoardNow = held ?? this.pinBoardNow;
      this.pinOfflineNow = held === null;
      if (this.menu?.id === "pin") this.openMenu("pin", this.menu.index);
      this.publish();
    });
  }

  /** Spends a try (when signed in with tries left) and puts the ball down; otherwise it is practice. */
  private takePinShot(): void {
    const server = this.server;
    const session = this.session;
    if (!server || !session || (this.pinBoardNow?.left ?? 0) <= 0) return this.beginPinShot(false);
    void pinStart(server, session.token).then((started) => {
      if (this.menu?.id !== "pin") return;
      this.beginPinShot(started?.ok === true);
    });
  }

  private beginPinShot(counts: boolean): void {
    const spec = weeklyPin();
    this.challenge = null;
    this.course = null;
    this.useTerrain(demoCourse());
    this.duel = null;
    this.duelResult = null;
    this.menu = null;
    this.audio.unlock();
    this.audio.start();
    this.roundNumber += 1;
    this.resetMomentum();
    this.roundSeed = `pin-${spec.week}-${this.initials}-${this.roundNumber}`;
    this.roundRng = Rng.fromString(this.roundSeed);
    this.roundHoles = [{ loop: 0, hole: spec.hole }];
    this.holeIndex = 0;
    const hole = this.hole;
    this.roundPars = [hole.par];
    this.scores = [null];
    this.roundPutts = 0;
    // The ball goes down on the hole's line, the week's distance back from the pin.
    const line = [hole.tee, ...hole.centerline, hole.pin];
    let back = spec.yards * units.YARD;
    let ball = hole.tee;
    for (let i = line.length - 1; i > 0; i--) {
      const from = line[i]!;
      const to = line[i - 1]!;
      const span = Math.hypot(to.x - from.x, to.z - from.z);
      if (span >= back) {
        ball = { x: from.x + ((to.x - from.x) * back) / span, z: from.z + ((to.z - from.z) * back) / span };
        break;
      }
      back -= span;
    }
    this.holeState = { ...startHole(hole), ball };
    this.view.setDetailFocus([ball, hole.pin]);
    this.greenHitThisHole = false;
    this.holeRep = 0;
    // The same wind for everyone, all week.
    this.windMph = spec.windMph;
    this.windBearing = spec.windBearing;
    const biome = BIOMES[this.terrain.course.biome as BiomeId] ?? BIOMES.parkland;
    const speed = this.windMph * units.MPH;
    this.env = { airDensity: biome.airDensity, windX: speed * Math.sin(this.windBearing * DEG), windZ: -speed * Math.cos(this.windBearing * DEG) };
    this.ticker = null;
    this.calloutQueue.length = 0;
    this.pinActive = true;
    this.pinCounts = counts;
    this.prepareShot();
    this.phase = "aim";
    this.say(counts ? "CLOSEST TO THE PIN" : "PRACTICE SHOT", "neutral", false);
    this.publish();
  }

  /** The contest shot has stopped: measure it, record it, and go back to the board after a look. */
  private finishPinShot(result: ShotResult): void {
    const onGreen = result.outcome === "holed" || (result.outcome === "rest" && result.final.surface === SURFACE.GREEN);
    const cm = result.outcome === "holed" ? 0 : onGreen ? Math.round(result.stats.toPin * 100) : null;
    this.ticker = cm === null ? "MISSED THE GREEN" : `${feetInches(cm)} FROM THE PIN`;
    // The result panel says how it came out; nothing is left queued to pop up on a later screen.
    this.calloutQueue.length = 0;
    this.callout = null;
    if (cm !== null && cm < 200) this.cheer(0.8);
    const server = this.server;
    const session = this.session;
    this.pinLast = { cm, counts: this.pinCounts };
    // Once the try is recorded the board is read again, so the result can show the week's best and the tries left.
    if (this.pinCounts && server && session) {
      void pinFinish(server, session.token, cm)
        .then(() => pinBoard(server, session.token))
        .then((held) => {
          if (held) this.pinBoardNow = held;
          this.publish();
        });
    }
    this.pinActive = false;
    this.pinReturnAt = this.clock + 12;
    this.phase = "pinDone";
    this.publish();
  }

  /** Leaves the contest result for the board. */
  pinContinue(): void {
    if (this.phase !== "pinDone") return;
    if (this.challenge) this.challengeContinue();
    else this.openPin();
  }

  // --- The daily challenges: Longest Drive and Long Putt (dailies.ts) ---

  /** What a challenge is aimed at: the cup, for both (the range's cup is at the bottom of the valley, for an ace). */
  private challengeTargets(kind: DailyKind): { x: number; z: number }[] {
    const hole = this.terrain.course.holes[DAILY_HOLE[kind]] ?? this.hole;
    return [hole.pin];
  }

  /** Where the week's long putt starts: the week's distance from the cup, brought in until it is on the green. */
  /** Long Putt: where the ball sits while the spot is picked, as feet and a bearing from the cup. */
  private spotFeet = 40;
  private spotAngle = 0;

  /** The spot so many feet from the week's cup on this bearing, or null if it is not on the green. */
  private spotAt(feet: number, angle: number): { x: number; z: number } | null {
    const pin = this.hole.pin;
    const at = { x: pin.x + Math.cos(angle) * feet * 0.3048, z: pin.z + Math.sin(angle) * feet * 0.3048 };
    return this.terrain.surface(at.x, at.z) === SURFACE.GREEN ? at : null;
  }

  /** Starts the spot pick: 40 feet out, on the side of the green facing the way in, or the nearest that is on it. */
  private firstSpot(): { x: number; z: number } {
    const pin = this.hole.pin;
    const tee = this.hole.tee;
    const way = Math.atan2(tee.z - pin.z, tee.x - pin.x);
    for (let feet = 40; feet >= PUTT_MIN_FEET; feet -= 2) {
      for (let turn = 0; turn < 24; turn++) {
        const angle = way + (turn % 2 ? 1 : -1) * Math.ceil(turn / 2) * (Math.PI / 12);
        const at = this.spotAt(feet, angle);
        if (at) {
          this.spotFeet = feet;
          this.spotAngle = angle;
          return at;
        }
      }
    }
    this.spotFeet = PUTT_MIN_FEET;
    this.spotAngle = way;
    return { x: pin.x + Math.cos(way) * PUTT_MIN_FEET * 0.3048, z: pin.z + Math.sin(way) * PUTT_MIN_FEET * 0.3048 };
  }

  /** Moves the ball while the spot is picked: further out or in (feet), and round the cup (feet of arc). Stays on the green. */
  private moveSpot(outFeet: number, roundFeet: number): void {
    const feet = Math.max(PUTT_MIN_FEET, Math.min(250, this.spotFeet + outFeet));
    const angle = this.spotAngle + roundFeet / Math.max(feet, 1);
    const at = this.spotAt(feet, angle);
    if (!at) {
      this.audio.blip();
      return;
    }
    this.spotFeet = feet;
    this.spotAngle = angle;
    this.holeState = { ...this.holeState, ball: at };
    this.placeAtAddress();
    this.aimDeg = bearingCdeg(this.ball, this.goal) / 100;
    this.previewDirty = true;
    this.addressCamera(false);
    this.spotTicker();
    this.dirty = true;
  }

  private spotTicker(): void {
    const leader = this.puttBoardNow?.rows[0];
    const toBeat = leader && leader.score > 0 ? ` · TO BEAT: ${leader.tag} ${puttShown(leader.score)}` : "";
    this.ticker = `PICK YOUR SPOT: ${this.spotFeet.toFixed(1)} FT${toBeat} · ARROWS OR DRAG · ENTER TO PUTT`;
  }

  /** Locks the spot in: from here it is an ordinary putt. */
  private confirmSpot(): void {
    if (!this.spotPick) return;
    this.spotPick = false;
    this.spotDrag = null;
    const c = this.challenge;
    if (c) c.spot = { ...this.ball };
    this.ticker = `${this.spotFeet.toFixed(1)} FT · HOLE IT`;
    this.audio.blip();
    this.dirty = true;
    this.publish();
  }

  /** Marks where this week's holed putts were struck from: the leader in gold, the golfer's own green. */
  private showPuttMarkers(): void {
    const rows = (this.puttBoardNow?.rows ?? []).filter((row) => row.spot && row.score > 0);
    this.view.setDriveMarkers(rows.map((row, n) => ({ ...row.spot!, label: `${n === 0 ? "LEADER " : ""}${row.tag} ${puttShown(row.score)}`, kind: n === 0 ? ("record" as const) : row.tag === this.session?.tag ? ("mine" as const) : ("other" as const) })));
  }

  /** Backs a golfer on this week's Long Putt with rep (taken off now, as a purchase is; given back if the server says no). */
  private placeBet(amount: number): void {
    const server = this.server;
    const session = this.session;
    const tag = this.betOn;
    if (!server || !session || !tag || !(amount > 0) || this.rep < amount) {
      this.audio.blip();
      return;
    }
    void wagerBack(server, session.token, this.betGame, tag, amount).then((done) => {
      if (done === true) {
        this.spendRep(amount);
        this.say(`${amount.toLocaleString()} REP ON ${tag}`, "good", false);
        this.audio.fanfare(1);
      } else {
        this.say(done === "closed" ? "BETS ARE CLOSED FOR THIS WEEK" : done === "no-rep" ? "NOT ENOUGH REP ON THE SERVER YET" : done === "not-on-board" ? `${tag} ISN'T ON THE BOARD` : done === "setup" ? "BETS AREN'T ON THE SERVER YET" : "COULDN'T PLACE THE BET", "bad", false);
      }
      this.backToBoard();
    });
  }

  /** The rows a challenge's board gets for its wagers: today's pot, backing a golfer, and the golfer's own bets. Signed in only. */
  private wagerItems(game: WagerGame, anyone: boolean): MenuItem[] {
    if (!this.session || !this.server) return [];
    const w = this.wagers[game];
    if (!w) return [];
    const best = (n: number): string => (game === "pin" ? feetInches(n) : game === "drive" ? (n >= DRIVE_ACE ? "ACE" : `${n} YDS`) : puttShown(n));
    return [
      {
        label: `TODAY'S POT: ${w.pot.toLocaleString()} REP`,
        chip: "POT",
        tone: "gold",
        detail: w.pot > 0 ? `${w.stakers} IN${w.leader ? ` · LEADING: ${w.leader.tag} ${best(w.leader.best)}` : ""}${w.mine > 0 ? ` · YOU'RE IN FOR ${w.mine.toLocaleString()}` : ""}` : "STAKE REP ON TODAY'S ATTEMPT · BEST OF THE DAY TAKES THE POT",
      },
      ...(w.betsOpen && anyone ? [{ label: "BACK A GOLFER", chip: "BET", detail: "BET ON THIS WEEK'S WINNER · BACKERS OF THE WINNER SPLIT THE LOSING BETS" }] : []),
      ...w.bets.map((bet) => ({ label: `YOUR BET: ${bet.tag}`, detail: `${bet.amount.toLocaleString()} REP`, chip: "BET", tone: "good" as const, score: `${bet.amount.toLocaleString()} REP` })),
    ];
  }

  /** A wager row picked on a challenge's board. */
  private wagerPick(game: WagerGame, label: string): void {
    this.betGame = game;
    if (label.startsWith("TODAY'S POT")) this.openMenu("dayStake");
    else if (label === "BACK A GOLFER") this.openMenu("puttBet");
  }

  /** Reads a challenge's wagers, and redraws its board when they arrive. */
  private fetchWagers(game: WagerGame): void {
    const server = this.server;
    const session = this.session;
    if (!server || !session) return;
    void wagerBoard(server, session.token, game).then((held) => {
      if (!held || held === "setup") return;
      this.wagers[game] = held;
      const board = game === "pin" ? "pin" : "dailyBoard";
      if (this.menu?.id === board && (game === "pin" || this.dailyKind === game)) this.openMenu(board, this.menu.index);
      this.publish();
    });
  }

  /** Back to the board of the challenge being bet on. */
  private backToBoard(): void {
    if (this.betGame === "pin") this.openPin();
    else this.openDaily(this.betGame);
  }

  /** Stakes rep on today's attempt (taken off once the server takes it). */
  private placeStake(amount: number): void {
    const server = this.server;
    const session = this.session;
    const game = this.betGame;
    if (!server || !session || !(amount > 0) || this.rep < amount) {
      this.audio.blip();
      return;
    }
    void wagerStake(server, session.token, game, amount).then((done) => {
      if (typeof done === "object") {
        this.spendRep(amount);
        this.say(`${amount.toLocaleString()} REP ON TODAY'S ${WAGER_NAMES[game]} · POT ${done.pot.toLocaleString()} REP`, "good", false);
        this.audio.fanfare(1);
      } else {
        this.say(done === "no-rep" ? "NOT ENOUGH REP ON THE SERVER YET" : done === "setup" ? "DAILY POTS AREN'T ON THE SERVER YET" : "COULDN'T STAKE THAT", "bad", false);
      }
      this.backToBoard();
    });
  }

  /** Takes rep off (or, negative, gives it back): kept on this device and saved to the server. */
  private spendRep(amount: number): void {
    this.rep = Math.max(0, this.rep - amount);
    writeRep(this.rep);
    this.sync();
    this.dirty = true;
  }

  /** Where the ball is aimed (and, for the putt, measured): the challenge's aim point, the pin otherwise. */
  private get goal(): { x: number; z: number } {
    const c = this.challenge;
    if (!c) return this.hole.pin;
    return this.challengeTargets(c.kind)[0] ?? this.hole.pin;
  }

  /** A challenge's board, read fresh. */
  private openDaily(kind: DailyKind, at = 0): void {
    this.challenge = null;
    this.dailyKind = kind;
    this.openMenu("dailyBoard", at);
    this.fetchWagers(kind);
    const server = this.server;
    if (!server) return;
    const session = this.session;
    void (kind === "drive" ? driveBoard(server, session?.token ?? null, rangeOf(weekOf(Date.now()))) : puttBoard(server, session?.token ?? null)).then((held) => {
      if (held && held !== "setup") {
        if (kind === "drive") {
          this.dailyBoards.drive = held as DriveBoard;
          this.driveBoardNow = held as DriveBoard;
        } else this.puttBoardNow = held as PuttBoard;
      }
      this.dailyOffline = held === null;
      this.dailyNotSetUp = held === "setup";
      if (this.menu?.id === "dailyBoard" && this.dailyKind === kind) this.openMenu("dailyBoard", this.menu.index);
      this.publish();
    });
  }

  /** Spends a try (signed in, with tries left) and starts; otherwise it is practice. */
  private takeDaily(): void {
    const kind = this.dailyKind;
    const server = this.server;
    const session = this.session;
    if (kind === "putt") {
      // A counted putt costs its entry, into the week's pot; without the rep (or a try) it is practice.
      if (!server || !session || (this.puttBoardNow?.left ?? 0) <= 0 || this.rep < PUTT_ENTRY) return this.beginDaily(kind, null);
      void puttStart(server, session.token).then((started) => {
        if (this.menu?.id !== "dailyBoard") return;
        if (started && started !== "setup") {
          this.spendRep(PUTT_ENTRY);
          if (this.puttBoardNow) this.puttBoardNow = { ...this.puttBoardNow, pot: started.pot, left: started.left };
          this.say(`${PUTT_ENTRY} REP IN THE POT · NOW ${started.pot.toLocaleString()} REP`, "neutral", false);
        }
        this.beginDaily(kind, started && started !== "setup" ? started.id : null);
      });
      return;
    }
    if (!server || !session || (this.dailyBoards[kind]?.left ?? 0) <= 0) return this.beginDaily(kind, null);
    void dailyStart(server, session.token, kind).then((started) => {
      if (this.menu?.id !== "dailyBoard") return;
      this.beginDaily(kind, started?.id ?? null);
    });
  }

  private beginDaily(kind: DailyKind, id: number | null): void {
    const week = weekOf(Date.now());
    this.course = null;
    // The drive is on this week's driving range; the putt on this week's giant green.
    this.useTerrain(kind === "drive" ? rangeTerrain(rangeOf(week)) : puttingTerrain(week));
    this.duel = null;
    this.duelResult = null;
    this.menu = null;
    this.audio.unlock();
    this.audio.start();
    this.roundNumber += 1;
    this.resetMomentum();
    this.roundSeed = `daily-${kind}-${week}-${this.initials}-${this.roundNumber}`;
    this.roundRng = Rng.fromString(this.roundSeed);
    this.roundHoles = [{ loop: 0, hole: DAILY_HOLE[kind] }];
    this.holeIndex = 0;
    this.roundPars = [this.hole.par];
    this.scores = [null];
    this.roundPutts = 0;
    // The same wind for everyone, all week; on the range it gusts, harder or softer for each try.
    const wind = weeklyWind(kind, week);
    this.driveWind = kind === "drive" ? { base: wind.mph, mph: Math.round(wind.mph * gustOf(this.roundSeed)) } : null;
    this.windMph = this.driveWind?.mph ?? wind.mph;
    this.windBearing = wind.bearing;
    const biome = BIOMES[this.terrain.course.biome as BiomeId] ?? BIOMES.parkland;
    const speed = this.windMph * units.MPH;
    this.env = { airDensity: biome.airDensity, windX: speed * Math.sin(this.windBearing * DEG), windZ: -speed * Math.cos(this.windBearing * DEG) };
    this.challenge = { kind, counts: id !== null, id, shot: 0, points: [], score: null, note: "" };
    this.say(id !== null ? DAILY_NAMES[kind] : `${DAILY_NAMES[kind]} · PRACTICE`, "neutral", false);
    if (this.driveWind) {
      const { base, mph } = this.driveWind;
      this.say(mph > base + 1 ? `GUST! ${mph} MPH (${base} MPH THIS WEEK)` : mph < base - 1 ? `IT'S DROPPED: ${mph} MPH (${base} MPH THIS WEEK)` : `WIND ${mph} MPH`, mph >= 25 ? "big" : "neutral", false);
    }
    this.challengeShot();
  }

  /** Marks where this week's best drives stopped on the range, the world record in gold and the golfer's own in green. */
  private showDriveMarkers(): void {
    const held = this.driveBoardNow;
    const yards = (score: number): string => (score >= DRIVE_ACE ? "ACE" : `${score}`);
    const markers: { x: number; z: number; label: string; kind: "record" | "mine" | "other" }[] = [];
    if (held?.record?.spot) markers.push({ ...held.record.spot, label: `WR ${held.record.tag} ${yards(held.record.score)}`, kind: "record" });
    for (const row of held?.rows ?? []) {
      if (!row.spot || row.score <= 0) continue;
      markers.push({ ...row.spot, label: `${row.tag} ${yards(row.score)}`, kind: row.tag === this.session?.tag ? "mine" : "other" });
    }
    this.view.setDriveMarkers(markers);
  }

  /** Puts the ball on the tee for the challenge's next shot, club and aim set for the bullseye in play. */
  private challengeShot(): void {
    const c = this.challenge;
    if (!c) return;
    const hole = this.hole;
    const start = c.kind === "putt" ? this.firstSpot() : hole.tee;
    this.holeState = { ...startHole(hole), ball: start };
    this.view.setDetailFocus([start, ...this.challengeTargets(c.kind)]);
    if (c.kind === "drive") this.showDriveMarkers();
    else this.showPuttMarkers();
    this.greenHitThisHole = false;
    this.holeRep = 0;
    this.ticker = null;
    this.calloutQueue.length = 0;
    this.callout = null;
    this.prepareShot();
    // The driver for the drive, the putter for the putt, aimed straight down the hole (or at the cup).
    this.clubIndex = c.kind === "putt" ? CLUBS.findIndex((club) => club.putter) : 0;
    this.aimDeg = bearingCdeg(this.ball, this.goal) / 100;
    this.previewDirty = true;
    this.addressCamera(true);
    this.phase = "aim";
    // The putt starts with the spot pick.
    this.spotPick = c.kind === "putt";
    this.spotDrag = null;
    if (this.spotPick) this.spotTicker();
    this.dirty = true;
    this.publish();
  }

  /** A challenge shot has stopped: score it, and either line up the next or finish the try. */
  private finishChallengeShot(result: ShotResult): void {
    const c = this.challenge;
    if (!c) return;
    const goal = this.goal;
    const lost = result.outcome === "water" || result.outcome === "ob";
    this.calloutQueue.length = 0;
    this.callout = null;
    let points: number;
    if (c.kind === "putt") {
      // Measured from the spot it was putted from (set when the spot was locked in).
      const from = c.spot ?? goal;
      const feet = Math.hypot(from.x - goal.x, from.z - goal.z) / 0.3048;
      const holed = result.outcome === "holed";
      points = puttScore(feet, holed);
      const leader = this.puttBoardNow?.rows[0];
      c.note = !holed ? (leader && leader.score > 0 ? `MISSED · ${leader.tag}'S ${puttShown(leader.score)} STILL LEADS` : "MISSED · NOBODY'S HOLED ONE YET") : !leader || leader.score <= 0 || points > leader.score ? "NEW LEADER!" : `HOLED! ${leader.tag} STILL LEADS WITH ${puttShown(leader.score)}`;
    } else {
      const yards = Math.round(result.stats.total / units.YARD);
      const surface = result.final.surface;
      // The green and its fringe are the end of the fairway: a drive that stops there counts too.
      const inPlay = surface === SURFACE.FAIRWAY || surface === SURFACE.FRINGE || surface === SURFACE.GREEN;
      const record = this.driveBoardNow?.record?.score ?? 0;
      points = result.outcome === "holed" ? DRIVE_ACE : lost ? 0 : driveScore(yards, inPlay);
      c.note =
        result.outcome === "holed" ? `A ${yards}-YARD ACE! LEGENDARY!`
        : lost ? "LOST · NO SCORE"
        : points === 0 ? `${yards} YDS BUT OFF THE FAIRWAY · NO SCORE`
        : record > 0 && points > record ? "NEW WORLD RECORD!"
        : surface === SURFACE.GREEN ? "ON THE GREEN!"
        : yards >= 330 ? "MONSTER DRIVE!"
        : yards >= 300 ? "BOMBED IT!"
        : "IN THE FAIRWAY";
      c.spot = { x: result.final.x, z: result.final.z };
    }
    if ((c.kind === "putt" && points > 0) || (c.kind === "drive" && points >= 300)) this.cheer(points >= DRIVE_ACE || (c.kind === "putt" && points >= 400) ? 1 : 0.8);
    c.points.push(points);
    c.shot += 1;
    this.ticker = c.kind === "putt" ? `${puttShown(points)} · ${c.note}` : points >= DRIVE_ACE ? c.note : `${points} YDS · ${c.note}`;
    // Every challenge is one shot now, so the try ends here.
    const score = points;
    c.score = score;
    const server = this.server;
    const session = this.session;
    const kind = c.kind;
    if (c.counts && c.id !== null && server && session) {
      if (kind === "drive") {
        const arena = rangeOf(weekOf(Date.now()));
        void driveFinish(server, session.token, c.id, score, arena, c.spot ?? { x: 0, z: 0 })
          .then(() => driveBoard(server, session.token, arena))
          .then((held) => {
            if (held && held !== "setup") {
              this.dailyBoards.drive = held;
              this.driveBoardNow = held;
              if (this.challenge?.kind === "drive") this.showDriveMarkers();
            }
            this.publish();
          });
      } else {
        void puttFinish(server, session.token, c.id, score, c.spot ?? { x: 0, z: 0 })
          .then(() => puttBoard(server, session.token))
          .then((held) => {
            if (held && held !== "setup") {
              this.puttBoardNow = held;
              if (this.challenge?.kind === "putt") this.showPuttMarkers();
            }
            this.publish();
          });
      }
    }
    this.pinReturnAt = this.clock + 12;
    this.phase = "pinDone";
    this.publish();
  }

  /** On from a challenge shot's result: the next ball, or back to the board when the try is done. */
  private challengeContinue(): void {
    const c = this.challenge;
    if (!c) return;
    if (c.score === null) return this.challengeShot();
    this.openDaily(c.kind);
  }

  /** Collects Long Putt winnings on signing in: a pot won, bets won, or bets refunded on a week nobody holed one. */
  private claimPutt(): void {
    const server = this.server;
    const session = this.session;
    if (!server || !session) return;
    void puttClaim(server, session.token).then((won) => {
      if (won.rep <= 0 || this.session !== session) return;
      this.rep += won.rep;
      this.repEarned += won.rep;
      writeRep(this.rep);
      writeRepEarned(this.repEarned);
      this.sync();
      for (const line of won.lines) this.say(`${line.why} · +${line.rep.toLocaleString()} REP`, "good", false);
      this.audio.fanfare(2);
      this.publish();
    });
  }

  /** Collects closest-to-the-pin winnings on signing in. */
  private claimPin(): void {
    const server = this.server;
    const session = this.session;
    if (!server || !session) return;
    void pinClaim(server, session.token).then((won) => {
      if (won <= 0 || this.session !== session) return;
      this.rep += won;
      this.repEarned += won;
      writeRep(this.rep);
      writeRepEarned(this.repEarned);
      this.sync();
      this.say(`CLOSEST TO THE PIN WINNER · +${won.toLocaleString()} REP`, "good", false);
      this.audio.fanfare(2);
      this.publish();
    });
  }

  /** The multiplayer menu, with the golfer's challenges fetched fresh. */
  /** Signed in, tells the server once a minute that this golfer is here and what they are up to (for who's online). */
  private keepOnline(): void {
    const server = this.server;
    const session = this.session;
    if (!server || !session || document.visibilityState !== "visible") return;
    if (this.pingedAs === session.token && this.clock - this.pingedAt < 60) return;
    this.pingedAt = this.clock;
    this.pingedAs = session.token;
    void ping(server, session.token, this.doing());
  }

  /** What this golfer is up to, as others see it in who's online. */
  private doing(): string {
    const playing = this.phase === "intro" || this.phase === "aim" || this.phase === "flight" || this.phase === "holeOut" || this.phase === "pinDone";
    if (!playing) return this.phase === "locker" ? "IN THE PRO SHOP" : "IN THE CLUBHOUSE";
    if (this.challenge || this.pinActive) return "ON THE DAILY CHALLENGES";
    const name = (this.course?.name ?? this.terrain.course.name).toUpperCase();
    return this.duel ? `ON A DARE AT ${name}` : `PLAYING ${name}`;
  }

  private openDuels(at = 0): void {
    const server = this.server;
    const session = this.session;
    this.openMenu("duels", at);
    if (!server || !session) return;
    void online(server, session.token).then((here) => {
      if (this.session !== session || here === null) return;
      this.onlineNow = here === "setup" ? [] : here;
      if (this.menu?.id === "duels") this.openMenu("duels", this.menu.index);
      this.publish();
    });
    void challenges(server, session.token).then((rows) => {
      if (this.session !== session) return;
      this.duels = rows ?? this.duels;
      this.duelsOffline = rows === null;
      if (this.menu?.id === "duels") this.openMenu("duels", this.menu.index);
      this.publish();
    });
  }

  /** Typing a tee time's code: four digits, then it's looked up. */
  private codeKey(key: string): void {
    if (/^[0-9]$/.test(key) && this.rival.length < 4) {
      this.rival += key;
      this.rivalMessage = "";
      this.audio.blip();
    } else if (key === "Backspace" && this.rival.length > 0) {
      this.rival = this.rival.slice(0, -1);
      this.audio.blip();
    } else if (key === "Escape" || key === "Backspace") {
      this.openDuels();
      return;
    }
    if (this.rival.length === 4 && (key === "Enter" || /^[0-9]$/.test(key))) {
      const code = this.rival;
      this.rivalBusy = true;
      this.rivalMessage = "LOOKING UP";
      this.publish();
      void this.fetchTeeTime(code).then((found) => {
        if (this.phase !== "rival") return;
        this.rivalBusy = false;
        if (found === true) return;
        this.rival = "";
        this.rivalMessage = found;
        this.publish();
      });
      return;
    }
    this.publish();
  }

  private teeList(): TeeTimeSummary[] {
    return Array.isArray(this.teeTimes) ? this.teeTimes : [];
  }

  /** The tee time being played's leader, other than this golfer (the target to beat), if any. */
  private teeLeader(): { tag: string; strokes: number; toPar: number } | null {
    const leader = this.teeActive?.board.find((row) => row.tag !== this.initials);
    return leader ?? null;
  }

  /** Looks a tee time up and shows it. True when shown; otherwise a line saying why not. */
  private async fetchTeeTime(code: string): Promise<true | string> {
    const server = this.server;
    const session = this.session;
    if (!server || !session) return "SIGN IN WITH A PIN FIRST";
    const result = await openTeeTime(server, session.token, code);
    if (!result.ok)
      return result.reason === "no-such-pin" ? `NO TEE TIME ${code} · CHECK THE CODE` : result.reason === "setup" ? "THE SERVER NEEDS ITS UPDATE (0010)" : result.reason === "session" ? "SIGN IN AGAIN FIRST" : "CAN'T REACH THE SERVER · TRY AGAIN";
    this.teeTime = result.tee;
    this.openMenu("teeTime");
    this.publish();
    return true;
  }

  private showTeeTime(code: string): void {
    void this.fetchTeeTime(code).then((found) => {
      if (found !== true) this.say(found, "bad", false);
    });
  }

  /** The course for a new tee time is built: it gets its code, and its screen opens. */
  private startTeeTime(course: GeneratedCourse, loops: number[], skins = 0): void {
    const server = this.server;
    const session = this.session;
    if (!server || !session) return this.openMenu("course");
    const spec = { kind: "gen" as const, seed: course.seed, biome: course.biome, loops, version: GENERATOR_VERSION, round: `tee-${newSeed()}` };
    const key = `g${GENERATOR_VERSION}:${course.biome}:${course.seed}:${loops.join("")}`.slice(0, 80);
    const holes = loops.length * 3;
    this.say("GETTING YOUR CODE", "neutral", false);
    void createTeeTime(server, session.token, { course: key, name: course.name, spec, holes, strokes: null, toPar: null, skins }).then((result) => {
      if (!result.ok) {
        this.say(result.reason === "setup" ? (skins > 0 ? "SKINS NEED THE SERVER'S UPDATE (0014)" : "THE SERVER NEEDS ITS UPDATE (0010)") : result.reason === "too-many" ? "THAT'S A LOT OF TEE TIMES · TRY LATER" : "CAN'T REACH THE SERVER · TRY AGAIN", "bad", false);
        this.openMenu("course");
        this.publish();
        return;
      }
      this.teeTime = { pin: result.pin, from: this.initials, course: key, name: course.name, spec, holes, daysLeft: 7, played: false, board: [], skins: skins > 0 ? { ante: skins, cards: 0, settled: false, holes: [], players: [] } : null, carded: false };
      this.teeTimes = null;
      this.openMenu("teeTime");
      this.publish();
    });
  }

  /** Plays a tee time: its course, its holes, its wind and luck. */
  private playTeeTime(tee: TeeTime): void {
    const spec = tee.spec;
    const ante = tee.skins && !tee.skins.settled && !tee.carded ? tee.skins.ante * tee.holes : 0;
    if (ante > this.rep) this.say(`SKINS ANTE IS ${ante.toLocaleString()} REP · THIS ROUND PLAYS FOR THE BOARD ONLY`, "bad", false);
    this.teeActive = tee;
    if (spec.kind === "demo") return this.startDemoRound(null, tee);
    if (spec.version !== GENERATOR_VERSION) return this.say("THAT COURSE IS FROM AN OLDER VERSION OF THE GAME", "bad", false);
    if (this.course?.seed === spec.seed && this.course.biome === spec.biome) {
      return this.startRound(spec.loops.flatMap((loop) => [0, 1, 2].map((hole) => ({ loop, hole }))), null, tee);
    }
    this.beginGeneration(spec.seed, spec.biome as BiomeId);
  }

  /** A skins tee time's rows: each golfer's skins and net rep, the holes, and (for its starter) paying out. */
  private skinsItems(skins: Skins, mine: boolean): MenuItem[] {
    const signed = (n: number): string => (n > 0 ? `+${n.toLocaleString()}` : n.toLocaleString());
    const taken = (tag: string): number => skins.holes.filter((h) => h.tag === tag).length;
    const holes = skins.holes.map((h) => `${h.hole} ${h.tag ?? "CARRY"}`).join(" · ");
    return [
      ...(skins.cards > 0
        ? [{ label: skins.settled ? "SKINS PAID" : "SKINS SO FAR", chip: "SKINS", tone: "gold" as const, detail: `${holes}${skins.settled ? "" : " · CHANGES AS MORE CARDS COME IN"}` }]
        : [{ label: "SKINS", chip: "SKINS", tone: "gold" as const, detail: `NO CARDS IN YET · ${skins.ante} REP A HOLE · TIES CARRY OVER` }]),
      ...skins.players.map((p) => ({
        label: p.tag,
        who: p.tag,
        photo: p.photo,
        chip: `${taken(p.tag)} SKIN${taken(p.tag) === 1 ? "" : "S"}`,
        tone: p.tag === this.initials ? ("good" as const) : ("plain" as const),
        detail: `${p.card.reduce((a, b) => a + b, 0)} STROKES · WON ${p.won.toLocaleString()} OF ${p.ante.toLocaleString()} IN`,
        score: `${signed(p.net)} REP`,
      })),
      ...(mine && !skins.settled && skins.cards >= 2 ? [{ label: "PAY OUT THE SKINS", tone: "gold" as const, detail: "SETTLE NOW · OTHERWISE THEY PAY WHEN THE TEE TIME RUNS OUT" }] : []),
    ];
  }

  /** A finished round on a skins tee time: the golfer's first one there is their card, and the ante goes in. */
  private handInSkins(tee: TeeTime, card: number[]): void {
    const server = this.server;
    const session = this.session;
    const skins = tee.skins;
    if (!server || !session || !skins || skins.settled || tee.carded || card.length !== tee.holes) return;
    const ante = skins.ante * tee.holes;
    if (this.rep < ante) return;
    void skinsCard(server, session.token, tee.pin, card).then((result) => {
      if (!result.ok) {
        if (result.reason === "no-rep") this.say(`NOT ENOUGH REP FOR THE ${ante.toLocaleString()} SKINS ANTE`, "bad", false);
        else if (result.reason === "settled") this.say("THESE SKINS ARE ALREADY PAID OUT", "neutral", false);
        return;
      }
      this.spendRep(ante);
      tee.carded = true;
      tee.skins = result.skins;
      const me = result.skins?.players.find((p) => p.tag === this.initials);
      const taken = result.skins?.holes.filter((h) => h.tag === this.initials).length ?? 0;
      this.say(me ? `SKINS CARD IN · ${taken} SKIN${taken === 1 ? "" : "S"} SO FAR · ${me.net >= 0 ? "+" : ""}${me.net.toLocaleString()} REP` : "SKINS CARD IN", taken > 0 ? "good" : "neutral", false);
      this.publish();
    });
  }

  /** The starter settles a skins tee time now. */
  private payOutSkins(tee: TeeTime): void {
    const server = this.server;
    const session = this.session;
    if (!server || !session) return;
    void skinsClose(server, session.token, tee.pin).then((result) => {
      if (!result.ok) return this.say(result.reason === "setup" ? "SKINS NEED THE SERVER'S UPDATE (0014)" : "COULDN'T PAY OUT THE SKINS", "bad", false);
      tee.skins = result.skins;
      this.say("SKINS PAID · WINNINGS ARRIVE AT EACH GOLFER'S NEXT SIGN-IN", "good", false);
      this.claimPutt();
      if (this.menu?.id === "teeTime") this.openMenu("teeTime", this.menu.index);
      this.publish();
    });
  }

  /** Hands the code over: the phone's share sheet where there is one, otherwise the clipboard. */
  private shareTeeTime(tee: TeeTime): void {
    const text = `Tee time ${tee.pin} on Tee Jam: ${tee.name}, ${tee.holes} holes. Tap Compete, Multiplayer, Join a tee time, and type ${tee.pin}. ${location.origin}${location.pathname}`;
    const nav = navigator as Navigator & { share?: (data: { text: string }) => Promise<void> };
    if (typeof nav.share === "function") {
      void nav.share({ text }).catch(() => undefined);
      return;
    }
    void navigator.clipboard?.writeText(text).then(
      () => this.say(`CODE ${tee.pin} COPIED · PASTE IT TO FRIENDS`, "good", false),
      () => this.say(`YOUR CODE IS ${tee.pin}`, "neutral", false),
    );
  }

  /** Plays a challenge: the same course over the same holes. */
  private playDuel(duel: Challenge): void {
    const spec = duel.spec;
    if (!spec) return this.say("THAT COURSE CAN'T BE BUILT HERE", "bad", false);
    if (spec.kind === "demo") return this.startDemoRound(duel);
    if (spec.version !== GENERATOR_VERSION) return this.say("THAT COURSE IS FROM AN OLDER VERSION OF THE GAME", "bad", false);
    this.duel = duel;
    this.beginGeneration(spec.seed, spec.biome as BiomeId);
  }

  /** Opens the screen that asks who to send the last round to. */
  private pickRival(tag = "", code = false): void {
    if (!this.server || !this.session) return this.say("SIGN IN WITH A PIN FIRST", "neutral", false);
    if (!code && !this.lastRound) return this.say("PLAY A ROUND FIRST, THEN SEND IT", "neutral", false);
    this.rivalCode = code;
    // From the online list the name is filled in: Enter sends it.
    this.rival = tag;
    this.rivalBusy = false;
    this.rivalMessage = "";
    this.menu = null;
    this.phase = "rival";
    this.publish();
  }

  private rivalKey(key: string): void {
    if (this.rivalBusy) return;
    if (this.rivalCode) return this.codeKey(key);
    if (/^[a-z0-9]$/i.test(key) && this.rival.length < TAG_MAX) {
      this.rival += key.toUpperCase();
      this.rivalMessage = "";
      this.audio.blip();
    } else if (key === "Backspace" && this.rival.length > 0) {
      this.rival = this.rival.slice(0, -1);
      this.audio.blip();
    } else if (key === "Escape" || key === "Backspace") {
      this.openDuels();
      return;
    } else if (key === "Enter" && this.rival.length >= 3) {
      const server = this.server;
      const session = this.session;
      const round = this.lastRound;
      if (!server || !session || !round) return this.openDuels();
      const tag = this.rival;
      this.rivalBusy = true;
      this.rivalMessage = "SENDING";
      this.publish();
      void sendChallenge(server, session.token, tag, round).then((result) => {
        if (this.phase !== "rival") return;
        this.rivalBusy = false;
        if (result.ok) {
          this.say(`CHALLENGE SENT TO ${tag}`, "good", false);
          this.openDuels();
          return;
        }
        this.rival = "";
        this.rivalMessage =
          result.reason === "no-such-tag" ? `NOBODY CALLED ${tag} HAS SIGNED IN YET`
          : result.reason === "yourself" ? "THAT'S YOU · PICK SOMEONE ELSE"
          : result.reason === "too-many" ? `${tag} ALREADY HAS PLENTY FROM YOU · WAIT FOR AN ANSWER`
          : result.reason === "session" ? "SIGN IN AGAIN FIRST"
          : "CAN'T REACH THE SERVER · TRY AGAIN";
        this.publish();
      });
      return;
    }
    this.publish();
  }

  /** Sends rep and wardrobe to the server when signed in. A change made while one save is in flight goes in the next. */
  private sync(): void {
    const server = this.server;
    const session = this.session;
    if (!server || !session) return;
    if (this.saving) {
      this.unsaved = true;
      return;
    }
    this.saving = true;
    this.unsaved = false;
    void saveHeld(server, session.token, { rep: this.rep, repEarned: this.repEarned, locker: this.locker }).then((held) => {
      this.saving = false;
      // The server keeps rep to what could have been earned; if it kept less, so does the game.
      if (held && held.repEarned !== null && held.rep !== null && (held.repEarned < this.repEarned || held.rep < this.rep) && !this.unsaved) {
        this.repEarned = Math.min(this.repEarned, held.repEarned);
        this.rep = Math.min(this.rep, held.rep);
        writeRep(this.rep);
        writeRepEarned(this.repEarned);
        this.publish();
      }
      // A save that did not take is not chased: the device copy is intact and the next change sends everything again.
      if (this.unsaved) this.sync();
    });
  }

  private toCard(): void {
    this.skillsPlaced = [];
    while (this.initials.length < 3) this.initials += "A";
    // Signed in, the golfer is already loaded (and may have just been brought level with the server).
    if (this.session?.tag !== this.initials) this.loadGolfer();
    this.audio.select();
    this.menu = null;
    this.phase = "card";
    this.publish();
  }

  /** A new golfer's first-time setup: who they are, which way they swing, which golfer, their free points, and rep. */
  private startSetup(): void {
    this.setupActive = true;
    this.skillsPlaced = [];
    this.audio.select();
    this.phase = "menu";
    this.openMenu("setupSex");
  }

  private finishSetup(): void {
    this.setupActive = false;
    try {
      window.localStorage.setItem(SETUP_KEY, "1");
    } catch {
      // Private browsing: setup simply isn't remembered on this device.
    }
    this.say("YOU'RE ALL SET · SEE YOU ON THE FIRST TEE", "good", false);
    this.audio.fanfare(1);
    this.afterCard();
  }

  /** Leave the player card (or skip it) for wherever the player was heading. */
  private afterCard(showCard = false): void {
    if (showCard) return this.toCard();
    // A new golfer's skill points are spent: one more step, how rep works.
    if (this.setupActive) return this.openMenu("setupRep");
    if (this.afterInitials === "duels") return this.openDuels();
    this.openMenu(this.afterInitials === "vault" ? "vault" : "lobby");
  }

  // --- Course generation -------------------------------------------------------------

  private beginGeneration(seed: string, biome: BiomeId | undefined): void {
    this.generation = { steps: generateCourseSteps(seed, biome), seed, biome };
    this.generatingText = "SURVEYING THE LAND";
    this.menu = null;
    this.phase = "generating";
    this.publish();
  }

  /** Runs the generator a slice at a time so the screen keeps updating. */
  private updateGeneration(): void {
    const job = this.generation;
    if (!job) return;
    const started = performance.now();
    while (performance.now() - started < 24) {
      let next: IteratorResult<unknown, GeneratedCourse>;
      try {
        next = job.steps.next();
      } catch (error) {
        this.generation = null;
        this.say("THAT LAND WOULD NOT TAKE A COURSE. TRY AGAIN.", "bad", false);
        console.warn(error);
        this.openMenu("biome");
        return;
      }
      if (next.done) {
        this.generation = null;
        this.finishGeneration(next.value);
        return;
      }
      const step = next.value as { loop: number; attempt: number; stage: string };
      const verb = step.stage === "routing" ? "ROUTING" : step.stage === "shaping" ? "SHAPING" : step.stage === "testing" ? "TEST-PLAYING" : "ACCEPTED";
      this.generatingText = `${verb} ${["FRONT", "MIDDLE", "BACK"][step.loop]} THREE · DRAFT ${step.attempt + 1}`;
      this.dirty = true;
      if (step.stage !== "routing") break; // the slow stages get a frame each
    }
  }

  private finishGeneration(course: GeneratedCourse): void {
    this.course = course;
    const existing = this.vault.find((e) => e.seed === course.seed && e.biome === course.biome);
    if (!existing) {
      this.vault = [
        { seed: course.seed, biome: course.biome, name: course.name, par: course.par, yards: courseYards(course), difficulty: course.difficulty, generatorVersion: GENERATOR_VERSION, created: Date.now(), best: {} },
        ...this.vault,
      ];
      saveVault(this.vault);
    }
    this.useTerrain(buildLoop(course, 0));
    this.audio.fanfare(1);
    // A new tee time's course was being built: it gets its code.
    const create = this.teeCreate;
    if (create) {
      this.teeCreate = null;
      return this.startTeeTime(course, create.loops, create.skins);
    }
    // A tee time's course: straight to its holes.
    const tee = this.teeActive;
    if (tee?.spec.kind === "gen" && tee.spec.seed === course.seed) {
      this.startRound(tee.spec.loops.flatMap((loop) => [0, 1, 2].map((hole) => ({ loop, hole }))), null, tee);
      return;
    }
    // A challenge's course was being built: straight to the holes it was played over.
    const duel = this.duel;
    if (duel?.spec?.kind === "gen" && duel.spec.seed === course.seed) {
      this.startRound(duel.spec.loops.flatMap((loop) => [0, 1, 2].map((hole) => ({ loop, hole }))), duel);
      return;
    }
    this.openMenu("course");
  }

  private useTerrain(terrain: Terrain): void {
    if (terrain === this.terrain) return;
    this.terrain = terrain;
    this.view.setCourse(terrain);
  }

  // --- Rounds ---------------------------------------------------------------------------

  private startDemoRound(duel: Challenge | null = null, tee: TeeTime | null = null): void {
    this.course = null;
    this.useTerrain(demoCourse());
    this.startRound([0, 1, 2].map((hole) => ({ loop: 0, hole })), duel, tee);
  }

  /** Every round starts level: no heat and no cold spell is brought in from the round before. */
  private resetMomentum(): void {
    this.momentum = NO_MOMENTUM;
    writeMomentum(this.initials, this.momentum);
    this.applyTouch();
    this.view.setFire(false);
  }

  /** `duel`: the challenge this round answers; `tee`: the tee time it's played for. Any other round leaves both behind. */
  private startRound(holes: { loop: number; hole: number }[], duel: Challenge | null = null, tee: TeeTime | null = null): void {
    this.challenge = null;
    this.marksFixed = 0;
    this.duel = duel;
    this.teeActive = tee;
    this.duelResult = null;
    this.pinActive = false;
    this.resetMomentum();
    this.audio.unlock();
    this.audio.start();
    this.menu = null;
    this.roundNumber += 1;
    // Answering a challenge: the same wind and luck the score was set with.
    this.roundSeed = duel?.spec?.round ?? tee?.spec.round ?? `round-${this.initials}-${this.career.rounds}-${this.roundNumber}`;
    this.roundRng = Rng.fromString(this.roundSeed);
    this.roundHoles = holes;
    const course = this.course;
    this.roundPars = holes.map(({ loop, hole }) => (course ? (course.loops[loop]?.spec.holes[hole]?.par ?? 4) : (this.terrain.course.holes[hole]?.par ?? 4)));
    this.scores = holes.map(() => null);
    this.roundPutts = 0;
    // Signed in, ask the server for the ticket this round's score will be posted with.
    const server = this.server;
    const session = this.session;
    this.roundTicket = server && session ? roundStart(server, session.token, this.boardCourse().course, holes.length) : Promise.resolve(null);
    this.beginHole(0);
  }

  /**
   * A ball that comes down hard on the green leaves a pitch mark. How hard is read from the flight's
   * last samples before the landing: falling at 8 m/s or more marks the turf, bigger the harder.
   */
  /** Pitch marks fixed this round (the easter egg), for the callout's running count. */
  private marksFixed = 0;

  /** Fixes the pitch mark under the pointer, if there is one. Presentation only: the engine never sees it. */
  private fixPitchMarkAt(event: PointerEvent): boolean {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    const i = this.view.pitchMarkAt((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
    if (i < 0 || !this.view.fixPitchMark(i)) return false;
    this.markFixed();
    return true;
  }

  private markFixed(): void {
    this.marksFixed++;
    let lifetime = 0;
    try {
      lifetime = Number(window.localStorage.getItem(MARKS_KEY) ?? "0") + 1;
      window.localStorage.setItem(MARKS_KEY, String(lifetime));
    } catch {
      // Private browsing: the count is just for fun.
    }
    const line =
      lifetime === 1 ? "PITCH MARK FIXED! LEAVE IT BETTER THAN YOU FOUND IT"
      : lifetime % 25 === 0 ? `${lifetime} PITCH MARKS FIXED! HONORARY GREENKEEPER`
      : this.marksFixed > 1 ? `PITCH MARK FIXED: ${this.marksFixed} THIS ROUND`
      : MARK_LINES[lifetime % MARK_LINES.length]!;
    this.say(line, "good", false);
    this.audio.select();
    this.award(PITCH_MARK_REP, "PITCH MARK FIXED");
    this.dirty = true;
  }

  private pitchMark(r: ShotResult, land: ShotEvent): void {
    if (this.terrain.surface(land.x, land.z) !== SURFACE.GREEN) return;
    const s = r.samples;
    let i = 0;
    while (i + 4 < s.length && s[i + 4]! < land.t - 0.06) i += 4;
    const dt = land.t - s[i]!;
    if (dt <= 0.001) return;
    const fall = (s[i + 2]! - land.y) / dt;
    if (fall < 8) return;
    this.view.addPitchMark(land.x, land.z, land.x - s[i + 1]!, land.z - s[i + 3]!, (fall - 8) / 12);
  }

  private beginHole(index: number): void {
    this.holeIndex = index;
    this.view.clearPitchMarks();
    if (this.course) this.useTerrain(buildLoop(this.course, this.roundHoles[index]?.loop ?? 0));
    this.holeState = startHole(this.hole);
    this.view.setDetailFocus([this.hole.tee, ...this.hole.centerline, this.hole.pin]);
    this.greenHitThisHole = false;
    this.holeRep = 0;
    const windRng = this.roundRng.stream(`wind-${index}`);
    const biome = BIOMES[this.terrain.course.biome as BiomeId] ?? BIOMES.parkland;
    this.windMph = Math.round(windRng.range(biome.wind[0], biome.wind[1]));
    this.windBearing = windRng.range(0, 360);
    const speed = this.windMph * units.MPH;
    this.env = { airDensity: biome.airDensity, windX: speed * Math.sin(this.windBearing * DEG), windZ: -speed * Math.cos(this.windBearing * DEG) };
    this.ticker = null;
    // Anything still queued about the last hole is stale now, except momentum news.
    for (let i = this.calloutQueue.length - 1; i >= 0; i--) {
      const tone = this.calloutQueue[i]?.tone;
      if (tone !== "fire" && tone !== "ice") this.calloutQueue.splice(i, 1);
    }
    this.prepareShot();
    this.phase = "intro";
    this.introTime = 0;
    this.say(`HOLE ${index + 1}`, "neutral", false);
    this.publish();
  }

  /** Set up for the next stroke: suggested club, default aim, fresh preview. */
  private prepareShot(): void {
    const club = suggestClub(this.terrain, this.hole, this.ball);
    this.clubIndex = CLUBS.indexOf(club);
    this.aimAtDefault();
    this.shot = null;
    this.view.setGolferMood(null);
    this.flyover = null;
    this.follow = 0;
    this.tracker.cancel();
    this.meter.cancel();
    this.view.clearTrail();
    this.view.setFire(this.fireActive);
    this.previewDirty = true;
  }

  private aimAtDefault(): void {
    const goal = this.goal;
    const toPin = distance(this.ball, goal);
    const reach = this.club.putter ? Infinity : fullCarry(this.club);
    const target = this.challenge || toPin <= reach * 1.03 ? goal : targetAlong(this.hole, this.ball, reach * 0.98);
    this.aimDeg = bearingCdeg(this.ball, target) / 100;
    this.previewDirty = true;
  }

  /** F: fly the camera down the rest of the hole to the green, then cut back to the ball. */
  private toggleFlyover(): void {
    if (this.flyover) {
      this.flyover = null;
      this.addressCamera(true);
    } else {
      if (this.tracker.stage !== "idle" || this.meter.stage !== "idle") return;
      let length = 0;
      while (length < 900 && distance(targetAlong(this.hole, this.ball, length), this.hole.pin) > 0.5) length += 5;
      this.flyover = { travelled: 0, length, hold: 0 };
      this.topView = false;
      this.audio.select();
    }
    this.dirty = true;
  }

  /** Advance the flyover camera. Returns false when it has finished. */
  private updateFlyover(dt: number): boolean {
    const fly = this.flyover;
    if (!fly) return false;
    const speed = Math.max(45, fly.length / 5); // the whole hole in about five seconds
    if (fly.travelled < fly.length) fly.travelled = Math.min(fly.length, fly.travelled + speed * dt);
    else fly.hold += dt;
    // While the aim is being adjusted the flyover waits; it returns to the shot a few seconds after the last adjustment.
    if (this.keys.has("a") || this.keys.has("d") || this.keys.has("ArrowLeft") || this.keys.has("ArrowRight")) fly.hold = -2.5;
    if (fly.hold > 1.6) {
      this.toggleFlyover();
      return false;
    }
    const here = targetAlong(this.hole, this.ball, fly.travelled);
    const ahead = targetAlong(this.hole, this.ball, fly.travelled + 60);
    const back = targetAlong(this.hole, this.ball, Math.max(0, fly.travelled - 30));
    // Direction of travel: toward the point ahead, or along the last stretch once the pin is reached.
    let dx = ahead.x - here.x;
    let dz = ahead.z - here.z;
    if (Math.hypot(dx, dz) < 1) {
      dx = here.x - back.x;
      dz = here.z - back.z;
    }
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const nearGreen = Math.min(1, Math.max(0, 1 - (fly.length - fly.travelled) / 80));
    const height = 30 - 14 * nearGreen;
    const trail = 38 - 16 * nearGreen;
    const lx = here.x + dx * 30 * (1 - nearGreen);
    const lz = here.z + dz * 30 * (1 - nearGreen);
    this.view.setCamera(here.x - dx * trail, this.terrain.height(here.x, here.z) + height, here.z - dz * trail, lx, this.terrain.height(lx, lz), lz, fly.travelled === 0 && fly.hold === 0);
    return true;
  }

  private get airSpinOpen(): boolean {
    const shot = this.shot;
    return this.phase === "flight" && !!shot && !shot.club.putter && shot.landTime > 0 && shot.time < shot.landTime;
  }

  /**
   * In-air spin. While the ball is flying, each tap of Up adds roll and each
   * tap of Down adds spin-back, three taps for the full effect. The flight is
   * unchanged; the shot is re-resolved with the new value, which only alters
   * what happens from the first landing on. The value becomes part of the
   * shot's recorded input, so a server can replay it exactly.
   */
  private tapAirSpin(direction: number): void {
    const shot = this.shot;
    if (!shot || !this.airSpinOpen) return;
    const taps = Math.max(-3, Math.min(3, shot.airSpin + direction));
    if (taps === shot.airSpin) return;
    shot.airSpin = taps;
    // The Flag Hunter's roll and spin count for more, and so does the Ball Control skill.
    const grip = (this.who.strength === "ballControl" ? BUFF.spin : 1) * airSpinScale(this.build);
    shot.input = { ...shot.input, landingSpinMil: Math.max(-1500, Math.min(1500, Math.round(((taps * 1000) / 3) * grip))) };
    shot.result = simulateShot(this.terrain, shot.ctx, shot.input);
    this.audio.spinTap(taps);
    this.dirty = true;
  }

  /**
   * Shot shape is chosen before the swing: each tap of Left adds a step of draw, each tap of
   * Right a step of fade, three steps either way. Roll and spin are added afterwards, in the
   * air, with Up and Down (see tapAirSpin).
   */
  private get canShape(): boolean {
    return this.phase === "aim" && !this.club.putter && this.tracker.stage === "idle" && this.meter.stage === "idle";
  }

  private stepShape(direction: number): void {
    const next = Math.max(-1, Math.min(1, Math.round((this.spinX + direction / 3) * 3) / 3));
    if (next === this.spinX) return;
    this.spinX = next;
    this.audio.blip();
    this.previewDirty = true;
    this.dirty = true;
  }

  private changeClub(delta: number): void {
    const next = Math.max(0, Math.min(CLUBS.length - 1, this.clubIndex + delta));
    if (next === this.clubIndex) return;
    this.clubIndex = next;
    // During the flyover, a change of club holds it on the hole a little longer, as aiming does.
    if (this.flyover) this.flyover.hold = Math.min(this.flyover.hold, -2.5);
    this.audio.blip();
    this.view.setFire(this.fireActive);
    this.previewDirty = true;
    this.dirty = true;
  }

  /**
   * The power that would bring a straight, centred shot to rest level with the pin: found by
   * trying shots on the real ground in still air and homing in. This is what the notch on the
   * power gauge marks. Above 1 means the pin is out of this club's reach.
   */
  private updateNeeded(): void {
    this.neededStale = false;
    this.neededAt = this.clock;
    const club = this.club;
    // A putt is judged to finish a foot past the hole, the pace that holds its line and still drops.
    // The trial putts are rolled with the cup out of the way, so they show how far the ball would go.
    const goal = this.goal;
    const want = distance(this.ball, goal) + (club.putter ? FIRM_PUTT : 0);
    const pin = club.putter ? { x: goal.x + 1e6, z: goal.z } : goal;
    const ctx: ShotContext = { ball: this.ball, pin, env: { airDensity: this.env.airDensity, windX: 0, windZ: 0 }, carryBonus: club.putter ? 0 : this.carryBonus, seed: 0 };
    const reach = (power: number): number => {
      const input: ShotInput = { clubId: club.id, aimCdeg: this.aimCdeg, powerMil: Math.round(power * 1000), pathCdeg: 0, faceCdeg: 0, strikeMil: 1000, shotType: club.putter ? "putt" : "full" };
      const end = simulateShot(this.terrain, ctx, input).final;
      return Math.hypot(end.x - this.ball.x, end.z - this.ball.z);
    };
    if (reach(1) < want) {
      this.needed = 1.5;
    } else {
      let lo = 0.02;
      let hi = 1;
      for (let i = 0; i < 11; i++) {
        const mid = (lo + hi) / 2;
        if (reach(mid) < want) lo = mid;
        else hi = mid;
      }
      this.needed = hi;
    }
    if (club.putter) this.breakLine(ctx);
    this.dirty = true;
  }

  /**
   * The putt's line, curving with the green: the putt rolled at the pace it needs (with the cup out
   * of the way), drawn as far along as the golfer's Vision reaches. Faint with little Vision, bold
   * with a lot, so reading greens gets easier as a golfer plays more.
   */
  private breakLine(ctx: ShotContext): void {
    const input: ShotInput = { clubId: this.club.id, aimCdeg: this.aimCdeg, powerMil: Math.round(Math.min(1, this.needed) * 1000), pathCdeg: 0, faceCdeg: 0, strikeMil: 1000, shotType: "putt" };
    const samples = simulateShot(this.terrain, ctx, input).samples;
    const vision = visionShare(visionLevel(this.career.holes).level) + (this.who.strength === "putting" || this.who.strength === "vision" ? BUFF.line : 0);
    const reach = Math.min(30, Math.max(1.2, distance(this.ball, this.hole.pin) * 1.15 * vision));
    const path: number[] = [];
    let travelled = 0;
    let px = this.ball.x;
    let pz = this.ball.z;
    for (let i = 0; i + 3 < samples.length; i += 4) {
      const x = samples[i + 1] ?? px;
      const z = samples[i + 3] ?? pz;
      travelled += Math.hypot(x - px, z - pz);
      px = x;
      pz = z;
      path.push(x, samples[i + 2] ?? 0, z);
      if (travelled >= reach) break;
    }
    if (path.length >= 6) {
      this.previewPath = path;
      this.preview = { x: px, z: pz };
    }
    this.view.setAimStrength(Math.min(1, 0.35 + 0.65 * vision));
  }

  private updatePreview(): void {
    this.previewDirty = false;
    this.neededStale = true;
    const a = this.aimDeg * DEG;
    const fx = Math.sin(a);
    const fz = -Math.cos(a);
    if (this.club.putter) {
      // How far the line reaches toward the hole is the golfer's Vision: all the way, and a little past, at the top level.
      const reach = Math.min(30, Math.max(1.2, distance(this.ball, this.hole.pin) * 1.15 * (visionShare(visionLevel(this.career.holes).level) + (this.who.strength === "putting" || this.who.strength === "vision" ? BUFF.line : 0))));
      this.preview = { x: this.ball.x + fx * reach, z: this.ball.z + fz * reach };
      this.previewPath = [];
      return;
    }
    this.view.setAimStrength(1);
    // Where a full, centred swing lands in still air — a guide, not a promise.
    const input: ShotInput = {
      clubId: this.club.id,
      aimCdeg: this.aimCdeg,
      powerMil: 1000,
      pathCdeg: 0,
      faceCdeg: Math.round(this.spinX * 300 * shapingScale(this.build)),
      strikeMil: 1000,
      shotType: "full",
      spinBiasMil: Math.round(this.spinY * 1000 * shapingScale(this.build)),
    };
    const result = simulateShot(
      this.terrain,
      { ball: this.ball, pin: this.hole.pin, env: { airDensity: this.env.airDensity, windX: 0, windZ: 0 }, carryBonus: this.carryBonus, lieReliefMil: lieRelief(this.build), seed: 0 },
      input,
    );
    const landing = result.events.find((e) => e.type === "land" || e.type === "water" || e.type === "ob");
    this.preview = landing ? { x: landing.x, z: landing.z } : { x: result.final.x, z: result.final.z };
    // The flight itself, up to where it first comes down: the aim line follows it through the air,
    // so a draw or fade shows as the curve it will fly.
    const until = landing ? landing.t : Infinity;
    const path: number[] = [];
    const samples = result.samples;
    for (let i = 0; i + 3 < samples.length && (samples[i] ?? 0) <= until; i += 4) path.push(samples[i + 1] ?? 0, samples[i + 2] ?? 0, samples[i + 3] ?? 0);
    if (landing) path.push(landing.x, landing.y, landing.z);
    this.previewPath = path;
  }

  private fireSwing(outcome: SwingOutcome): void {
    this.swingRead = readSwing(outcome, this.club.putter);
    this.swingReadUntil = this.clock + 3.5;
    if (!this.club.putter) {
      const perfect = isPerfect(outcome);
      this.stamp = perfect ? "perfect" : outcome.strikeMil < 700 || Math.abs(outcome.faceCdeg) > 450 ? "whoops" : null;
      this.stampUntil = this.clock + 1.3;
      this.pendingMomentum = perfect;
      if (perfect) {
        this.perfectBursts += 1;
        this.award(5, "PERFECT");
        const before = touchLevel(this.career.perfects).level;
        this.career.perfects += 1;
        const now = touchLevel(this.career.perfects).level;
        if (now > before) {
          this.say(`TOUCH LEVEL ${now}! BIGGER SWEET SPOT`, "good", false);
          this.audio.fanfare(1);
          this.award(50, `TOUCH ${now}`);
        }
        saveCareer(this.initials, this.career);
      }
    }
    // The skills shape the swing before the engine sees it (skills.ts): the read-out and the
    // perfect stamp above are about the swing itself.
    const build = this.build;
    const swung = shapeSwing(outcome, build, this.club.putter);
    const shape = shapingScale(build);
    this.fireInput({
      clubId: this.club.id,
      aimCdeg: this.aimCdeg,
      powerMil: Math.round(swung.powerMil * this.powerSpan.span),
      pathCdeg: swung.pathCdeg,
      // The chosen impact point leans the face (draw / fade) and sets the spin bias (run / bite).
      faceCdeg: Math.max(-800, Math.min(800, swung.faceCdeg + (this.club.putter ? 0 : Math.round(this.spinX * 300 * shape)))),
      strikeMil: swung.strikeMil,
      shotType: this.club.putter ? "putt" : "full",
      spinBiasMil: this.club.putter ? 0 : Math.round(this.spinY * 1000 * shape),
    });
  }

  /** Momentum after a full swing: perfect swings heat up and ignite, On Fire burns down. */
  private shotMomentum(perfect: boolean): void {
    // A contest shot neither builds heat nor spends it.
    if (this.pinActive || this.challenge) return;
    const was = momentumLevel(this.momentum);
    this.momentum = momentumAfterShot(this.momentum, perfect);
    writeMomentum(this.initials, this.momentum);
    this.announceMomentum(was);
  }

  private announceMomentum(was: MomentumLevel): void {
    const level = momentumLevel(this.momentum);
    if (level === "fire" && was !== "fire") {
      this.say(pickLine("fire"), "fire");
      this.audio.ignite();
    } else if (level === "heating" && was === "none") {
      this.say(pickLine("heating"), "fire");
      this.audio.ignite();
    } else if (level === "none" && was === "fire") {
      this.say(pickLine("extinguished"), "ice");
    }
    this.applyTouch();
  }

  /** Who the golfer is right now: their leading strength, nickname and edge. */
  private get who(): Identity {
    return identity(this.career, touchLevel(this.career.perfects).level, visionLevel(this.career.holes).level);
  }

  /** Extra carry on a full shot with the club in hand, in metres: On Fire, The Bomber's edge, and the Power skill. */
  private get carryBonus(): number {
    const skill = this.club.putter ? 0 : powerCarry(this.build, fullCarry(this.club));
    return (this.fireActive ? momentumCarryBonus(this.momentum) : 0) + (this.who.strength === "power" ? BUFF.powerYards * 0.9144 : 0) + skill;
  }

  /** The golfer's skill build. */
  private get build(): Build {
    return buildOf(this.career.skills);
  }

  /** Sets how forgiving the swing is: the golfer's earned Touch, their leading strength's edge, and On Fire on top. */
  private applyTouch(): void {
    const touch = touchLevel(this.career.perfects).level;
    const strength = this.who.strength;
    let scale = momentumSweetScale(this.momentum) * touchSweet(touch);
    if (strength === "accuracy" || strength === "touch") scale *= BUFF.sweet;
    if (strength === "recovery" && this.terrain && this.hole) {
      const lie = this.terrain.surface(this.ball.x, this.ball.z);
      if (lie === SURFACE.ROUGH || lie === SURFACE.SAND) scale *= BUFF.recoverySweet;
    }
    this.tracker.sweetScale = scale;
    this.meter.sweetScale = scale;
    this.meter.speed = touchMeterSpeed(touch) * (strength === "consistency" ? BUFF.meter : 1);
  }

  /** Sand or water thrown across the screen when the ball finds a bunker or a pond. */
  private splashFx(kind: "sand" | "water"): void {
    this.screenFx = kind;
    this.screenFxId += 1;
    this.screenFxUntil = this.clock + 1.5;
    this.dirty = true;
  }

  /** Rep earned: added to the running total (kept between visits) and shown as a pop-up. */
  private award(points: number, why: string): void {
    // A contest shot earns nothing by itself (and five a day could otherwise be farmed).
    if (this.pinActive || this.challenge) return;
    this.rep += points;
    this.repEarned += points;
    this.holeRep += points;
    writeRep(this.rep);
    writeRepEarned(this.repEarned);
    this.sync();
    this.popupId += 1;
    this.popups.push({ id: this.popupId, text: `+${points} REP`, why, until: this.clock + 1.9 });
    this.dirty = true;
  }

  /** Highlight a skill on the player card. */
  skillSelect(index: number): void {
    const next = Math.max(0, Math.min(SKILLS.length - 1, index));
    if (next === this.skillIndex) return;
    this.skillIndex = next;
    this.audio.blip();
    this.publish();
  }

  /**
   * Put a level on a skill (+1) or take one back (−1). The first three levels are free; after that
   * each is bought with rep at LEVEL_PRICE. Only a level put on since the card was opened can be
   * taken back, and its rep comes back with it.
   */
  skillAdjust(index: number, delta: 1 | -1): void {
    const skill = SKILLS[index];
    if (!skill) return;
    this.skillIndex = index;
    const build = this.build;
    if (delta > 0) {
      const price = nextPrice(build, skill);
      if (price === null || this.rep < price) {
        this.audio.blip();
        this.publish();
        return;
      }
      if (price > 0) {
        this.rep -= price;
        writeRep(this.rep);
        this.sync();
        this.say(`${SKILL_LABELS[skill]} ${build[skill] + 1}! -${price.toLocaleString()} REP`, "good", false);
      }
      this.skillsPlaced.push({ skill, paid: price });
      build[skill] += 1;
    } else {
      // The newest level put on this skill since the card opened, if any.
      let at = -1;
      for (let i = this.skillsPlaced.length - 1; i >= 0; i--) if (this.skillsPlaced[i]!.skill === skill) {
        at = i;
        break;
      }
      if (at < 0 || build[skill] <= 1) {
        this.audio.blip();
        this.publish();
        return;
      }
      const [placed] = this.skillsPlaced.splice(at, 1);
      if (placed && placed.paid > 0) {
        this.rep += placed.paid;
        writeRep(this.rep);
        this.sync();
      }
      build[skill] -= 1;
    }
    this.career.skills = storedBuild(build);
    saveCareer(this.initials, this.career);
    this.pushProfile();
    this.audio.select();
    this.publish();
  }

  private fireInput(input: ShotInput): void {
    if (this.phase !== "aim") return;
    const club = CLUBS.find((c) => c.id === input.clubId) ?? this.club;
    this.clubIndex = CLUBS.indexOf(club);
    this.aimDeg = input.aimCdeg / 100;
    // Bad-lie luck comes from the round's seed, so a challenge's two golfers draw from the same.
    const seed = hashString(`${this.roundSeed}:${this.holeIndex}:${this.holeState.strokes}`);
    const carryBonus = this.carryBonus;
    // This shot uses the momentum it was struck with; the swing then moves momentum for the next one.
    if (!club.putter) this.shotMomentum(this.pendingMomentum);
    this.pendingMomentum = false;
    const ctx: ShotContext = { ball: this.ball, pin: this.hole.pin, env: this.env, carryBonus, lieReliefMil: lieRelief(this.build), seed };
    const result = simulateShot(this.terrain, ctx, input);

    let launchLine: LineKind | null = null;
    if (!club.putter) {
      const expected = fullCarry(club) * (input.powerMil / 1000);
      if (club.id === "1w" && yards(result.stats.carry) >= 262) launchLine = "bigDrive";
      else if (input.powerMil > 500 && result.stats.carry < expected * 0.45) launchLine = "duff";
    }
    this.shot = {
      result,
      input,
      club,
      time: 0,
      speed: 1,
      nextEvent: 0,
      fromSurface: result.startSurface,
      ballHidden: false,
      hazardCalled: false,
      pendingLaunchLine: launchLine,
      ctx,
      airSpin: 0,
      landTime: result.events.find((e) => e.type === "land")?.t ?? 0,
      cam: this.forcedCam ?? pickFlightCam(result, club.putter, seed),
      camAt: null,
    };
    this.phase = "flight";
    this.help = false;
    this.flyover = null;
    this.spinX = 0;
    this.spinY = 0;
    this.topView = false;
    this.follow = 0.001;
    this.ticker = null;
    this.view.clearTrail();
    this.view.setFire(carryBonus > 0);
    this.view.setAim(0, 0, 0, 0, false, false);
    this.audio.swing(input.powerMil / 1000);
    this.audio.hit(input.powerMil / 1000, club.putter);
    this.exitPointerLock();
    this.publish();
  }

  private finishShot(): void {
    const shot = this.shot;
    if (!shot) return;
    const r = shot.result;
    const before = this.holeState;
    const hole = this.hole;
    this.holeState = applyShot(before, r);
    if (this.pinActive) return this.finishPinShot(r);
    if (this.challenge) return this.finishChallengeShot(r);
    const c = this.career;
    const endedOnGreen = r.outcome === "holed" || r.final.surface === SURFACE.GREEN;

    // --- Career bookkeeping (descriptive only) ---
    if (shot.club.putter && shot.fromSurface === SURFACE.GREEN) {
      c.putts += 1;
      this.roundPutts += 1;
      if (r.outcome === "holed") c.longestPutt = Math.max(c.longestPutt, Math.round(feet(r.stats.total)));
    }
    if (before.strokes === 0 && hole.par >= 4) {
      c.fairwayChances += 1;
      if (r.outcome === "rest" && (r.final.surface === SURFACE.FAIRWAY || endedOnGreen)) c.fairwaysHit += 1;
      if (r.outcome === "rest") {
        const total = yards(r.stats.total);
        c.driveCount += 1;
        c.driveTotal += total;
        if (total > c.longestDrive) c.longestDrive = Math.round(total);
        // Big drives get the full treatment: the number, large, and the gallery clapping.
        if (total >= 230) {
          this.driveSplash = Math.round(total);
          this.driveSplashUntil = this.clock + 2.8;
          this.cheer(total >= 290 ? 1.3 : total >= 260 ? 1 : 0.7);
          this.award(total >= 300 ? 25 : total >= 270 ? 15 : 10, "BIG DRIVE");
        }
      }
    }
    if (!this.greenHitThisHole && endedOnGreen) {
      this.greenHitThisHole = true;
      if (before.strokes + 1 <= hole.par - 2) c.greensInRegulation += 1;
    }
    if (shot.fromSurface === SURFACE.ROUGH || shot.fromSurface === SURFACE.SAND) {
      c.recoveryChances += 1;
      if (endedOnGreen || r.final.surface === SURFACE.FRINGE) c.recoveries += 1;
    }

    // --- Ticker ---
    if (shot.club.putter) {
      const left = r.outcome === "holed" ? "IN THE HOLE" : `${feet(r.stats.toPin).toFixed(1)} FT LEFT`;
      this.ticker = `PUTT ${feet(r.stats.total).toFixed(0)} FT · ${left}`;
    } else if (r.outcome === "water" || r.outcome === "ob") {
      this.ticker = `${r.outcome === "water" ? "WATER" : "OUT OF BOUNDS"} · +1 PENALTY · REPLAY THE SHOT`;
      this.stamp = "whoops";
      this.stampUntil = this.clock + 1.6;
    } else {
      const where = r.outcome === "holed" ? "IN THE HOLE" : (SURFACE_NAMES[r.final.surface] ?? "").toUpperCase();
      this.ticker = `CARRY ${yards(r.stats.carry).toFixed(0)} · TOTAL ${yards(r.stats.total).toFixed(0)} YDS · ${where}`;
    }

    if (this.holeState.complete) {
      this.completeHole(shot, before);
    } else {
      // --- Shot commentary ---
      if (!shot.hazardCalled && r.outcome === "rest") {
        const surface = r.final.surface;
        if (shot.club.putter) {
          if (r.stats.toPin < 0.45) this.say(pickLine("puttMiss"), "neutral");
        } else if (surface === SURFACE.GREEN) {
          if (r.stats.toPin < 2.6) {
            this.say(pickLine("stuck"), "good");
            this.cheer(0.6);
          } else this.say(pickLine("onGreen"), "good");
        } else if (surface === SURFACE.SAND) {
          this.say(pickLine("sand"), "bad");
          this.splashFx("sand");
        }
        else if (surface === SURFACE.ROUGH && shot.fromSurface !== SURFACE.ROUGH) this.say(pickLine("rough"), "bad");
        else if (surface === SURFACE.FAIRWAY && before.strokes === 0 && !shot.pendingLaunchLine && shot.input.powerMil > 600)
          this.say(pickLine("fairway"), "good");
      }
      this.prepareShot();
      this.phase = "aim";
    }
    this.publish();
  }

  private completeHole(shot: ActiveShot, before: HoleState): void {
    const hole = this.hole;
    const strokes = this.holeState.strokes;
    const toPar = strokes - hole.par;
    const c = this.career;
    this.scores[this.holeIndex] = strokes;
    const visionBefore = visionLevel(c.holes).level;
    c.holes += 1;
    if (visionLevel(c.holes).level > visionBefore) {
      this.say(`VISION LEVEL ${visionLevel(c.holes).level}! LONGER PUTTING LINE`, "good", false);
      this.award(50, `VISION ${visionLevel(c.holes).level}`);
    }
    c.totalToPar += toPar;
    if (strokes === 1) c.holesInOne += 1;
    if (toPar <= -3) c.albatrosses += 1;
    else if (toPar === -2) c.eagles += 1;
    else if (toPar === -1) c.birdies += 1;
    else if (toPar === 0) c.pars += 1;
    else if (toPar === 1) c.bogeys += 1;
    else c.doubles += 1;
    c.holeScores = [...c.holeScores, toPar].slice(-30);

    const picked = this.holeState.pickedUp;
    const title = picked ? "PICKED UP" : scoreName(strokes, hole.par);
    let tone: Tone = toPar < 0 ? "good" : toPar === 0 ? "neutral" : "bad";
    if (strokes === 1 || toPar <= -2) tone = "big";
    this.holeOut = { title, detail: `${strokes} ON THE PAR ${hole.par}`, tone };

    // How it went in.
    if (!picked && shot.result.outcome === "holed") {
      if (strokes === 1) this.say(pickLine("ace"), "big");
      else if (!shot.club.putter) this.say(pickLine("chipIn"), "big");
      else if (shot.result.stats.total > 9) this.say(pickLine("longPuttIn"), "good");
      else if (toPar < 0) this.say(pickLine("puttIn"), "good");
    }
    // What it means.
    if (picked || toPar >= 3) this.say(pickLine("disaster"), "bad");
    else if (strokes > 1 && toPar <= -2) this.say(pickLine("eagle"), "big");
    else if (toPar === -1) this.say(pickLine("birdie"), "good");
    else if (toPar === 0) this.say(pickLine("par"), "neutral");
    else if (toPar >= 1) this.say(pickLine("bogey"), "bad");

    const prize: [number, string] | null =
      // A hole in one is the rarest thing in the game, and pays like it.
      shot.result.outcome === "holed" && before.strokes === 0 ? [HOLE_IN_ONE_REP, "HOLE IN ONE"]
      : toPar <= -3 ? [400, "ALBATROSS"]
      : toPar === -2 ? [150, "EAGLE"]
      : toPar === -1 ? [50, "BIRDIE"]
      : toPar === 0 ? [10, "PAR"]
      : null;
    if (prize) this.award(prize[0], prize[1]);
    if (toPar < 0) {
      this.audio.fanfare(toPar <= -2 ? 2 : 1);
      this.cheer(toPar <= -2 ? 1.4 : 1);
    } else if (toPar === 0) {
      this.audio.fanfare(0);
      this.cheer(0.4);
    } else {
      this.audio.sad();
      this.audio.groan();
    }

    // Momentum.
    const wasLevel = momentumLevel(this.momentum);
    const wasCold = isIceCold(this.momentum);
    this.momentum = momentumAfterHole(this.momentum, toPar);
    writeMomentum(this.initials, this.momentum);
    this.announceMomentum(wasLevel);
    if (isIceCold(this.momentum) && !wasCold) this.say(pickLine("cold"), "ice");

    saveCareer(this.initials, c);
    // An eagle or better dances; a birdie pumps a fist or, one time in three, dances too. A long
    // putt holed for par or worse gets the putt-victory reaction: a crouch, then the arms go up.
    const longPutt = shot.club.putter && shot.result.outcome === "holed" && shot.result.stats.total > 9;
    if (longPutt && toPar >= 0) this.view.setGolferMood("dance", "victory");
    else this.view.setGolferMood(toPar <= -2 || (toPar < 0 && Math.random() < 1 / 3) ? "dance" : toPar < 0 ? "celebrate" : "walk");
    this.celebrating = toPar < 0 || longPutt;
    void before;
    this.phase = "holeOut";
    this.holeOutTime = 0;
    this.orbit = 0;
  }

  private advance(): void {
    if (this.phase !== "holeOut") return;
    this.audio.select();
    if (this.holeIndex < this.roundHoles.length - 1) {
      this.beginHole(this.holeIndex + 1);
      return;
    }
    const total = this.scores.reduce<number>((sum, s, i) => sum + ((s ?? 0) - (this.roundPars[i] ?? 0)), 0);
    const c = this.career;
    c.rounds += 1;
    if (c.bestRoundToPar === null || total < c.bestRoundToPar) c.bestRoundToPar = total;
    // The demo course counts as a touch easier than average.
    c.differentials = [...c.differentials, roundDifferential(total, this.roundHoles.length, this.course?.difficulty ?? 2)].slice(-20);
    saveCareer(this.initials, c);
    this.pushProfile();
    this.phase = "summary";
    this.finishRound(this.scores.reduce<number>((sum, score) => sum + (score ?? 0), 0), total);
    this.calloutQueue.length = 0;
    this.callout = null;
    if (this.course) {
      // Record the best score for this round length against the course in the vault.
      const entry = this.vault.find((e) => e.seed === this.course?.seed && e.biome === this.course?.biome);
      const key = String(this.roundHoles.length);
      if (entry && (entry.best[key] === undefined || total < entry.best[key])) {
        entry.best[key] = total;
        saveVault(this.vault);
      }
    } else {
      this.registerOnBoard(total);
    }
    this.view.setBall(0, 0, 0, false);
    this.view.setGolfer(0, 0, 0, false);
    this.publish();
  }

  private registerOnBoard(toPar: number): void {
    const strokes = this.scores.reduce<number>((sum, s) => sum + (s ?? 0), 0);
    this.board = [...this.board, { initials: this.initials, toPar, strokes }]
      .sort((a, b) => a.strokes - b.strokes)
      .slice(0, 8);
    saveBoard(this.board);
  }

  /** The crowd makes noise and jumps. */
  private cheer(level: number): void {
    this.audio.cheer(level);
    this.view.cheer(level);
  }

  // --- Announcer --------------------------------------------------------------------

  private say(text: string, tone: Tone, speak = true): void {
    this.calloutQueue.push({ text, tone, speak });
    if (this.calloutQueue.length > 3) this.calloutQueue.shift();
  }

  /** Puts a reaction on the portrait to match an announcer call. */
  private react(tone: Tone): void {
    const n = this.calloutId;
    const face: Face | null =
      tone === "big" ? "triumphant"
      : tone === "good" ? GOOD_FACES[n % GOOD_FACES.length]!
      : tone === "bad" ? BAD_FACES[n % BAD_FACES.length]!
      : tone === "fire" ? "fire"
      : tone === "ice" ? "defeated"
      : null;
    if (!face) return;
    this.reaction = face;
    this.reactionUntil = this.clock + 2.8;
  }

  /** The portrait's expression: a recent reaction first, then the state of the round. */
  private face(): Face {
    if (this.reaction && this.clock < this.reactionUntil) return this.reaction;
    if (this.phase === "holeOut") {
      const tone = this.holeOut.tone;
      return tone === "big" ? "triumphant" : tone === "good" ? "excited" : tone === "bad" ? "palm" : "idle";
    }
    const level = momentumLevel(this.momentum);
    if (level === "fire") return "fire";
    if (this.phase === "flight") return "focus";
    if (this.phase === "aim") {
      if (this.tracker.stage !== "idle" || this.meter.stage !== "idle") return "focus";
      if (this.isClutch) return "worried";
      if (isIceCold(this.momentum)) return "defeated";
      if (level === "heating") return "smug";
    }
    return "idle";
  }

  private updateCallouts(): void {
    if (this.popups.length > 0 && this.clock >= this.popups[0]!.until) {
      this.popups = this.popups.filter((p) => this.clock < p.until);
      this.dirty = true;
    }
    if (this.screenFx && this.clock >= this.screenFxUntil) {
      this.screenFx = null;
      this.dirty = true;
    }
    if (this.driveSplash && this.clock >= this.driveSplashUntil) {
      this.driveSplash = 0;
      this.dirty = true;
    }
    if (this.stamp && this.clock >= this.stampUntil) {
      this.stamp = null;
      this.dirty = true;
    }
    if (this.reaction && this.clock >= this.reactionUntil) {
      this.reaction = null;
      this.dirty = true;
    }
    if (this.callout && this.clock >= this.calloutUntil) {
      this.callout = null;
      this.dirty = true;
    }
    if (!this.callout && this.calloutQueue.length > 0) {
      const next = this.calloutQueue.shift()!;
      this.callout = { id: ++this.calloutId, text: next.text, tone: next.tone };
      this.calloutUntil = this.clock + 1.75;
      this.react(next.tone);
      if (next.speak) this.audio.say(next.text);
      this.dirty = true;
    }
  }

  // --- Input ------------------------------------------------------------------------

  private readonly onContextMenu = (event: Event): void => event.preventDefault();

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const confirm = key === "Enter" || key === " ";
    if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(key)) event.preventDefault();

    if (this.phase === "initials" || this.phase === "pin" || this.phase === "rival") {
      this.keypad(key);
      return;
    }

    if (key === "m" && !event.repeat) {
      this.audio.setMuted(!this.audio.muted);
      this.publish();
      return;
    }

    switch (this.phase) {
      case "title":
      case "menu":
        if (event.repeat) break;
        if (this.phase === "title") this.start();
        else if (key === "ArrowUp" || key === "w") this.menuMove(-1);
        else if (key === "ArrowDown" || key === "s") this.menuMove(1);
        // The lobby's panels stand side by side, so left and right move along them too.
        else if (PANEL_MENUS.has(this.menu?.id ?? "title") && (key === "ArrowLeft" || key === "a")) this.menuMove(-1);
        else if (PANEL_MENUS.has(this.menu?.id ?? "title") && (key === "ArrowRight" || key === "d")) this.menuMove(1);
        else if (confirm) this.menuActivate();
        else if (key === "Escape" || key === "Backspace") this.menuBack();
        break;
      case "locker": {
        if (key === "Escape" || key === "Backspace") this.lockerClose();
        else if (key === "ArrowLeft" || key === "a") this.lockerTurn(-1);
        else if (key === "ArrowRight" || key === "d") this.lockerTurn(1);
        else if (key === "ArrowUp" || key === "w") this.lockerSelect(this.lockerIndex - 1);
        else if (key === "ArrowDown" || key === "s") this.lockerSelect(this.lockerIndex + 1);
        else if (confirm && !event.repeat) this.lockerAct();
        break;
      }
      case "card":
        if (confirm && !event.repeat) this.afterCard();
        else if (key === "Escape") this.afterCard();
        else if (key === "ArrowUp" || key === "w") this.skillSelect(this.skillIndex - 1);
        else if (key === "ArrowDown" || key === "s") this.skillSelect(this.skillIndex + 1);
        else if (key === "ArrowRight" || key === "d") this.skillAdjust(this.skillIndex, 1);
        else if (key === "ArrowLeft" || key === "a") this.skillAdjust(this.skillIndex, -1);
        break;
      case "summary":
        if (confirm && !event.repeat) this.openMenu(this.course ? "course" : "lobby");
        break;
      case "intro":
        if (confirm && !event.repeat) this.introTime = 99;
        break;
      case "holeOut":
        if (confirm && !event.repeat && this.holeOutTime > 0.6) this.advance();
        break;
      case "pinDone":
        if ((confirm || key === "Escape") && !event.repeat) this.pinContinue();
        break;
      case "flight":
        if (confirm && this.shot) this.shot.speed = 5;
        else if (!event.repeat && key === "ArrowUp") this.tapAirSpin(-1);
        else if (!event.repeat && key === "ArrowDown") this.tapAirSpin(1);
        break;
      case "aim":
        // Long Putt: picking the spot comes first. Up and down move the ball out and in, left and
        // right round the cup (shift for big steps); Enter or space locks it in.
        if (this.spotPick && !this.flyover && key !== "Escape") {
          const step = event.shiftKey ? 5 : 1;
          if (key === "ArrowUp" || key === "w") this.moveSpot(step, 0);
          else if (key === "ArrowDown" || key === "s") this.moveSpot(-step, 0);
          else if (key === "ArrowLeft" || key === "a") this.moveSpot(0, -step * 2);
          else if (key === "ArrowRight" || key === "d") this.moveSpot(0, step * 2);
          else if ((key === "Enter" || key === " ") && !event.repeat) this.confirmSpot();
          else if (key === "f" && !event.repeat) this.toggleFlyover();
          event.preventDefault();
          this.publish();
          break;
        }
        if (this.flyover && !(key === "a" || key === "d" || key === "ArrowLeft" || key === "ArrowRight" || key === "w" || key === "s" || key === "ArrowUp" || key === "ArrowDown" || /^[1-9]$/.test(key))) {
          // Any key but the aiming and club ones ends the flyover and returns to the shot. Aiming,
          // shaping and picking a club work during it, so the shot can be set while looking down the hole.
          if (!event.repeat) this.toggleFlyover();
          break;
        }
        this.keys.add(key);
        if (event.repeat) break;
        if ((key === "ArrowLeft" || key === "ArrowRight") && this.canShape) {
          this.stepShape(key === "ArrowLeft" ? -1 : 1);
          break;
        }
        if (key === "ArrowUp" || key === "w") this.changeClub(-1);
        else if (key === "ArrowDown" || key === "s") this.changeClub(1);
        else if (key === "f") {
          this.toggleFlyover();
        } else if (key === "b") {
          this.boostOn = !this.boostOn;
          this.view.setFire(this.fireActive);
          this.previewDirty = true;
          this.audio.blip();
          this.dirty = true;
        } else if (key === "r") {
          this.rawMouse = !this.rawMouse;
          this.audio.blip();
          this.ticker = this.rawMouse ? "RAW MOUSE ON · POINTER LOCKS WHILE YOU SWING" : "RAW MOUSE OFF";
          this.dirty = true;
        } else if (key === "h") {
          this.help = !this.help;
          this.audio.blip();
          this.dirty = true;
        } else if (key === "z" && this.club.putter) {
          this.holeZoom = !this.holeZoom;
          this.audio.blip();
          this.dirty = true;
        } else if (key === "n") {
          this.say(`♪ ${this.audio.nextTrack()}`, "neutral", false);
          this.dirty = true;
        } else if (key === "l") {
          this.leftHanded = !this.leftHanded;
          writeHanded(this.leftHanded);
          this.say(this.leftHanded ? "LEFT-HANDED" : "RIGHT-HANDED", "neutral", false);
          this.audio.blip();
          this.placeAtAddress();
          this.addressCamera(false);
          this.dirty = true;
        } else if (key === "g") {
          this.golfer3d = !this.golfer3d;
          this.view.setGolferStyle(this.golfer3d ? "model" : "sprite");
          this.say(this.golfer3d ? "3D GOLFER" : "SPRITE GOLFER", "neutral", false);
          this.audio.blip();
          this.dirty = true;
        } else if (key === "v") {
          this.topView = !this.topView;
          this.audio.blip();
          this.dirty = true;
        } else if (/^[1-9]$/.test(key)) {
          // Number keys jump straight to a club, longest first.
          this.changeClub(Number(key) - 1 - this.clubIndex);
        } else if (key === "c") {
          this.aimAtDefault();
          this.dirty = true;
        } else if (key === "Escape") {
          // Escape backs out of a swing in progress; with nothing in progress it pauses.
          if (this.meter.stage === "idle" && this.tracker.stage === "idle") this.pause();
          this.meter.cancel();
          this.tracker.cancel();
          this.dirty = true;
        } else if (key === " " && this.tracker.stage === "idle") {
          const outcome = this.meter.press();
          this.audio.blip();
          if (outcome) this.fireSwing(outcome);
          this.dirty = true;
        }
        break;
      default:
        break;
    }
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key);
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    switch (this.phase) {
      case "title":
        this.start();
        break;
      case "initials":
        if (this.initials.length > 0) this.afterName();
        break;
      case "pin":
        this.pinSubmit();
        break;
      case "card":
        this.afterCard();
        break;
      case "locker":
        // A swipe across the golfer turns to the next section: see onPointerUp.
        this.lockerTouch = { id: event.pointerId, x: event.clientX, y: event.clientY };
        break;
      case "summary":
        this.openMenu(this.course ? "course" : "lobby");
        break;
      case "intro":
        this.introTime = 99;
        break;
      case "holeOut":
        if (this.holeOutTime > 0.6) this.advance();
        break;
      case "flight":
        // Decided when the finger lifts: a swipe up or down is roll or spin, a plain tap speeds the shot up.
        this.flightTouch = { id: event.pointerId, y: event.clientY };
        break;
      case "aim":
        if (this.flyover) {
          this.toggleFlyover();
          break;
        }
        if (this.meter.stage !== "idle") break;
        // Long Putt's spot pick: a drag moves the ball (across: round the cup; up and down: out and in); a tap locks it in.
        if (this.spotPick) {
          this.spotDrag = { x: event.clientX, y: event.clientY };
          this.spotMoved = false;
          break;
        }
        // The easter egg: a tap on a pitch mark fixes it (a mouse fixes one just by passing over it).
        if (event.pointerType !== "mouse" && this.fixPitchMarkAt(event)) break;
        // A finger can also turn the aim: see onPointerMove.
        this.aimDrag = event.pointerType === "touch" ? { id: event.pointerId, x: event.clientX, y: event.clientY, last: event.clientX, on: false } : null;
        this.swingAt = { id: event.pointerId, x: event.clientX, y: event.clientY };
        this.tracker.begin();
        try {
          this.canvas.setPointerCapture(event.pointerId);
        } catch {
          // Capture is a convenience only.
        }
        if (this.rawMouse) this.requestPointerLock();
        this.dirty = true;
        break;
      default:
        break;
    }
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    const spot = this.spotDrag;
    if (this.phase === "aim" && this.spotPick && spot) {
      // A foot for every 12 pixels.
      const across = Math.trunc((event.clientX - spot.x) / 12);
      const up = Math.trunc((spot.y - event.clientY) / 12);
      if (across !== 0 || up !== 0) {
        this.moveSpot(up, across * 2);
        spot.x += across * 12;
        spot.y -= up * 12;
        this.spotMoved = true;
        this.publish();
      }
      return;
    }
    const drag = this.aimDrag;
    if (this.phase === "aim" && drag && drag.id === event.pointerId) {
      // A finger that sets off sideways, before any backswing, is turning the aim, not swinging.
      if (!drag.on && this.tracker.stage === "back" && this.tracker.back < 0.08) {
        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;
        if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.6) {
          drag.on = true;
          drag.last = event.clientX;
          this.tracker.cancel();
        }
      }
      if (drag.on) {
        // A drag across a phone's width turns a full swing about thirty degrees; a putt turns finely.
        this.aimDeg += (event.clientX - drag.last) * (this.club.putter ? 0.02 : 0.08);
        drag.last = event.clientX;
        this.previewDirty = true;
        this.dirty = true;
        return;
      }
    }
    if (this.phase === "aim" && this.tracker.stage === "idle" && event.pointerType === "mouse" && !document.pointerLockElement) this.fixPitchMarkAt(event);
    if (this.phase !== "aim" || this.tracker.stage === "idle") return;
    // How far the pointer moved. With the mouse locked, only the browser's own count exists. Otherwise
    // it is measured from where the pointer was: Chrome on Android reports a finger's movementX in
    // screen pixels rather than page pixels (or not at all), which made swings there far too touchy.
    let dx = event.movementX;
    let dy = event.movementY;
    const at = this.swingAt;
    if (!document.pointerLockElement && at && at.id === event.pointerId) {
      dx = event.clientX - at.x;
      dy = event.clientY - at.y;
      at.x = event.clientX;
      at.y = event.clientY;
    }
    const outcome = this.tracker.move(dx, dy, event.timeStamp, this.club.putter);
    this.dirty = true;
    if (outcome) this.fireSwing(outcome);
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (this.spotDrag) {
      // A tap without a drag locks the spot in.
      if (!this.spotMoved && this.phase === "aim" && event.type === "pointerup") this.confirmSpot();
      this.spotDrag = null;
      return;
    }
    if (this.aimDrag?.id === event.pointerId) this.aimDrag = null;
    if (this.swingAt?.id === event.pointerId) this.swingAt = null;
    const swipe = this.lockerTouch;
    if (swipe && swipe.id === event.pointerId) {
      this.lockerTouch = null;
      const dx = event.clientX - swipe.x;
      // Swiping left brings the next section in from the right, as turning a page does.
      if (this.phase === "locker" && event.type === "pointerup" && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(event.clientY - swipe.y) * 1.5) this.lockerTurn(dx < 0 ? 1 : -1);
    }
    const touch = this.flightTouch;
    if (touch && touch.id === event.pointerId) {
      this.flightTouch = null;
      if (this.phase === "flight" && this.shot) {
        const up = touch.y - event.clientY;
        // One swipe is one step of roll or spin, however long it is. Only a finger that barely moved,
        // and was lifted rather than taken over by the browser, is a tap to speed the shot up.
        if (Math.abs(up) > SWIPE && this.airSpinOpen) this.airSpinBy(up > 0 ? -1 : 1);
        else if (Math.abs(up) <= TAP && event.type === "pointerup") this.shot.speed = 5;
      }
    }
    if (this.tracker.stage === "idle") return;
    const outcome = this.phase === "aim" ? this.tracker.release(event.timeStamp, this.club.putter) : null;
    this.tracker.cancel();
    this.exitPointerLock();
    this.dirty = true;
    if (outcome) this.fireSwing(outcome);
  };

  /** Raw, unaccelerated mouse input where the browser allows it; plain dragging otherwise. */
  private requestPointerLock(): void {
    try {
      const request = this.canvas.requestPointerLock as (options?: { unadjustedMovement?: boolean }) => Promise<void> | void;
      const result = request.call(this.canvas, { unadjustedMovement: true });
      if (result && typeof result.catch === "function") {
        result.catch(() => {
          try {
            const plain = this.canvas.requestPointerLock() as Promise<void> | void;
            if (plain && typeof plain.catch === "function") plain.catch(() => undefined);
          } catch {
            // Dragging without pointer lock still works.
          }
        });
      }
    } catch {
      // Dragging without pointer lock still works.
    }
  }

  private exitPointerLock(): void {
    try {
      if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    } catch {
      // Nothing to release.
    }
  }

  // --- Frame ------------------------------------------------------------------------

  private readonly frame = (timeMs: number): void => {
    if (this.disposed) return;
    const dt = Math.min(0.1, this.lastFrame ? (timeMs - this.lastFrame) / 1000 : 0.016);
    this.lastFrame = timeMs;
    this.clock += dt;
    let glide = 4;
    this.view.cutWhenFar = (this.phase === "aim" && !this.flyover) || this.phase === "holeOut";
    this.view.pinsShrinkOnly = this.phase === "flight";
    this.keepOnline();
    // The light out of the cup marks the hole being played, in place of a flagstick. Challenges
    // aimed at painted targets (Target Practice, Bullseye Drive) have no cup to mark.
    const onCourse = this.phase === "intro" || this.phase === "aim" || this.phase === "flight" || this.phase === "holeOut" || this.phase === "pinDone";
    const noCup = this.challenge !== null && this.challenge.kind !== "putt";
    if (this.hole) this.view.setCup(this.hole.pin.x, this.hole.pin.z, onCourse && !noCup);

    if (this.phase === "pinDone" && this.clock >= this.pinReturnAt) this.pinContinue();

    switch (this.phase) {
      case "intro":
        glide = this.updateIntro(dt);
        break;
      case "aim":
        this.updateAim(dt);
        break;
      case "locker": {
        // A slow sway around the golfer's front, with him held left of centre, clear of the locker's panel.
        const focus = this.view.golferFocus();
        if (focus) {
          const swing = Math.sin(this.clock * 0.35) * 0.5;
          const dx = focus.fx * Math.cos(swing) - focus.fz * Math.sin(swing);
          const dz = focus.fx * Math.sin(swing) + focus.fz * Math.cos(swing);
          const cx = focus.x + dx * 4.3;
          const cz = focus.z + dz * 4.3;
          // "Right" as the camera sees it, looking back at him.
          const rx = dz;
          const rz = -dx;
          const tee = this.terrain.course.holes[0]?.tee;
          const part = this.lockerSlot === "hat" || this.lockerSlot === "eyewear" ? 1.62 : this.lockerSlot === "chain" ? 1.3 : this.lockerSlot === "shoes" ? 0.12 : this.lockerSlot === "glove" ? 0.72 : this.lockerSlot === "bag" ? 0.75 : null;
          if (part !== null) {
            // Hats, shades, chains, gloves and shoes: come in close on the part of him that wears them.
            const near = this.lockerSlot === "shoes" ? 1.5 : this.lockerSlot === "glove" ? 1.2 : this.lockerSlot === "bag" ? 4.2 : 1.7;
            this.view.setCamera(focus.x + dx * near + rx * 0.42, focus.y + part + 0.12, focus.z + dz * near + rz * 0.42, focus.x + rx * 0.42, focus.y + part, focus.z + rz * 0.42, true);
          } else if (this.lockerSlot === "ball" && tee) {
            // Choosing a ball: come right down to it on the tee.
            const ground = this.terrain.height(tee.x, tee.z);
            this.view.setCamera(tee.x + dx * 0.55 + rx * 0.16, ground + 0.2, tee.z + dz * 0.55 + rz * 0.16, tee.x + rx * 0.16, ground + 0.03, tee.z + rz * 0.16, true);
          } else {
            this.view.setCamera(cx + rx * 1.05, focus.y + 1.35, cz + rz * 1.05, focus.x + rx * 1.05, focus.y + 0.9, focus.z + rz * 1.05, true);
          }
          // The ball is sized by how far the camera is, so it is placed again now the camera is close.
          const hole = this.terrain.course.holes[0];
          if (hole) this.view.setBall(hole.tee.x, this.terrain.height(hole.tee.x, hole.tee.z), hole.tee.z);
        }
        glide = 1;
        break;
      }
      case "flight":
        glide = this.updateFlight(dt);
        break;
      case "holeOut":
        this.updateHoleOut(dt);
        glide = 2;
        break;
      case "generating":
        this.updateGeneration();
        if (this.phase !== "generating") break;
      // falls through
      case "title":
      case "initials":
      case "pin":
      case "rival":
      case "card":
      case "menu":
      case "summary": {
        // The course screen shows a photograph of the course: taken once, a moment after the screen
        // opens so the scenery has arrived, from behind the first tee looking down the hole.
        if (this.menu?.id === "course" && !this.menu.image && this.clock - this.menuOpenedAt > 0.9) {
          const hole = this.terrain.course.holes[0];
          if (hole) {
            const to = hole.centerline[1] ?? hole.pin;
            const len = Math.hypot(to.x - hole.tee.x, to.z - hole.tee.z) || 1;
            const dx = (to.x - hole.tee.x) / len;
            const dz = (to.z - hole.tee.z) / len;
            const ground = this.terrain.height(hole.tee.x, hole.tee.z);
            this.view.setCamera(hole.tee.x - dx * 26 + dz * 6, ground + 15, hole.tee.z - dz * 26 - dx * 6, hole.tee.x + dx * 90, ground, hole.tee.z + dz * 90, true);
            this.view.update(0, 1);
            this.view.render();
            this.menu = { ...this.menu, image: this.view.snapshot() };
            this.dirty = true;
          }
        }
        // Attract mode: a slow orbit of whichever course is loaded.
        this.orbit += dt * 0.07;
        const c = this.view.center;
        const r = this.view.span * 0.6;
        this.view.setCamera(c.x + Math.sin(this.orbit) * r, 150, c.z + Math.cos(this.orbit) * r, c.x, 0, c.z);
        glide = 1.2;
        break;
      }
      default:
        break;
    }

    if (this.heldCamera) {
      const h = this.heldCamera;
      this.view.setCamera(h[0]!, h[1]!, h[2]!, h[3]!, h[4]!, h[5]!, true);
    }

    const clutch = this.isClutch;
    this.audio.setHeartbeat(clutch);
    this.audio.setCrowdLevel(clutch ? 0 : 1);
    this.view.setFov(clutch ? 40 : 52);
    this.updateCallouts();
    this.view.update(dt, glide);
    this.view.render();
    // The distance tag rides above the flag, so it has to follow the pin across the screen.
    const tag = this.phase === "aim" && !this.flyover && this.hole ? this.view.pinScreen(this.goal.x, this.goal.z, this.club.putter) : null;
    const tagX = tag ? Math.round(Math.min(94, Math.max(6, tag.x * 100)) * 5) / 5 : -1;
    const tagY = tag ? Math.round(Math.min(90, Math.max(15, tag.y * 100)) * 5) / 5 : -1;
    if (tagX !== this.pinTagX || tagY !== this.pinTagY) {
      this.pinTagX = tagX;
      this.pinTagY = tagY;
      this.dirty = true;
    }
    if (this.dirty) this.publish();
  };

  private addressCamera(snap = false): void {
    const a = this.aimDeg * DEG;
    const fx = Math.sin(a);
    const fz = -Math.cos(a);
    // The camera sits on the open side of the ball: the golfer's back is never to it, whichever hand he plays.
    if (this.holeZoom && this.club.putter) {
      // From just past the hole, low, looking back down the line: the last few feet and their break.
      const pin = this.hole.pin;
      const ball = this.ball;
      const d = Math.hypot(pin.x - ball.x, pin.z - ball.z) || 1;
      const ux = (pin.x - ball.x) / d;
      const uz = (pin.z - ball.z) / d;
      const ground = this.terrain.height(pin.x, pin.z);
      this.view.setCamera(pin.x + ux * 3.2, ground + 1.7, pin.z + uz * 3.2, pin.x - ux * Math.min(4, d * 0.5), ground, pin.z - uz * Math.min(4, d * 0.5), snap);
      return;
    }
    if (!this.club.putter) this.holeZoom = false;
    const open = this.leftHanded ? -1 : 1;
    const rx = Math.cos(a) * open;
    const rz = Math.sin(a) * open;
    const b = this.ball;
    const by = this.terrain.height(b.x, b.z);
    if (this.club.putter) {
      const ahead = Math.min(6, distance(b, this.hole.pin));
      const lx = b.x + fx * ahead;
      const lz = b.z + fz * ahead;
      this.view.setCamera(b.x - fx * 4.8 + rx * 0.8, by + 2.1, b.z - fz * 4.8 + rz * 0.8, lx + rx * 1.0, by + 0.3, lz + rz * 1.0, snap);
    } else {
      // Framed relative to the ball, not the land ahead, so the golfer and ball always sit in the
      // middle of the screen, clear of the HUD along the bottom, whatever the slope.
      const lx = b.x + fx * 8 + rx * 2.6;
      const lz = b.z + fz * 8 + rz * 2.6;
      this.view.setCamera(b.x - fx * 6 + rx * 1.0, by + 2.5, b.z - fz * 6 + rz * 1.0, lx, by + 0.5, lz, snap);
    }
  }

  private placeAtAddress(): void {
    const b = this.ball;
    this.view.setBall(b.x, this.terrain.height(b.x, b.z), b.z);
    if (this.appliedHanded !== this.leftHanded) {
      this.appliedHanded = this.leftHanded;
      this.view.setGolferHanded(this.leftHanded);
    }
    this.view.setGolferClub(this.clubKind);
    this.view.setGreenGrid(this.hole.pin.x, this.hole.pin.z, this.club.putter);
    this.view.setGolfer(b.x, b.z, this.aimDeg * DEG, true);
  }

  private updateIntro(dt: number): number {
    this.introTime += dt;
    const hole = this.hole;
    const t = Math.min(1, this.introTime / 3.2);
    const e = t * t * (3 - 2 * t);
    const pinY = this.terrain.height(hole.pin.x, hole.pin.z);
    const teeY = this.terrain.height(hole.tee.x, hole.tee.z);
    // Fly from high above the green back to the tee.
    const sx = hole.pin.x;
    const sz = hole.pin.z;
    const a = this.aimDeg * DEG;
    const ex = hole.tee.x - Math.sin(a) * 8.5;
    const ez = hole.tee.z + Math.cos(a) * 8.5;
    const arc = Math.sin(t * Math.PI) * 30;
    this.view.setCamera(sx + (ex - sx) * e, pinY + 70 + (teeY + 3.3 - pinY - 70) * e + arc, sz + (ez - sz) * e + 30 * (1 - e), sx, pinY, sz);
    this.placeAtAddress();
    this.view.setSwingPose(0);
    if (this.introTime >= 3.6) {
      this.phase = "aim";
      this.addressCamera();
      this.dirty = true;
    }
    return 3;
  }

  private updateAim(dt: number): void {
    // The lie can change what the golfer's edge is worth, so the swing's forgiveness is set afresh while aiming.
    this.applyTouch();
    // A and D aim. The arrow keys aim too on the green, where there is no shot shape to set.
    const left = this.keys.has("a") || (this.club.putter && this.keys.has("ArrowLeft"));
    const right = this.keys.has("d") || (this.club.putter && this.keys.has("ArrowRight"));
    if (left !== right) {
      // A tap nudges the line by a fraction of a degree; holding eases up to a brisk sweep. Shift
      // keeps it slow, and on the green everything is finer still.
      this.aimHeld += dt;
      const slow = this.club.putter ? 1.0 : 2.4;
      const fast = this.keys.has("Shift") ? slow : this.club.putter ? 6 : 20;
      const ramp = Math.min(1, Math.max(0, (this.aimHeld - 0.18) / 1.1));
      this.aimDeg += (right ? 1 : -1) * (slow + (fast - slow) * ramp * ramp) * dt;
      this.previewDirty = true;
      this.dirty = true;
    } else {
      this.aimHeld = 0;
    }
    if (this.meter.stage !== "idle") {
      this.meter.update(dt);
      this.dirty = true;
    }
    if (this.previewDirty) this.updatePreview();
    if (this.neededStale && this.clock - this.neededAt > 0.25) this.updateNeeded();
    const b = this.ball;
    this.placeAtAddress();
    const back = this.tracker.stage !== "idle" ? this.tracker.back : this.meter.power;
    this.view.setSwingPose(-back);
    this.view.setAim(b.x, b.z, this.preview.x, this.preview.z, !this.club.putter, true, this.previewPath);
    if (this.flyover && this.updateFlyover(dt)) {
      // The flyover owns the camera.
    } else if (this.topView) {
      // Overhead map of the shot, from ball to target.
      const tx = this.club.putter ? this.hole.pin.x : this.preview.x;
      const tz = this.club.putter ? this.hole.pin.z : this.preview.z;
      const mx = (b.x + tx) / 2;
      const mz = (b.z + tz) / 2;
      const span = Math.max(12, Math.hypot(tx - b.x, tz - b.z));
      const a = this.aimDeg * DEG;
      this.view.setCamera(mx - Math.sin(a) * span * 0.25, this.terrain.height(mx, mz) + span * 1.05, mz + Math.cos(a) * span * 0.25, mx, this.terrain.height(mx, mz), mz);
    } else {
      this.addressCamera();
    }
  }

  private updateFlight(dt: number): number {
    const shot = this.shot;
    if (!shot) return 4;
    const r = shot.result;
    shot.time += dt * shot.speed;

    // Golfer follow-through.
    if (this.follow > 0 && this.follow < 1) this.follow = Math.min(1, this.follow + dt * 2.4);
    this.view.setSwingPose(this.follow);

    const time = Math.min(shot.time, r.stats.duration);
    const [x, y, z] = this.sampleAt(r, time);

    // Events the playback has reached.
    while (shot.nextEvent < r.events.length && (r.events[shot.nextEvent]?.t ?? Infinity) <= shot.time) {
      const event = r.events[shot.nextEvent++]!;
      if (event.type === "tree") {
        this.audio.rustle();
        this.say("IN THE TREES!", "bad", false);
        this.stamp = "whoops";
        this.stampUntil = this.clock + 1.3;
      } else if (event.type === "trunk") {
        this.audio.knock();
        this.say("OFF THE TIMBER!", "bad", false);
        this.stamp = "whoops";
        this.stampUntil = this.clock + 1.3;
      } else if (event.type === "pin") {
        this.audio.clank();
        this.say("OFF THE FLAGSTICK!", "good", false);
        this.view.cheer(0.5);
      } else if (event.type === "land") {
        this.audio.bounce(0.9);
        this.pitchMark(r, event);
      }
      else if (event.type === "bounce") this.audio.bounce(0.4);
      else if (event.type === "water") {
        this.audio.splash();
        this.audio.groan();
        const pond = this.terrain.course.ponds.reduce((best, p) => (Math.hypot(p.x - event.x, p.z - event.z) < Math.hypot(best.x - event.x, best.z - event.z) ? p : best));
        this.view.splash(event.x, pond.level, event.z);
        this.say(pickLine("water"), "bad");
        this.splashFx("water");
        shot.ballHidden = true;
        shot.hazardCalled = true;
      } else if (event.type === "ob") {
        this.audio.groan();
        this.say(pickLine("ob"), "bad");
        shot.hazardCalled = true;
      } else if (event.type === "holed") {
        this.audio.cup();
        shot.ballHidden = true;
        // The ball's trail goes with it, or its last bead is left sitting on the lip like a ball that never dropped.
        this.view.clearTrail();
      }
    }
    if (shot.pendingLaunchLine && shot.time > 0.7) {
      const kind = shot.pendingLaunchLine;
      this.say(pickLine(kind), kind === "duff" ? "bad" : "big");
      if (kind === "bigDrive") this.cheer(0.7);
      shot.pendingLaunchLine = null;
    }

    this.view.setBall(x, y, z, !shot.ballHidden);
    if (!shot.ballHidden && shot.speed > 0 && shot.time <= r.stats.duration) this.view.pushTrail(x, y, z);
    // While the ball is in the air, where it will come down is marked on the ground, so a shot that
    // climbs out of the picture can still be followed. (Read from the result each frame: spin added
    // in the air moves it.)
    const down = shot.club.putter ? undefined : r.events.find((e) => e.type === "land" || e.type === "water" || e.type === "ob" || e.type === "tree" || e.type === "trunk");
    this.view.markLanding(down?.x ?? 0, down?.z ?? 0, down !== undefined && shot.time < down.t);
    // Once it is down, the roll plays a little faster: the drama is in the flight. Not for a ball
    // finishing on the green, though: that roll is worth watching at its true pace.
    const toGreen = r.outcome === "holed" || r.final.surface === SURFACE.GREEN;
    if (down && !toGreen && shot.time > down.t + 0.25 && shot.speed > 0 && shot.speed < 1.7) shot.speed = 1.7;

    // Camera: hold the address view for the launch, then chase.
    const a = (shot.input.aimCdeg / 100) * DEG;
    const fx = Math.sin(a);
    const fz = -Math.cos(a);
    let glide = 2.4;
    if (shot.club.putter) {
      const pin = this.hole.pin;
      this.view.setCamera(x - fx * 4.6 + fz * -0.5, y + 2.3, z - fz * 4.6 + fx * 0.5, (x + pin.x) / 2, y + 0.1, (z + pin.z) / 2);
      glide = 3;
    } else if (shot.cam !== "chase" && shot.time > (shot.cam === "side" ? 0.45 : Math.max(0.9, shot.landTime * 0.42))) {
      // A fixed camera that turns to follow the ball. It is placed once, at the moment of the cut.
      const cut = shot.camAt === null;
      if (shot.camAt === null) {
        const last = r.samples.length ? this.sampleAt(r, r.stats.duration) : [x, y, z];
        const side = hashString(`cam-side:${shot.input.aimCdeg}:${Math.round(r.stats.carry)}`) % 2 === 0 ? 1 : -1;
        let cx: number;
        let cz: number;
        let lift: number;
        if (shot.cam === "green") {
          // Behind the pin, a little to one side, so the flag is in the picture as the ball comes in.
          const pin = this.hole.pin;
          cx = pin.x + fx * 10 + fz * -4 * side;
          cz = pin.z + fz * 10 + fx * 4 * side;
          lift = 2.4;
        } else if (shot.cam === "landing") {
          // Past where the ball will finish, low, looking back up the hole.
          cx = last[0]! + fx * 16 + fz * -7 * side;
          cz = last[2]! + fz * 16 + fx * 7 * side;
          lift = 2.2;
        } else {
          // Level with the middle of the flight, well off to one side: the broadcast pan.
          const mid = this.sampleAt(r, shot.landTime * 0.55);
          const off = Math.min(48, Math.max(20, r.stats.carry * 0.42));
          cx = mid[0]! + fz * -off * side;
          cz = mid[2]! + fx * off * side;
          lift = 7;
        }
        shot.camAt = [cx, this.terrain.height(cx, cz) + lift, cz];
      }
      const c = shot.camAt;
      this.view.setCamera(c[0], c[1], c[2], x, y + 0.4, z, cut);
      glide = 7;
    } else if (shot.time > 0.45) {
      const ground = this.terrain.height(x, z);
      const height = Math.max(0, y - ground);
      const back = 13 + Math.min(16, height * 0.35);
      this.view.setCamera(x - fx * back, y + 4.5 + height * 0.12, z - fz * back, x, y + 0.5, z);
    } else {
      const b = this.ball;
      const by = this.terrain.height(b.x, b.z);
      this.view.setCamera(b.x - fx * 8.5 + Math.cos(a), by + 3.3, b.z - fz * 8.5 + Math.sin(a), x, y, z);
      glide = 6;
    }

    const tail = r.outcome === "water" || r.outcome === "ob" ? 1.5 : r.outcome === "holed" ? 0.5 : 0.9;
    if (shot.time >= r.stats.duration + tail) this.finishShot();
    return glide;
  }

  /** Ball position at a moment in a shot, interpolated from the precomputed trajectory. */
  private sampleAt(r: ShotResult, time: number): [number, number, number] {
    const s = r.samples;
    let lo = 0;
    let hi = s.length / 4 - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if ((s[mid * 4] ?? 0) <= time) lo = mid;
      else hi = mid;
    }
    const t0 = s[lo * 4] ?? 0;
    const t1 = s[hi * 4] ?? t0;
    const f = t1 > t0 ? Math.min(1, Math.max(0, (time - t0) / (t1 - t0))) : 1;
    const at = (k: number): number => (s[lo * 4 + k] ?? 0) + ((s[hi * 4 + k] ?? 0) - (s[lo * 4 + k] ?? 0)) * f;
    return [at(1), at(2), at(3)];
  }

  private updateHoleOut(dt: number): void {
    this.holeOutTime += dt;
    this.view.setSwingPose(0);
    const pin = this.hole.pin;
    const y = this.terrain.height(pin.x, pin.z);
    // A birdie or better: first, a look at the golfer celebrating, from in front of him.
    const golfer = this.celebrating && this.holeOutTime < (this.view.golferDancing() ? 3.8 : 2.8) ? this.view.golferFocus() : null;
    if (golfer) {
      this.view.setCamera(golfer.x + golfer.fx * 4.2 + golfer.fz * 1.2, golfer.y + 1.5, golfer.z + golfer.fz * 4.2 - golfer.fx * 1.2, golfer.x, golfer.y + 1.15, golfer.z);
      return;
    }
    this.orbit += dt * 0.35;
    this.view.setCamera(pin.x + Math.sin(this.orbit) * 11, y + 4.5, pin.z + Math.cos(this.orbit) * 11, pin.x, y + 1.2, pin.z);
    if (this.holeOutTime > 9) this.advance();
  }

  // --- HUD snapshot -------------------------------------------------------------------

  private snapshot(): HudState {
    const ready = this.terrain !== undefined && this.holeState !== undefined;
    const holes = this.terrain?.course.holes ?? [];
    void holes;
    const hole = ready ? this.hole : undefined;
    const club = this.club;
    const toPinM = ready && hole ? distance(this.ball, this.goal) : 0;
    const onGreen = ready ? this.terrain.surface(this.ball.x, this.ball.z) === SURFACE.GREEN : false;
    const short = onGreen || club.putter || toPinM < 27;
    const rise = ready && hole ? this.terrain.height(this.goal.x, this.goal.z) - this.terrain.height(this.ball.x, this.ball.z) : 0;
    const riseText =
      Math.abs(rise) < (short ? 0.15 : 0.46) ? "LEVEL" : `${rise > 0 ? "UP" : "DOWN"} ${short ? `${Math.abs(feet(rise)).toFixed(1)} FT` : `${Math.abs(yards(rise)).toFixed(0)} ${Math.abs(yards(rise)) < 1.5 ? "YD" : "YDS"}`}`;
    const back = this.tracker.stage !== "idle" ? this.tracker.back : this.meter.stage !== "idle" ? this.meter.power : 0;
    const swinging = this.tracker.stage !== "idle" || this.meter.stage !== "idle";
    const span = ready && hole ? this.powerSpan : { span: 1, target: -1, reach: 0 };
    const powerReadout = !swinging
      ? ""
      : club.putter
        ? `${feet(puttDistance(back * span.span * 1000)).toFixed(0)} FT PUTT`
        : `~${yards(fullCarry(club) * Math.pow(back * span.span, 1.35)).toFixed(0)} YDS`;
    let total = 0;
    this.scores.forEach((s, i) => {
      if (s !== null) total += s - (this.roundPars[i] ?? 0);
    });
    return {
      phase: this.phase,
      backend: this.view?.backend ?? "",
      engineVersion: ENGINE_VERSION,
      error: this.error,
      fault: this.fault,
      build: __BUILD__,
      initials: this.initials,
      pin: this.phase === "pin" ? { digits: this.pin.length, busy: this.pinBusy, message: this.pinMessage, offline: this.pinOffline, title: this.pinMode === "signin" ? `${this.initials} · ENTER YOUR PIN` : this.pinMode === "old" ? "YOUR PIN NOW" : "YOUR NEW PIN" } : null,
      account: this.session?.tag ?? null,
      leaders: this.leaders,
      rival: this.phase === "rival" ? { code: this.rivalCode, tag: this.rival, busy: this.rivalBusy, message: this.rivalMessage, round: this.rivalCode ? "A FRIEND'S 4-DIGIT TEE TIME CODE" : this.lastRound ? `${this.lastRound.name.toUpperCase()} · ${this.lastRound.holes} HOLES · YOUR ${this.lastRound.toPar === 0 ? "E" : this.lastRound.toPar > 0 ? `+${this.lastRound.toPar}` : this.lastRound.toPar}` : "" } : null,
      dares: (this.duels ?? []).filter((row) => row.open && !row.sent).length,
      pinResult: this.phase === "pinDone" ? this.pinResultHud() : null,
      contest: this.pinActive
        ? `CLOSEST TO THE PIN · ONE SHOT${this.pinCounts ? "" : " · PRACTICE"}`
        : this.challenge
          ? `${DAILY_NAMES[this.challenge.kind]}${this.challenge.kind === "putt" ? (this.spotPick ? " · PICK YOUR SPOT" : ` · ${this.spotFeet.toFixed(1)} FT`) : " · ONE DRIVE"}${this.challenge.counts ? "" : " · PRACTICE"}`
          : null,
      duel: this.duel ? { rival: this.duel.from, rivalStrokes: this.duel.fromStrokes, rivalToPar: this.duel.fromToPar, result: this.duelResult } : this.teeLeader() ? { rival: this.teeLeader()!.tag, rivalStrokes: this.teeLeader()!.strokes, rivalToPar: this.teeLeader()!.toPar, result: this.duelResult } : null,
      nickname: this.who.nickname,
      buff: this.who.buff,
      attributes: attributes(this.career),
      skills: {
        rows: SKILLS.map((id) => ({ id, label: SKILL_LABELS[id], level: this.build[id], note: skillNote(id, this.build[id]), price: nextPrice(this.build, id), canTakeBack: this.skillsPlaced.some((placed) => placed.skill === id) })),
        free: freeLeft(this.build),
        index: this.skillIndex,
      },
      career: { ...this.career },
      touch: touchLevel(this.career.perfects),
      vision: visionLevel(this.career.holes),
      handicap: formatIndex(handicapIndex(this.career)),
      photo: this.photo,
      courseName: this.course?.name ?? this.terrain?.course.name ?? "",
      roundNumber: this.roundNumber,
      holeNumber: this.holeIndex + 1,
      holeCount: this.roundHoles.length,
      par: hole?.par ?? 0,
      holeYards: hole ? Math.round(yards(hole.length)) : 0,
      strokes: ready ? this.holeState.strokes : 0,
      pars: [...this.roundPars],
      scores: [...this.scores],
      totalToPar: total,
      clubName: club.name,
      clubCarryYards: club.putter ? 0 : Math.round(yards(fullCarry(club))),
      clubs: CLUBS.map((c) => ({ name: c.name, carry: c.putter ? 0 : Math.round(yards(fullCarry(c))) })),
      clubIndex: this.clubIndex,
      toPinYards: ready ? Math.round(yards(toPinM)) : 0,
      isPutter: club.putter,
      lie: ready ? (SURFACE_NAMES[this.terrain.surface(this.ball.x, this.ball.z)] ?? "").toUpperCase() : "",
      toPin: short ? `${feet(toPinM).toFixed(0)} FT` : `${yards(toPinM).toFixed(0)} YDS`,
      elevation: riseText,
      clubKind: ready ? this.clubKind : "driver",
      pinTagX: this.pinTagX,
      pinTagY: this.pinTagY,
      windMph: this.windMph,
      windRelative: this.windBearing - this.aimDeg,
      swingStage: this.tracker.stage,
      swingBack: this.tracker.back,
      meterStage: this.meter.stage,
      meterPower: this.meter.power,
      meterAccuracy: this.meter.accuracy,
      spinX: this.spinX,
      spinY: this.spinY,
      shaping: this.spinX !== 0,
      flyover: this.flyover !== null,
      help: this.help,
      airSpin: this.shot?.airSpin ?? 0,
      airSpinOpen: this.airSpinOpen,
      topView: this.topView,
      powerReadout,
      rep: this.rep,
      repEarned: this.repEarned,
      holeRep: this.holeRep,
      locker: this.lockerHud(),
      popups: this.popups.map(({ id, text, why }) => ({ id, text, why })),
      driveSplash: this.driveSplash,
      screenFx: this.screenFx,
      screenFxId: this.screenFxId,
      powerTarget: span.target,
      powerFull: !ready ? "" : club.putter ? `FULL ${feet(span.reach).toFixed(0)} FT` : `FULL ${yards(span.reach).toFixed(0)} YDS`,
      momentum: momentumLevel(this.momentum),
      iceCold: isIceCold(this.momentum),
      boostOn: this.boostOn,
      callout: this.callout,
      face: this.face(),
      stamp: this.stamp,
      perfectBurst: this.perfectBursts,
      swingRead: this.swingRead && this.clock < this.swingReadUntil && this.phase === "flight" ? this.swingRead : null,
      sweet: this.meter.sweet,
      fireShots: this.momentum.fireShots,
      perfectStreak: this.momentum.perfectStreak,
      golfer3d: this.golfer3d,
      ticker: this.ticker,
      clutch: this.isClutch,
      muted: this.audio.muted,
      holeOutTitle: this.holeOut.title,
      holeOutDetail: this.holeOut.detail,
      holeOutTone: this.holeOut.tone,
      board: this.board,
      menu: this.menu ? { ...this.menu } : null,
      titleAwake: this.titleAwake,
      generating: this.generatingText,
      biomeName: BIOMES[this.terrain?.course.biome as BiomeId]?.name.toUpperCase() ?? "",
    };
  }

  private publish(): void {
    this.dirty = false;
    this.store.set(this.snapshot());
  }

  // --- Automation hooks (tests and tooling) ---------------------------------------------

  /** Used by automated play-throughs. Not reachable from normal play. */
  readonly debug = {
    state: (): HudState => this.store.get(),
    /** How many painted bullseye rings are on the ground (the daily challenges). */
    quality: (): { pixelRatio: number; auto: boolean; median: number; log: string[] } => ({ pixelRatio: this.view.pixelRatio, auto: this.view.autoQuality, median: this.view.quality.median, log: [...this.view.quality.log] }),
    /** The studio models the 3D golfer has on: each one's key, whether it shows, and whether it is attached. */
    gear: (): { key: string; visible: boolean; attached: boolean }[] => this.view.golferGear(),
    shoes: () => this.view.golferShoes(),
    /** Point the game at an accounts server (or none). */
    useServer: (server: Server | null): void => {
      this.server = server;
      this.session = null;
    },
    start: (initials: string): void => {
      this.initials = initials.toUpperCase().slice(0, 3);
      this.toCard();
      this.startDemoRound();
      this.introTime = 99;
    },
    /** Hold the camera on the course's first pond, from its bank. False when the course has none. */
    lookAtPond: (): boolean => {
      const pond = this.terrain.course.ponds[0];
      if (!pond) return false;
      this.heldCamera = [pond.x - pond.rx * 1.25, pond.level + 3.2, pond.z - pond.rz * 1.25, pond.x + pond.rx * 0.2, pond.level, pond.z + pond.rz * 0.2];
      return true;
    },
    /** How many flowers stand round the tees. */
    teeFlowers: (): number => this.view.flowerCount,
    /** How many trees stand in the woods round the course, past its edge. */
    woods: (): number => this.view.woodsCount,
    /** Hold the camera inside the course near its nearest edge to the first tee, looking out at the woods. False when there are none. */
    lookAtWoods: (): boolean => {
      if (this.view.woodsCount === 0) return false;
      const c = this.terrain.course;
      const tee = c.holes[0]?.tee ?? { x: this.view.center.x, z: this.view.center.z };
      const maxX = c.originX + (c.cols - 1) * c.cell;
      const maxZ = c.originZ + (c.rows - 1) * c.cell;
      // The nearest side, straight out from the tee.
      const sides = [
        { d: tee.x - c.originX, x: c.originX, z: tee.z, ox: -1, oz: 0 },
        { d: maxX - tee.x, x: maxX, z: tee.z, ox: 1, oz: 0 },
        { d: tee.z - c.originZ, x: tee.x, z: c.originZ, ox: 0, oz: -1 },
        { d: maxZ - tee.z, x: tee.x, z: maxZ, ox: 0, oz: 1 },
      ].sort((a, b) => a.d - b.d);
      const side = sides[0]!;
      const ex = side.x - side.ox * 45;
      const ez = side.z - side.oz * 45;
      const ey = this.terrain.height(ex, ez) + 9;
      this.heldCamera = [ex, ey, ez, side.x + side.ox * 60, ey - 2, side.z + side.oz * 60];
      return true;
    },
    /** Hold the camera low beside the first tee, looking across its back edge (the flowers round it). */
    lookAtTeeFlowers: (): void => {
      const hole = this.terrain.course.holes[0];
      if (!hole) return;
      const next = hole.centerline.find((p) => Math.hypot(p.x - hole.tee.x, p.z - hole.tee.z) > 10) ?? hole.greenCenter;
      const d = Math.hypot(next.x - hole.tee.x, next.z - hole.tee.z) || 1;
      const fx = (next.x - hole.tee.x) / d;
      const fz = (next.z - hole.tee.z) / d;
      // Out to one side and a little ahead, looking back across the tee.
      const ex = hole.tee.x - fz * 11 + fx * 5;
      const ez = hole.tee.z + fx * 11 + fz * 5;
      const ground = this.terrain.height(hole.tee.x, hole.tee.z);
      this.heldCamera = [ex, Math.max(ground, this.terrain.height(ex, ez)) + 2.4, ez, hole.tee.x - fx * 4, ground, hole.tee.z - fz * 4];
    },
    /** Hold the camera at the first tee, at eye height, looking toward the sun in the sky (the glow and the long shadows). */
    lookAtSun: (): void => {
      const tee = this.terrain.course.holes[0]?.tee ?? { x: this.view.center.x, z: this.view.center.z };
      const ground = this.terrain.height(tee.x, tee.z);
      this.heldCamera = [tee.x, ground + 2.2, tee.z, tee.x + SKY_SUN.x * 300, ground + 2.2 + SKY_SUN.y * 160, tee.z + SKY_SUN.z * 300];
    },
    /** Hold the camera a few metres from the first bunker it can find, looking into it toward its green (face and lip). */
    lookAtBunker: (): boolean => {
      const holes = this.terrain.course.spec?.holes ?? [];
      const hole = holes.find((h) => h.bunkers.length > 0);
      const bunker = hole?.bunkers[0];
      if (!hole || !bunker) return false;
      const green = hole.path[hole.path.length - 1]!;
      const dx = green.x - bunker.x;
      const dz = green.z - bunker.z;
      const len = Math.hypot(dx, dz) || 1;
      const back = bunker.r + 9;
      const cx = bunker.x - (dx / len) * back;
      const cz = bunker.z - (dz / len) * back;
      const ground = this.terrain.height(cx, cz);
      this.heldCamera = [cx, ground + 3.2, cz, bunker.x + (dx / len) * bunker.r * 0.6, this.terrain.height(bunker.x, bunker.z), bunker.z + (dz / len) * bunker.r * 0.6];
      return true;
    },
    /** Turn glow (bloom) on or off: test browsers start with it off. */
    glow: (on: boolean): boolean => {
      this.view.glowWanted = on;
      return this.view.glowing();
    },
    /** Strike a post-hole pose and look at it from the front (null puts the golfer back to normal). */
    celebrate: (mood: "celebrate" | "jump" | "dance" | null, dance?: string): void => {
      this.view.setGolferMood(mood, dance);
      const g = this.view.golferFocus();
      if (mood && g) this.heldCamera = [g.x + g.fx * 4.2 + g.fz * 1.2, g.y + 1.5, g.z + g.fz * 4.2 - g.fx * 1.2, g.x, g.y + 1.15, g.z];
      else this.heldCamera = null;
    },
    /** Hold the golfer at a point of the swing (-1 top, 0 address, +1 finish) with a club, seen from the front; null lets go. */
    swingPose: (swing: number | null, club?: "driver" | "iron" | "wedge" | "putter", feet = false): void => {
      this.view.holdSwing(swing, club);
      const g = this.view.golferFocus();
      if (swing !== null && g && feet) this.heldCamera = [g.x + g.fx * 1.5 + g.fz * 0.7, g.y + 0.45, g.z + g.fz * 1.5 - g.fx * 0.7, g.x, g.y + 0.08, g.z];
      else if (swing !== null && g) this.heldCamera = [g.x + g.fx * 4.6 + g.fz * 0.6, g.y + 1.3, g.z + g.fz * 4.6 - g.fx * 0.6, g.x, g.y + 0.95, g.z];
      else this.heldCamera = null;
    },
    /** Fixes the pitch marks on the green, as passing the pointer over each would; hold (0–1) freezes the repair there for a picture. */
    fixPitchMarks: (hold: number | null = null): number => {
      this.view.pitchFixHold = hold;
      let n = 0;
      while (this.view.fixPitchMark(0)) {
        n++;
        this.markFixed();
      }
      return n;
    },
    /** Three pitch marks (gentle, firm, hard) just in front of the ball on the green, seen from close by. */
    pitchMarks: (): void => {
      const b = this.ball;
      const a = this.aimDeg * DEG;
      const fx = Math.sin(a);
      const fz = -Math.cos(a);
      [0, 0.5, 1].forEach((size, i) => this.view.addPitchMark(b.x + fx * 1.2 + fz * (i - 1) * 0.5, b.z + fz * 1.2 - fx * (i - 1) * 0.5, fx, fz, size));
      const y = this.terrain.height(b.x, b.z);
      this.heldCamera = [b.x - fx * 0.6, y + 1.0, b.z - fz * 0.6, b.x + fx * 1.2, y, b.z + fz * 1.2];
    },
    /** Hold the golfer's waggle at a point (0–1, two little back-and-forths), seen from the front; null lets go. */
    waggle: (at: number | null): void => {
      this.view.holdWaggle(at);
      const g = this.view.golferFocus();
      if (at !== null && g) this.heldCamera = [g.x + g.fx * 4.6 + g.fz * 0.6, g.y + 1.3, g.z + g.fz * 4.6 - g.fx * 0.6, g.x, g.y + 0.95, g.z];
      else this.heldCamera = null;
    },
    /** Play the perfect-swing burst on the gauge. */
    perfectBurst: (): void => {
      this.perfectBursts += 1;
      this.publish();
    },
    releaseCamera: (): void => {
      this.heldCamera = null;
      this.view.landmarkTime = null;
    },
    /**
     * For a test picture: a made-up Longest Drive board on this range (drives stopped down the
     * fairway at these yards, the first one the world record), marked on the range. How many markers are up.
     */
    sampleDriveBoard: (yards: number[]): number => {
      const hole = this.hole;
      const spotAt = (y: number, side: number): { x: number; z: number } => {
        const p = targetAlong(hole, hole.tee, y * units.YARD);
        return { x: p.x + side, z: p.z };
      };
      const [best = 320, ...rest] = yards;
      const tags = ["ACE", "BOB", "CJ", "DEE", "EZ", "FOX", "GUS", "HAL"];
      this.driveBoardNow = {
        rows: rest.map((y, i) => ({ tag: tags[i % tags.length]!, score: y, photo: null, spot: spotAt(y, ((i % 3) - 1) * 6) })),
        left: 5,
        last: [],
        record: { tag: "WRX", score: best, spot: spotAt(best, 2) },
        older: false,
      };
      this.showDriveMarkers();
      return this.view.driveMarkerCount();
    },
    /** The landmarks round this course (see landmarks.ts), by kind. */
    landmarks: (): string[] => this.view.landmarks.map((m) => m.kind),
    /** Holds the camera in front of the i-th landmark, framing it (the moving ones held still). Its kind, or null if there is none. */
    viewLandmark: (i: number): string | null => {
      this.view.landmarkTime = 12;
      this.view.update(0, 1);
      const m = this.view.landmarkAt(i);
      if (!m) return null;
      const wide = this.view.landmarks[i]!.clear;
      const dist = m.size * 2.4 + wide * 1.6;
      const fx = Math.sin(m.yaw);
      const fz = Math.cos(m.yaw);
      const ex = m.x + fx * dist;
      const ez = m.z + fz * dist;
      const ey = Math.max(this.terrain.height(ex, ez) + 1.7, m.y + m.size * 0.45);
      this.heldCamera = [ex, ey, ez, m.x, m.y + m.size * 0.4, m.z];
      return m.kind;
    },
    /** Film every shot with this camera (null goes back to the usual mix). */
    flightCam: (cam: FlightCam | null): void => {
      this.forcedCam = cam;
    },
    /** Generate a course in one go and open its menu. */
    generate: (seed: string, biome?: BiomeId): void => {
      if (this.initials.length < 3) this.initials = "TMS";
      this.career = loadCareer(this.initials);
    this.photo = loadPhoto(this.initials);
    this.applyTouch();
      const steps = generateCourseSteps(seed, biome);
      for (;;) {
        const next = steps.next();
        if (next.done) {
          this.finishGeneration(next.value);
          break;
        }
      }
    },
    /** Start a round on the generated course: 3, 6 or 9 holes. */
    playCourse: (holes: number): void => {
      const loops = holes <= 3 ? [0] : holes <= 6 ? [0, 1] : [0, 1, 2];
      this.startRound(loops.flatMap((loop) => [0, 1, 2].map((hole) => ({ loop, hole }))));
      this.introTime = 99;
    },
    /** Let the scripted golfer play the next stroke. */
    autoShot: (): boolean => {
      if (this.phase === "intro") {
        this.phase = "aim";
      }
      if (this.phase !== "aim") return false;
      this.fireInput(planShot(this.terrain, this.hole, this.ball, this.env, this.holeState.strokes + 1));
      return true;
    },
    /** Jump to the end of the current shot, or past the current banner. */
    settle: (): void => {
      if (this.phase === "flight" && this.shot) this.shot.time = this.shot.result.stats.duration + 5;
      else if (this.phase === "holeOut") {
        this.holeOutTime = 1;
        this.advance();
      } else if (this.phase === "intro") this.introTime = 99;
    },
    /** Freeze playback at a fraction of the current shot, for screenshots. */
    seek: (fraction: number): void => {
      if (this.shot) {
        this.shot.speed = 0;
        this.shot.time = this.shot.result.stats.duration * fraction;
        // Rebuild the trail leading up to this moment so a frozen frame looks like a moving one.
        this.view.clearTrail();
        for (let i = 43; i >= 0; i--) {
          const [x, y, z] = this.sampleAt(this.shot.result, Math.max(0, this.shot.time - i * 0.022));
          this.view.pushTrail(x, y, z);
        }
      }
    },
    setMomentum: (birdies: number): void => {
      // A negative number sets a cold spell of that many holes instead.
      this.momentum = { perfectStreak: Math.max(0, birdies), fireShots: birdies >= 3 ? 3 : 0, birdieStreak: 0, coldStreak: Math.max(0, -birdies) };
      this.applyTouch();
      this.view.setFire(this.fireActive);
      this.previewDirty = true;
      this.publish();
    },
  };
}

const HANDED_KEY = "teejam:left-handed";

function readHanded(): boolean {
  try {
    return window.localStorage.getItem(HANDED_KEY) === "1";
  } catch {
    return false;
  }
}

function writeHanded(left: boolean): void {
  try {
    window.localStorage.setItem(HANDED_KEY, left ? "1" : "0");
  } catch {
    // Storage can be unavailable (private windows); the choice then lasts for this visit only.
  }
}

/**
 * Which camera films a shot. Putts and short shots are always chased. Of the rest, a little under
 * half get a fixed camera, chosen from the shot itself so the same shot is always filmed the same way.
 */
/**
 * Most shots are chased from behind, which keeps the ball in the picture. A cut is saved for the
 * shots worth it: one in five long shots (140 m and more of carry), to the green when the ball is
 * finishing close to the pin, otherwise to a camera waiting where it lands. (The side-on pan was
 * dropped: from that far off the ball was lost against the sky.)
 */
/** 1ST, 2ND, 3RD, 4TH … 11TH, 12TH, 13TH, 21ST. */
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const end = teen ? "TH" : ({ 1: "ST", 2: "ND", 3: "RD" } as Record<number, string>)[n % 10] ?? "TH";
  return `${n}${end}`;
}

export function pickFlightCam(result: ShotResult, putter: boolean, seed: number): FlightCam {
  if (putter || result.stats.carry < 140) return "chase";
  const roll = hashString(`flight-cam:${seed}`) % 100;
  if (roll >= 20) return "chase";
  const onGreen = result.outcome === "holed" || result.final.surface === SURFACE.GREEN;
  if (onGreen && result.stats.toPin < 18) return "green";
  return "landing";
}

/** How far past the hole, in metres, the gauge's target pace would roll a putt that missed. */
const FIRM_PUTT = 0.3;

const LOCKER_KEY = "teejam:locker";

function readLocker(): Locker {
  try {
    return repairLocker(JSON.parse(window.localStorage.getItem(LOCKER_KEY) ?? "null"));
  } catch {
    return newLocker();
  }
}

function writeLocker(locker: Locker): void {
  try {
    window.localStorage.setItem(LOCKER_KEY, JSON.stringify(locker));
  } catch {
    // Storage can be unavailable (private windows); the locker then lasts for this visit only.
  }
}

/** `?accounts=off` plays on this device only, without the PIN screen. */
function accountsOff(): boolean {
  try {
    return new URLSearchParams(window.location.search).get("accounts") === "off";
  } catch {
    return false;
  }
}

/** The menus drawn as picture panels standing side by side. */
export const PANEL_MENUS: ReadonlySet<MenuId> = new Set<MenuId>(["lobby", "play", "compete", "biome", "vault", "daily"]);

/** Rep for a hole in one. The server's rep check allows for it (supabase/migrations/0007_hole_in_one.sql). */
const HOLE_IN_ONE_REP = 5000;

/** This week's contest shot: which hole of the built-in course, how far out, and the wind. The same for everyone. */
function weeklyPin(): { week: number; hole: number; yards: number; windMph: number; windBearing: number } {
  const week = weekOf(Date.now());
  const rng = Rng.fromString(`closest-to-the-pin-${week}`);
  return { week, hole: rng.int(0, 2), yards: rng.int(105, 185), windMph: rng.int(2, 14), windBearing: rng.int(0, 359) };
}

/** The built-in course's name on the online boards. */
const QUICK_PLAY_BOARD = "mana-springs";

const MOMENTUM_KEY = "teejam:momentum:";

function writeMomentum(initials: string, momentum: MomentumState): void {
  if (initials.length < 3) return;
  try {
    window.localStorage.setItem(MOMENTUM_KEY + initials, JSON.stringify(momentum));
  } catch {
    // Without storage the heat lasts for this visit only.
  }
}

/** How far a finger has to travel, in screen pixels, to count as a swipe and not a tap. */
const SWIPE = 14;
/** How little a finger may move and still be a tap. */
const TAP = 8;

/** The longest tag the game lets a golfer type. Three letters is still the arcade way; more is allowed. */
const TAG_MAX = 8;

const SESSION_KEY = "teejam:session";

/** The session kept from the last visit, so the golfer is not asked for a PIN every time. */
function readSession(): { tag: string; token: string } | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? "null") as { tag?: unknown; token?: unknown } | null;
    return saved && typeof saved.tag === "string" && typeof saved.token === "string" && /^[A-Z0-9]{3,12}$/.test(saved.tag) ? { tag: saved.tag, token: saved.token } : null;
  } catch {
    return null;
  }
}

function writeSession(session: { tag: string; token: string } | null): void {
  try {
    if (session) window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Without storage the golfer signs in each visit.
  }
}

const OWNER_KEY = "teejam:owner";

/** The tag the progress on this device belongs to, or null when nobody has signed in here. */
function readOwner(): string | null {
  try {
    return window.localStorage.getItem(OWNER_KEY);
  } catch {
    return null;
  }
}

function writeOwner(tag: string): void {
  try {
    window.localStorage.setItem(OWNER_KEY, tag);
  } catch {
    // Without storage there is no progress on the device to protect.
  }
}

const REP_EARNED_KEY = "teejam:rep-earned";

/** Lifetime rep. A save from before this was counted starts from what the golfer has now. */
function readRepEarned(balance: number): number {
  try {
    return Math.max(balance, Math.floor(Number(window.localStorage.getItem(REP_EARNED_KEY) ?? "0")) || 0);
  } catch {
    return balance;
  }
}

function writeRepEarned(rep: number): void {
  try {
    window.localStorage.setItem(REP_EARNED_KEY, String(rep));
  } catch {
    // Without storage the total lasts for this visit only.
  }
}

const REP_KEY = "teejam:rep";

function readRep(): number {
  try {
    return Math.max(0, Math.floor(Number(window.localStorage.getItem(REP_KEY) ?? "0")) || 0);
  } catch {
    return 0;
  }
}

function writeRep(rep: number): void {
  try {
    window.localStorage.setItem(REP_KEY, String(rep));
  } catch {
    // Without storage the total lasts for this visit only.
  }
}
