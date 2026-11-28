import { SURFACE, type Terrain } from "@pgajam/engine";
import * as THREE from "three/webgpu";
import golferAtlasUrl from "../assets/golfer.png";
import golferAtlas from "../assets/golfer.json";
import backswingMesh from "../assets/golfer3d/backswing.bin?url";
import backswingSkin from "../assets/golfer3d/backswing.jpg";
import celebrationMesh from "../assets/golfer3d/celebration.bin?url";
import celebrationSkin from "../assets/golfer3d/celebration.jpg";
import golferRig from "../assets/golfer3d/golfer3d.json";
import idleMesh from "../assets/golfer3d/idle.bin?url";
import idleSkin from "../assets/golfer3d/idle.jpg";
import impactMesh from "../assets/golfer3d/impact.bin?url";
import impactSkin from "../assets/golfer3d/impact.jpg";
import {
  drawCactusSprite,
  drawCloudSprite,
  drawCrowdStrip,
  drawHorizonStrip,
  drawOakSprite,
  drawPineSprite,
  drawScrubSprite,
  type HorizonStyle,
} from "./pixelArt";

/**
 * Everything drawn in 3D. Presentation only: it reads course data and is told
 * where the ball is; nothing here feeds back into the simulation.
 *
 * Art direction: 90s arcade. The scene is rendered at about 240 lines and
 * scaled up with hard pixels; scenery and spectators are cut-out sprites with
 * black outlines. There is no dithering or scanline effect: the creative
 * director found the stipple read as screen static.
 */
/** The golfer is drawn a little larger than life so the sprite reads at arcade resolution. */
const GOLFER_SCALE = 1.55;
/** The 3D golfer's size relative to life. */
const MODEL_SCALE = 1.3;
type Pose = "idle" | "backswing" | "impact" | "celebration";
/** The studio's 3D golfer: one model per pose, reduced by tools/convert_golfer.mjs and tools/normalise_golfer.py. */
const POSES: Record<Pose, { mesh: string; skin: string }> = {
  idle: { mesh: idleMesh, skin: idleSkin },
  backswing: { mesh: backswingMesh, skin: backswingSkin },
  impact: { mesh: impactMesh, skin: impactSkin },
  celebration: { mesh: celebrationMesh, skin: celebrationSkin },
};
/** Which atlas frame is which pose. Order comes from tools/slice_golfer.py (sheet rows, left to right). */
const FRAME = {
  address: 0,
  top: 3,
  halfway: 4,
  downswing: 7,
  impact: 9,
  through: 10,
  fire: [11, 12, 13, 14],
  celebrate: 15,
  finish: 17,
  walk: 18,
} as const;
/** Target number of rendered lines; the canvas is scaled up from this by a whole number. */
const TARGET_LINES = 240;
const TRAIL_LENGTH = 44;
const AIM_DOTS = 28;

export class SceneView {
  readonly backend: "webgpu" | "webgl2";
  readonly camera = new THREE.PerspectiveCamera(52, 1, 0.3, 2400);

