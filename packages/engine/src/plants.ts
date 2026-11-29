/**
 * What grows on a course, and how it stops a ball.
 *
 * A course's trees are placed by the generator as points with a height. What each one is (an oak,
 * a cypress, a low shrub) depends on the biome and on the tree's place in the list: tree i is the
 * biome's kind i mod (number of kinds). The renderer draws from this same table, so what the
 * player sees is what the ball can hit.
 *
 * A plant is a trunk and a crown. The crown is an upright ellipsoid from `clear` of the way up to
 * the top; a ball that enters it is slowed and drops. The trunk is a post below the crown; a ball
 * that meets it comes back off it. Low shrubs and rocks are all crown, reaching the ground.
 */
import type { Tree } from "./course";

export interface PlantKind {
  /** Which model draws it. */
  readonly shape: string;
  /** How tall it stands, as a multiple of the tree's own height. */
  readonly height: number;
  /** The crown's widest radius, as a share of the drawn height. */
  readonly crown: number;
  /** How far up the crown begins, as a share of the drawn height. Zero for a shrub. */
  readonly clear: number;
  /** Trunk radius in metres. Zero for a shrub. */
  readonly trunk: number;
  /** How much of a ball's speed the crown takes, 0 to 1. One is solid (a rock, a cactus). */
  readonly density: number;
}

const OAK = { crown: 0.4, clear: 0.24, trunk: 0.35, density: 0.75 };
const CONIFER = { crown: 0.2, clear: 0.28, trunk: 0.3, density: 0.7 };
const SHRUB = { crown: 0.55, clear: 0, trunk: 0, density: 0.9 };

export const PLANTS: Record<string, readonly PlantKind[]> = {
  parkland: [
    { shape: "oak", height: 1.15, ...OAK },
    { shape: "sequoia", height: 1.9, crown: 0.15, clear: 0.3, trunk: 0.5, density: 0.8 },
    { shape: "pine", height: 1.35, ...CONIFER },
    { shape: "azalea", height: 0.16, ...SHRUB },
    { shape: "oak", height: 1.0, ...OAK },
    { shape: "willow", height: 1.05, crown: 0.42, clear: 0.14, trunk: 0.3, density: 0.55 },
    { shape: "cypress", height: 1.25, crown: 0.09, clear: 0.04, trunk: 0.2, density: 0.9 },
    { shape: "boxwood", height: 0.13, ...SHRUB },
    { shape: "pine", height: 1.15, ...CONIFER },
    { shape: "sequoia", height: 1.5, crown: 0.15, clear: 0.3, trunk: 0.5, density: 0.8 },
    { shape: "euonymus", height: 0.14, ...SHRUB },
    { shape: "hedge", height: 0.12, ...SHRUB },
  ],
  links: [{ shape: "linksbush", height: 0.28, crown: 0.6, clear: 0, trunk: 0, density: 0.85 }],
  desert: [
    { shape: "palm", height: 0.95, crown: 0.22, clear: 0.7, trunk: 0.2, density: 0.45 },
    { shape: "saguaro", height: 0.6, crown: 0.1, clear: 0, trunk: 0, density: 1 },
    { shape: "linksbush", height: 0.16, crown: 0.6, clear: 0, trunk: 0, density: 0.85 },
    { shape: "rock", height: 0.2, crown: 0.6, clear: 0, trunk: 0, density: 1 },
    { shape: "saguaro", height: 0.45, crown: 0.1, clear: 0, trunk: 0, density: 1 },
  ],
};

/** The kinds of plant a biome grows; a biome not listed grows parkland's. */
export function plantsOf(biome: string): readonly PlantKind[] {
  return PLANTS[biome] ?? PLANTS["parkland"]!;
}

/** A plant as the ball meets it: where it stands and the size of its trunk and crown, in metres. */
export interface Plant {
  readonly x: number;
  readonly z: number;
  /** Top of the plant above its ground. */
  readonly top: number;
  /** Where the crown begins above its ground. */
  readonly base: number;
  readonly radius: number;
  readonly trunk: number;
  readonly density: number;
}

export function plantFor(biome: string, tree: Tree, index: number): Plant {
  const kinds = plantsOf(biome);
  const kind = kinds[index % kinds.length]!;
  const top = tree.height * kind.height;
  return { x: tree.x, z: tree.z, top, base: top * kind.clear, radius: top * kind.crown, trunk: kind.trunk, density: kind.density };
}
