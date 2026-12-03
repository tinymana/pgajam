// Turns Mixamo golf animations (FBX) into joint rotations for Tee Jam's golfer rig.
// Retargeting: each joint's world rotation is the mocap's change from its T-pose (premultiplied by a
// quarter turn, since the mocap golfer faces −x with the target at +z, and ours faces +z with the
// target at +x), times a fixed correction taking our A-pose bone direction to the mocap T-pose one
// (worked out by the rig for each body, from the `restDirs` written here). See DECISIONS D-54.
// Usage, from tools/: ANIMS=/path/to/fbx/folder/ node convert_mixamo.mjs
// The FBX files themselves are not kept in the repo; only the converted clips.json is.
import { readFileSync, writeFileSync } from "node:fs";
import * as THREE from "../apps/web/node_modules/three/build/three.module.js";
import { FBXLoader } from "../apps/web/node_modules/three/examples/jsm/loaders/FBXLoader.js";

const skeleton = JSON.parse(readFileSync("../apps/web/src/assets/golfer/skeleton.json", "utf8")).joints;
const restOf = (j) => new THREE.Vector3(j.world[12], j.world[13], j.world[14]);
const OURS = skeleton.map((j) => j.name);
const MAP = { Hips: "Hips", Spine02: "Spine", Spine01: "Spine1", Spine: "Spine2", neck: "Neck", Head: "Head", head_end: "Head", headfront: "Head" };
for (const side of ["Left", "Right"]) for (const b of ["Shoulder", "Arm", "ForeArm", "Hand", "UpLeg", "Leg", "Foot", "ToeBase"]) MAP[side + b] = side + b;
// Our bone direction (joint to child) and the mocap's, for the A-to-T correction.
const OUR_CHILD = { Spine02: "Spine01", Spine01: "Spine", Spine: "neck", neck: "Head", Head: "head_end" };
const MOCAP_CHILD = { Spine: "Spine1", Spine1: "Spine2", Spine2: "Neck", Neck: "Head", Head: "HeadTop_End" };
for (const side of ["Left", "Right"]) {
  Object.assign(OUR_CHILD, { [side + "Shoulder"]: side + "Arm", [side + "Arm"]: side + "ForeArm", [side + "ForeArm"]: side + "Hand", [side + "Hand"]: [side + "ForeArm", side + "Hand"], [side + "UpLeg"]: side + "Leg", [side + "Leg"]: side + "Foot", [side + "Foot"]: side + "ToeBase", [side + "ToeBase"]: [side + "Foot", side + "ToeBase"] });
  Object.assign(MOCAP_CHILD, { [side + "Shoulder"]: side + "Arm", [side + "Arm"]: side + "ForeArm", [side + "ForeArm"]: side + "Hand", [side + "Hand"]: side + "HandMiddle1", [side + "UpLeg"]: side + "Leg", [side + "Leg"]: side + "Foot", [side + "Foot"]: side + "ToeBase", [side + "ToeBase"]: side + "Toe_End" });
}
const ourRest = Object.fromEntries(skeleton.map((j) => [j.name, restOf(j)]));
const ourDir = (name) => {
  const c = OUR_CHILD[name];
  if (!c) return null;
  const [a, b] = Array.isArray(c) ? c : [name, c];
  return ourRest[b].clone().sub(ourRest[a]).normalize();
};
const W = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
const SCALE = 1.015 / 104.3;

function load(file) {
  const buf = readFileSync(file);
  const obj = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "");
  obj.updateMatrixWorld(true);
  const bone = (n) => obj.getObjectByName(`mixamorig${n}`);
  const restQ = {}, restP = {};
  obj.traverse((o) => { if (o.isBone) { restQ[o.name] = o.getWorldQuaternion(new THREE.Quaternion()); restP[o.name] = o.getWorldPosition(new THREE.Vector3()); } });
  return { obj, bone, restQ, restP, clip: obj.animations[0] };
}

