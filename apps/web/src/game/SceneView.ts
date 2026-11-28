import { SURFACE, type Terrain } from "@pgajam/engine";
import * as THREE from "three/webgpu";
import backswingMesh from "../assets/golfer3d/backswing.bin?url";
import backswingSkin from "../assets/golfer3d/backswing.jpg";
import celebrationMesh from "../assets/golfer3d/celebration.bin?url";
import celebrationSkin from "../assets/golfer3d/celebration.jpg";
import golferRig from "../assets/golfer3d/golfer3d.json";
import idleMesh from "../assets/golfer3d/idle.bin?url";
import idleSkin from "../assets/golfer3d/idle.jpg";
import impactMesh from "../assets/golfer3d/impact.bin?url";
import impactSkin from "../assets/golfer3d/impact.jpg";
import { drawCrowdStrip, drawHorizonStrip, drawOakSprite, drawPineSprite } from "./pixelArt";

/**
 * Everything drawn in 3D. Presentation only: it reads course data and is told
 * where the ball is; nothing here feeds back into the simulation.
 *
 * Art direction: 90s arcade. The scene is rendered at about 240 lines and
 * scaled up with hard pixels; scenery and spectators are cut-out sprites with
 * black outlines. There is no dithering or scanline effect: the creative
 * director found the stipple read as screen static.
 */
/** The golfer is drawn a little larger than life so he reads at arcade resolution. */
const GOLFER_SCALE = 1.2;
type Pose = "idle" | "backswing" | "impact" | "celebration";
/** The studio's 3D golfer: one model per pose, reduced by tools/convert_golfer.mjs and tools/normalise_golfer.py. */
const POSES: Record<Pose, { mesh: string; skin: string }> = {
  idle: { mesh: idleMesh, skin: idleSkin },
  backswing: { mesh: backswingMesh, skin: backswingSkin },
  impact: { mesh: impactMesh, skin: impactSkin },
  celebration: { mesh: celebrationMesh, skin: celebrationSkin },
};
/** Target number of rendered lines; the canvas is scaled up from this by a whole number. */
const TARGET_LINES = 240;
const SKY = 0xa6e0ff;
const TRAIL_LENGTH = 44;
const AIM_DOTS = 28;

export class SceneView {
  readonly backend: "webgpu" | "webgl2";
  readonly camera = new THREE.PerspectiveCamera(52, 1, 0.3, 2400);

  private readonly scene = new THREE.Scene();
  private readonly ball: THREE.Mesh;
  private readonly ballShadow: THREE.Mesh;
  private readonly trail: THREE.InstancedMesh;
  private readonly trailPoints: THREE.Vector3[] = [];
  private readonly aimDots: THREE.InstancedMesh;
  private readonly landingRing: THREE.Mesh;
  private readonly beacon: THREE.Mesh;
  private readonly golfer = new THREE.Group();
  private readonly poses: Partial<Record<Pose, THREE.Mesh>> = {};
  private pose: Pose = "idle";
  private mood: "celebrate" | "walk" | null = null;
  private readonly splashRing: THREE.Mesh;
  private splashAge = 99;
  private fire = false;
  private crowdTexture: THREE.CanvasTexture | undefined;
  private crowd: THREE.Mesh | undefined;
  private excitement = 0;
  private crowdClock = 0;
  /** When set, a camera move of more than 45 m cuts instead of gliding. */
  cutWhenFar = false;

  private readonly camTarget = new THREE.Vector3(300, 160, 700);
  private readonly lookTarget = new THREE.Vector3(300, 0, 350);
  private readonly look = new THREE.Vector3(300, 0, 350);
  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpColor = new THREE.Color();
  private readonly onResize = (): void => this.resize();

