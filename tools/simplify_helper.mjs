// Edge-collapse simplification for tools/simplify_model.py, using meshoptimizer.
// Usage: node simplify_helper.mjs <dir> <target triangles>
// Reads <dir>/pos.f32, uv.f32, idx.u32; writes <dir>/out_pos.f32, out_uv.f32, out_idx.u32.
import { readFileSync, writeFileSync } from "node:fs";
import { MeshoptSimplifier } from "meshoptimizer";

const dir = process.argv[2];
let target = Number(process.argv[3]);
const load = (name, Type) => {
  const bytes = readFileSync(`${dir}/${name}`);
  return new Type(bytes.buffer, bytes.byteOffset, bytes.byteLength / Type.BYTES_PER_ELEMENT);
};
const pos = load("pos.f32", Float32Array);
const uv = load("uv.f32", Float32Array);
let idx = load("idx.u32", Uint32Array);
await MeshoptSimplifier.ready;
// A model already lighter than the target is passed through as it is.
target = Math.min(target, idx.length / 3);
// Permissive lets edges collapse across texture seams (these models are almost all seam);
// Prune drops specks too small to see. The texture coordinates are weighted so the picture stays put.
for (const flags of [["Permissive", "Prune"], ["Permissive", "Prune", "Sparse"]]) {
  const [next, error] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, uv, 2, [0.6, 0.6], null, target * 3, 1, flags);
  console.log(`  ${flags.join("+")}: ${idx.length / 3} -> ${next.length / 3} triangles, error ${error.toFixed(4)}`);
  idx = next;
  if (idx.length <= target * 3 * 1.15) break;
}
if (idx.length > target * 3 * 1.15) {
  // Foliage made of thousands of separate scraps cannot be collapsed edge by edge; merge by position for the rest.
  const [next] = MeshoptSimplifier.simplifySloppy(idx, pos, 3, null, target * 3, 1);
  console.log(`  sloppy: ${idx.length / 3} -> ${next.length / 3} triangles`);
  idx = next;
}
const [remap, count] = MeshoptSimplifier.compactMesh(idx);
const outPos = new Float32Array(count * 3);
const outUv = new Float32Array(count * 2);
for (let i = 0; i < remap.length; i++) {
  const to = remap[i];
  if (to === 0xffffffff) continue;
  outPos.set(pos.subarray(i * 3, i * 3 + 3), to * 3);
  outUv.set(uv.subarray(i * 2, i * 2 + 2), to * 2);
}
writeFileSync(`${dir}/out_pos.f32`, Buffer.from(outPos.buffer));
writeFileSync(`${dir}/out_uv.f32`, Buffer.from(outUv.buffer));
writeFileSync(`${dir}/out_idx.u32`, Buffer.from(idx.buffer, idx.byteOffset, idx.byteLength));
