/**
 * Closed hands. The studio's golfers have no finger joints: each hand is one bone, modelled open.
 * So the fingers are closed once, in the mesh itself, as it loads: every finger point past the
 * knuckles is wrapped round a grip lying just off the palm, and the spread fingers are drawn a
 * little together. The thumb is left as it is, to lie along the shaft.
 *
 * As in a real grip, the shaft runs across the fingers on a slant (from the little finger's root
 * toward the index finger's middle), so the knuckle line the fingers curl from is slanted too: the
 * index finger starts its curl further from the wrist than the little finger.
 *
 * The rig then turns each hand so its fist runs along the shaft (thumb side toward the head, as in
 * a real grip) and puts the shaft through the middle of the fist (see `Fist`).
 */
import * as THREE from "three/webgpu";

/** Where a closed hand holds a shaft, in the body's rest pose, relative to the wrist joint. */
export interface Fist {
  /** From the wrist joint to the middle of the fist, where the shaft runs. */
  centre: THREE.Vector3;
  /** The way the shaft runs through the fist toward the club head: toward the thumb side, slanting away from the wrist. */
  thumb: THREE.Vector3;
  /** From the back of the hand toward the palm, square to `thumb`: the way from the hand to the shaft. */
  palm: THREE.Vector3;
}

/** How far the knuckle line (and so the shaft) slants: metres further from the wrist per metre toward the thumb. */
const SLANT = 0.7;
/** The grip the fingers wrap, as a share of the hand's length (the studio's hands are big: about 1.75 cm for a 19.5 cm hand). */
const GRIP = 0.09;
/** How far round the fingers wrap, for their length: a little more than rolling them round the grip would give, so the tips come back over it. */
const WRAP = 1.4;
/** The furthest a fingertip turns, radians (about 240°). */
const CURL = 4.2;

/** A hand's directions at rest: along it (wrist to fingertips), across it toward the thumb, and toward the palm. */
function handFrame(forearm: THREE.Vector3, wrist: THREE.Vector3, left: boolean): { along: THREE.Vector3; thumb: THREE.Vector3; palm: THREE.Vector3 } {
  const along = wrist.clone().sub(forearm).normalize();
  // Both golfers stand with palms down and thumbs forward (+z).
  const thumb = new THREE.Vector3(0, 0, 1).addScaledVector(along, -along.z).normalize();
  const palm = new THREE.Vector3().crossVectors(along, thumb).multiplyScalar(left ? 1 : -1);
  return { along, thumb, palm };
}

/** Fallback for before a body's mesh has loaded: a typical hand. */
export function defaultFist(forearm: THREE.Vector3, wrist: THREE.Vector3, left: boolean): Fist {
  const f = handFrame(forearm, wrist, left);
  const thumb = f.thumb.clone().addScaledVector(f.along, SLANT).normalize();
  return { centre: f.along.clone().multiplyScalar(0.095).addScaledVector(f.palm, 0.035), thumb, palm: f.palm.clone().addScaledVector(thumb, -f.palm.dot(thumb)).normalize() };
}

function percentile(values: number[], share: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))]!;
}

/**
 * Closes both hands of a skinned body mesh in place, and says where each fist holds a shaft.
 * `joints` are the rest positions; `index` finds them by name.
 */
