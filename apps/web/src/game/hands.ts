/**
 * Closed hands. The studio's golfers have no finger joints: each hand is one bone, modelled open.
 * So the fingers are closed once, in the mesh itself, as it loads: every finger point past the
 * knuckles is bent round in an arc toward the palm, as if wrapped round a grip, and the spread
 * fingers are drawn a little together. The thumb is left as it is, to lie along the shaft.
 *
 * The rig then turns each hand so its fist runs along the shaft (thumb pointing down it, as in a
 * real grip) and puts the shaft through the middle of the fist (see `Fist`).
 */
import * as THREE from "three/webgpu";

/** Where a closed hand holds a shaft, in the body's rest pose, relative to the wrist joint. */
export interface Fist {
  /** From the wrist joint to the middle of the fist, where the shaft runs. */
  centre: THREE.Vector3;
  /** Along the knuckles toward the thumb: the way the shaft runs through the fist (toward the club head). */
  thumb: THREE.Vector3;
}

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
  return { centre: f.along.clone().multiplyScalar(0.105).addScaledVector(f.palm, 0.034), thumb: f.thumb };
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
    // Knuckles a little under halfway along; the fist curls round a grip about a seventh of the hand's length in radius.
    const knuckles = 0.47 * length;
    const radius = 0.15 * length;
    const fingers = length - knuckles;
    // The thumb is the part of the hand furthest to the thumb side; it is left straight.
    const thumbEdge = 0.6 * across;
    const bend: { i: number; s: number; w: number; q: number }[] = [];
    for (const i of points) {
      p.fromBufferAttribute(position, i).sub(wrist);
      const s = p.dot(along) - knuckles;
      const w = p.dot(thumb);
      if (s <= 0 || w >= thumbEdge) continue;
      bend.push({ i, s, w, q: p.dot(palm) });
    }
    // Draw the spread fingers toward their middle as they curl.
    const ws = bend.map((b) => b.w).sort((a, b) => a - b);
    const middle = ws.length ? ws[Math.floor(ws.length / 2)]! : 0;
    for (const { i, s, w, q } of bend) {
      const angle = Math.min(s / radius, 3.3);
      const r = radius - q;
      const t = Math.min(1, s / fingers);
      p.copy(wrist)
        .addScaledVector(along, knuckles + r * Math.sin(angle))
        .addScaledVector(palm, radius - r * Math.cos(angle))
        .addScaledVector(thumb, middle + (w - middle) * (1 - 0.3 * t));
      position.setXYZ(i, p.x, p.y, p.z);
    }
    fists.push({ centre: along.clone().multiplyScalar(knuckles).addScaledVector(palm, radius), thumb: thumb.clone() });
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return { left: fists[0]!, right: fists[1]! };
}
