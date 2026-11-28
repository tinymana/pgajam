// Usage: node extract_skin.mjs in.glb out-base
// Writes out-base.bin (uint32 vertexCount, uint32 indexCount, int16 positions in 1/10000 m, uint16 uvs,
// uint8 x4 joint indices, uint8 x4 weights, uint16 indices), out-base.json (joints: name, parent, rest world
// matrix in the mesh's bind space) and out-base.png (base colour texture).
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import fs from "node:fs";
const [, , input, base] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
const root = doc.getRoot();
const skin = root.listSkins()[0];
const joints = skin.listJoints();
const ibm = skin.getInverseBindMatrices().getArray();
const inv = (m) => { // 4x4 inverse, column-major
  const a = m, o = new Array(16);
  const b00 = a[0]*a[5]-a[1]*a[4], b01 = a[0]*a[6]-a[2]*a[4], b02 = a[0]*a[7]-a[3]*a[4], b03 = a[1]*a[6]-a[2]*a[5], b04 = a[1]*a[7]-a[3]*a[5], b05 = a[2]*a[7]-a[3]*a[6];
  const b06 = a[8]*a[13]-a[9]*a[12], b07 = a[8]*a[14]-a[10]*a[12], b08 = a[8]*a[15]-a[11]*a[12], b09 = a[9]*a[14]-a[10]*a[13], b10 = a[9]*a[15]-a[11]*a[13], b11 = a[10]*a[15]-a[11]*a[14];
  const det = 1 / (b00*b11-b01*b10+b02*b09+b03*b08-b04*b07+b05*b06);
  o[0]=(a[5]*b11-a[6]*b10+a[7]*b09)*det; o[1]=(a[2]*b10-a[1]*b11-a[3]*b09)*det; o[2]=(a[13]*b05-a[14]*b04+a[15]*b03)*det; o[3]=(a[10]*b04-a[9]*b05-a[11]*b03)*det;
  o[4]=(a[6]*b08-a[4]*b11-a[7]*b07)*det; o[5]=(a[0]*b11-a[2]*b08+a[3]*b07)*det; o[6]=(a[14]*b02-a[12]*b05-a[15]*b01)*det; o[7]=(a[8]*b05-a[10]*b02+a[11]*b01)*det;
  o[8]=(a[4]*b10-a[5]*b08+a[7]*b06)*det; o[9]=(a[1]*b08-a[0]*b10-a[3]*b06)*det; o[10]=(a[12]*b04-a[13]*b02+a[15]*b00)*det; o[11]=(a[9]*b02-a[8]*b04-a[11]*b00)*det;
  o[12]=(a[5]*b07-a[4]*b09-a[6]*b06)*det; o[13]=(a[0]*b09-a[1]*b07+a[2]*b06)*det; o[14]=(a[13]*b01-a[12]*b03-a[14]*b00)*det; o[15]=(a[8]*b03-a[9]*b01+a[10]*b00)*det;
  return o;
};
const out = joints.map((j, i) => ({
  name: j.getName(),
  parent: joints.indexOf(j.getParentNode()),
  world: inv(Array.from(ibm.slice(i * 16, i * 16 + 16))).map((v) => +v.toFixed(6)),
}));
const prim = root.listMeshes()[0].listPrimitives()[0];
const pos = prim.getAttribute("POSITION").getArray(), uv = prim.getAttribute("TEXCOORD_0").getArray();
const jn = prim.getAttribute("JOINTS_0").getArray(), wt = prim.getAttribute("WEIGHTS_0").getArray(), idx = prim.getIndices().getArray();
const n = pos.length / 3;
const buf = Buffer.alloc(8 + n * 6 + n * 4 + n * 8 + idx.length * 2);
buf.writeUInt32LE(n, 0); buf.writeUInt32LE(idx.length, 4);
let o = 8;
for (let i = 0; i < n * 3; i++) { buf.writeInt16LE(Math.round(pos[i] * 10000), o); o += 2; }
for (let i = 0; i < n * 2; i++) { buf.writeUInt16LE(Math.round(Math.min(1, Math.max(0, uv[i])) * 65535), o); o += 2; }
for (let i = 0; i < n * 4; i++) { buf.writeUInt8(jn[i], o); o += 1; }
for (let i = 0; i < n; i++) {
  let w = [0, 1, 2, 3].map((k) => wt[i * 4 + k]); const s = w.reduce((a, b) => a + b, 0) || 1;
  w = w.map((v) => Math.round((v / s) * 255)); w[0] += 255 - w.reduce((a, b) => a + b, 0);
  for (const v of w) { buf.writeUInt8(Math.max(0, Math.min(255, v)), o); o += 1; }
}
for (let i = 0; i < idx.length; i++) { buf.writeUInt16LE(idx[i], o); o += 2; }
fs.writeFileSync(base + ".bin", buf);
fs.writeFileSync(base + ".json", JSON.stringify({ joints: out }));
fs.writeFileSync(base + ".png", prim.getMaterial().getBaseColorTexture().getImage());
console.log("verts", n, "tris", idx.length / 3, "joints", joints.length, "weights type", wt.constructor.name);
