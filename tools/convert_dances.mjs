// Turns Mixamo dances (FBX, "without skin") into joint rotations for Tee Jam's golfer rig: the
// celebrations. The same retargeting as convert_mixamo.mjs (the rig adds each body's A-to-T correction).
// Retargeting: each joint's world rotation is the mocap's change from its T-pose (premultiplied by a
// quarter turn, since the mocap golfer faces −x with the target at +z, and ours faces +z with the
// target at +x), times a fixed correction taking our A-pose bone direction to the mocap T-pose one
// (worked out by the rig for each body, from the `restDirs` written here). See DECISIONS D-54.
// Usage, from tools/: ANIMS=/path/to/fbx/folder/ node convert_mixamo.mjs
// The FBX files themselves are not kept in the repo; only the converted clips.json is.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import * as THREE from "../apps/web/node_modules/three/build/three.module.js";
import { FBXLoader } from "../apps/web/node_modules/three/examples/jsm/loaders/FBXLoader.js";

const skeleton = JSON.parse(readFileSync("../apps/web/src/assets/golfer/fit_skeleton.json", "utf8")).joints;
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
const SCALE = 1.015 / 104.3;


// Dances face the camera (+z), as Mixamo characters stand: no quarter turn, unlike the golf swings.
globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, setAttribute() {}, style: {} }) };
function dance(file, length, fps, from = 0) {
  const buf = readFileSync(file);
  const obj = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "");
  obj.updateMatrixWorld(true);
  const bone = (n) => obj.getObjectByName(`mixamorig${n}`);
  const restQ = {}, restP = {};
  obj.traverse((o) => { if (o.isBone) { restQ[o.name] = o.getWorldQuaternion(new THREE.Quaternion()); restP[o.name] = o.getWorldPosition(new THREE.Vector3()); } });
  const clip = obj.animations[0];
  const restDirs = OURS.map((ours) => {
    const m = MAP[ours];
    const mc = MOCAP_CHILD[m];
    if (!ourDir(ours) || !mc || !restP["mixamorig" + mc]) return null;
    return restP["mixamorig" + mc].clone().sub(restP["mixamorig" + m]).normalize().toArray().map((v) => Math.round(v * 10000) / 10000);
  });
  const mixer = new THREE.AnimationMixer(obj);
  mixer.clipAction(clip).play();
  const frames = [], hips = [];
  let origin = null;
  const end = Math.min(from + length, clip.duration);
  for (let t = from; t <= end + 1e-6; t += 1 / fps) {
    mixer.setTime(t);
    obj.updateMatrixWorld(true);
    const row = [];
    for (const ours of OURS) {
      const q = bone(MAP[ours]).getWorldQuaternion(new THREE.Quaternion());
      const out = q.multiply(restQ["mixamorig" + MAP[ours]].clone().invert());
      row.push(...[out.x, out.y, out.z, out.w].map((v) => Math.round(v * 1000) / 1000));
    }
    frames.push(row);
    const p = bone("Hips").getWorldPosition(new THREE.Vector3());
    origin ??= p.clone();
    hips.push([(p.x - origin.x) * SCALE, p.y * SCALE, (p.z - origin.z) * SCALE].map((v) => Math.round(v * 1000) / 1000));
  }
  return { fps, restDirs, frames, hips, loops: from === 0 && clip.duration < length };
}

// Usage, from tools/: DANCES=/path/to/fbx/folder/ node convert_dances.mjs ../apps/web/src/assets/golfer/dances.json
const D = process.env.DANCES ?? "./dances/";
const LIST = { uprock: "Brooklyn_Uprock", silly: "Silly_Dancing", silly2: "Silly_Dancing_1", freeze: "Breakdance_Freeze_Var_2", freeze3: "Breakdance_Freeze_Var_3",
  hiphop: "Hip_Hop_Dancing", hiphop1: "Hip_Hop_Dancing_1", hiphop2: "Hip_Hop_Dancing_2", hiphop3: "Hip_Hop_Dancing_3", salsa: "Salsa_Dancing", house: "House_Dancing",
  samba: "Samba_Dancing", macarena: "Macarena_Dance", runningman: "Dancing_Running_Man", twerk: "Dancing_Twerk",
  // Not a dance: the putt-victory reaction, from its crouch over the hole to the arms going up.
  victory: ["Golf_Putt_Victory", 2.2, 3.8] };
const files = readdirSync(D);
const dances = {};
for (const [key, entry] of Object.entries(LIST)) {
  const [name, from, length] = Array.isArray(entry) ? entry : [entry, 0, 3.6];
  const file = files.find((f) => f.endsWith(`-${name}.fbx`) || f === `${name}.fbx`);
  if (!file) { console.log("missing", name); continue; }
  dances[key] = dance(D + file, length, 15, from);
  console.log(key, dances[key].frames.length, "frames", dances[key].loops ? "(loops)" : "");
}
writeFileSync(process.argv[2], JSON.stringify({ joints: OURS, dances }));
