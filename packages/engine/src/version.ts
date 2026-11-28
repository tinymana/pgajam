import { CLUBS } from "./clubs";
import { hashString } from "./rng";
import { TUNING } from "./tuning";

const SEMVER = "0.1.0-m1";

/**
 * Engine version. Stamped onto every trajectory, round and record so results
 * are always tied to the exact physics that produced them. The suffix is a
 * hash of all tuning and club data: change any number and the version changes.
 */
export const ENGINE_VERSION = `${SEMVER}+${hashString(JSON.stringify({ TUNING, CLUBS })).toString(16).padStart(8, "0")}`;
