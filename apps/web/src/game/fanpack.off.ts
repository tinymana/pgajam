/** Stands in for fanpack.ts when the game is built with VITE_FAN_PACK=0: no entries, no files. */
import type { Gear } from "./gear";

export const FAN_GEAR: Gear[] = [];
export const FAN_MESHES: Record<string, string> = {};
export const FAN_SKINS: Record<string, string> = {};
export const FAN_THUMBS: Record<string, string> = {};
