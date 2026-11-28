/**
 * Converts the studio's high-resolution golfer pose models (FBX, roughly a
 * million triangles and a 4K+ texture each) into small game-ready meshes.
 *
 * Usage (from the repo root):
 *   node --max-old-space-size=8192 tools/convert_golfer.mjs <pose-name> <model.fbx> <out-dir> [triangles]
 *
 * For each pose it: reads the FBX, welds duplicate vertices, simplifies to the
 * target triangle count, stands the figure upright on the origin at a known
 * height, and writes <pose>.bin — a compact binary the game loads directly:
 *
 *   uint32 vertexCount, uint32 indexCount,
 *   float32 positions[vertexCount * 3], float32 uvs[vertexCount * 2],
 *   uint16|uint32 indices[indexCount]   (uint16 when vertexCount <= 65535)
 *
 * The source FBX files are far too large for the repository and are not stored in it.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(pathToFileURL(`${process.cwd()}/apps/web/package.json`));
const root = pathToFileURL(require.resolve("three")).href.replace(/build\/[^/]+$/, "");
const three = `${root}build/three.module.js`;
const addons = `${root}examples/jsm/`;
const THREE = await import(three);
const { FBXLoader } = await import(`${addons}loaders/FBXLoader.js`);
const { mergeVertices } = await import(`${addons}utils/BufferGeometryUtils.js`);
const { MeshoptSimplifier } = await import("meshoptimizer");

const [pose, file, outDir, target = "14000"] = process.argv.slice(2);

// The loader tries to create <img> elements for textures. We only want geometry, so give it inert stand-ins.
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(_) {} }) };
globalThis.self = globalThis;

const buffer = readFileSync(file);
const scene = new FBXLoader().parse(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength), "");
scene.updateMatrixWorld(true);

const meshes = [];
scene.traverse((node) => node.isMesh && meshes.push(node));
console.log(`${pose}: ${meshes.length} mesh(es)`);

// Bake world transforms and gather one triangle soup of position + uv.
const positions = [];
const uvs = [];
for (const mesh of meshes) {
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const p = g.getAttribute("position");
  const t = g.getAttribute("uv");
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
    positions.push(v.x, v.y, v.z);
    uvs.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0);
  }
}
console.log(`  source triangles: ${positions.length / 9}`);

let geometry = new THREE.BufferGeometry();
geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
geometry = mergeVertices(geometry, 1e-5);
console.log(`  welded vertices: ${geometry.getAttribute("position").count}`);

await MeshoptSimplifier.ready;
const sourceIndex = new Uint32Array(geometry.index.array);
const sourcePos = new Float32Array(geometry.getAttribute("position").array);
const [simplified, error] = MeshoptSimplifier.simplify(sourceIndex, sourcePos, 3, Number(target) * 3, 0.02);
console.log(`  simplified triangles: ${simplified.length / 3} (error ${error.toFixed(5)})`);

// Keep only the vertices still in use.
const remap = new Map();
const outPos = [];
const outUv = [];
const outIndex = [];
const srcUv = geometry.getAttribute("uv").array;
for (const i of simplified) {
  let n = remap.get(i);
  if (n === undefined) {
    n = remap.size;
    remap.set(i, n);
    outPos.push(sourcePos[i * 3], sourcePos[i * 3 + 1], sourcePos[i * 3 + 2]);
    outUv.push(srcUv[i * 2], srcUv[i * 2 + 1]);
  }
  outIndex.push(n);
}

// Report the raw bounds so orientation can be checked, then write the mesh as-is (the game-side
// normalisation is applied by tools/normalise_golfer.py once all poses can be compared).
const min = [Infinity, Infinity, Infinity];
const max = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < outPos.length; i += 3) for (let k = 0; k < 3; k++) {
  min[k] = Math.min(min[k], outPos[i + k]);
  max[k] = Math.max(max[k], outPos[i + k]);
}
console.log(`  bounds x ${min[0].toFixed(3)}..${max[0].toFixed(3)}  y ${min[1].toFixed(3)}..${max[1].toFixed(3)}  z ${min[2].toFixed(3)}..${max[2].toFixed(3)}`);

const vertexCount = outPos.length / 3;
const wide = vertexCount > 65535;
const header = new Uint32Array([vertexCount, outIndex.length]);
const parts = [Buffer.from(header.buffer), Buffer.from(new Float32Array(outPos).buffer), Buffer.from(new Float32Array(outUv).buffer), Buffer.from((wide ? new Uint32Array(outIndex) : new Uint16Array(outIndex)).buffer)];
writeFileSync(`${outDir}/${pose}.raw.bin`, Buffer.concat(parts));
console.log(`  wrote ${outDir}/${pose}.raw.bin: ${vertexCount} vertices, ${(Buffer.concat(parts).length / 1024).toFixed(0)} KB`);
