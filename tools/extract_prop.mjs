// Usage: node extract.mjs in.glb out-base
// Writes out-base.bin (uint32 vertexCount, uint32 indexCount, int16 positions in 1/10000 of the model's height,
// uint16 uvs, uint16 indices) and out-base.png (base colour texture). The model is one unit tall, base at y = 0.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import fs from "node:fs";
const [, , input, base] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
const prim = prims[0];
const pos = prim.getAttribute("POSITION").getArray();
const uv = prim.getAttribute("TEXCOORD_0").getArray();
const idx = prim.getIndices().getArray();
let min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], pos[i + k]); max[k] = Math.max(max[k], pos[i + k]); }
const h = max[1] - min[1], cx = (min[0] + max[0]) / 2, cz = (min[2] + max[2]) / 2;
const n = pos.length / 3;
if (n > 65535) throw new Error("too many vertices: " + n);
const buf = Buffer.alloc(8 + n * 6 + n * 4 + idx.length * 2);
buf.writeUInt32LE(n, 0); buf.writeUInt32LE(idx.length, 4);
let o = 8;
for (let i = 0; i < n; i++) {
  buf.writeInt16LE(Math.round(((pos[i * 3] - cx) / h) * 10000), o); o += 2;
  buf.writeInt16LE(Math.round(((pos[i * 3 + 1] - min[1]) / h) * 10000), o); o += 2;
  buf.writeInt16LE(Math.round(((pos[i * 3 + 2] - cz) / h) * 10000), o); o += 2;
}
for (let i = 0; i < n * 2; i++) { buf.writeUInt16LE(Math.round(Math.min(1, Math.max(0, uv[i])) * 65535), o); o += 2; }
for (let i = 0; i < idx.length; i++) { buf.writeUInt16LE(idx[i], o); o += 2; }
fs.writeFileSync(base + ".bin", buf);
const tex = prim.getMaterial().getBaseColorTexture();
fs.writeFileSync(base + ".png", tex.getImage());
console.log(base, "verts", n, "tris", idx.length / 3, "prims", prims.length, "size", max.map((v, k) => +((v - min[k]) / h).toFixed(3)));