  static async create(canvas: HTMLCanvasElement, terrain: Terrain, forceWebGL: boolean): Promise<SceneView> {
    const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL });
    await renderer.init();
    return new SceneView(renderer, canvas, terrain);
  }

  private constructor(
    private readonly renderer: THREE.WebGPURenderer,
    private readonly canvas: HTMLCanvasElement,
    private readonly terrain: Terrain,
  ) {
    this.backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? "webgpu" : "webgl2";
    const scene = this.scene;
    scene.background = new THREE.Color(SKY);
    scene.fog = new THREE.Fog(SKY, 380, 1500);

    scene.add(this.buildSky());

    const sun = new THREE.DirectionalLight(0xfff4dc, 2.4);
    sun.position.set(-0.5, 1, 0.35);
    scene.add(sun, new THREE.HemisphereLight(0xcfeaff, 0x3f7a35, 1.25));

    scene.add(this.buildHorizon());
    // Land beyond the course, so the edge of the playable terrain is never the edge of the world.
    const beyond = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1e6a34, fog: false }));
    beyond.position.set(300, -9, 350);
    scene.add(beyond);
    scene.add(this.buildTerrain());
    this.buildWater();
    this.buildTrees();
    this.buildCrowd();
    this.buildPins();

    this.ball = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x555555 }));
    this.ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }),
    );
    this.ball.add(new THREE.Mesh(this.ball.geometry, SceneView.INK).translateZ(0));
    this.ball.children[0]?.scale.setScalar(1.28);
    scene.add(this.ball, this.ballShadow);

    this.trail = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }),
      TRAIL_LENGTH,
    );
    this.trail.frustumCulled = false;
    // Create the per-instance colour buffer before the first draw so the renderer builds the material with it.
    this.trail.setColorAt(0, new THREE.Color(1, 1, 1));
    this.trail.count = 0;
    scene.add(this.trail);

    this.aimDots = new THREE.InstancedMesh(
      new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.9, depthWrite: false }),
      AIM_DOTS,
    );
    this.aimDots.frustumCulled = false;
    this.aimDots.count = 0;
    scene.add(this.aimDots);

    this.landingRing = new THREE.Mesh(
      new THREE.RingGeometry(0.72, 1, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.landingRing.visible = false;
    this.beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 28, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.beacon.visible = false;
    scene.add(this.landingRing, this.beacon);

    this.splashRing = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 1, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.splashRing.visible = false;
    scene.add(this.splashRing);

    this.buildGolfer();
    scene.add(this.golfer);

    this.camera.position.copy(this.camTarget);
    window.addEventListener("resize", this.onResize);
    this.resize();
  }

  // --- Course ---------------------------------------------------------------

  /** Gradient sky dome: deep blue overhead, pale at the horizon. */
  private buildSky(): THREE.Mesh {
    const geometry = new THREE.SphereGeometry(2200, 24, 12);
    const position = geometry.getAttribute("position");
    const colors = new Float32Array(position.count * 3);
    const top = new THREE.Color(0x1f6fe0);
    const horizon = new THREE.Color(0xa6e0ff);
    for (let i = 0; i < position.count; i++) {
      const t = Math.min(1, Math.max(0, position.getY(i) / 1500));
      this.tmpColor.copy(horizon).lerp(top, Math.sqrt(t));
      colors[i * 3] = this.tmpColor.r;
      colors[i * 3 + 1] = this.tmpColor.g;
      colors[i * 3 + 2] = this.tmpColor.b;
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const sky = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    sky.position.set(300, -60, 350);
    sky.renderOrder = -1;
    return sky;
  }

  /** A ring of distant ridges and treeline around the course, like a parallax backdrop. */
  private buildHorizon(): THREE.Mesh {
    const texture = pixelTexture(drawHorizonStrip());
    texture.wrapS = THREE.RepeatWrapping;
    texture.repeat.set(10, 1);
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(1500, 1500, 300, 48, 1, true),
      new THREE.MeshBasicMaterial({ map: texture, alphaTest: 0.5, side: THREE.BackSide, fog: false, depthWrite: false }),
    );
    ring.position.set(300, 95, 350);
    ring.renderOrder = -0.5;
    return ring;
  }

  /** Spectators: rows of cut-out fans ringing each green and standing behind each tee. */
  private buildCrowd(): void {
    const terrain = this.terrain;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let u = 0;
    const addPanel = (cx: number, cz: number, tx: number, tz: number, width: number, lift: number): void => {
      const surface = terrain.surface(cx, cz);
      if (surface !== SURFACE.ROUGH) return;
      const height = 2.7;
      const base = positions.length / 3;
      const span = width / 12; // the strip texture shows sixteen fans across twelve metres
      for (const [side, top] of [[-1, 0], [1, 0], [1, 1], [-1, 1]] as const) {
        const x = cx + tx * (width / 2) * side;
        const z = cz + tz * (width / 2) * side;
        positions.push(x, terrain.height(x, z) + lift + top * height - 0.1, z);
        uvs.push(u + (side > 0 ? span : 0), top ? 0 : 0.5);
      }
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      u += span + 0.19;
    };

    for (const hole of terrain.course.holes) {
      const line = hole.centerline;
      const from = line[line.length - 2] ?? hole.tee;
      const c = hole.greenCenter;
      const approach = Math.atan2(c.x - from.x, c.z - from.z);
      // Around the back and sides of the green; the front stays open for the approach.
      for (let row = 0; row < 2; row++) {
        for (let k = -9; k <= 9; k++) {
          const angle = approach + (k / 9) * 2.0;
          const dx = Math.sin(angle);
          const dz = Math.cos(angle);
          let r = 6;
          while (r < 40 && terrain.surface(c.x + dx * r, c.z + dz * r) !== SURFACE.ROUGH) r += 1;
          r += 4.5 + row * 2.4;
          addPanel(c.x + dx * r, c.z + dz * r, dz, -dx, 6.2, row * 0.85);
        }
      }
      // A gallery behind the tee.
      const next = line[1] ?? hole.pin;
      const len = Math.hypot(next.x - hole.tee.x, next.z - hole.tee.z) || 1;
      const fx = (next.x - hole.tee.x) / len;
      const fz = (next.z - hole.tee.z) / len;
      for (let row = 0; row < 2; row++) {
        for (let k = -1; k <= 1; k++) {
          const back = 11 + row * 2.4;
          addPanel(hole.tee.x - fx * back - fz * k * 6.2, hole.tee.z - fz * back + fx * k * 6.2, -fz, fx, 6.2, row * 0.85);
        }
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    const texture = pixelTexture(drawCrowdStrip());
    texture.flipY = false;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    this.crowdTexture = texture;
    this.crowd = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.crowd.frustumCulled = false;
    this.scene.add(this.crowd);
  }

  /** The gallery reacts: 0 = polite, 1+ = losing their minds. */
  cheer(level: number): void {
    this.excitement = Math.max(this.excitement, Math.min(2, level));
  }

  private buildTerrain(): THREE.Mesh {
    const c = this.terrain.course;
    const width = (c.cols - 1) * c.cell;
    const depth = (c.rows - 1) * c.cell;
    const positions = new Float32Array(c.cols * c.rows * 3);
    const uvs = new Float32Array(c.cols * c.rows * 2);
    for (let j = 0; j < c.rows; j++) {
      for (let i = 0; i < c.cols; i++) {
        const k = j * c.cols + i;
        positions[k * 3] = c.originX + i * c.cell;
        positions[k * 3 + 1] = c.heights[k] ?? 0;
        positions[k * 3 + 2] = c.originZ + j * c.cell;
        uvs[k * 2] = (i * c.cell) / width;
        uvs[k * 2 + 1] = (j * c.cell) / depth;
      }
    }
    const indices = new Uint32Array((c.cols - 1) * (c.rows - 1) * 6);
    let n = 0;
    for (let j = 0; j < c.rows - 1; j++) {
      for (let i = 0; i < c.cols - 1; i++) {
        const a = j * c.cols + i;
        const b = a + 1;
        const d = a + c.cols;
        const e = d + 1;
        indices[n++] = a;
        indices[n++] = d;
        indices[n++] = b;
        indices[n++] = b;
        indices[n++] = d;
        indices[n++] = e;
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.computeVertexNormals();

    const texture = new THREE.CanvasTexture(this.paintSurfaceTexture());
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = false;
    // Hard-edged texels up close; mipmaps keep the distance from shimmering.
    texture.magFilter = THREE.NearestFilter;
    texture.needsUpdate = true;
    return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map: texture }));
  }

  /** Paints the surface map: two pixels per metre, each surface shaded between a dark and a light tone. */
  private paintSurfaceTexture(): HTMLCanvasElement {
    const c = this.terrain.course;
    const scale = 2;
    const w = c.surfaceCols * scale;
    const h = c.surfaceRows * scale;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return canvas;
    const image = ctx.createImageData(w, h);
    const data = image.data;
    type Tone = [number, number, number];
    const tones: Record<number, [Tone, Tone]> = {
      [SURFACE.TEE]: [[84, 196, 66], [124, 230, 90]],
      [SURFACE.FAIRWAY]: [[62, 176, 50], [106, 222, 72]],
      [SURFACE.FRINGE]: [[84, 196, 66], [120, 226, 88]],
      [SURFACE.GREEN]: [[108, 212, 98], [152, 242, 122]],
      [SURFACE.ROUGH]: [[28, 104, 44], [52, 150, 50]],
      [SURFACE.SAND]: [[220, 192, 124], [252, 234, 172]],
      [SURFACE.WATER]: [[28, 92, 176], [48, 128, 212]],
      [SURFACE.OB]: [[20, 80, 38], [36, 112, 44]],
    };
    // Blotchy low-frequency variation so large areas are not flat.
    const hash = (i: number, j: number): number => {
      let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263);
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    };
    const blotch = (mx: number, mz: number, cell: number): number => {
      const fx = mx / cell;
      const fz = mz / cell;
      const i = Math.floor(fx);
      const j = Math.floor(fz);
      const tx = fx - i;
      const tz = fz - j;
      const top = hash(i, j) + (hash(i + 1, j) - hash(i, j)) * tx;
      const bottom = hash(i, j + 1) + (hash(i + 1, j + 1) - hash(i, j + 1)) * tx;
      return top + (bottom - top) * tz;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const surface = c.surfaces[Math.floor(y / scale) * c.surfaceCols + Math.floor(x / scale)] ?? SURFACE.ROUGH;
        const mx = x / scale;
        const mz = y / scale;
        let v: number;
        if (surface === SURFACE.FAIRWAY) v = (Math.floor((mx + mz) / 7) % 2 === 0 ? 0.74 : 0.26) + (blotch(mx, mz, 9) - 0.5) * 0.2;
        else if (surface === SURFACE.GREEN) v = (Math.floor(mx / 2.5) + Math.floor(mz / 2.5)) % 2 === 0 ? 0.7 : 0.34;
        else if (surface === SURFACE.SAND) v = 0.35 + blotch(mx, mz, 2) * 0.5;
        else if (surface === SURFACE.WATER) v = 0.3 + blotch(mx, mz, 5) * 0.4;
        else if (surface === SURFACE.ROUGH || surface === SURFACE.OB) v = 0.12 + blotch(mx, mz, 7) * 0.8;
        else v = 0.3 + blotch(mx, mz, 6) * 0.4;
        const pair = tones[surface] ?? tones[SURFACE.ROUGH]!;
        // Blend smoothly between the surface's dark and light shade: no stipple.
        const t = Math.min(1, Math.max(0, v));
        const k = (y * w + x) * 4;
        data[k] = pair[0][0] + (pair[1][0] - pair[0][0]) * t;
        data[k + 1] = pair[0][1] + (pair[1][1] - pair[0][1]) * t;
        data[k + 2] = pair[0][2] + (pair[1][2] - pair[0][2]) * t;
        data[k + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  }

  private buildWater(): void {
    const material = new THREE.MeshBasicMaterial({ color: 0x3aa6ff, transparent: true, opacity: 0.82, depthWrite: false });
    for (const pond of this.terrain.course.ponds) {
      const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), material);
      mesh.scale.set(pond.rx * 1.08, 1, pond.rz * 1.08);
      mesh.position.set(pond.x, pond.level, pond.z);
      this.scene.add(mesh);
    }
  }

  /** Trees are cut-out sprites on crossed panels, the way 90s arcade courses drew them. */
  private buildTrees(): void {
    const trees = this.terrain.course.trees;
    const variants = [drawOakSprite(0), drawPineSprite(0), drawOakSprite(1), drawPineSprite(1), drawOakSprite(5)];
    const geometry = crossedPanels();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    variants.forEach((canvas, v) => {
      const mine = trees.filter((_, i) => i % variants.length === v);
      const mesh = new THREE.InstancedMesh(
        geometry,
        new THREE.MeshBasicMaterial({ map: pixelTexture(canvas), alphaTest: 0.5, side: THREE.DoubleSide }),
        mine.length,
      );
      mine.forEach((tree, i) => {
        const height = tree.height * 1.15;
        q.setFromAxisAngle(up, (i * 2.399) % Math.PI);
        this.tmpMatrix.compose(
          new THREE.Vector3(tree.x, this.terrain.height(tree.x, tree.z) + height / 2 - 0.2, tree.z),
          q,
          new THREE.Vector3(height * 0.75, height, height * 0.75),
        );
        mesh.setMatrixAt(i, this.tmpMatrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
    });
  }

  private buildPins(): void {
    const pole = new THREE.MeshLambertMaterial({ color: 0xfdfdfd });
    const flag = new THREE.MeshBasicMaterial({ color: 0xff2b4f, side: THREE.DoubleSide });
    const cup = new THREE.MeshBasicMaterial({ color: 0x0a1a0a });
    const marker = new THREE.MeshLambertMaterial({ color: 0xff3b3b });
    for (const hole of this.terrain.course.holes) {
      const y = this.terrain.height(hole.pin.x, hole.pin.z);
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.6, 6), pole);
      stick.position.set(hole.pin.x, y + 1.3, hole.pin.z);
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.55), flag);
      cloth.position.set(hole.pin.x + 0.5, y + 2.3, hole.pin.z);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20).rotateX(-Math.PI / 2), cup);
      disc.position.set(hole.pin.x, y + 0.02, hole.pin.z);
      this.scene.add(stick, cloth, disc);
      // Tee markers either side of the tee.
      const next = hole.centerline[1] ?? hole.pin;
      const len = Math.hypot(next.x - hole.tee.x, next.z - hole.tee.z) || 1;
      const rx = -(next.z - hole.tee.z) / len;
      const rz = (next.x - hole.tee.x) / len;
      for (const side of [-1, 1]) {
        const x = hole.tee.x + rx * 2.4 * side;
        const z = hole.tee.z + rz * 2.4 * side;
        const ballMarker = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), marker);
        ballMarker.position.set(x, this.terrain.height(x, z) + 0.16, z);
        this.scene.add(ballMarker);
      }
    }
  }

  /**
   * The golfer is four posed 3D models of the same character: address,
   * backswing, impact and celebration. One is shown at a time. In model space
   * he faces +z with the target to +x; the rig turns him to face the ball and
   * places him so the club head in the address pose sits exactly on it.
   */
  private buildGolfer(): void {
    const rig = new THREE.Group();
    rig.rotation.y = Math.PI / 2;
    rig.scale.setScalar(GOLFER_SCALE);
    rig.position.set(-golferRig.ball.z * GOLFER_SCALE, 0, -golferRig.ball.x * GOLFER_SCALE);
    const loader = new THREE.TextureLoader();
    for (const pose of Object.keys(POSES) as Pose[]) {
      const texture = loader.load(POSES[pose].skin);
      texture.colorSpace = THREE.SRGBColorSpace;
      const material = new THREE.MeshLambertMaterial({ map: texture, emissive: 0x1a1a1a });
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.poses[pose] = mesh;
      rig.add(mesh);
      void loadPoseGeometry(POSES[pose].mesh).then((geometry) => {
        mesh.geometry = geometry;
        if (pose === this.pose) mesh.visible = true;
      });
    }
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 16).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }),
    );
    shadow.position.set(rig.position.x, 0.04, rig.position.z);
    this.golfer.add(rig, shadow);
    this.golfer.visible = false;
  }

  private showPose(pose: Pose): void {
    if (pose === this.pose) return;
    this.pose = pose;
    for (const name of Object.keys(this.poses) as Pose[]) {
      const mesh = this.poses[name];
      if (mesh) mesh.visible = name === pose && mesh.geometry.getAttribute("position") !== undefined;
    }
  }

  // --- Per-frame state --------------------------------------------------------

  heightAt(x: number, z: number): number {
    return this.terrain.height(x, z);
  }

  setBall(x: number, y: number, z: number, visible = true): void {
    this.ball.visible = visible;
    this.ballShadow.visible = visible;
    if (!visible) return;
    // Exaggerate the ball with distance so it stays readable, arcade-style.
    const distance = this.camera.position.distanceTo(this.tmpVec.set(x, y, z));
    const size = Math.min(1.6, Math.max(0.07, distance * 0.0085));
    this.ball.scale.setScalar(size);
    this.ball.position.set(x, y + size, z);
    const ground = this.terrain.height(x, z);
    const above = Math.max(0, y - ground);
    this.ballShadow.position.set(x, ground + 0.05, z);
    this.ballShadow.scale.setScalar(size * (1.1 + Math.min(1.5, above * 0.03)));
    (this.ballShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.1, 0.34 - above * 0.004);
  }
  private readonly tmpVec = new THREE.Vector3();
  /** Inverted-hull outline material: gives 3D pieces the hard black edge of a cut-out sprite. */
  private static readonly INK = new THREE.MeshBasicMaterial({ color: 0x08080f, side: THREE.BackSide });

  setFire(on: boolean): void {
    this.fire = on;
    (this.ball.material as THREE.MeshLambertMaterial).emissive.setHex(on ? 0xff5a00 : 0x555555);
    (this.ball.material as THREE.MeshLambertMaterial).color.setHex(on ? 0xffc84a : 0xffffff);
    // On Fire: the golfer glows too.
    for (const mesh of Object.values(this.poses)) {
      const material = mesh?.material as THREE.MeshLambertMaterial | undefined;
      material?.color.setHex(on ? 0xffb070 : 0xffffff);
      material?.emissive.setHex(on ? 0x7a2a00 : 0x1a1a1a);
    }
  }

  clearTrail(): void {
    this.trailPoints.length = 0;
    this.trail.count = 0;
  }

  pushTrail(x: number, y: number, z: number): void {
    this.trailPoints.push(new THREE.Vector3(x, y, z));
    if (this.trailPoints.length > TRAIL_LENGTH) this.trailPoints.shift();
    const count = this.trailPoints.length;
    const ballSize = this.ball.scale.x;
    const scale = new THREE.Vector3();
    const q = new THREE.Quaternion();
    for (let i = 0; i < count; i++) {
      const p = this.trailPoints[i];
      if (!p) continue;
      const age = i / count; // 0 = oldest
      const flicker = this.fire ? 0.75 + 0.5 * Math.abs(Math.sin(i * 12.9898 + performance.now() * 0.02)) : 1;
      const size = ballSize * (this.fire ? 0.5 + 1.5 * age : 0.2 + 0.6 * age) * flicker;
      scale.setScalar(size);
      this.tmpVec.set(p.x, p.y + ballSize, p.z);
      this.tmpMatrix.compose(this.tmpVec, q, scale);
      this.trail.setMatrixAt(i, this.tmpMatrix);
      if (this.fire) this.tmpColor.setRGB(1, 0.15 + 0.8 * age * age, 0.02 + 0.25 * age * age * age);
      else this.tmpColor.setRGB(1, 1, 1);
      this.trail.setColorAt(i, this.tmpColor);
    }
    this.trail.count = count;
    this.trail.instanceMatrix.needsUpdate = true;
    if (this.trail.instanceColor) this.trail.instanceColor.needsUpdate = true;
  }

  /** Golfer at address beside the ball, for a shot along the compass bearing (radians). */
  setGolfer(x: number, z: number, bearing: number, visible: boolean): void {
    this.golfer.visible = visible;
    if (!visible) return;
    this.golfer.position.set(x, this.terrain.height(x, z), z);
    this.golfer.rotation.y = -bearing;
  }

  /** swing: -1 = top of backswing, 0 = address, +1 = full follow-through. */
  setSwingPose(swing: number): void {
    if (this.mood === "celebrate") this.showPose("celebration");
    else if (this.mood === "walk") this.showPose("idle");
    else if (swing < -0.3) this.showPose("backswing");
    else if (swing <= 0) this.showPose("idle");
    else this.showPose("impact");
  }

  /** After the hole: a fist pump, a walk-off, or back to normal. */
  setGolferMood(mood: "celebrate" | "walk" | null): void {
    this.mood = mood;
  }

  /** Dotted aim line from the ball, and an optional landing ring. */
  setAim(fromX: number, fromZ: number, toX: number, toZ: number, ring: boolean, visible: boolean): void {
    this.landingRing.visible = visible && ring;
    if (!visible) {
      this.beacon.visible = false;
      this.aimDots.count = 0;
      return;
    }
    const q = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const length = Math.hypot(toX - fromX, toZ - fromZ);
    for (let i = 0; i < AIM_DOTS; i++) {
      const f = (i + 1) / (AIM_DOTS + 1);
      const x = fromX + (toX - fromX) * f;
      const z = fromZ + (toZ - fromZ) * f;
      const size = Math.max(0.1, Math.min(2.2, 0.08 + length * f * 0.0095));
      scale.set(size, 1, size);
      this.tmpVec.set(x, this.terrain.height(x, z) + 0.09, z);
      this.tmpMatrix.compose(this.tmpVec, q, scale);
      this.aimDots.setMatrixAt(i, this.tmpMatrix);
    }
    this.aimDots.count = AIM_DOTS;
    this.aimDots.instanceMatrix.needsUpdate = true;
    this.beacon.visible = ring;
    if (ring) {
      const r = Math.max(2, length * 0.034);
      const y = this.terrain.height(toX, toZ);
      this.landingRing.scale.set(r, 1, r);
      this.landingRing.position.set(toX, y + 0.15, toZ);
      // A beam of light so the landing spot reads from 250 yards away.
      this.beacon.scale.set(r * 0.16, 1, r * 0.16);
      this.beacon.position.set(toX, y + 14, toZ);
    }
  }

  splash(x: number, y: number, z: number): void {
    this.splashRing.position.set(x, y + 0.08, z);
    this.splashRing.visible = true;
    this.splashAge = 0;
  }

  /** Where the camera should be and what it should look at. snap = cut instead of glide. */
  setCamera(px: number, py: number, pz: number, lx: number, ly: number, lz: number, snap = false): void {
    // Never let the camera sink into a hillside.
    const floor = this.terrain.height(px, pz) + 1.2;
    this.camTarget.set(px, Math.max(py, floor), pz);
    this.lookTarget.set(lx, ly, lz);
    // A long way to travel is a cut, not a glide.
    if (!snap && this.cutWhenFar && this.camera.position.distanceTo(this.camTarget) > 45) snap = true;
    if (snap) {
      this.camera.position.copy(this.camTarget);
      this.look.copy(this.lookTarget);
    }
  }

  setFov(fov: number): void {
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov += (fov - this.camera.fov) * 0.06;
      this.camera.updateProjectionMatrix();
    }
  }

  update(dt: number, glide: number): void {
    const k = 1 - Math.exp(-glide * dt);
    this.camera.position.lerp(this.camTarget, k);
    this.look.lerp(this.lookTarget, 1 - Math.exp(-glide * 1.6 * dt));
    this.camera.lookAt(this.look);
    // Crowd: two-frame animation. Idle fans shuffle now and then; excited fans jump.
    this.crowdClock += dt;
    this.excitement = Math.max(0, this.excitement - dt * 0.45);
    if (this.crowdTexture && this.crowd) {
      const rate = this.excitement > 0.05 ? 7 : 0.8;
      const armsUp = Math.floor(this.crowdClock * rate) % 2 === 1 && (this.excitement > 0.05 || Math.floor(this.crowdClock * 0.8) % 4 === 1);
      this.crowdTexture.offset.y = armsUp ? 0.5 : 0;
      this.crowd.position.y = this.excitement > 0.05 && armsUp ? 0.22 * Math.min(1, this.excitement) : 0;
    }
    if (this.splashAge < 1) {
      this.splashAge += dt * 1.4;
      const s = 0.5 + this.splashAge * 5;
      this.splashRing.scale.set(s, 1, s);
      (this.splashRing.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 * (1 - this.splashAge));
      if (this.splashAge >= 1) this.splashRing.visible = false;
    }
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  start(loop: (timeMs: number) => void): void {
    void this.renderer.setAnimationLoop(loop);
  }

  resize(): void {
    const width = this.canvas.clientWidth || 1;
    const height = this.canvas.clientHeight || 1;
    // Render small and let the browser scale up with hard pixels (see .stage__canvas in the CSS).
    const scale = Math.max(1, Math.round(height / TARGET_LINES));
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(Math.ceil(width / scale), Math.ceil(height / scale), false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    window.removeEventListener("resize", this.onResize);
    void this.renderer.setAnimationLoop(null);
    this.renderer.dispose();
  }
}

/** A canvas as a hard-pixel texture: no smoothing when magnified. */
function pixelTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  return texture;
}