export function closeFists(geometry: THREE.BufferGeometry, joints: THREE.Vector3[], index: Record<string, number>): { left: Fist; right: Fist } {
  const position = geometry.getAttribute("position") as THREE.BufferAttribute;
  const skinIndex = geometry.getAttribute("skinIndex") as THREE.BufferAttribute;
  const skinWeight = geometry.getAttribute("skinWeight") as THREE.BufferAttribute;
  const fists: Fist[] = [];
  const p = new THREE.Vector3();
  for (const side of ["Left", "Right"] as const) {
    const hand = index[`${side}Hand`]!;
    const wrist = joints[hand]!;
    const frame = handFrame(joints[index[`${side}ForeArm`]!]!, wrist, side === "Left");
    const { along } = frame;
    // The hand's points: mostly weighted to the hand bone.
    const points: number[] = [];
    let length = 0;
    for (let i = 0; i < position.count; i++) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (skinIndex.getComponent(i, k) === hand) w += skinWeight.getComponent(i, k);
      if (w <= 0.5) continue;
      points.push(i);
      p.fromBufferAttribute(position, i).sub(wrist);
      length = Math.max(length, p.dot(along));
    }
    // Which way the thumb points is read off the mesh: models differ (palms down with thumbs forward,
    // or thumbs down). Round the hand, in the first half of its length, the thumb sticks out furthest.
    const thumb = frame.thumb.clone();
    const side2 = new THREE.Vector3().crossVectors(along, thumb);
    let best = -Infinity;
    const dir = new THREE.Vector3();
    for (let step = 0; step < 72; step++) {
      const a = (step / 72) * Math.PI * 2;
      dir.copy(frame.thumb).multiplyScalar(Math.cos(a)).addScaledVector(side2, Math.sin(a));
      let reach = -Infinity;
      for (const i of points) {
        p.fromBufferAttribute(position, i).sub(wrist);
        const s = p.dot(along);
        if (s < 0.1 * length || s > 0.55 * length) continue;
        reach = Math.max(reach, p.dot(dir));
      }
      if (reach > best) {
        best = reach;
        thumb.copy(dir);
      }
    }
    const palm = new THREE.Vector3().crossVectors(along, thumb).multiplyScalar(side === "Left" ? 1 : -1);
    let across = 0;
    for (const i of points) across = Math.max(across, p.fromBufferAttribute(position, i).sub(wrist).dot(thumb));
    // Knuckles a little under halfway along (on the line across the middle finger); the thumb is the
    // part of the hand furthest to the thumb side, and is left straight.
    const knuckles = 0.47 * length;
    const fingers = length - knuckles;
    const thumbEdge = 0.6 * across;
    const finger: { i: number; s: number; w: number; q: number }[] = [];
    for (const i of points) {
      p.fromBufferAttribute(position, i).sub(wrist);
      const w = p.dot(thumb);
      if (w >= thumbEdge) continue;
      finger.push({ i, s: p.dot(along), w, q: p.dot(palm) });
    }
    const past = finger.filter((f) => f.s > knuckles);
    const middle = percentile(past.map((f) => f.w), 0.5);
    // The hands are thick (about 5 cm): the grip lies on the palm side of the fingers, its middle a
    // grip's radius out from their palm surface, and each finger rolls round it at its own depth.
    const surface = percentile(past.map((f) => f.q), 0.95);
    const core = percentile(past.map((f) => f.q), 0.5);
    const centre = surface + GRIP * length;
    const roll = centre - core;
    for (const { i, s: at, w, q } of finger) {
      const start = knuckles + (w - middle) * SLANT;
      const s = at - start;
      if (s <= 0) continue;
      const angle = Math.min((WRAP * s) / roll, CURL);
      const r = centre - q;
      const t = Math.min(1, s / fingers);
      p.copy(wrist)
        .addScaledVector(along, start + r * Math.sin(angle))
        .addScaledVector(palm, centre - r * Math.cos(angle))
        .addScaledVector(thumb, middle + (w - middle) * (1 - 0.3 * t));
      position.setXYZ(i, p.x, p.y, p.z);
    }
    const line = thumb.clone().addScaledVector(along, SLANT).normalize();
    fists.push({
      centre: along.clone().multiplyScalar(knuckles).addScaledVector(palm, centre).addScaledVector(thumb, middle),
      thumb: line,
      palm: palm.clone().addScaledVector(line, -palm.dot(line)).normalize(),
    });
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return { left: fists[0]!, right: fists[1]! };
}
