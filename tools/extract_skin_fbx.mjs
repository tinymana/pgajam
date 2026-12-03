// Usage, from tools/: node extract_skin_fbx.mjs in.fbx texture.png out-base
// The FBX twin of extract_skin.mjs (Meshy exports its rigged golfers as FBX): writes out-base.bin,
// out-base.json and out-base.png in the same formats, so build_body.py and bake_body_regions.py
// take it from there. Joints are put in the order of the studio's 24-joint skeleton (the FBX may
// list them differently), the mesh is welded back into shared vertices (FBXLoader unrolls it), and
// everything is in metres in the mesh's bind space.
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { FBXLoader } from "../apps/web/node_modules/three/examples/jsm/loaders/FBXLoader.js";
import { mergeVertices } from "../apps/web/node_modules/three/examples/jsm/utils/BufferGeometryUtils.js";

const [, , input, texture, base] = process.argv;
// The studio's skeleton, in order. Meshy's FBX uses these names; a Mixamo-renamed one uses the second set.
const ORDER = ["Hips", "Spine02", "Spine01", "Spine", "neck", "Head", "head_end", "headfront",
  "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand", "RightShoulder", "RightArm", "RightForeArm", "RightHand",
  "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase", "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase"];
const MIXAMO = { Spine02: "Spine", Spine01: "Spine1", Spine: "Spine2", neck: "Neck", head_end: "HeadTop_End" };
const strip = (n) => n.replace(/^mixamorig:?/, "");

globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, setAttribute() {}, style: {} }) };
const buf = readFileSync(input);
const obj = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "");
obj.updateMatrixWorld(true);
let mesh = null;
obj.traverse((o) => { if (o.isSkinnedMesh && (!mesh || o.geometry.attributes.position.count > mesh.geometry.attributes.position.count)) mesh = o; });
if (!mesh) throw new Error("no skinned mesh");
const bones = mesh.skeleton.bones;
const allBones = [];
obj.traverse((o) => { if (o.isBone) allBones.push(o); });
const mixamo = bones.some((b) => b.name.startsWith("mixamorig"));
const ourName = (n) => (mixamo ? Object.keys(MIXAMO).find((k) => MIXAMO[k] === strip(n)) ?? strip(n) : n);
const nameIn = (name) => (mixamo ? MIXAMO[name] ?? name : name);
const boneOf = (name) => allBones.find((b) => strip(b.name) === nameIn(name));
if (ORDER.some((name) => !boneOf(name))) throw new Error(`missing joints: ${ORDER.filter((name) => !boneOf(name)).join(", ")}`);
// Joints with no skin (the head's end) aren't in the skin's list; they're placed off their parent below.
const at = ORDER.map((name) => bones.indexOf(boneOf(name)));
const remap = new Map(at.map((old, i) => [old, i]).filter(([old]) => old >= 0));

// Rest joints in bind space: the inverse of each bone's inverse bind matrix.
const worlds = [];
ORDER.forEach((name, i) => {
  if (at[i] >= 0) worlds[i] = mesh.skeleton.boneInverses[at[i]].clone().invert();
  else {
    const parent = ORDER.indexOf(ourName(boneOf(name).parent.name));
    worlds[i] = worlds[parent].clone().multiply(boneOf(name).matrix);
  }
});
// Positions are in the mesh's own space; the bind matrix takes them to bind space.
let geometry = mesh.geometry.clone();
geometry.applyMatrix4(mesh.bindMatrix);
for (const name of Object.keys(geometry.attributes)) if (!["position", "uv", "skinIndex", "skinWeight"].includes(name)) geometry.deleteAttribute(name);
geometry = mergeVertices(geometry, 1e-5);
const pos = geometry.attributes.position;
let minY = Infinity, maxY = -Infinity;
for (let i = 0; i < pos.count; i++) { minY = Math.min(minY, pos.getY(i)); maxY = Math.max(maxY, pos.getY(i)); }
// Meshy's FBX is in centimetres; anything over 10 units tall is taken to be.
const unit = maxY - minY > 10 ? 0.01 : 1;
console.log(`height ${(maxY - minY).toFixed(3)} units → ${((maxY - minY) * unit).toFixed(3)} m, ${pos.count} vertices`);

const parentOf = (i) => {
  let p = boneOf(ORDER[i]).parent;
  while (p && p.isBone) {
    const k = ORDER.indexOf(ourName(p.name));
    if (k >= 0) return k;
    p = p.parent;
  }
  return -1;
};
const joints = ORDER.map((name, i) => {
  const m = worlds[i].elements.slice();
  m[12] *= unit; m[13] *= unit; m[14] *= unit;
  return { name, parent: parentOf(i), world: m.map((v) => +v.toFixed(6)) };
});

const n = pos.count;
const idx = geometry.index.array;
if (n > 65535) throw new Error("too many vertices for 16-bit indices");
const uv = geometry.attributes.uv, si = geometry.attributes.skinIndex, sw = geometry.attributes.skinWeight;
const out = Buffer.alloc(8 + n * 6 + n * 4 + n * 4 + n * 4 + idx.length * 2);
out.writeUInt32LE(n, 0); out.writeUInt32LE(idx.length, 4);
let o = 8;
for (let i = 0; i < n; i++) for (const v of [pos.getX(i), pos.getY(i), pos.getZ(i)]) { out.writeInt16LE(Math.round(v * unit * 10000), o); o += 2; }
// UVs as glTF has them (v down from the top), which is how extract_skin.mjs writes them.
for (let i = 0; i < n; i++) { out.writeUInt16LE(Math.round(Math.min(1, Math.max(0, uv.getX(i))) * 65535), o); o += 2; out.writeUInt16LE(Math.round(Math.min(1, Math.max(0, 1 - uv.getY(i))) * 65535), o); o += 2; }
for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); out.writeUInt8(w > 0 ? remap.get(si.getComponent(i, k)) ?? 0 : 0, o); o += 1; }
for (let i = 0; i < n; i++) {
  const w = [0, 1, 2, 3].map((k) => sw.getComponent(i, k));
  const total = w.reduce((a, b) => a + b, 0) || 1;
  const bytes = w.map((v) => Math.round((v / total) * 255));
  bytes[bytes.indexOf(Math.max(...bytes))] += 255 - bytes.reduce((a, b) => a + b, 0);
  for (const b of bytes) { out.writeUInt8(b, o); o += 1; }
}
for (let i = 0; i < idx.length; i++) { out.writeUInt16LE(idx[i], o); o += 2; }
writeFileSync(`${base}.bin`, out);
writeFileSync(`${base}.json`, JSON.stringify({ joints }));
copyFileSync(texture, `${base}.png`);
console.log(`${idx.length / 3} triangles; joints ${joints.map((j) => `${j.name}<${j.parent}`).join(" ")}`);
