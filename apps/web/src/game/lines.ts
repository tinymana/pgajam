/**
 * Announcer line bank. Original lines written for this game, plus the
 * examples from the creative director's brief. A line is never repeated
 * until several others from its category have been used.
 */
export type LineKind =
  | "bigDrive"
  | "fairway"
  | "stuck"
  | "onGreen"
  | "water"
  | "ob"
  | "sand"
  | "rough"
  | "longPuttIn"
  | "puttIn"
  | "puttMiss"
  | "chipIn"
  | "ace"
  | "eagle"
  | "birdie"
  | "par"
  | "bogey"
  | "disaster"
  | "heating"
  | "fire"
  | "cold"
  | "extinguished"
  | "duff";

const BANK: Record<LineKind, readonly string[]> = {
  bigDrive: [
    "ABSOLUTELY CRUSHED!",
    "THAT BALL NEEDS A PASSPORT!",
    "HE SENT IT TO ANOTHER ZIP CODE!",
    "SOMEBODY CALL AIR TRAFFIC CONTROL!",
    "THAT'S GOT ITS OWN FLIGHT NUMBER!",
    "LAUNCH CODES CONFIRMED!",
  ],
  fairway: ["SPLIT IT DOWN THE MIDDLE!", "SHORT GRASS, BABY!", "RIGHT DOWN BROADWAY!", "FAIRWAY FINDER!"],
  stuck: ["STUCK IT!", "KNOCKING ON THE DOOR!", "THAT'S A KICK-IN!", "PIN SEEKER!", "DIALED IN!", "HE'S HUNTING FLAGS!"],
  onGreen: ["DANCE FLOOR!", "ON THE CARPET!", "SAFELY ABOARD!", "PUTTER TIME!"],
  water: ["STRAIGHT INTO THE DRINK!", "SPLASHDOWN!", "THE FISH ARE NOT IMPRESSED!", "THAT ONE NEEDED A SNORKEL!", "GONE SWIMMING!"],
  ob: ["THAT ONE LEFT THE PROPERTY!", "SOMEBODY CHECK THE PARKING LOT!", "RELOAD!", "GONE AND NOT COMING BACK!"],
  sand: ["BEACH DAY!", "BRING A BUCKET AND SPADE!", "HE FOUND THE SANDBOX!", "KITTY LITTER!"],
  rough: ["INTO THE CABBAGE!", "HE'S IN THE JUNGLE!", "GONNA NEED A WEED WHACKER!", "DEEP IN THE SPINACH!"],
  longPuttIn: ["FROM ANOTHER TIME ZONE!", "HE DRAINED IT FROM THE NEXT COUNTY!", "LONG DISTANCE, COLLECT!", "THAT'S GOING ON THE HIGHLIGHT REEL!"],
  puttIn: ["BOTTOM OF THE CUP!", "DRAINED IT!", "CENTER CUT!", "BURIED IT!", "NOTHING BUT CUP!"],
  puttMiss: ["OH, SO CLOSE!", "BURNED THE EDGE!", "IT HAD A CHANCE!", "LEFT IT ON THE LIP!"],
  chipIn: ["HE HOLED IT FROM THE PARKING LOT!", "NO PUTTER REQUIRED!", "JARRED IT!", "THAT'S GOING ON THE HIGHLIGHT REEL!"],
  ace: ["HOLE IN ONE! UNBELIEVABLE!", "ONE SWING! ONE SWING!", "THE CLUBHOUSE HAS A NEW KING!"],
  eagle: ["EAGLE HAS LANDED!", "SOMEBODY CHECK THAT SCORECARD!", "THE CLUBHOUSE HAS A NEW KING!", "THAT'S DOWNRIGHT RUDE!"],
  birdie: ["BIRDIE! HE WANTS MORE!", "CIRCLE IT ON THE CARD!", "RED NUMBERS!", "BIRDIE TIME!", "TAKING WHAT'S HIS!"],
  par: ["SOLID PAR.", "TAKE IT AND RUN.", "PAR FOR THE COURSE.", "KEEPS THE CARD CLEAN."],
  bogey: ["THAT'LL LEAVE A MARK.", "GAVE ONE BACK.", "SQUARE ON THE CARD.", "SHAKE IT OFF!"],
  disaster: ["SOMEBODY HIDE THAT SCORECARD!", "WE DON'T TALK ABOUT THAT HOLE.", "SNOWMAN ALERT!", "THE WHEELS CAME OFF!"],
  heating: ["HEATING UP!", "HE'S GETTING WARM!", "SOMEBODY OPEN A WINDOW!"],
  fire: ["ON FIRE!", "HE IS ON FIRE!", "CALL THE FIRE DEPARTMENT!"],
  cold: ["ICE COLD!", "SOMEBODY GET HIM A BLANKET!", "FROZEN SOLID!"],
  extinguished: ["THE FIRE'S OUT.", "COOLED OFF."],
  duff: ["HE BARELY BOTHERED IT!", "THAT'S A WORM BURNER!", "DID HE HIT IT?", "MULLIGAN, ANYONE?"],
};

const recent = new Map<LineKind, string[]>();

export function pickLine(kind: LineKind, random: () => number = Math.random): string {
  const options = BANK[kind];
  const used = recent.get(kind) ?? [];
  const fresh = options.filter((line) => !used.includes(line));
  const pool = fresh.length > 0 ? fresh : options;
  const line = pool[Math.floor(random() * pool.length)] ?? options[0] ?? "";
  used.push(line);
  while (used.length > Math.max(1, options.length - 2)) used.shift();
  recent.set(kind, used);
  return line;
}
