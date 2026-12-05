// Usage, from tools/: node fbxdump.mjs in.fbx out.json
// Dumps every mesh of a (static) FBX, in world space, as positions, texture coordinates and indices (for convert_plants.py).
import { readFileSync, writeFileSync } from "node:fs";
import { FBXLoader } from "../apps/web/node_modules/three/examples/jsm/loaders/FBXLoader.js";
globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, setAttribute() {}, style: {} }) };
const [, , input, out] = process.argv;
const buf = readFileSync(input);
const obj = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "");
obj.updateMatrixWorld(true);
const parts = [];
obj.traverse((o) => {
  if (!o.isMesh) return;
  const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
  const p = g.attributes.position, t = g.attributes.uv;
  const n = p.count;
  const pos = [], uv = [];
  for (let i = 0; i < n; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); uv.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0); }
  const idx = g.index ? Array.from(g.index.array) : [...Array(n).keys()];
  parts.push({ name: o.name, pos, uv, idx, material: [].concat(o.material).map((m) => m.name) });
});
writeFileSync(out, JSON.stringify(parts));
console.log(input.split("/").pop(), parts.map((p) => `${p.name}:${p.idx.length / 3}`).join(" "));
