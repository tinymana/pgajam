import { Rng } from "@pgajam/engine";
import { color, float, mix, normalWorld, positionWorld, smoothstep, vec3 } from "three/tsl";
import * as THREE from "three/webgpu";

export type SpikeStatus =
  | { state: "starting" }
  | { state: "running"; backend: "webgpu" | "webgl2"; frameMs: number }
  | { state: "error"; message: string };

/**
 * Renderer spike (decision D-11).
 *
 * Proves that one code path — Three's WebGPURenderer with a TSL node material —
 * draws a stylised heightfield on both the WebGPU backend and the WebGL 2
 * fallback. This is throwaway presentation code; the terrain here is noise,
 * not course data.
 */
export function startRendererSpike(
  canvas: HTMLCanvasElement,
  options: { forceWebGL: boolean },
  report: (status: SpikeStatus) => void,
): () => void {
  let disposed = false;
  let renderer: THREE.WebGPURenderer | undefined;

  const run = async (): Promise<void> => {
    renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL: options.forceWebGL });
    await renderer.init();
    if (disposed) return;

    const backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? "webgpu" : "webgl2";

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x6ec6ff);
    scene.fog = new THREE.Fog(0x6ec6ff, 250, 700);

    const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 1500);

    const sun = new THREE.DirectionalLight(0xfff2d6, 2.6);
    sun.position.set(-120, 180, 80);
    scene.add(sun, new THREE.HemisphereLight(0xbfe3ff, 0x3a5f2a, 0.9));

    const terrain = new THREE.Mesh(buildTerrainGeometry(), buildTerrainMaterial());
    scene.add(terrain);

    const resize = (): void => {
      const width = canvas.clientWidth || 1;
      const height = canvas.clientHeight || 1;
      renderer?.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer?.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener("resize", resize);
    cleanupResize = () => window.removeEventListener("resize", resize);

    let last = performance.now();
    let smoothed = 16;
    let frames = 0;
    await renderer.setAnimationLoop((now: number) => {
      const dt = now - last;
      last = now;
      smoothed += (dt - smoothed) * 0.05;
      const t = now * 0.00008;
      camera.position.set(Math.sin(t) * 320, 95, Math.cos(t) * 320);
      camera.lookAt(0, 10, 0);
      renderer?.render(scene, camera);
      if (frames++ % 30 === 0) report({ state: "running", backend, frameMs: smoothed });
    });
  };

  let cleanupResize: (() => void) | undefined;

  run().catch((error: unknown) => {
    report({ state: "error", message: error instanceof Error ? error.message : String(error) });
  });

  return () => {
    disposed = true;
    cleanupResize?.();
    void renderer?.setAnimationLoop(null);
    renderer?.dispose();
  };
}

const SIZE = 600; // metres
const SEGMENTS = 200;

/** Smooth value noise on a lattice, seeded from the engine RNG. */
function makeNoise(seed: string, cells: number): (u: number, v: number) => number {
  const rng = Rng.fromString(seed);
  const lattice = new Float32Array((cells + 1) * (cells + 1));
  for (let i = 0; i < lattice.length; i++) lattice[i] = rng.next();
  const at = (x: number, y: number): number => lattice[y * (cells + 1) + x] ?? 0;
  return (u, v) => {
    const fx = Math.min(u * cells, cells - 1e-6);
    const fy = Math.min(v * cells, cells - 1e-6);
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
    const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
    return top + (bottom - top) * sy;
  };
}

function buildTerrainGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(SIZE, SIZE, SEGMENTS, SEGMENTS);
  geometry.rotateX(-Math.PI / 2);
  const broad = makeNoise("spike-broad", 5);
  const mid = makeNoise("spike-mid", 14);
  const fine = makeNoise("spike-fine", 40);
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i) / SIZE + 0.5;
    const v = position.getZ(i) / SIZE + 0.5;
    const height = broad(u, v) * 34 + mid(u, v) * 9 + fine(u, v) * 1.6 - 14;
    position.setY(i, height);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Stylised, saturated colour bands driven by height and slope — the kind of
 * custom material the real course renderer will need, written once in TSL.
 */
function buildTerrainMaterial(): THREE.MeshStandardNodeMaterial {
  const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0 });

  const height = positionWorld.y;
  const steepness = float(1).sub(normalWorld.y);

  const water = color(0x1f7fd1);
  const sand = color(0xf2dc9b);
  const fairway = color(0x4fd24a);
  const rough = color(0x2f8f3a);
  const rock = color(0x8d8474);

  let band = mix(water, sand, smoothstep(-3.2, -2.6, height));
  band = mix(band, fairway, smoothstep(-0.6, 0.2, height));
  band = mix(band, rough, smoothstep(9, 11, height));
  band = mix(band, rock, smoothstep(0.1, 0.16, steepness));

  // Mowing stripes on the fairway band, to check that procedural detail works on both backends.
  const stripe = positionWorld.x.mul(0.12).fract().step(0.5).mul(0.07).add(0.965);
  const onFairway = smoothstep(-0.6, 0.2, height).mul(float(1).sub(smoothstep(9, 11, height)));
  material.colorNode = band.mul(mix(vec3(1), vec3(stripe), onFairway));

  return material;
}