/** Two unit panels crossed at right angles, so a flat sprite has volume from any side. */
function crossedPanels(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let panel = 0; panel < 2; panel++) {
    const base = positions.length / 3;
    for (const [sx, sy] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as const) {
      positions.push(panel === 0 ? sx : 0, sy, panel === 0 ? 0 : sx);
      uvs.push(sx + 0.5, sy + 0.5);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

/**
 * Reads a pose mesh written by tools/normalise_golfer.py: vertex and index
 * counts, then int16 positions in millimetres, uint16 texture coordinates and
 * uint16 indices.
 */
async function loadPoseGeometry(url: string): Promise<THREE.BufferGeometry> {
  let bytes: Uint8Array;
  if (url.startsWith("data:")) {
    // Inlined in the single-file build: decode directly rather than fetching.
    const text = atob(url.slice(url.indexOf(",") + 1));
    bytes = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  } else {
    bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const vertexCount = view.getUint32(0, true);
  const indexCount = view.getUint32(4, true);
  let offset = 8;
  const positions = new Float32Array(vertexCount * 3);
  for (let i = 0; i < positions.length; i++, offset += 2) positions[i] = view.getInt16(offset, true) / 1000;
  const uvs = new Float32Array(vertexCount * 2);
  for (let i = 0; i < uvs.length; i++, offset += 2) uvs[i] = view.getUint16(offset, true) / 65535;
  const indices = new Uint16Array(indexCount);
  for (let i = 0; i < indexCount; i++, offset += 2) indices[i] = view.getUint16(offset, true);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  return geometry;
}