function convert(file, from, to, fps, marks) {
  const { obj, bone, restQ, restP, clip } = load(file);
  // The A-to-T correction per joint.
  const fix = {};
  for (const ours of OURS) {
    const m = MAP[ours];
    const mc = MOCAP_CHILD[m];
    const od = ourDir(ours);
    if (!od || !mc || !restP["mixamorig" + mc]) { fix[ours] = new THREE.Quaternion(); continue; }
    const md = restP["mixamorig" + mc].clone().sub(restP["mixamorig" + m]).normalize();
    fix[ours] = new THREE.Quaternion().setFromUnitVectors(od, md);
  }
  // Each joint's bone direction in the mocap's T-pose, for the rig's A-to-T correction (null: none).
  const restDirs = OURS.map((ours) => {
    const m = MAP[ours];
    const mc = MOCAP_CHILD[m];
    if (!ourDir(ours) || !mc || !restP["mixamorig" + mc]) return null;
    return restP["mixamorig" + mc].clone().sub(restP["mixamorig" + m]).normalize().toArray().map((v) => Math.round(v * 10000) / 10000);
  });
  const mixer = new THREE.AnimationMixer(obj);
  mixer.clipAction(clip).play();
  const frames = [];
  const hips = [];
  const handsL = [];
  const handsR = [];
  let origin = null;
  for (let t = from; t <= to + 1e-6; t += 1 / fps) {
    mixer.setTime(t);
    obj.updateMatrixWorld(true);
    const row = [];
    for (const ours of OURS) {
      const m = "mixamorig" + MAP[ours];
      const q = bone(MAP[ours]).getWorldQuaternion(new THREE.Quaternion());
      // The change from the T-pose (turned to face our way); the rig applies its own A-to-T correction.
      const out = W.clone().multiply(q).multiply(restQ[m].clone().invert());
      row.push(...[out.x, out.y, out.z, out.w].map((v) => Math.round(v * 1000) / 1000));
    }
    frames.push(row);
    const p = bone("Hips").getWorldPosition(new THREE.Vector3()).applyQuaternion(W);
    origin ??= p.clone();
    hips.push([(p.x - origin.x) * SCALE, p.y * SCALE, (p.z - origin.z) * SCALE].map((v) => Math.round(v * 1000) / 1000));
    // Where the hands are from the top of the spine, for reaching our (broader) golfer's hands to the same place.
    const chest = bone("Spine2").getWorldPosition(new THREE.Vector3()).applyQuaternion(W);
    for (const [side, list] of [["LeftHand", handsL], ["RightHand", handsR]]) {
      const h = bone(side).getWorldPosition(new THREE.Vector3()).applyQuaternion(W).sub(chest).multiplyScalar(SCALE);
      list.push(h.toArray().map((v) => Math.round(v * 1000) / 1000));
    }
  }
  const at = (t) => Math.round(((t - from) * fps) * 100) / 100;
  return { fps, restDirs, frames, hips, handsL, handsR, marks: Object.fromEntries(Object.entries(marks).map(([k, v]) => [k, at(v)])) };
}

const A = process.env.ANIMS ?? "./anims/";
const clips = {
  drive: convert(A + "3cb0f4af-Golf_Drive.fbx", 0.0, 1.6, 30, { address: 0.0, top: 0.88, impact: 1.15, finish: 1.55 }),
  chip: convert(A + "43d5b4b4-Golf_Chip_1.fbx", 0.4, 2.0, 30, { address: 0.4, top: 1.12, impact: 1.4, finish: 1.95 }),
  putt: convert(A + "6582e0dd-Golf_Putt.fbx", 0.4, 1.9, 30, { address: 0.4, top: 0.97, impact: 1.3, finish: 1.85 }),
};
writeFileSync(process.argv[2], JSON.stringify({ joints: OURS, clips }));
for (const [k, c] of Object.entries(clips)) console.log(k, c.frames.length, "frames", JSON.stringify(c.marks), "hips0", c.hips[0]);
