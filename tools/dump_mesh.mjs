// Usage, from the repo root: node tools/dump_mesh.mjs model.fbx out.json
// Writes every mesh's positions and UVs, in world space and unrolled into triangles, as JSON:
// { pos: [x, y, z, …], uv: [u, v, …] }. For tools that take a model apart (convert_clubs.py).
import { readFileSync, writeFileSync } from "node:fs";
import { FBXLoader } from "../apps/web/node_modules/three/examples/jsm/loaders/FBXLoader.js";
globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, setAttribute() {}, style: {} }) };
const [, , input, output] = process.argv;
const b = readFileSync(input);
const obj = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), "");
obj.updateMatrixWorld(true);
const pos = [], uv = [];
obj.traverse((o) => {
  if (!o.isMesh) return;
  const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
  const p = g.attributes.position, u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); }
});
writeFileSync(output, JSON.stringify({ pos, uv }));
console.log(`${pos.length / 9} triangles`);
