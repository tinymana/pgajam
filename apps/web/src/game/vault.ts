import type { BiomeId } from "@pgajam/engine";

/**
 * Course Vault: every generated course the player has seen, kept in the
 * browser so it can be replayed.
 *
 * What is stored is the recipe (seed, biome, generator version), not the
 * terrain itself. The generator is deterministic, so the recipe rebuilds the
 * identical course — for as long as the generator version matches. Storing the
 * full generated layout, so a course survives generator updates, needs the
 * server-side storage planned for the career and multiplayer phases.
 */
export interface VaultEntry {
  seed: string;
  biome: BiomeId;
  name: string;
  par: number;
  yards: number;
  difficulty: number;
  generatorVersion: string;
  created: number;
  /** Best score to par for each round length played: "3", "6", "9". */
  best: Record<string, number>;
}

const KEY = "arcade-golf-vault-v1";

export function loadVault(): VaultEntry[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as VaultEntry[];
  } catch {
    // No storage: the vault lasts for this session only.
  }
  return [];
}

export function saveVault(entries: VaultEntry[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(entries.slice(0, 24)));
  } catch {
    // Ignore: see loadVault.
  }
}