  private readonly scene = new THREE.Scene();
  private terrain: Terrain;
  private courseGroup = new THREE.Group();
  private readonly sun = new THREE.DirectionalLight(0xfff4dc, 2.4);
  private readonly fill = new THREE.HemisphereLight(0xcfeaff, 0x3f7a35, 1.25);
  /** Middle of the current course and its longest side, for cameras that frame the whole thing. */
  center = { x: 300, z: 350 };
  span = 600;
  private readonly ball: THREE.Mesh;
  private readonly ballShadow: THREE.Mesh;
  private readonly trail: THREE.InstancedMesh;
  private readonly trailPoints: THREE.Vector3[] = [];
  private readonly aimDots: THREE.InstancedMesh;
  private readonly landingRing: THREE.Mesh;
  private readonly beacon: THREE.Mesh;
  private readonly golfer = new THREE.Group();
  private golferSprite: THREE.Sprite | undefined;
  private golferTexture: THREE.Texture | undefined;
  /** The 3D golfer, built the first time it is asked for. */
  private modelRig: THREE.Group | undefined;
  private readonly poses: Partial<Record<Pose, THREE.Mesh>> = {};
  private pose: Pose = "idle";
  private golferStyle: "sprite" | "model" = "sprite";
  private golferAt = { x: 0, z: 0, bearing: 0 };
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
    terrain: Terrain,
  ) {
    this.terrain = terrain;
    this.backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? "webgpu" : "webgl2";
    const scene = this.scene;
    scene.background = new THREE.Color(0xbfe2f5);
    scene.fog = new THREE.Fog(0xbfe2f5, 420, 1700);
    this.sun.position.set(-0.5, 1, 0.35);
    scene.add(this.sun, this.fill);
    this.setCourse(terrain);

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

  /**
   * Show a different course (or loop of a course). Everything that belongs to
   * the land — terrain, water, scenery, crowd, pins, sky and horizon — is
   * rebuilt for it, in that course's biome.
   */
  setCourse(terrain: Terrain): void {
    disposeTree(this.courseGroup);
    this.scene.remove(this.courseGroup);
    this.courseGroup = new THREE.Group();
    this.terrain = terrain;
    const c = terrain.course;
    const width = (c.cols - 1) * c.cell;
    const depth = (c.rows - 1) * c.cell;
    this.center = { x: c.originX + width / 2, z: c.originZ + depth / 2 };
    this.span = Math.max(width, depth);
    const look = LOOKS[c.biome] ?? LOOKS["parkland"]!;
    (this.scene.background as THREE.Color).setHex(look.haze);
    (this.scene.fog as THREE.Fog).color.setHex(look.haze);
    this.sun.color.setHex(look.sun);
    this.fill.color.setHex(look.skyLight);
    this.fill.groundColor.setHex(look.groundLight);

    const g = this.courseGroup;
    g.add(this.buildSky(look));
    g.add(this.buildHorizon(look));
    // Land (or sea) beyond the course, so the edge of the playable terrain is never the edge of the world.
    const beyond = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: look.beyond, fog: false }));
    beyond.position.set(this.center.x, -9, this.center.z);
    g.add(beyond);
    g.add(this.buildTerrain(look));
    this.buildWater(look, g);
    this.buildScenery(look, g);
    this.buildClouds(look, g);
    this.buildCrowd(g);
    this.buildPins(g);
    this.scene.add(g);
  }

  /** Gradient sky dome: deeper overhead, hazy at the horizon. */
  private buildSky(look: BiomeLook): THREE.Mesh {
    const geometry = new THREE.SphereGeometry(2200, 24, 12);
    const position = geometry.getAttribute("position");
    const colors = new Float32Array(position.count * 3);
    const top = new THREE.Color(look.skyTop);
    const horizon = new THREE.Color(look.haze);
    for (let i = 0; i < position.count; i++) {
      const t = Math.min(1, Math.max(0, position.getY(i) / 1500));
      this.tmpColor.copy(horizon).lerp(top, Math.sqrt(t));
      colors[i * 3] = this.tmpColor.r;
      colors[i * 3 + 1] = this.tmpColor.g;
      colors[i * 3 + 2] = this.tmpColor.b;
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const sky = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    sky.position.set(this.center.x, -60, this.center.z);
    sky.renderOrder = -1;
    return sky;
  }

  /** A ring of distant ridges, dunes or mesas around the course, like a parallax backdrop. */
  private buildHorizon(look: BiomeLook): THREE.Mesh {
    const texture = pixelTexture(drawHorizonStrip(look.horizon));
    texture.wrapS = THREE.RepeatWrapping;
    texture.repeat.set(10, 1);
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(1500, 1500, 300, 48, 1, true),
      new THREE.MeshBasicMaterial({ map: texture, alphaTest: 0.5, side: THREE.BackSide, fog: false, depthWrite: false }),
    );
    ring.position.set(this.center.x, 95, this.center.z);
    ring.renderOrder = -0.5;
    return ring;
  }

  /** A few cumulus clouds drifting high over the course. */
  private buildClouds(look: BiomeLook, group: THREE.Group): void {
    const textures = [0, 1, 2].map((seed) => pixelTexture(drawCloudSprite(seed)));
    for (let i = 0; i < look.clouds; i++) {
      const angle = (i / look.clouds) * Math.PI * 2 + i * 1.7;
      const radius = 500 + ((i * 197) % 600);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures[i % 3]!, fog: false, transparent: true, depthWrite: false }));
      const size = 210 + ((i * 83) % 160);
      sprite.scale.set(size, size * 0.42, 1);
      sprite.position.set(this.center.x + Math.sin(angle) * radius, 250 + ((i * 59) % 190), this.center.z + Math.cos(angle) * radius);
      group.add(sprite);
    }
  }

  /** Spectators: rows of cut-out fans ringing each green and standing behind each tee. */
  private buildCrowd(group: THREE.Group): void {
    const terrain = this.terrain;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let u = 0;
    const addPanel = (cx: number, cz: number, tx: number, tz: number, width: number, lift: number): void => {
      if (terrain.surface(cx, cz) !== SURFACE.ROUGH) return;
      const height = 3.1;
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
    group.add(this.crowd);
  }

  /** The gallery reacts: 0 = polite, 1+ = losing their minds. */
  cheer(level: number): void {
    this.excitement = Math.max(this.excitement, Math.min(2, level));
  }

  private buildTerrain(look: BiomeLook): THREE.Mesh {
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

    const texture = new THREE.CanvasTexture(this.paintSurfaceTexture(look));
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = false;
    // Hard-edged texels up close; mipmaps keep the distance from shimmering.
    texture.magFilter = THREE.NearestFilter;
    texture.needsUpdate = true;
    return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map: texture }));
  }

  /**
   * Paints the surface map, two pixels per metre. Each surface is shaded
   * between a dark and a light natural tone: broad patches of wear, fine
   * grain, soft mowing stripes on fairways and greens, ripples in sand.
   */
  private paintSurfaceTexture(look: BiomeLook): HTMLCanvasElement {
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
      const sx = tx * tx * (3 - 2 * tx);
      const sz = tz * tz * (3 - 2 * tz);
      const top = hash(i, j) + (hash(i + 1, j) - hash(i, j)) * sx;
      const bottom = hash(i, j + 1) + (hash(i + 1, j + 1) - hash(i, j + 1)) * sx;
      return top + (bottom - top) * sz;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const surface = c.surfaces[Math.floor(y / scale) * c.surfaceCols + Math.floor(x / scale)] ?? SURFACE.ROUGH;
        const mx = x / scale;
        const mz = y / scale;
        const grain = (hash(x, y) - 0.5) * 0.22;
        let v: number;
        if (surface === SURFACE.FAIRWAY) v = (Math.floor((mx + mz) / 7) % 2 === 0 ? 0.62 : 0.4) + (blotch(mx, mz, 11) - 0.5) * 0.3 + grain * 0.6;
        else if (surface === SURFACE.GREEN) v = (Math.floor((mx - mz) / 3) % 2 === 0 ? 0.6 : 0.46) + (blotch(mx, mz, 8) - 0.5) * 0.18 + grain * 0.4;
        else if (surface === SURFACE.SAND) v = 0.5 + Math.sin((mx + blotch(mx, mz, 6) * 5) * 1.6) * 0.14 + (blotch(mx, mz, 14) - 0.5) * 0.5 + grain;
        else if (surface === SURFACE.WATER) v = 0.3 + blotch(mx, mz, 5) * 0.4;
        else if (surface === SURFACE.ROUGH || surface === SURFACE.OB) v = 0.1 + blotch(mx, mz, 9) * 0.55 + blotch(mx, mz, 2.5) * 0.3 + grain;
        else v = 0.4 + blotch(mx, mz, 7) * 0.3 + grain * 0.6;
        const pair = look.tones[surface] ?? look.tones[SURFACE.ROUGH]!;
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

  private buildWater(look: BiomeLook, group: THREE.Group): void {
    const material = new THREE.MeshBasicMaterial({ color: look.water, transparent: true, opacity: 0.86, depthWrite: false });
    for (const pond of this.terrain.course.ponds) {
      const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), material);
      mesh.scale.set(pond.rx * 1.08, 1, pond.rz * 1.08);
      mesh.position.set(pond.x, pond.level, pond.z);
      group.add(mesh);
    }
  }

  /** Scenery is cut-out sprites on crossed panels, the way 90s arcade courses drew them. What grows depends on the biome. */
  private buildScenery(look: BiomeLook, group: THREE.Group): void {
    const trees = this.terrain.course.trees;
    if (trees.length === 0) return;
    const kinds = look.scenery();
    const geometry = crossedPanels();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    kinds.forEach((kind, v) => {
      const mine = trees.filter((_, i) => i % kinds.length === v);
      const mesh = new THREE.InstancedMesh(
        geometry,
        new THREE.MeshBasicMaterial({ map: pixelTexture(kind.canvas), alphaTest: 0.5, side: THREE.DoubleSide }),
        mine.length,
      );
      mine.forEach((tree, i) => {
        const height = tree.height * kind.height;
        q.setFromAxisAngle(up, (i * 2.399) % Math.PI);
        this.tmpMatrix.compose(
          new THREE.Vector3(tree.x, this.terrain.height(tree.x, tree.z) + height / 2 - 0.15, tree.z),
          q,
          new THREE.Vector3(height * 0.8, height, height * 0.8),
        );
        mesh.setMatrixAt(i, this.tmpMatrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;
      group.add(mesh);
    });
  }

  private buildPins(group: THREE.Group): void {
    const pole = new THREE.MeshLambertMaterial({ color: 0xfdfdfd });
    const flag = new THREE.MeshBasicMaterial({ color: 0xe0263c, side: THREE.DoubleSide });
    const cup = new THREE.MeshBasicMaterial({ color: 0x0a1a0a });
    const marker = new THREE.MeshLambertMaterial({ color: 0xd83030 });
    for (const hole of this.terrain.course.holes) {
      const y = this.terrain.height(hole.pin.x, hole.pin.z);
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.6, 6), pole);
      stick.position.set(hole.pin.x, y + 1.3, hole.pin.z);
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.55), flag);
      cloth.position.set(hole.pin.x + 0.5, y + 2.3, hole.pin.z);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20).rotateX(-Math.PI / 2), cup);
      disc.position.set(hole.pin.x, y + 0.02, hole.pin.z);
      group.add(stick, cloth, disc);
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
        group.add(ballMarker);
      }
    }
  }

  /**
   * The golfer is a sprite: frames cut from the studio's sprite sheet
   * (art/source/golfer-sheet.jpg, packed by tools/slice_golfer.py), shown on a
   * panel that always faces the camera. Seen from behind the ball it reads as
   * a down-the-line view: the golfer stands left of the ball, facing it.
   */
  private buildGolfer(): void {
    const texture = new THREE.TextureLoader().load(golferAtlasUrl);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.repeat.set(1 / golferAtlas.frames.length, 1);
    this.golferTexture = texture;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, alphaTest: 0.5 }));
    const size = golferAtlas.metresPerPixel * GOLFER_SCALE;
    sprite.scale.set(golferAtlas.cellWidth * size, golferAtlas.cellHeight * size, 1);
    // Pin the feet, not the middle of the panel, to the golfer's spot on the ground.
    sprite.center.set(golferAtlas.anchorX / golferAtlas.cellWidth, 0);
    this.golferSprite = sprite;
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.62, 16).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }),
    );
    shadow.position.y = 0.04;
    this.golfer.add(sprite, shadow);
    this.golfer.visible = false;
    this.showFrame(FRAME.address);
  }

  private showFrame(index: number): void {
    if (this.golferTexture) this.golferTexture.offset.x = index / golferAtlas.frames.length;
  }

  /**
   * The alternative golfer: four posed 3D models of the same character (address,
   * backswing, impact, celebration), one shown at a time. In model space he faces
   * +z with the target to +x; the rig turns him to face the ball and places him so
   * the club head in the address pose sits on it.
   */
  private buildModel(): THREE.Group {
    const rig = new THREE.Group();
    const body = new THREE.Group();
    body.rotation.y = Math.PI / 2;
    body.scale.setScalar(MODEL_SCALE);
    body.position.set(-golferRig.ball.z * MODEL_SCALE, 0, -golferRig.ball.x * MODEL_SCALE);
    const loader = new THREE.TextureLoader();
    for (const pose of Object.keys(POSES) as Pose[]) {
      const texture = loader.load(POSES[pose].skin);
      texture.colorSpace = THREE.SRGBColorSpace;
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ map: texture, emissive: 0x3a3a3a }));
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.poses[pose] = mesh;
      body.add(mesh);
      void loadPoseGeometry(POSES[pose].mesh).then((geometry) => {
        mesh.geometry = geometry;
        mesh.visible = pose === this.pose;
      });
    }
    rig.add(body);
    return rig;
  }

  private showPose(pose: Pose): void {
    this.pose = pose;
    for (const name of Object.keys(this.poses) as Pose[]) {
      const mesh = this.poses[name];
      if (mesh) mesh.visible = name === pose && mesh.geometry.getAttribute("position") !== undefined;
    }
  }

  /** Switches between the sprite golfer and the 3D model. */
  setGolferStyle(style: "sprite" | "model"): void {
    this.golferStyle = style;
    if (style === "model" && !this.modelRig) {
      this.modelRig = this.buildModel();
      this.scene.add(this.modelRig);
    }
    this.setGolfer(this.golferAt.x, this.golferAt.z, this.golferAt.bearing, this.golfer.visible || (this.modelRig?.visible ?? false));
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
    const size = Math.min(0.9, Math.max(0.045, distance * 0.0048));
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
    this.golferAt = { x, z, bearing };
    const model = this.golferStyle === "model";
    this.golfer.visible = visible && !model;
    if (this.modelRig) {
      this.modelRig.visible = visible && model;
      this.modelRig.position.set(x, this.terrain.height(x, z), z);
      this.modelRig.rotation.y = -bearing;
    }
    if (!visible) return;
    // Stand to the left of the target line, far enough that the club head meets the ball.
    const reach = golferAtlas.ballOffsetMetres * GOLFER_SCALE;
    const gx = x - Math.cos(bearing) * reach;
    const gz = z - Math.sin(bearing) * reach;
    this.golfer.position.set(gx, this.terrain.height(gx, gz), gz);
  }

  /** swing: -1 = top of backswing, 0 = address, +1 = full follow-through. */
  setSwingPose(swing: number): void {
    if (this.golferStyle === "model") {
      if (this.mood === "celebrate") this.showPose("celebration");
      else if (this.mood === "walk") this.showPose("idle");
      else if (swing < -0.3) this.showPose("backswing");
      else if (swing <= 0) this.showPose("idle");
      else this.showPose("impact");
      return;
    }
    if (this.mood === "celebrate") return this.showFrame(FRAME.celebrate);
    if (this.mood === "walk") return this.showFrame(FRAME.walk);
    if (swing < -0.55) this.showFrame(FRAME.top);
    else if (swing < -0.12) this.showFrame(FRAME.halfway);
    else if (swing <= 0) this.showFrame(FRAME.address);
    else if (swing >= 0.72) this.showFrame(FRAME.finish);
    else if (this.fire) this.showFrame(FRAME.fire[Math.min(3, Math.floor((swing / 0.72) * 4))] ?? FRAME.impact);
    else if (swing < 0.22) this.showFrame(FRAME.downswing);
    else if (swing < 0.46) this.showFrame(FRAME.impact);
    else this.showFrame(FRAME.through);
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

type Tone = [number, number, number];

/** How a biome looks: palette, light, backdrop and what grows there. */
interface BiomeLook {
  skyTop: number;
  haze: number;
  sun: number;
  skyLight: number;
  groundLight: number;
  beyond: number;
  water: number;
  clouds: number;
  /** Dark and light tone for each surface, indexed by SURFACE id. */
  tones: Record<number, [Tone, Tone]>;
  horizon: HorizonStyle;
  /** Scenery sprites, and how tall each stands relative to the course's tree heights. */
  scenery: () => { canvas: HTMLCanvasElement; height: number }[];
}

const LOOKS: Record<string, BiomeLook> = {
  // Lush and tree-lined under a clear summer sky.
  parkland: {
    skyTop: 0x2d6fce,
    haze: 0xc4e2f4,
    sun: 0xfff2d8,
    skyLight: 0xd6ecff,
    groundLight: 0x4a7a3c,
    beyond: 0x2c5a30,
    water: 0x2f6f9e,
    clouds: 9,
    tones: {
      [SURFACE.TEE]: [[74, 134, 62], [104, 166, 80]],
      [SURFACE.FAIRWAY]: [[60, 122, 50], [96, 160, 72]],
      [SURFACE.FRINGE]: [[70, 134, 58], [102, 166, 78]],
      [SURFACE.GREEN]: [[92, 162, 82], [130, 198, 106]],
      [SURFACE.ROUGH]: [[34, 78, 38], [62, 110, 52]],
      [SURFACE.SAND]: [[204, 184, 134], [238, 222, 176]],
      [SURFACE.WATER]: [[30, 70, 110], [48, 100, 148]],
      [SURFACE.OB]: [[26, 62, 32], [44, 86, 44]],
    },
    horizon: { far: [[96, 120, 176], [134, 158, 206]], near: [[28, 78, 46], [48, 106, 58]], farHeight: 0.85, farPeaks: 5, nearHeight: 1, mesas: false },
    scenery: () => [
      { canvas: drawOakSprite(0), height: 1.15 },
      { canvas: drawPineSprite(0), height: 1.25 },
      { canvas: drawOakSprite(1), height: 1.05 },
      { canvas: drawPineSprite(1), height: 1.1 },
      { canvas: drawOakSprite(4), height: 1.2 },
    ],
  },
  // Seaside: pale firm turf, tawny fescue, grey-blue light, the sea all around.
  links: {
    skyTop: 0x5a82b4,
    haze: 0xd2dde4,
    sun: 0xf4f0e6,
    skyLight: 0xdfe8ee,
    groundLight: 0x8a8660,
    beyond: 0x3e6c88,
    water: 0x3e6c88,
    clouds: 16,
    tones: {
      [SURFACE.TEE]: [[104, 142, 76], [136, 172, 96]],
      [SURFACE.FAIRWAY]: [[100, 136, 72], [138, 168, 94]],
      [SURFACE.FRINGE]: [[106, 144, 78], [140, 174, 100]],
      [SURFACE.GREEN]: [[110, 162, 90], [148, 194, 116]],
      [SURFACE.ROUGH]: [[136, 122, 74], [186, 170, 108]],
      [SURFACE.SAND]: [[212, 194, 150], [242, 228, 190]],
      [SURFACE.WATER]: [[44, 86, 112], [66, 116, 142]],
      [SURFACE.OB]: [[120, 110, 68], [162, 148, 94]],
    },
    horizon: { far: [[110, 128, 150], [140, 156, 174]], near: [[150, 138, 92], [188, 174, 118]], farHeight: 0.3, farPeaks: 4, nearHeight: 0.7, mesas: false },
    scenery: () => [],
  },
  // Ribbons of green through red-orange sand, mesas on the horizon, hard bright light.
  desert: {
    skyTop: 0x2a66c8,
    haze: 0xf0dcc0,
    sun: 0xfff0d0,
    skyLight: 0xf4e8d4,
    groundLight: 0xb48a5c,
    beyond: 0xb4825a,
    water: 0x2f7a9a,
    clouds: 3,
    tones: {
      [SURFACE.TEE]: [[80, 146, 66], [110, 176, 84]],
      [SURFACE.FAIRWAY]: [[70, 136, 58], [104, 170, 78]],
      [SURFACE.FRINGE]: [[78, 144, 64], [110, 176, 84]],
      [SURFACE.GREEN]: [[96, 170, 84], [132, 202, 108]],
      [SURFACE.ROUGH]: [[112, 122, 66], [150, 152, 88]],
      [SURFACE.SAND]: [[190, 142, 98], [228, 186, 134]],
      [SURFACE.WATER]: [[30, 84, 110], [50, 116, 144]],
      [SURFACE.OB]: [[176, 130, 90], [212, 170, 120]],
    },
    horizon: { far: [[150, 82, 58], [200, 122, 84]], near: [[168, 124, 84], [206, 162, 112]], farHeight: 0.9, farPeaks: 6, nearHeight: 0.5, mesas: true },
    scenery: () => [
      { canvas: drawCactusSprite(0), height: 0.6 },
      { canvas: drawScrubSprite(0, false), height: 0.45 },
      { canvas: drawCactusSprite(1), height: 0.5 },
      { canvas: drawScrubSprite(1, true), height: 0.5 },
      { canvas: drawScrubSprite(2, false), height: 0.4 },
    ],
  },
};

/** Free the GPU resources of everything under a node. */
function disposeTree(root: THREE.Object3D): void {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const material of materials) {
      (material as THREE.MeshBasicMaterial).map?.dispose();
      material.dispose();
    }
  });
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
