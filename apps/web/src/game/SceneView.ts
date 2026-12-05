import { SURFACE, edgeDistances, plantsOf, pondReach, type EdgeDistances, type Terrain } from "@pgajam/engine";
import { placeLandmarks, type Landmark } from "./landmarks";
import { cameraPosition, clamp, color as colorNode, dot, float, instanceIndex, length, max as maxNode, mix, normalWorld, normalize, pass, positionGeometry, positionLocal, positionWorld, pow, reflect, sin, smoothstep, texture as textureNode, time, uv as uvNode, vec2, vec3, vec4, vertexColor } from "three/tsl";
import * as THREE from "three/webgpu";
import golferAtlasUrl from "../assets/golfer.png";
import bunkerSandTile from "../assets/ground/bunkerSand.jpg";
import deadGrassTile from "../assets/ground/deadGrass.jpg";
import dyingGrassTile from "../assets/ground/dyingGrass.jpg";
import healthyGrassTile from "../assets/ground/healthyGrass.jpg";
import lightFairwayTile from "../assets/ground/lightFairway.jpg";
import puttingGreenTile from "../assets/ground/puttingGreen.jpg";
import postBlueMesh from "../assets/props/post_blue.bin?url";
import postBlueSkin from "../assets/props/post_blue.jpg";
import postRedMesh from "../assets/props/post_red.bin?url";
import postRedSkin from "../assets/props/post_red.jpg";
import postWhiteMesh from "../assets/props/post_white.bin?url";
import postWhiteSkin from "../assets/props/post_white.jpg";
import roughGrassTile from "../assets/ground/roughGrass.jpg";
import semiRoughTile from "../assets/ground/semiRough.jpg";
import waterTile from "../assets/ground/water.jpg";
import golferAtlas from "../assets/golfer.json";
import { GolferRig, type ClubKind, type Mood } from "./golferRig";
import { PATTERN_COLUMNS, type Loadout } from "./locker";
import { AutoQuality } from "./quality";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import patternAtlasUrl from "../assets/patterns/atlas.jpg";
import { drawHorizonStrip, type HorizonStyle } from "./pixelArt";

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
/** The course is drawn at the screen's own resolution, up to this many device pixels per CSS pixel. */
const MAX_PIXEL_RATIO = 2;
/** Where the sun light comes from (not normalised; the light points from here to the origin). */
const SUN_FROM = new THREE.Vector3(-0.5, 1, 0.35);
/** The sun as drawn in the sky: the light's bearing, lower down. Shadows on the ground fall the other way. */
export const SKY_SUN = new THREE.Vector3(SUN_FROM.x, 0, SUN_FROM.z).normalize().multiplyScalar(Math.cos(0.32)).setY(Math.sin(0.32));
const SHADOW_FALL = new THREE.Vector2(-SUN_FROM.x, -SUN_FROM.z).normalize();
/** Height of the pin-and-cup model in metres, cup included. */
const PIN_HEIGHT = 2.1;
/** Width of the semi-rough band between fairway and rough. */
const FIRST_CUT_METRES = 4;
/** How wide, in metres, the surface map ramps from one surface to the next; the shader then cuts it crisp. */
const EDGE_RAMP = 1;
/** How far, in cells (metres), from a change of surface the exact edges are worked out; past the first cut's outer line. */
const EDGE_REACH = 7;
const TRAIL_LENGTH = 44;
/** Pieces in the aim line; enough for it to follow the ground. */
const AIM_STEPS = 48;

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
  private readonly aimLine: THREE.Mesh;
  private readonly landingRing: THREE.Mesh;
  private readonly beacon: THREE.Mesh;
  private readonly golfer = new THREE.Group();
  private golferSprite: THREE.Sprite | undefined;
  private golferTexture: THREE.Texture | undefined;
  /** The 3D golfer, built the first time it is asked for. */
  private modelRig: THREE.Group | undefined;
  private golferModel: GolferRig | undefined;
  private golferStyle: "sprite" | "model" = "model";
  private golferAt = { x: 0, z: 0, bearing: 0 };
  private mood: Mood = null;
  private readonly splashRing: THREE.Mesh;
  private splashAge = 99;
  private fire = false;
  /** The putting grid for each green, keyed by its pin. */
  private greenGrids: { x: number; z: number; grid: THREE.LineSegments }[] = [];
  /** Every pin on the course, with the height of the green under it. */
  /** Every hole's cup: where it is and the ground's height there. */
  private pins: { x: number; z: number; ground: number }[] = [];
  /** One instanced mesh per kind of spectator. */
  private crowdKinds: { beat: number; meshes: THREE.InstancedMesh[]; places: { x: number; z: number; matrix: THREE.Matrix4 }[] }[] = [];
  private excitement = 0;
  private crowdClock = 0;
  /** When set, a camera move of more than 45 m cuts instead of gliding. */
  cutWhenFar = false;
  /** Set while a shot is in flight: pins are not drawn any larger than they already are. */
  pinsShrinkOnly = false;

  private readonly camTarget = new THREE.Vector3(300, 160, 700);
  private readonly lookTarget = new THREE.Vector3(300, 0, 350);
  private readonly look = new THREE.Vector3(300, 0, 350);
  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpColor = new THREE.Color();
  private readonly onResize = (): void => this.resize();

  static async create(canvas: HTMLCanvasElement, terrain: Terrain, forceWebGL: boolean): Promise<SceneView> {
    // Automated test browsers render in software, where anti-aliasing is very slow; skip it there.
    const renderer = new THREE.WebGPURenderer({ canvas, antialias: !navigator.webdriver, forceWebGL });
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
    // Distance haze: from 160 m out the world fades toward the sky's colour, a quarter of the
    // way by 500 m, which gives the course its depth.
    scene.fog = new THREE.Fog(0xbfe2f5, 160, 1450);
    this.sun.position.copy(SUN_FROM);
    scene.add(this.sun, this.fill);
    this.setCourse(terrain);

    this.ball = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x555555 }));
    this.ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }),
    );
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

    // The aim line: a ribbon laid along the ground from the ball toward the target, fading out toward its far end.
    {
      const geometry = new THREE.BufferGeometry();
      const uvs = new Float32Array((AIM_STEPS + 1) * 4);
      const indices: number[] = [];
      for (let i = 0; i <= AIM_STEPS; i++) {
        uvs.set([i / AIM_STEPS, 0, i / AIM_STEPS, 1], i * 4);
        if (i < AIM_STEPS) indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      }
      geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array((AIM_STEPS + 1) * 6), 3));
      geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
      geometry.setIndex(indices);
      this.aimLine = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: fadeTexture(), color: 0xffe14d, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      this.aimLine.frustumCulled = false;
      this.aimLine.visible = false;
      this.aimLine.renderOrder = 3;
      scene.add(this.aimLine);
    }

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
    this.setGolferStyle("model");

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
    this.driveMarkers = null;
    disposeTree(this.courseGroup);
    this.scene.remove(this.courseGroup);
    this.courseGroup = new THREE.Group();
    this.terrain = terrain;
    const c = terrain.course;
    // Until a hole is being played, the first hole is where the detail goes.
    const first = c.holes[0];
    this.detailFocus = first ? [first.tee, ...first.centerline, first.pin] : [];
    this.sceneryKinds = [];
    this.crowdKinds = [];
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
    if (look.mountains.length > 0) this.buildMountains(look, g);
    else g.add(this.buildHorizon(look));
    // Land (or sea) beyond the course, so the edge of the playable terrain is never the edge of the world.
    const beyond = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: look.beyond, fog: false }));
    beyond.position.set(this.center.x, -9, this.center.z);
    g.add(beyond);
    g.add(this.buildTerrain(look));
    this.buildWater(look, g);
    this.buildPondPlants(g);
    this.landmarks = placeLandmarks(terrain);
    this.buildScenery(look, g);
    this.buildLandmarks(g);
    this.buildClouds(look, g);
    this.buildCrowd(g);
    this.setDetailFocus(this.detailFocus);
    this.buildPins(g);
    this.scene.add(g);
  }

  /**
   * Gradient sky dome: deeper overhead, hazy at the horizon, with the sun in it. The sun is drawn
   * lower than the light that falls on the course (about 18° up rather than 58°) on the same
   * bearing, so it can be seen from a golfer's eye height; around it the haze warms to the biome's
   * glow, strongest low down, a late-afternoon light. Everything here is per pixel on the one dome.
   */
  private buildSky(look: BiomeLook): THREE.Mesh {
    const geometry = new THREE.SphereGeometry(2200, 32, 16);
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
    const material = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false, depthWrite: false });
    const view = normalize(positionWorld.sub(cameraPosition));
    const toward = maxNode(dot(view, vec3(SKY_SUN.x, SKY_SUN.y, SKY_SUN.z)), 0);
    const low = clamp(view.y, 0, 1).oneMinus();
    // A wide warm wash low in the sun's half of the sky, a tighter glow, then the disc itself.
    const wash = pow(toward, 3).mul(pow(low, 3)).mul(0.42);
    const glow = pow(toward, 24).mul(0.5).add(pow(toward, 400).mul(0.35));
    const disc = smoothstep(float(0.99935), float(0.99975), toward);
    const glowColor = colorNode(new THREE.Color(look.glow));
    material.colorNode = vec4(
      mix(vertexColor().rgb, glowColor, clamp(wash.add(glow), 0, 0.85)).add(colorNode(new THREE.Color(0xfffaf0)).mul(disc)),
      1,
    );
    const sky = new THREE.Mesh(geometry, material);
    sky.position.set(this.center.x, -60, this.center.z);
    sky.renderOrder = -1;
    return sky;
  }

  /** A ring of distant ridges, dunes or mesas around the course, like a parallax backdrop. */
  /**
   * The far backdrop: the studio's mountain and ridge models stood in a ring well outside the
   * course, each turned side-on to the middle, sunk a little into the ground and tinted toward
   * the haze so they sit back in the distance.
   */
  private buildMountains(look: BiomeLook, group: THREE.Group): void {
    const haze = new THREE.Color(look.haze);
    const pieces = 11;
    // One texture and one material per model, shared by every piece that uses it.
    const materials = new Map<string, THREE.MeshLambertMaterial>();
    const materialFor = (name: string, skin: string): THREE.MeshLambertMaterial => {
      let material = materials.get(name);
      if (material) return material;
      const texture = new THREE.TextureLoader().load(skin);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.flipY = false;
      texture.anisotropy = 8;
      material = new THREE.MeshLambertMaterial({ fog: false });
      // Air between here and the hills: a light veil over all of it, thickening toward the foot so
      // the ridges rise out of the haze on the horizon instead of standing on it like cut-outs.
      const veil = smoothstep(float(160), float(-10), positionWorld.y).mul(0.5).add(0.12);
      material.colorNode = mix(textureNode(texture).rgb.mul(0.82), colorNode(haze), veil);
      material.emissive.copy(haze).multiplyScalar(0.22);
      materials.set(name, material);
      return material;
    };
    for (let i = 0; i < pieces; i++) {
      const kind = look.mountains[i % look.mountains.length]!;
      const model = BACKDROP_MODELS[kind.model];
      if (!model) continue;
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), materialFor(kind.model, model.skin));
      const wobble = ((Math.imul(i + 3, 2654435761) >>> 0) / 4294967296 - 0.5) * 2;
      const angle = (i / pieces) * Math.PI * 2 + wobble * 0.12;
      const radius = this.span / 2 + 760 + wobble * 110;
      const width = kind.width * (1 + wobble * 0.15);
      mesh.position.set(this.center.x + Math.sin(angle) * radius, -width * kind.sink, this.center.z + Math.cos(angle) * radius);
      mesh.rotation.y = angle + (i % 2 === 0 ? 0 : Math.PI);
      mesh.scale.setScalar(width);
      mesh.visible = false;
      mesh.frustumCulled = false;
      void loadPoseGeometry(model.mesh, 10000).then((geometry) => {
        mesh.geometry = geometry;
        mesh.visible = true;
      });
      group.add(mesh);
    }
  }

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

  /**
   * Clouds: soft cumulus with lit tops and flat grey bases, and long thin stratus low over the
   * horizon for depth. Each is one sprite with a painted texture (four of them, shared), so the
   * whole sky costs a handful of quads. Those on the sun's side pick up its warm glow, and the
   * lot drifts slowly round the course.
   */
  private buildClouds(look: BiomeLook, group: THREE.Group): void {
    const puffy = [0, 1, 2].map((seed) => smoothTexture(drawSoftCloud(seed, false)));
    const flat = smoothTexture(drawSoftCloud(7, true));
    const holder = new THREE.Group();
    holder.position.set(this.center.x, 0, this.center.z);
    const warm = new THREE.Color(look.glow);
    const sunX = SKY_SUN.x;
    const sunZ = SKY_SUN.z;
    const sunLen = Math.hypot(sunX, sunZ);
    const add = (texture: THREE.Texture, angle: number, radius: number, height: number, width: number, aspect: number, opacity: number): void => {
      const material = new THREE.SpriteMaterial({ map: texture, fog: false, transparent: true, depthWrite: false, opacity });
      // Toward the sun the cloud warms, up to halfway to the glow colour.
      const toward = Math.max(0, (Math.sin(angle) * sunX + Math.cos(angle) * sunZ) / sunLen);
      material.color.set(0xffffff).lerp(warm, toward * toward * 0.5);
      const sprite = new THREE.Sprite(material);
      sprite.scale.set(width, width * aspect, 1);
      sprite.position.set(Math.sin(angle) * radius, height, Math.cos(angle) * radius);
      holder.add(sprite);
    };
    for (let i = 0; i < look.clouds; i++) {
      const angle = (i / look.clouds) * Math.PI * 2 + i * 1.7;
      add(puffy[i % 3]!, angle, 520 + ((i * 197) % 620), 240 + ((i * 59) % 200), 240 + ((i * 83) % 200), 0.5, 0.96);
    }
    // Stratus: far out and low, where they layer against the mountains and the haze.
    const streaks = Math.max(2, Math.round(look.clouds * 0.6));
    for (let i = 0; i < streaks; i++) {
      const angle = (i / streaks) * Math.PI * 2 + 0.9 + i * 0.6;
      add(flat, angle, 1300 + ((i * 131) % 400), 150 + ((i * 41) % 90), 520 + ((i * 97) % 300), 0.16, 0.7);
    }
    this.clouds = holder;
    group.add(holder);
  }

  /**
   * Spectators: the studio's fifteen gallery models, stood two deep around the back and sides of
   * each green and behind each tee, each turned to face the play. Ordinary fans outnumber the
   * oddities (alien, knight, sasquatch and friends) three to one.
   */
  private buildCrowd(group: THREE.Group): void {
    const terrain = this.terrain;
    const spots: { x: number; y: number; z: number; turn: number }[] = [];
    let n = 0;
    const addRow = (cx: number, cz: number, tx: number, tz: number, width: number, focusX: number, focusZ: number): void => {
      const count = Math.round(width / 0.95);
      for (let i = 0; i < count; i++) {
        n += 1;
        const along = ((i + 0.5) / count - 0.5) * width;
        const jitter = (((n * 2654435761) >>> 0) / 4294967296 - 0.5) * 0.5;
        const x = cx + tx * along - tz * jitter;
        const z = cz + tz * along + tx * jitter;
        if (terrain.surface(x, z) !== SURFACE.ROUGH) continue;
        spots.push({ x, y: terrain.height(x, z) - 0.04, z, turn: Math.atan2(focusX - x, focusZ - z) });
      }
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
          r += 4.5 + row * 1.6;
          addRow(c.x + dx * r, c.z + dz * r, dz, -dx, 6.2, c.x, c.z);
        }
      }
      // A gallery behind the tee.
      const next = line[1] ?? hole.pin;
      const len = Math.hypot(next.x - hole.tee.x, next.z - hole.tee.z) || 1;
      const fx = (next.x - hole.tee.x) / len;
      const fz = (next.z - hole.tee.z) / len;
      for (let row = 0; row < 2; row++) {
        for (let k = -1; k <= 1; k++) {
          const back = 11 + row * 1.6;
          addRow(hole.tee.x - fx * back - fz * k * 6.2, hole.tee.z - fz * back + fx * k * 6.2, -fz, fx, 6.2, hole.tee.x, hole.tee.z);
        }
      }
    }

    this.crowdKinds = [];
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    SPECTATORS.forEach((kind, v) => {
      const mine = spots.filter((_, i) => CASTING[(Math.imul(i + 1, 2246822519) >>> 16) % CASTING.length] === v);
      if (mine.length === 0) return;
      const texture = new THREE.TextureLoader().load(kind.skin);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.flipY = false;
      const material = new THREE.MeshLambertMaterial({ map: texture });
      const meshes = kind.levels.map((url) => {
        const mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), material, mine.length);
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.visible = false;
        void loadPoseGeometry(url, 10000).then((geometry) => {
          mesh.geometry = geometry;
          mesh.visible = true;
        });
        group.add(mesh);
        return mesh;
      });
      const places = mine.map((spot, i) => {
        const height = kind.height * (0.94 + ((i * 29) % 13) / 100);
        q.setFromAxisAngle(up, spot.turn + (((i * 17) % 11) - 5) * 0.03);
        return { x: spot.x, z: spot.z, matrix: new THREE.Matrix4().compose(new THREE.Vector3(spot.x, spot.y, spot.z), q, new THREE.Vector3(height, height, height)) };
      });
      this.crowdKinds.push({ beat: v, meshes, places });
    });
    // A soft dark spot under every spectator, so nobody seems to float.
    const shadows = new THREE.InstancedMesh(
      new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: softDiscTexture(), color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false }),
      spots.length,
    );
    spots.forEach((spot, i) => {
      this.tmpMatrix.compose(new THREE.Vector3(spot.x + SHADOW_FALL.x * 0.12, spot.y + 0.06, spot.z + SHADOW_FALL.y * 0.12), q.identity(), new THREE.Vector3(0.42, 1, 0.42));
      shadows.setMatrixAt(i, this.tmpMatrix);
    });
    shadows.instanceMatrix.needsUpdate = true;
    shadows.frustumCulled = false;
    shadows.renderOrder = 1;
    group.add(shadows);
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

    // Four ground textures from the studio's set (art/source/ground), mixed by a map of which
    // surface is where. The map's fourth channel carries light and dark: mowing stripes and
    // broad patches of wear. A faint large-scale mottle hides the textures' repeat.
    const [map, firstCut] = this.surfaceMap();
    const layer = (ground: GroundLayer) =>
      textureNode(groundTile(ground.tile), uvNode().mul(width / ground.metres)).rgb.mul(colorNode(new THREE.Color(ground.tint)));
    const weights = textureNode(map, uvNode());
    const semiWeight = textureNode(firstCut, uvNode()).r;
    const sandSoft = weights.r.add(weights.g).add(weights.b).add(semiWeight).oneMinus().clamp();
    // The map blends every surface into the next across a metre. That suits grass growing into
    // longer grass, but a green and a bunker are cut: their edges are drawn crisp, along the line
    // where the map is half one and half the other, and the grasses share what is left.
    const greenWeight = smoothstep(0.42, 0.58, weights.b);
    const sandWeight = smoothstep(0.42, 0.58, sandSoft).mul(greenWeight.oneMinus());
    // The fairway and the first cut are mown lines too: cut crisp along the middle of the map's
    // ramp. Rough is left as it is, so the first cut grows into it a little more softly.
    const fairwayCut = smoothstep(0.36, 0.64, weights.g);
    const semiCut = smoothstep(0.36, 0.64, semiWeight);
    const grass = weights.r.add(fairwayCut).add(semiCut).max(0.001);
    const share = greenWeight.add(sandWeight).oneMinus().clamp().div(grass);
    const mottle = textureNode(grainTexture(), uvNode().mul(width / 47)).g.mul(0.24).add(0.88);
    // Up close, the grass gets blades: a fine texture of light and dark strokes, under a metre
    // across, faded in over the last 40 metres to the camera so it costs nothing to the eye far
    // off (and the mipmaps turn it to plain grey there anyway). Sand takes it as a finer grain.
    const toCamera = cameraPosition.sub(positionWorld);
    const near = smoothstep(float(48), float(6), length(toCamera));
    const blades = textureNode(bladeTexture(), positionWorld.xz.mul(1 / 0.9)).r;
    const grassy = sandWeight.oneMinus();
    // Greens are cut short: only a hint of blade there.
    const bladeLight = mix(float(1), blades.mul(0.55).add(0.72), near.mul(grassy.mul(0.85).add(0.15)).mul(greenWeight.mul(-0.6).add(1)));
    // Slopes darken a little, sand more than grass: a cheap stand-in for the soft shadow a real
    // slope sits in. It is what makes a bunker read as a hole, its face falling away under the lip.
    const steep = smoothstep(float(0.72), float(0.99), normalWorld.y).oneMinus();
    const slopeShade = float(1).sub(steep.mul(sandWeight.mul(0.3).add(0.18)));
    const material = new THREE.MeshLambertNodeMaterial();
    material.colorNode = vec4(
      layer(look.ground.rough)
        .mul(weights.r.mul(share))
        .add(layer(look.ground.fairway).mul(fairwayCut.mul(share)))
        .add(layer(look.ground.green).mul(greenWeight))
        .add(layer(look.ground.semi).mul(semiCut.mul(share)))
        .add(layer(look.ground.sand).mul(sandWeight))
        .mul(weights.a.mul(2))
        .mul(mottle)
        .mul(bladeLight)
        .mul(slopeShade),
      1,
    );
    // Sheen: grass seen at a low angle catches the light, so the turf brightens toward the distance
    // and over the brows of slopes facing away, the way a real fairway does. One dot product. It
    // brightens the grass's own colour rather than adding sky, so the green keeps its strength.
    const facing = clamp(dot(normalWorld, normalize(toCamera)), 0, 1).oneMinus();
    material.colorNode = material.colorNode.mul(pow(facing, 5).mul(grassy).mul(0.2).add(1));
    return new THREE.Mesh(geometry, material);
  }

  /**
   * The surface map, two texels per metre. Red, green and blue say how much of
   * the rough, fairway and green textures to show (what is left over is sand);
   * alpha is a brightness, one half meaning unchanged. Edges between surfaces
   * ramp across a metre along smooth curves (from distance fields), and the
   * ground's shader cuts them crisp along the middle of the ramp.
   */
  private surfaceMap(): [THREE.DataTexture, THREE.DataTexture] {
    const c = this.terrain.course;
    const scale = 2;
    const w = c.surfaceCols * scale;
    const h = c.surfaceRows * scale;
    const data = new Uint8Array(w * h * 4);
    const cutData = new Uint8Array(w * h * 4);
    // Surfaces are decided per 1 m cell, so drawn from the cells every edge is a staircase.
    // Near an edge, the texel instead asks the engine how far it is from the exact shapes behind
    // the cells (edgeDistances: bunker circles, green and fringe ellipses, tee boxes, fairway
    // bands), and draws each edge as the smooth line it really is. Away from edges, the cell will do.
    const cols = c.surfaceCols;
    const rows = c.surfaceRows;
    const cells = cols * rows;
    const surfaces = c.surfaces;
    const measure = c.spec ? edgeDistances(c.spec) : null;
    const distances: EdgeDistances = { sand: 0, green: 0, fringe: 0, tee: 0, fairway: 0, waste: 0 };
    // "Near an edge": within EDGE_REACH cells of a cell whose neighbour differs (which covers
    // the first cut's outer line, FIRST_CUT_METRES out from the short grass). Found by marking
    // the boundary cells, then widening the marks along rows and then along columns.
    let edgy: Uint8Array = new Uint8Array(cells);
    if (measure) {
      for (let i = 0; i < cells; i++) {
        const t = surfaces[i];
        const x = i % cols;
        if ((x > 0 && surfaces[i - 1] !== t) || (x < cols - 1 && surfaces[i + 1] !== t) || (i >= cols && surfaces[i - cols] !== t) || (i + cols < cells && surfaces[i + cols] !== t)) edgy[i] = 1;
      }
      const widen = (from: Uint8Array, step: number, count: number, length: number, stride: number): Uint8Array => {
        const to = new Uint8Array(cells);
        for (let line = 0; line < count; line++) {
          const start = line * stride;
          let last = -1e9;
          for (let k = 0; k < length; k++) {
            if (from[start + k * step]) last = k;
            if (k - last <= EDGE_REACH) to[start + k * step] = 1;
          }
          last = 1e9;
          for (let k = length - 1; k >= 0; k--) {
            if (from[start + k * step]) last = k;
            if (last - k <= EDGE_REACH) to[start + k * step] = 1;
          }
        }
        return to;
      };
      edgy = widen(widen(edgy, 1, rows, cols, cols), cols, cols, rows, 1);
    }
    const ramp = (distance: number): number => Math.min(1, Math.max(0, 0.5 + distance / EDGE_RAMP));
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
    const stripe = (t: number): number => Math.sin(t * Math.PI * 2);
    // [rough, fairway, green, brightness] for one surface at one spot.
    const out: [number, number, number, number] = [0, 0, 0, 0];
    let semi = 0;
    const add = (surface: number, mx: number, mz: number, weight: number, firstCut = false): void => {
      if (firstCut) {
        semi += weight;
        out[3] += (0.5 + (blotch(mx, mz, 9) - 0.5) * 0.1) * weight;
        return;
      }
      let layer = 3;
      let shade = 0.5;
      if (surface === SURFACE.FAIRWAY) {
        layer = 1;
        shade = 0.5 + stripe((mx + mz) / 14) * 0.07 + (blotch(mx, mz, 11) - 0.5) * 0.08;
      } else if (surface === SURFACE.TEE || surface === SURFACE.FRINGE) {
        layer = 1;
        shade = (surface === SURFACE.TEE ? 0.56 : 0.47) + (blotch(mx, mz, 7) - 0.5) * 0.06;
      } else if (surface === SURFACE.GREEN) {
        layer = 2;
        // An even, close-cut green: no mowing pattern, just the faint unevenness of real turf.
        shade = 0.52 + (blotch(mx, mz, 8) - 0.5) * 0.05;
      } else if (surface === SURFACE.SAND) {
        shade = 0.5 + (blotch(mx, mz, 14) - 0.5) * 0.1;
      } else {
        layer = 0;
        shade = (surface === SURFACE.OB ? 0.4 : surface === SURFACE.WATER ? 0.34 : 0.48) + (blotch(mx, mz, 9) - 0.5) * 0.16;
      }
      if (layer < 3) out[layer]! += weight;
      out[3] += shade * weight;
    };
    const index = (i: number, j: number): number => Math.min(c.surfaceRows - 1, Math.max(0, j)) * c.surfaceCols + Math.min(c.surfaceCols - 1, Math.max(0, i));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const mx = (x + 0.5) / scale;
        const mz = (y + 0.5) / scale;
        out[0] = out[1] = out[2] = out[3] = 0;
        semi = 0;
        const here = index(Math.floor(mx), Math.floor(mz));
        const cell = surfaces[here] ?? SURFACE.ROUGH;
        if (!measure || !edgy[here] || cell === SURFACE.WATER || cell === SURFACE.OB) {
          // Away from any edge (or in water or out of bounds, whose banks the water and the
          // boundary hide): the cell's own surface.
          // (Rough this far from any edge is beyond the first cut.)
          add(cell, mx, mz, 1);
        } else {
          // Near an edge: each surface covers the texel by how far inside its exact edge it is,
          // ramped over EDGE_RAMP metres, laid in the classifier's order (sand, green, fringe, tee,
          // fairway, desert waste), then the first cut and the rough.
          measure(c.originX + mx * c.surfaceCell, c.originZ + mz * c.surfaceCell, distances);
          let left = 1;
          const lay = (surface: number, cover: number, firstCut = false): void => {
            const weight = cover * left;
            if (weight <= 0) return;
            add(surface, mx, mz, weight, firstCut);
            left -= weight;
          };
          lay(SURFACE.SAND, ramp(distances.sand));
          lay(SURFACE.GREEN, ramp(distances.green));
          lay(SURFACE.FRINGE, ramp(distances.fringe));
          lay(SURFACE.TEE, ramp(distances.tee));
          lay(SURFACE.FAIRWAY, ramp(distances.fairway));
          lay(SURFACE.SAND, ramp(distances.waste));
          lay(SURFACE.ROUGH, ramp(Math.max(distances.fringe, distances.tee, distances.fairway) + FIRST_CUT_METRES), true);
          lay(SURFACE.ROUGH, 1);
        }
        const k = (y * w + x) * 4;
        cutData[k] = Math.round(semi * 255);
        cutData[k + 3] = 255;
        data[k] = Math.round(out[0] * 255);
        data[k + 1] = Math.round(out[1] * 255);
        data[k + 2] = Math.round(out[2] * 255);
        data[k + 3] = Math.round(Math.min(1, Math.max(0, out[3])) * 255);
      }
    }
    const texture = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 8;
    texture.needsUpdate = true;
    const cutTexture = new THREE.DataTexture(cutData, w, h, THREE.RGBAFormat);
    cutTexture.magFilter = THREE.LinearFilter;
    cutTexture.minFilter = THREE.LinearMipmapLinearFilter;
    cutTexture.generateMipmaps = true;
    cutTexture.anisotropy = 8;
    cutTexture.needsUpdate = true;
    return [texture, cutTexture];
  }

  /**
   * Ponds. Each sheet of water follows its pond's own irregular bank (the engine's pondReach) and
   * runs a little past it, so the ground itself cuts the shoreline. The surface is the studio's
   * water texture in two layers drifting across each other, deeper in the middle and paler in the
   * shallows, with more sky showing at a distance and the sun glinting off the ripples.
   */
  private buildWater(look: BiomeLook, group: THREE.Group): void {
    if (this.terrain.course.ponds.length === 0) return;
    const map = new THREE.TextureLoader().load(GROUND_TILES.water);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;

    const at = positionWorld.xz;
    const drift1 = vec2(time.mul(0.012), time.mul(0.007));
    const drift2 = vec2(time.mul(-0.008), time.mul(0.011));
    const a = textureNode(map, at.mul(0.06).add(drift1)).rgb;
    const b = textureNode(map, at.mul(0.041).add(drift2).add(vec2(0.37, 0.61))).rgb;
    // Where both layers are bright their ripple lines cross, which is what makes water shimmer.
    const surface = mix(a, b, 0.5).add(a.g.mul(b.g).sub(0.2).mul(0.5));
    const tilt = vec2(a.g.sub(b.g), a.b.sub(b.b)).mul(0.8);
    const normal = normalize(vec3(tilt.x, float(1), tilt.y));
    const view = normalize(cameraPosition.sub(positionWorld));
    // Schlick's fresnel: looking straight down you see into the water; at a low angle it turns
    // into a mirror of the sky. Capped short of a full mirror so the pond keeps its colour.
    const fresnel = pow(float(1).sub(clamp(dot(view, normal), 0, 1)), 5).mul(0.6).add(0.05);

    const tint = colorNode(new THREE.Color(look.water).lerp(new THREE.Color(0xffffff), 0.55));
    // The sky it mirrors: the dome's own gradient along the reflected ray (haze low, deep blue
    // high), with the low sun's warm glow laid across the ripples in a streak.
    const bounce = reflect(view.negate(), normal);
    const skyGradient = mix(colorNode(new THREE.Color(look.haze)), colorNode(new THREE.Color(look.skyTop)), clamp(bounce.y, 0, 1).sqrt());
    const sunward = maxNode(dot(bounce, vec3(SKY_SUN.x, SKY_SUN.y, SKY_SUN.z)), 0);
    const sky = skyGradient.add(colorNode(new THREE.Color(look.glow)).mul(pow(sunward, 18).mul(0.7)));
    // How far out from the middle of the pond: 0 at the centre, about 0.95 where the water meets the bank.
    const out = length(uvNode().sub(0.5)).mul(2);
    const depth = mix(float(0.62), float(1.12), smoothstep(0.3, 0.95, out));
    const shallows = smoothstep(0.82, 0.96, out).mul(0.22);
    const body = mix(surface.mul(tint).mul(depth), vec3(0.62, 0.93, 0.9), shallows);
    const sun = normalize(vec3(-0.5, 1, 0.35));
    const glint = pow(clamp(dot(normal, normalize(sun.add(view))), 0, 1), 160).mul(0.9);

    // Solid, not see-through: a see-through surface is painted after everything else and went over the ball and its tracer.
    const material = new THREE.MeshBasicNodeMaterial();
    material.colorNode = vec4(mix(body, sky, fresnel).add(glint), 1);
    const SPOKES = 96;
    const OVER = 1.06;
    for (const pond of this.terrain.course.ponds) {
      const positions = new Float32Array((SPOKES + 1) * 3);
      const uvs = new Float32Array((SPOKES + 1) * 2);
      const indices: number[] = [];
      uvs.set([0.5, 0.5], 0);
      for (let i = 0; i < SPOKES; i++) {
        const angle = (i / SPOKES) * Math.PI * 2;
        const ux = Math.cos(angle);
        const uz = Math.sin(angle);
        const reach = pondReach(pond, ux, uz) * OVER;
        positions.set([ux * pond.rx * reach, 0, uz * pond.rz * reach], (i + 1) * 3);
        uvs.set([0.5 + ux * 0.5, 0.5 + uz * 0.5], (i + 1) * 2);
        indices.push(0, 1 + ((i + 1) % SPOKES), 1 + i);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
      geometry.setIndex(indices);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(pond.x, pond.level, pond.z);
      group.add(mesh);
    }
  }

  private sceneryKinds: { meshes: THREE.InstancedMesh[]; places: { x: number; z: number; matrices: THREE.Matrix4[]; tone: THREE.Color }[] }[] = [];
  private detailFocus: { x: number; z: number }[] = [];

  /**
   * Says where the action is: the line of the hole being played. Scenery near that line is drawn
   * from the studio's models at full detail, scenery further off from lighter copies of the same
   * models, and the far distance from the lightest. One tree is always exactly one of the three.
   */
  setDetailFocus(line: { x: number; z: number }[]): void {
    this.detailFocus = line;
    const near = SceneView.detail === "low" ? -1 : 75;
    const middle = SceneView.detail === "low" ? -1 : 230;
    for (const kind of this.sceneryKinds) {
      const counts = kind.meshes.map(() => 0);
      for (const place of kind.places) {
        let d = Infinity;
        for (let i = 0; i + 1 < line.length; i++) d = Math.min(d, segmentGap(place.x, place.z, line[i]!, line[i + 1]!));
        if (line.length === 1) d = Math.hypot(place.x - line[0]!.x, place.z - line[0]!.z);
        const level = Math.min(kind.meshes.length - 1, d < near ? 0 : d < middle ? 1 : 2);
        const mesh = kind.meshes[level]!;
        for (const matrix of place.matrices) {
          mesh.setMatrixAt(counts[level]!, matrix);
          mesh.setColorAt(counts[level]!, place.tone);
          counts[level]! += 1;
        }
      }
      kind.meshes.forEach((mesh, level) => {
        mesh.count = counts[level]!;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      });
    }
    // The gallery: the studio's models as supplied around the hole in play, lighter copies everywhere else.
    const close = SceneView.detail === "low" ? -1 : 120;
    for (const kind of this.crowdKinds) {
      const counts = kind.meshes.map(() => 0);
      for (const place of kind.places) {
        let d = Infinity;
        for (let i = 0; i + 1 < line.length; i++) d = Math.min(d, segmentGap(place.x, place.z, line[i]!, line[i + 1]!));
        const level = Math.min(kind.meshes.length - 1, d < close ? 0 : 1);
        kind.meshes[level]!.setMatrixAt(counts[level]!, place.matrix);
        counts[level]! += 1;
      }
      kind.meshes.forEach((mesh, level) => {
        mesh.count = counts[level]!;
        mesh.instanceMatrix.needsUpdate = true;
      });
    }
  }

  /** "high" draws nearby scenery at full detail; "low" uses the lightest models everywhere (for slow machines and tests). */
  static detail: "high" | "low" = "high";

  /**
   * Life at the water's edge, from the studio's models: cattails and reeds stand in clumps along
   * each bank, and lily pads float a little way out. Where they go comes from the pond itself, so
   * a course always looks the same.
   */
  private buildPondPlants(group: THREE.Group): void {
    const ponds = this.terrain.course.ponds;
    if (ponds.length === 0) return;
    const up = new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion();
    const frac = (v: number): number => v - Math.floor(v);
    const kinds: { shape: string; each: number; place: (pond: (typeof ponds)[number], p: number, k: number) => THREE.Matrix4 }[] = [
      {
        shape: "cattails",
        each: 6,
        place: (pond, p, k) => this.bankPlant(pond, (frac(p * 0.37 + Math.floor(k / 3) * 0.41) + (k % 3) * 0.012) * Math.PI * 2, 1.0 + (k % 3) * 0.02, 1.5 + frac(k * 0.61 + p * 0.2) * 0.6, k * 1.7, up, q),
      },
      {
        shape: "reeds",
        each: 6,
        place: (pond, p, k) => this.bankPlant(pond, (frac(p * 0.37 + 0.2 + Math.floor(k / 3) * 0.47) + (k % 3) * 0.014) * Math.PI * 2, 1.01 + (k % 3) * 0.02, 1.1 + frac(k * 0.37 + p * 0.5) * 0.5, k * 2.3, up, q),
      },
      {
        shape: "lily",
        each: 4,
        place: (pond, p, k) => {
          const angle = frac(p * 0.53 + k * 0.29 + 0.1) * Math.PI * 2;
          const reach = pondReach(pond, Math.cos(angle), Math.sin(angle)) * (0.55 + frac(k * 0.71) * 0.3);
          const wide = 1.7 + frac(k * 0.43 + p * 0.3) * 0.9;
          q.setFromAxisAngle(up, k * 1.9);
          return this.tmpMatrix.compose(new THREE.Vector3(pond.x + Math.cos(angle) * pond.rx * reach, pond.level - 0.02, pond.z + Math.sin(angle) * pond.rz * reach), q, new THREE.Vector3(wide, wide * 0.6, wide));
        },
      },
    ];
    for (const kind of kinds) {
      const model = SCENERY_MODELS[kind.shape];
      if (!model) continue;
      const texture = new THREE.TextureLoader().load(model.skin);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.flipY = false;
      const mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ map: texture, side: THREE.DoubleSide }), ponds.length * kind.each);
      mesh.visible = false;
      mesh.frustumCulled = false;
      ponds.forEach((pond, p) => {
        for (let k = 0; k < kind.each; k++) mesh.setMatrixAt(p * kind.each + k, kind.place(pond, p, k));
      });
      mesh.instanceMatrix.needsUpdate = true;
      void loadPoseGeometry(model.mesh, 10000).then((geometry) => {
        mesh.geometry = geometry;
        mesh.visible = true;
      });
      group.add(mesh);
    }
  }

  /** Where a plant stands on a pond's bank: at `share` of the way out to the bank in the direction `angle`, `tall` metres high. */
  private bankPlant(pond: { x: number; z: number; rx: number; rz: number; level: number; shape: readonly [number, number, number, number] }, angle: number, share: number, tall: number, turn: number, up: THREE.Vector3, q: THREE.Quaternion): THREE.Matrix4 {
    const reach = pondReach(pond, Math.cos(angle), Math.sin(angle)) * share;
    const x = pond.x + Math.cos(angle) * pond.rx * reach;
    const z = pond.z + Math.sin(angle) * pond.rz * reach;
    q.setFromAxisAngle(up, turn);
    return this.tmpMatrix.compose(new THREE.Vector3(x, Math.min(this.terrain.height(x, z), pond.level + 0.1) - 0.12, z), q, new THREE.Vector3(tall, tall, tall));
  }

  /**
   * Scenery is simple 3D models (stand-ins until the studio's arrive): a few
   * shapes per biome, instanced across the course with small differences in
   * size, turn and tone, each with a soft shadow on the ground.
   */
  private buildScenery(look: BiomeLook, group: THREE.Group): void {
    this.woodsCount = 0;
    this.flowerCount = 0;
    const trees = this.terrain.course.trees;
    if (trees.length === 0 || look.scenery.length === 0) return;
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const shadows = new THREE.InstancedMesh(
      new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: softDiscTexture(), color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }),
      trees.length,
    );
    let shadowCount = 0;
    this.sceneryKinds = [];
    // What stands where, and how tall, comes from the engine's plant table: the same table the
    // ball is tested against, so a tree is drawn exactly where it can be hit.
    const plants = plantsOf(this.terrain.course.biome);
    look.scenery.forEach((styling, v) => {
      const plant = plants[v];
      const kind = plant ? { ...styling, shape: plant.shape, height: plant.height } : styling;
      // (None grows through a landmark: trees on a building's plot are left out.)
      const all = trees.filter((tree, i) => i % look.scenery.length === v && !this.landmarks.some((m) => m.y === null && Math.hypot(m.x - tree.x, m.z - tree.z) < m.clear + 3));
      // About half of a kind is drawn from its stand-ins, each tree always the same one.
      const standIn = STAND_INS[kind.shape];
      const others = standIn ? familyOf(standIn.family) : [];
      const pick = (tree: { x: number; z: number }): number => {
        const roll = (Math.imul(Math.round(tree.x * 7.3) ^ Math.imul(Math.round(tree.z * 3.1), 40503), 2654435761) >>> 0) % 1000;
        return others.length === 0 || roll < 500 ? -1 : roll % others.length;
      };
      for (let which = -1; which < others.length; which++) {
      const mine = all.filter((tree) => pick(tree) === which);
      if (mine.length === 0) continue;
      const shape = which < 0 ? kind.shape : others[which]!;
      const squeeze = which < 0 ? 1 : standIn!.squeeze;
      // Studio models are loaded and textured, at up to three levels of detail; the rest are stand-ins built in code.
      const model = SCENERY_MODELS[shape];
      const copies = model && kind.flat && which < 0 ? 2 : 1;
      let meshes: THREE.InstancedMesh[];
      if (model) {
        const material = this.sceneryMaterial(model.skin);
        meshes = model.levels.map((url) => {
          const made = new THREE.InstancedMesh(new THREE.BufferGeometry(), material, mine.length * copies);
          made.visible = false;
          made.count = 0;
          void loadPoseGeometry(url, 10000).then((geometry) => {
            made.geometry = geometry;
            made.visible = true;
          });
          return made;
        });
      } else {
        meshes = [new THREE.InstancedMesh(sceneryGeometry(kind.shape as SceneryShape), new THREE.MeshLambertMaterial({ vertexColors: true }), mine.length)];
        meshes[0]!.count = 0;
      }
      const places: { x: number; z: number; matrices: THREE.Matrix4[]; tone: THREE.Color }[] = [];
      mine.forEach((tree, i) => {
        // Mixed sizes: trees from two-thirds to nearly one and a half times their kind's height,
        // so a stand looks grown rather than planted; shrubs vary less.
        const roll = ((Math.imul(i + 7, 2654435761) >>> 0) % 1000) / 1000;
        const vary = kind.height > 0.5 ? 0.65 + roll * 0.8 : 0.85 + roll * 0.3;
        const height = tree.height * kind.height * vary;
        const ground = this.terrain.height(tree.x, tree.z);
        const wide = model ? height * squeeze : height * (0.85 + ((i * 37) % 30) / 100);
        q.setFromAxisAngle(up, (i * 2.399) % (Math.PI * 2));
        const matrices = [new THREE.Matrix4().compose(new THREE.Vector3(tree.x, ground - 0.15, tree.z), q, new THREE.Vector3(wide, height, wide))];
        const tone = 0.82 + ((i * 53) % 36) / 100;
        if (copies === 2) {
          // A second copy at right angles, so a thin model has body from every side.
          q.setFromAxisAngle(up, ((i * 2.399) % (Math.PI * 2)) + Math.PI / 2);
          matrices.push(new THREE.Matrix4().compose(new THREE.Vector3(tree.x, ground - 0.15, tree.z), q, new THREE.Vector3(wide, height, wide)));
        }
        places.push({ x: tree.x, z: tree.z, matrices, tone: new THREE.Color(tone, tone, tone * 0.96) });
        // The sun is to the west and a little south, so shadows fall east and north.
        const reach = wide * kind.shade;
        this.tmpMatrix.compose(new THREE.Vector3(tree.x + reach * 0.35, ground + 0.07, tree.z - reach * 0.2), q.identity(), new THREE.Vector3(reach, 1, reach * 0.8));
        shadows.setMatrixAt(shadowCount++, this.tmpMatrix);
      });
      for (const mesh of meshes) {
        mesh.frustumCulled = false;
        group.add(mesh);
      }
      this.sceneryKinds.push({ meshes, places });
      }
    });
    this.buildWoods(look, group);
    this.buildTeeFlowers(group);
    this.setDetailFocus(this.detailFocus);
    shadows.count = shadowCount;
    shadows.instanceMatrix.needsUpdate = true;
    shadows.frustumCulled = false;
    shadows.renderOrder = 1;
    group.add(shadows);
  }

  /** One material per texture, shared by every model drawn with it. */
  private sceneryMaterials = new Map<string, THREE.MeshLambertNodeMaterial>();

  /**
   * Soft shading: the tree darkens toward its foot and the underside of its crown, as a real one
   * sits in its own shade, and the crown sways a little in the breeze, the top most, each tree on
   * its own beat. Both in the shader, so they cost nothing per frame. Leaves cut out of a .webp
   * texture are cut out here too.
   */
  private sceneryMaterial(skin: string): THREE.MeshLambertNodeMaterial {
    const known = this.sceneryMaterials.get(skin);
    if (known) return known;
    const texture = new THREE.TextureLoader().load(skin);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = false;
    texture.anisotropy = 4;
    const material = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide });
    // (positionGeometry is the model's own, 0 at the foot to 1 at the top; positionLocal has
    // already been placed by the instance, in metres, so the sway is added in metres.)
    const rise = positionGeometry.y;
    const picture = textureNode(texture, uvNode());
    material.colorNode = picture.rgb.mul(mix(float(0.58), float(1.04), smoothstep(float(0.05), float(0.9), rise)));
    if (skin.includes(".webp") || skin.startsWith("data:image/webp")) {
      material.opacityNode = picture.a;
      material.alphaTest = 0.5;
    }
    const sway = sin(time.mul(1.25).add(float(instanceIndex).mul(1.7))).mul(rise.mul(rise)).mul(0.22);
    material.positionNode = positionLocal.add(vec3(sway, 0, sway.mul(0.6)));
    this.sceneryMaterials.set(skin, material);
    return material;
  }

  /** Draws `count` copies of a scenery model, at each of its levels of detail (filled by setDetailFocus). */
  private sceneryMeshes(name: string, count: number): THREE.InstancedMesh[] {
    const model = SCENERY_MODELS[name]!;
    const material = this.sceneryMaterial(model.skin);
    return model.levels.map((url) => {
      const made = new THREE.InstancedMesh(new THREE.BufferGeometry(), material, count);
      made.visible = false;
      made.count = 0;
      made.frustumCulled = false;
      void loadPoseGeometry(url, 10000).then((geometry) => {
        made.geometry = geometry;
        made.visible = true;
      });
      return made;
    });
  }

  /**
   * More trees: woods all round the outside of the course, past its edge where no ball is in play,
   * on a strip of woodland floor that runs on from the course's own ground. Presentation only:
   * the ball never meets them (it is out of bounds before it gets there). Placed from the course's
   * size alone, so a course always has the same woods. None by the sea.
   */
  private buildWoods(look: BiomeLook, group: THREE.Group): void {
    this.woodsCount = 0;
    const course = this.terrain.course;
    const woods = WOODS[course.biome];
    if (!woods) return;
    const minX = course.originX;
    const minZ = course.originZ;
    const maxX = minX + (course.cols - 1) * course.cell;
    const maxZ = minZ + (course.rows - 1) * course.cell;
    const DEEP = 110;
    const edgeHeight = (x: number, z: number): number => this.terrain.height(Math.min(maxX, Math.max(minX, x)), Math.min(maxZ, Math.max(minZ, z)));
    // How far outside the course a point is (0 on its edge), and the floor there: the edge's own
    // height, easing down toward the land beyond.
    const outside = (x: number, z: number): number => Math.hypot(Math.max(minX - x, 0, x - maxX), Math.max(minZ - z, 0, z - maxZ));
    const floor = (x: number, z: number): number => edgeHeight(x, z) - Math.min(1, outside(x, z) / DEEP) * 3 - 0.05;

    // The woodland floor: a band round the course, sampled every 10 m, overlapping the edge a little.
    const ring: number[] = [];
    const corners: [number, number][] = [];
    const step = 10;
    const walk = (ax: number, az: number, bx: number, bz: number): void => {
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / step));
      for (let k = 0; k < n; k++) corners.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
    };
    walk(minX, minZ, maxX, minZ);
    walk(maxX, minZ, maxX, maxZ);
    walk(maxX, maxZ, minX, maxZ);
    walk(minX, maxZ, minX, minZ);
    const rings = [-2, 20, 50, DEEP];
    for (const [x, z] of corners) {
      // Straight out from the edge (diagonally at the corners, so the band fans round them).
      const ox = x < minX + 0.01 ? -1 : x > maxX - 0.01 ? 1 : 0;
      const oz = z < minZ + 0.01 ? -1 : z > maxZ - 0.01 ? 1 : 0;
      const len = Math.hypot(ox, oz) || 1;
      for (const r of rings) ring.push(x + (ox / len) * r, 0, z + (oz / len) * r);
    }
    const per = rings.length;
    const positions = new Float32Array(ring.length);
    for (let i = 0; i < ring.length; i += 3) {
      positions[i] = ring[i]!;
      positions[i + 2] = ring[i + 2]!;
      // (The inner edge tucks just under the course's own ground.)
      positions[i + 1] = (i / 3) % per === 0 ? edgeHeight(ring[i]!, ring[i + 2]!) - 0.08 : floor(ring[i]!, ring[i + 2]!);
    }
    const index: number[] = [];
    const n = corners.length;
    for (let a = 0; a < n; a++) {
      const b = (a + 1) % n;
      for (let r = 0; r + 1 < per; r++) index.push(a * per + r, b * per + r, a * per + r + 1, b * per + r, b * per + r + 1, a * per + r + 1);
    }
    // Coloured from the course's own out-of-bounds ground at the edge to the land beyond at the far side.
    const [dark, light] = look.tones[SURFACE.OB] ?? [[60, 90, 50], [80, 110, 60]];
    const edge = new THREE.Color().setRGB((dark[0]! + light[0]!) / 510, (dark[1]! + light[1]!) / 510, (dark[2]! + light[2]!) / 510, THREE.SRGBColorSpace);
    const far = new THREE.Color(look.beyond);
    const colours = new Float32Array(positions.length);
    for (let v = 0; v < positions.length / 3; v++) {
      const c = edge.clone().lerp(far, rings[v % per]! <= 0 ? 0 : Math.min(1, rings[v % per]! / DEEP) ** 0.7);
      colours.set([c.r, c.g, c.b], v * 3);
    }
    const floorGeometry = new THREE.BufferGeometry();
    floorGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    floorGeometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    floorGeometry.setIndex(index);
    floorGeometry.computeVertexNormals();
    const floorMesh = new THREE.Mesh(floorGeometry, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    group.add(floorMesh);

    // The trees: a jittered grid over the band, thinning out with distance; fewer on slow machines.
    const random = (k: number): number => ((Math.imul(k + 11, 2654435761) >>> 0) % 100000) / 100000;
    const spacing = woods.spacing * (SceneView.detail === "low" ? 1.6 : 1);
    const total = woods.trees.reduce((sum, t) => sum + t.weight, 0);
    const byName = new Map<string, { x: number; z: number; matrices: THREE.Matrix4[]; tone: THREE.Color }[]>();
    const up = new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion();
    let k = 0;
    for (let x = minX - DEEP; x <= maxX + DEEP; x += spacing) {
      for (let z = minZ - DEEP; z <= maxZ + DEEP; z += spacing) {
        k++;
        const px = x + (random(k * 3) - 0.5) * spacing * 0.9;
        const pz = z + (random(k * 3 + 1) - 0.5) * spacing * 0.9;
        const out = outside(px, pz);
        // Past the edge (and a little clear of it), thinning toward the far side of the band.
        if (out < 4 || out > DEEP - 6 || random(k * 3 + 2) < (out / DEEP) * 0.5) continue;
        let roll = random(k * 7 + 5) * total;
        const kind = woods.trees.find((t) => (roll -= t.weight) < 0) ?? woods.trees[0]!;
        const family = familyOf(kind.family);
        if (family.length === 0) continue;
        const name = family[Math.floor(random(k * 13 + 3) * family.length)]!;
        const tall = kind.tall[0] + random(k * 17 + 1) * (kind.tall[1] - kind.tall[0]);
        q.setFromAxisAngle(up, random(k * 19) * Math.PI * 2);
        const tone = 0.8 + random(k * 23) * 0.3;
        const list = byName.get(name) ?? [];
        list.push({ x: px, z: pz, matrices: [new THREE.Matrix4().compose(new THREE.Vector3(px, floor(px, pz) - 0.2, pz), q, new THREE.Vector3(tall, tall, tall))], tone: new THREE.Color(tone, tone, tone * 0.96) });
        byName.set(name, list);
      }
    }
    for (const [name, places] of byName) {
      const meshes = this.sceneryMeshes(name, places.length);
      for (const mesh of meshes) group.add(mesh);
      this.sceneryKinds.push({ meshes, places });
    }
    this.woodsCount = [...byName.values()].reduce((sum, list) => sum + list.length, 0);
  }

  /** How many trees stand in the woods round the course (for tests). */
  woodsCount = 0;

  /**
   * Flowers round the tee boxes, a few clumps at the sides and back of each, just off the tee:
   * presentation only (a ball rolls through them as it would long grass). Parkland only.
   */
  /** How many flowers stand round the tees (for tests). */
  flowerCount = 0;

  private buildTeeFlowers(group: THREE.Group): void {
    const course = this.terrain.course;
    if (course.biome !== "parkland") return;
    const family = familyOf("qflower");
    if (family.length === 0) return;
    const byName = new Map<string, { x: number; z: number; matrices: THREE.Matrix4[]; tone: THREE.Color }[]>();
    const up = new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion();
    course.holes.forEach((hole, h) => {
      // Which way the tee faces: toward the first point of the route well clear of the tee itself.
      const next = hole.centerline.find((p) => Math.hypot(p.x - hole.tee.x, p.z - hole.tee.z) > 10) ?? hole.greenCenter;
      const d = Math.hypot(next.x - hole.tee.x, next.z - hole.tee.z) || 1;
      const fx = (next.x - hole.tee.x) / d;
      const fz = (next.z - hole.tee.z) / d;
      // Round the back half of the tee, from one side to the other.
      for (let c = 0; c < 7; c++) {
        const angle = Math.PI / 2 + (c / 6) * Math.PI + Math.sin(h * 3.1 + c) * 0.12;
        const dx = fx * Math.cos(angle) - fz * Math.sin(angle);
        const dz = fx * Math.sin(angle) + fz * Math.cos(angle);
        // Out past the edge of the tee box, then a step more.
        let r = 3;
        while (r < 30 && this.terrain.surface(hole.tee.x + dx * r, hole.tee.z + dz * r) === SURFACE.TEE) r += 0.5;
        r += 1.6 + ((h * 7 + c * 3) % 5) * 0.25;
        for (let m = 0; m < 3; m++) {
          const x = hole.tee.x + dx * r + Math.cos(c * 2.1 + m * 2.4) * 0.7;
          const z = hole.tee.z + dz * r + Math.sin(c * 2.1 + m * 2.4) * 0.7;
          if (this.terrain.surface(x, z) !== SURFACE.ROUGH) continue;
          const name = family[(h * 5 + c * 2 + m) % family.length]!;
          const tall = 0.45 + ((h + c + m) % 4) * 0.08;
          q.setFromAxisAngle(up, c * 1.7 + m);
          const list = byName.get(name) ?? [];
          list.push({ x, z, matrices: [new THREE.Matrix4().compose(new THREE.Vector3(x, this.terrain.height(x, z) - 0.04, z), q, new THREE.Vector3(tall, tall, tall))], tone: new THREE.Color(1, 1, 1) });
          byName.set(name, list);
        }
      }
    });
    this.flowerCount = [...byName.values()].reduce((sum, list) => sum + list.length, 0);
    for (const [name, places] of byName) {
      const meshes = this.sceneryMeshes(name, places.length);
      for (const mesh of meshes) group.add(mesh);
      this.sceneryKinds.push({ meshes, places });
    }
  }

  /** This course's landmarks (see landmarks.ts), and the meshes standing for them. */
  landmarks: Landmark[] = [];
  private landmarkMeshes: { mark: Landmark; mesh: THREE.Mesh; ground: number }[] = [];

  /**
   * The studio's buildings and creatures round the course: each a textured model, stood on its
   * plot (sunk to the lowest ground under it, so no corner floats) with a soft shadow, or set
   * in the air or out at sea. Presentation only (see landmarks.ts).
   */
  private buildLandmarks(group: THREE.Group): void {
    this.landmarkMeshes = [];
    const materials = new Map<string, THREE.MeshLambertMaterial>();
    for (const mark of this.landmarks) {
      const model = LANDMARK_MODELS[mark.kind];
      if (!model) continue;
      let material = materials.get(mark.kind);
      if (!material) {
        const texture = new THREE.TextureLoader().load(model.skin);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.flipY = false;
        texture.anisotropy = 4;
        material = new THREE.MeshLambertMaterial({ map: texture, side: THREE.DoubleSide });
        materials.set(mark.kind, material);
      }
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
      mesh.visible = false;
      void loadPoseGeometry(model.mesh, 10000).then((geometry) => {
        mesh.geometry = geometry;
        mesh.visible = true;
      });
      let ground = mark.y ?? Infinity;
      if (mark.y === null) {
        // The lowest ground under its plot, less a little, so it stands in the turf on a slope.
        for (let k = 0; k <= 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const r = k === 8 ? 0 : mark.clear * 0.8;
          ground = Math.min(ground, this.terrain.height(mark.x + Math.cos(a) * r, mark.z + Math.sin(a) * r));
        }
        ground -= 0.15;
        const shadow = new THREE.Mesh(
          new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ map: softDiscTexture(), color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false }),
        );
        const reach = mark.clear * 1.25;
        shadow.scale.set(reach, 1, reach * 0.85);
        shadow.position.set(mark.x + reach * 0.2, this.terrain.height(mark.x, mark.z) + 0.08, mark.z - reach * 0.12);
        shadow.renderOrder = 1;
        group.add(shadow);
      }
      mesh.position.set(mark.x, ground, mark.z);
      mesh.rotation.set(0, mark.yaw, 0, "YXZ");
      mesh.scale.setScalar(mark.size);
      group.add(mesh);
      this.landmarkMeshes.push({ mark, mesh, ground });
    }
    this.moveLandmarks();
  }

  /**
   * The creatures that move: the pterodactyl wheels round the course on a long bank, the UFO
   * hangs and turns, and Nessie drifts along the shore, sinking out of sight and coming back.
   */
  private moveLandmarks(): void {
    const t = this.landmarkTime ?? this.crowdClock;
    for (const { mark, mesh, ground } of this.landmarkMeshes) {
      if (mark.motion === "circle") {
        const a = (t / 55) * Math.PI * 2;
        const r = 170;
        mesh.position.set(mark.x + Math.sin(a) * r, ground + Math.sin(t * 0.31) * 6, mark.z + Math.cos(a) * r);
        // Heading along the circle (front is +z), banked into the turn.
        mesh.rotation.set(0, a + Math.PI / 2, -0.32, "YXZ");
      } else if (mark.motion === "hover") {
        mesh.position.y = ground + Math.sin(t * 0.8) * 3;
        mesh.rotation.set(0.06 * Math.sin(t * 0.5), mark.yaw + t * 0.5, 0, "YXZ");
      } else if (mark.motion === "swim") {
        // Up for a while, then down: a full cycle every 50 s, out of sight for about a third of it.
        const up = Math.min(1, Math.max(0, 0.5 + Math.sin((t / 50) * Math.PI * 2) * 0.9));
        const along = Math.sin(t * 0.02) * 50;
        mesh.position.set(mark.x + Math.cos(mark.yaw) * along, ground - (1 - up) * mark.size * 1.1 + Math.sin(t * 0.9) * 0.25, mark.z - Math.sin(mark.yaw) * along);
        mesh.visible = up > 0.01 && mesh.geometry.getAttribute("position") !== undefined;
      }
    }
  }

  /** For a test picture: holds the moving landmarks at this moment (seconds), or null to let them move. */
  landmarkTime: number | null = null;

  /** Where the i-th landmark is now, its size, and the way it faces (for a test camera), or null. */
  landmarkAt(i: number): { x: number; y: number; z: number; size: number; yaw: number; kind: string } | null {
    const entry = this.landmarkMeshes[i];
    if (!entry) return null;
    return { x: entry.mesh.position.x, y: entry.mesh.position.y, z: entry.mesh.position.z, size: entry.mark.size, yaw: entry.mark.yaw, kind: entry.mark.kind };
  }

  /**
   * A one-metre grid draped over a green, following every rise and fall, for reading putts.
   * Lines are drawn only where the ground is green or fringe.
   */
  private buildGreenGrid(cx: number, cz: number): THREE.LineSegments {
    const terrain = this.terrain;
    const points: number[] = [];
    const colors: number[] = [];
    const flow: number[] = [];
    const reach = 26;
    const step = 0.5;
    const onGreen = (x: number, z: number): boolean => {
      const surface = terrain.surface(x, z);
      return surface === SURFACE.GREEN || surface === SURFACE.FRINGE;
    };
    const x0 = Math.round(cx);
    const z0 = Math.round(cz);
    // Lines every 2 m: enough to read the slope, light enough not to crowd the putt's own line.
    for (let k = -reach; k <= reach; k += 2) {
      for (let t = -reach; t < reach; t += step) {
        // One piece of a line running east-west, and one running north-south.
        for (const [ax, az, bx, bz] of [
          [x0 + t, z0 + k, x0 + t + step, z0 + k],
          [x0 + k, z0 + t, x0 + k, z0 + t + step],
        ] as const) {
          if (!onGreen(ax, az) || !onGreen(bx, bz)) continue;
          const ay = terrain.height(ax, az) + 0.035;
          const by = terrain.height(bx, bz) + 0.035;
          points.push(ax, ay, az, bx, by, bz);
          // "Ant trails": where this piece of line runs downhill, a bead travels along it from the
          // high end to the low end, faster the steeper it is.
          const fall = Math.abs(ay - by) / step;
          if (fall > 0.004) {
            const speed = Math.min(2.4, fall * 34);
            if (ay > by) flow.push(ax, ay, az, bx, by, bz, speed, (flow.length * 0.37) % 1);
            else flow.push(bx, by, bz, ax, ay, az, speed, (flow.length * 0.37) % 1);
          }
          // Colour by how steep the green is here: pale blue where flat, through yellow, to red where it breaks hard.
          const mx = (ax + bx) / 2;
          const mz = (az + bz) / 2;
          const slope = Math.hypot(terrain.height(mx + 0.5, mz) - terrain.height(mx - 0.5, mz), terrain.height(mx, mz + 0.5) - terrain.height(mx, mz - 0.5));
          const t = Math.min(1, slope / 0.05);
          const r = t < 0.5 ? 0.62 + t * 0.76 : 1;
          const g = t < 0.5 ? 0.91 : 0.91 - (t - 0.5) * 1.5;
          const b = t < 0.5 ? 1 - t * 1.6 : 0.2;
          colors.push(r, g, b, r, g, b);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.3, depthWrite: false }));
    lines.frustumCulled = false;
    lines.renderOrder = 2;
    const beadCount = flow.length / 8;
    if (beadCount > 0) {
      const beads = new THREE.InstancedMesh(new THREE.CircleGeometry(0.026, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }), beadCount);
      beads.frustumCulled = false;
      beads.renderOrder = 3;
      beads.userData.flow = Float32Array.from(flow);
      const identity = new THREE.Matrix4();
      for (let i = 0; i < beadCount; i++) beads.setMatrixAt(i, identity);
      lines.add(beads);
    }
    return lines;
  }

  /** Shows the putting grid on the green whose pin is at (x, z), or hides every grid. */
  setGreenGrid(x: number, z: number, visible: boolean): void {
    for (const entry of this.greenGrids) entry.grid.visible = visible && Math.hypot(entry.x - x, entry.z - z) < 1;
  }

  /**
   * The light rising out of the hole being played: the target, in place of a flagstick, from the
   * tee to the last putt. Hidden (visible false) in menus and in challenges with no cup.
   */
  setCup(x: number, z: number, visible: boolean): void {
    const beam = this.holeBeam();
    beam.visible = visible;
    if (visible && (beam.position.x !== x || beam.position.z !== z)) beam.position.set(x, this.terrain.height(x, z), z);
  }

  /** The cup light's colour, or "rainbow" to cycle through every colour. */
  setCupLight(color: string): void {
    this.cupRainbow = color === "rainbow";
    if (!this.cupRainbow) (this.holeBeam().material as THREE.MeshBasicMaterial).color.set(color);
  }

  private cupRainbow = false;

  /** A cup in every hole, and a pair of the studio's tee posts either side of every tee. */
  private buildPins(group: THREE.Group): void {
    this.pins = [];
    this.greenGrids = [];
    for (const hole of this.terrain.course.holes) {
      const grid = this.buildGreenGrid(hole.greenCenter.x, hole.greenCenter.z);
      grid.visible = false;
      this.greenGrids.push({ x: hole.pin.x, z: hole.pin.z, grid });
      group.add(grid);
    }
    const cup = new THREE.MeshBasicMaterial({ color: 0x0a1a0a });
    // Tee posts are colour-coded by par, the way tee boxes are on a real course.
    const posts: Record<number, Prop> = { 3: PROPS.postRed, 4: PROPS.postWhite, 5: PROPS.postBlue };
    for (const hole of this.terrain.course.holes) {
      const y = this.terrain.height(hole.pin.x, hole.pin.z);
      // No flagstick: the hole is marked by a light rising out of the cup (setCup). The cup is
      // sized as the studio's pin model had it: 11.5 cm across, close to regulation.
      this.pins.push({ x: hole.pin.x, z: hole.pin.z, ground: y });
      const disc = new THREE.Mesh(new THREE.CircleGeometry(PIN_HEIGHT * 0.024, 20).rotateX(-Math.PI / 2), cup);
      disc.position.set(hole.pin.x, y + 0.02, hole.pin.z);
      // A white rim, so the hole can be found when the flag is out.
      const rim = new THREE.Mesh(new THREE.RingGeometry(PIN_HEIGHT * 0.026, PIN_HEIGHT * 0.034, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      rim.position.set(hole.pin.x, y + 0.025, hole.pin.z);
      group.add(disc, rim);
      const next = hole.centerline[1] ?? hole.pin;
      const len = Math.hypot(next.x - hole.tee.x, next.z - hole.tee.z) || 1;
      const rx = -(next.z - hole.tee.z) / len;
      const rz = (next.x - hole.tee.x) / len;
      for (const side of [-1, 1]) {
        const x = hole.tee.x + rx * 2.4 * side;
        const z = hole.tee.z + rz * 2.4 * side;
        const post = propMesh(posts[hole.par] ?? PROPS.postWhite, 0.45);
        post.position.set(x, this.terrain.height(x, z) - 0.03, z);
        group.add(post);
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

  /** The studio's rigged golfer (see golferRig.ts), turned so his target side faces down the line, with a soft shadow. */
  private buildModel(): THREE.Group {
    const rig = new THREE.Group();
    const golfer = new GolferRig();
    golfer.group.rotation.y = Math.PI / 2;
    this.golferModel = golfer;
    // Automated browsers keep the golfer still at address, so their pictures repeat (see GolferRig.waggle).
    golfer.still = typeof navigator !== "undefined" && navigator.webdriver === true;
    // Sharper skins (2048) on computers: a mouse and a big screen. Phones and tablets keep 1024, for memory.
    golfer.hd = typeof window !== "undefined" && window.matchMedia?.("(pointer: fine)").matches === true && Math.min(window.screen.width, window.screen.height) >= 700;
    if (this.outfit) golfer.setOutfit(this.outfit);
    // Two layers of shadow. A tight dark one right under the feet grounds him (contact shadow),
    // and a long soft one falls away from the sun the way the trees' shadows do. The long one
    // sits in a holder that setGolfer turns against the rig, so it keeps to the sun however he aims.
    const shadow = new THREE.Group();
    shadow.name = "shadow";
    const disc = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
    const contact = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ map: softDiscTexture(), color: 0x000000, transparent: true, opacity: 0.75, depthWrite: false }));
    contact.scale.set(0.34, 1, 0.42);
    const cast = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ map: softDiscTexture(), color: 0x000000, transparent: true, opacity: 0.44, depthWrite: false }));
    cast.scale.set(0.95, 1, 0.38);
    cast.position.set(SHADOW_FALL.x * 0.62, 0.06, SHADOW_FALL.y * 0.62);
    cast.rotation.y = Math.atan2(-SHADOW_FALL.y, SHADOW_FALL.x);
    const castHolder = new THREE.Group();
    castHolder.name = "castShadow";
    castHolder.add(cast);
    shadow.add(contact, castHolder);
    rig.add(golfer.group, shadow);
    const foot = (): THREE.Mesh => {
      const mesh = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ map: softDiscTexture(), color: 0x000000, transparent: true, opacity: 0.62, depthWrite: false }));
      mesh.scale.set(0.09, 1, 0.17);
      mesh.renderOrder = 1;
      return mesh;
    };
    golfer.setFootShadows(foot(), foot());
    return rig;
  }

  /**
   * Where the top of the pin at (x, z) (or, with `atCup`, a point just above its cup) appears on screen, as fractions of the width and height
   * from the top-left corner; null when it is behind the camera.
   */
  pinScreen(x: number, z: number, atCup = false): { x: number; y: number } | null {
    let best: { x: number; z: number; ground: number } | undefined;
    let bestDistance = Infinity;
    for (const pin of this.pins) {
      const d = Math.hypot(pin.x - x, pin.z - z);
      if (d < bestDistance) {
        bestDistance = d;
        best = pin;
      }
    }
    // A point with no cup (a challenge's bullseye) gets the tag just above the ground there. At a
    // cup it sits two-thirds of the way up the light (just above the cup when putting).
    const scale = this.beam?.scale.y ?? 1;
    const p =
      !best || bestDistance > 3
        ? this.tmpVec.set(x, this.terrain.height(x, z) + 1.5, z).project(this.camera)
        : this.tmpVec.set(best.x, best.ground + (atCup ? 0.3 : 2.1 * scale), best.z).project(this.camera);
    if (p.z > 1 || p.z < -1) return null;
    return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 };
  }

  /** A picture of what was just drawn, 16:9, as a JPEG data address. Call straight after render(). */
  snapshot(): string {
    const out = document.createElement("canvas");
    out.width = 960;
    out.height = 540;
    const ctx = out.getContext("2d");
    if (!ctx) return "";
    const w = this.canvas.width;
    const h = this.canvas.height;
    const scale = Math.max(out.width / w, out.height / h);
    ctx.drawImage(this.canvas, (out.width - w * scale) / 2, (out.height - h * scale) / 2, w * scale, h * scale);
    try {
      return out.toDataURL("image/jpeg", 0.84);
    } catch {
      return "";
    }
  }

  private outfit: Loadout | null = null;
  private ballTint = 0xffffff;

  /** Dresses the 3D golfer. Remembered, so it also applies to a golfer built later. */
  setOutfit(loadout: Loadout): void {
    this.outfit = loadout;
    this.golferModel?.setOutfit(loadout);
  }

  /** The colour of the ball when it is not on fire. */
  setBallColor(color: string): void {
    this.ballTint = new THREE.Color(color).getHex();
    this.setFire(this.fire);
  }

  private ballSkin: number | null = null;

  /** Prints one of the studio's patterns on the ball (its place in the pattern atlas), or null for a plain ball. */
  setBallSkin(tile: number | null): void {
    if (tile === this.ballSkin) return;
    this.ballSkin = tile;
    const material = this.ball.material as THREE.MeshLambertMaterial;
    material.map?.dispose();
    material.map = null;
    material.needsUpdate = true;
    if (tile === null) return;
    const image = new Image();
    image.onload = () => {
      if (this.ballSkin !== tile) return;
      const side = image.naturalWidth / PATTERN_COLUMNS;
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 128;
      const context = canvas.getContext("2d");
      if (!context) return;
      // The tile is laid twice round the ball, the second mirrored, so it meets itself without a seam.
      const sx = (tile % PATTERN_COLUMNS) * side;
      const sy = Math.floor(tile / PATTERN_COLUMNS) * side;
      context.drawImage(image, sx, sy, side, side, 0, 0, 128, 128);
      context.translate(256, 0);
      context.scale(-1, 1);
      context.drawImage(image, sx, sy, side, side, 0, 0, 128, 128);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      material.map = texture;
      material.needsUpdate = true;
    };
    image.src = patternAtlasUrl;
  }

  private driveMarkers: THREE.Group | null = null;

  /**
   * Longest Drive's markers: where this week's best drives stopped, and the range's world record.
   * Each is a thin column of light from the spot with a name tag on top, which keeps one size on
   * screen however far off it is. The record is gold, the golfer's own best green, the rest white.
   * Null takes them away (they go with the course, too).
   */
  setDriveMarkers(markers: { x: number; z: number; label: string; kind: "record" | "mine" | "other" }[] | null): void {
    if (this.driveMarkers) {
      disposeTree(this.driveMarkers);
      this.driveMarkers.removeFromParent();
      this.driveMarkers = null;
    }
    if (!markers?.length) return;
    const group = new THREE.Group();
    const colors = { record: "#ffcf1f", mine: "#5dff7a", other: "#ffffff" };
    markers.forEach((marker, i) => {
      const color = colors[marker.kind];
      const ground = this.terrain.height(marker.x, marker.z);
      const tall = marker.kind === "record" ? 26 : 16;
      const column = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, tall, 8, 1, true),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: marker.kind === "record" ? 0.75 : 0.5, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      column.position.set(marker.x, ground + tall / 2, marker.z);
      group.add(column);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1.2, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false }));
      disc.position.set(marker.x, ground + 0.06, marker.z);
      group.add(disc);
      // The tag: dark plate, coloured edge, the name and yards in big type.
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 112;
      const context = canvas.getContext("2d");
      if (context) {
        context.fillStyle = "rgba(10, 14, 30, 0.82)";
        context.beginPath();
        context.roundRect(4, 4, 504, 104, 22);
        context.fill();
        context.lineWidth = 7;
        context.strokeStyle = color;
        context.stroke();
        context.fillStyle = color;
        context.font = "900 60px 'Arial Black', Impact, sans-serif";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(marker.label, 256, 60, 470);
      }
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, sizeAttenuation: false, depthTest: false, depthWrite: false, transparent: true, fog: false }));
      // Fixed on screen; nearer ones drawn over farther ones, the record over all.
      tag.scale.set(marker.kind === "record" ? 0.2 : 0.15, marker.kind === "record" ? 0.044 : 0.033, 1);
      tag.position.set(marker.x, ground + tall + 1.5, marker.z);
      tag.renderOrder = 20 + (marker.kind === "record" ? 50 : marker.kind === "mine" ? 40 : 30 - i);
      group.add(tag);
    });
    this.driveMarkers = group;
    this.courseGroup.add(group);
  }

  /** For tests: how many drive markers are up. */
  driveMarkerCount(): number {
    return this.driveMarkers ? this.driveMarkers.children.filter((child) => (child as THREE.Sprite).isSprite).length : 0;
  }

  /** How solid the aim line is drawn, 0–1 (the putting line is fainter with less Vision). */
  setAimStrength(strength: number): void {
    (this.aimLine.material as THREE.MeshBasicMaterial).opacity = strength;
  }

  /** The colour of the aim line. */
  setAimColor(color: string): void {
    (this.aimLine.material as THREE.MeshBasicMaterial).color.set(color);
  }

  private beam: THREE.Mesh | null = null;

  /** The light that rises out of the cup: bright at the hole, fading as it climbs. Life size it is 3.2 m tall. */
  private holeBeam(): THREE.Mesh {
    if (this.beam) return this.beam;
    const height = 3.2;
    const geometry = new THREE.CylinderGeometry(0.13, 0.06, height, 20, 8, true);
    geometry.translate(0, height / 2, 0);
    // Fade by height through the vertex colours (additive, so dark is see-through).
    const position = geometry.getAttribute("position");
    const colors = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      const t = 1 - position.getY(i) / height;
      const k = t * t;
      colors[i * 3] = k;
      colors[i * 3 + 1] = k;
      colors[i * 3 + 2] = k;
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const material = new THREE.MeshBasicMaterial({ color: 0xffe14d, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.beam = new THREE.Mesh(geometry, material);
    this.beam.visible = false;
    this.beam.renderOrder = 3;
    this.beam.frustumCulled = false;
    this.scene.add(this.beam);
    return this.beam;
  }

  /** For tests: the studio models the 3D golfer has on. */
  golferGear(): { key: string; visible: boolean; attached: boolean }[] {
    return this.golferModel?.gearState() ?? [];
  }

  /** For tests: how the worn shoes sit on the feet (see GolferRig.shoeState). */
  golferShoes(): ReturnType<GolferRig["shoeState"]> {
    return this.golferModel?.shoeState() ?? [];
  }

  /** Where the 3D golfer stands and which way he faces, in the world. */
  golferFocus(): { x: number; y: number; z: number; fx: number; fz: number } | null {
    if (!this.golferModel || !this.modelRig) return null;
    this.modelRig.updateMatrixWorld(true);
    const at = this.golferModel.group.getWorldPosition(new THREE.Vector3());
    const facing = this.golferModel.group.getWorldDirection(new THREE.Vector3());
    return { x: at.x, y: at.y, z: at.z, fx: facing.x, fz: facing.z };
  }

  /** Right- or left-handed golfer. */
  setGolferHanded(left: boolean): void {
    this.golferModel?.setHanded(left);
    this.setGolfer(this.golferAt.x, this.golferAt.z, this.golferAt.bearing, this.modelRig?.visible ?? false);
  }

  /** For test pictures: hold the waggle at a point (0–1), or null to let go. */
  holdWaggle(at: number | null): void {
    if (this.golferModel) this.golferModel.waggleAt = at;
  }

  /** Puts the right kind of club in the 3D golfer's hands. */
  setGolferClub(kind: ClubKind): void {
    this.gameClub = kind;
    this.golferModel?.setClub(this.held?.club ?? kind);
  }

  private gameClub: ClubKind = "driver";
  /** A swing held for a test picture (see holdSwing). */
  private held: { swing: number; club: ClubKind } | null = null;

  /** Holds the golfer at one point of a swing with this club, whatever the game asks; null lets go. */
  holdSwing(swing: number | null, club: ClubKind = this.gameClub): void {
    this.held = swing === null ? null : { swing, club };
    this.golferModel?.setClub(this.held?.club ?? this.gameClub);
    if (this.held) this.golferModel?.setSwing(this.held.swing, null);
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
    // In the air the ball is drawn larger with distance so its flight can be followed. On or near
    // the ground it stays close to life size, so it never dwarfs the cup and pin beside it.
    const distance = this.camera.position.distanceTo(this.tmpVec.set(x, y, z));
    // The change is spread over the last eight metres of height, so the ball eases down to size as
    // it comes in to land instead of shrinking at the moment it touches.
    const high = Math.min(1, Math.max(0, (y - this.terrain.height(x, z) - 0.2) / 8));
    const airborne = high * high * (3 - 2 * high);
    const size = Math.min(0.9, Math.max(0.0235, distance * (0.0014 + 0.0018 * airborne)));
    this.ball.scale.setScalar(size);
    this.ball.position.set(x, y + size, z);
    const ground = this.terrain.height(x, z);
    const above = Math.max(0, y - ground);
    this.ballShadow.position.set(x, ground + 0.05, z);
    this.ballShadow.scale.setScalar(size * (1.1 + Math.min(1.5, above * 0.03)));
    (this.ballShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.1, 0.34 - above * 0.004);
  }
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpVec2 = new THREE.Vector3();
  private readonly tmpV2 = new THREE.Vector2();

  setFire(on: boolean): void {
    this.fire = on;
    this.golferModel?.setFire(on);
    (this.ball.material as THREE.MeshLambertMaterial).emissive.setHex(on ? 0xff5a00 : 0x555555);
    (this.ball.material as THREE.MeshLambertMaterial).color.setHex(on ? 0xffc84a : this.ballTint);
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
    if (this.modelRig && this.golferModel) {
      this.modelRig.visible = visible && model;
      this.modelRig.position.set(x, this.terrain.height(x, z), z);
      this.modelRig.rotation.y = -bearing;
      // Stand him so the club head, wherever this club puts it, rests on the ball.
      const ball = this.golferModel.ball;
      const side = this.golferModel.leftHanded ? 1 : -1;
      this.golferModel.group.position.set(side * ball.z, 0, ball.x);
      this.modelRig.getObjectByName("shadow")?.position.set(side * ball.z, 0.05, ball.x);
      const cast = this.modelRig.getObjectByName("castShadow");
      if (cast) cast.rotation.y = bearing;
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
      this.golferModel?.setSwing(this.held?.swing ?? swing, this.held ? null : this.mood);
      return;
    }
    if (this.mood === "celebrate" || this.mood === "jump" || this.mood === "dance") return this.showFrame(FRAME.celebrate);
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

  /** After the hole: a fist pump, a jumping one, a walk-off, or back to normal. */
  golferDancing(): boolean {
    return this.mood === "dance";
  }

  setGolferMood(mood: Mood, dance?: string): void {
    // A new dance is picked each time one starts (at random, unless one is named).
    if (mood === "dance" && (this.mood !== "dance" || dance)) this.golferModel?.pickDance(dance);
    this.mood = mood;
  }

  /** Dotted aim line from the ball, and an optional landing ring. */
  /** path: the previewed flight as x, y, z triplets. With one, the line follows it through the air; without, it lies on the ground (putts). */
  setAim(fromX: number, fromZ: number, toX: number, toZ: number, ring: boolean, visible: boolean, path: number[] = []): void {
    this.landingRing.visible = visible && ring;
    if (!visible) {
      this.beacon.visible = false;
      this.aimLine.visible = false;
      return;
    }
    const length = Math.hypot(toX - fromX, toZ - fromZ) || 1;
    const px = -(toZ - fromZ) / length;
    const pz = (toX - fromX) / length;
    const position = this.aimLine.geometry.getAttribute("position") as THREE.BufferAttribute;
    const count = path.length / 3;
    for (let i = 0; i <= AIM_STEPS; i++) {
      const f = 0.004 + (i / AIM_STEPS) * 0.996;
      let x = fromX + (toX - fromX) * f;
      let z = fromZ + (toZ - fromZ) * f;
      let y = this.terrain.height(x, z) + 0.06;
      if (count >= 2) {
        // Follow the flight: find the two samples either side of this point along the path.
        const at = f * (count - 1);
        const k = Math.min(count - 2, Math.floor(at));
        const t = at - k;
        x = path[k * 3]! + (path[k * 3 + 3]! - path[k * 3]!) * t;
        y = Math.max(y, path[k * 3 + 1]! + (path[k * 3 + 4]! - path[k * 3 + 1]!) * t);
        z = path[k * 3 + 2]! + (path[k * 3 + 5]! - path[k * 3 + 2]!) * t;
      }
      // A hand's width at the ball, widening with distance so it stays a thin line on screen all the way out.
      const half = ring ? 0.035 + length * f * 0.0016 : 0.014 + length * f * 0.0007;
      position.setXYZ(i * 2, x - px * half, y, z - pz * half);
      position.setXYZ(i * 2 + 1, x + px * half, y, z + pz * half);
    }
    position.needsUpdate = true;
    this.aimLine.visible = true;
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

  /** During a shot: a ring on the ground where the ball will come down (hidden with visible false). No beam: the ring alone is enough. */
  markLanding(x: number, z: number, visible: boolean): void {
    this.landingRing.visible = visible;
    this.beacon.visible = false;
    if (!visible) return;
    const y = this.terrain.height(x, z);
    // Sized by how far off the camera is, so it reads from the tee and is not a blanket up close.
    const r = Math.min(9, Math.max(2.2, this.camera.position.distanceTo(this.tmpVec.set(x, y, z)) * 0.028));
    const pulse = 1 + Math.sin(performance.now() / 160) * 0.08;
    this.landingRing.scale.set(r * pulse, 1, r * pulse);
    this.landingRing.position.set(x, y + 0.15, z);
  }

  private pitchTexture: THREE.CanvasTexture | null = null;
  private readonly pitchMarks: THREE.Mesh[] = [];

  /**
   * A pitch mark where a ball came down hard on the green: a small dent, longer along the ball's
   * travel (dx, dz), with the turf pushed up on its far side. size is 0–1, from how hard it landed.
   * They stay until clearPitchMarks (a new hole); the oldest goes once there are 16.
   */
  addPitchMark(x: number, z: number, dx: number, dz: number, size: number): void {
    if (!this.pitchTexture) {
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 64;
      const g = canvas.getContext("2d")!;
      // Light turf pushed up round the far side (top of the picture is the way the ball went).
      const lip = g.createRadialGradient(32, 26, 8, 32, 30, 28);
      lip.addColorStop(0, "rgba(190, 200, 140, 0)");
      lip.addColorStop(0.55, "rgba(150, 178, 104, 0.5)");
      lip.addColorStop(1, "rgba(150, 178, 104, 0)");
      g.fillStyle = lip;
      g.beginPath();
      g.ellipse(32, 30, 26, 28, 0, Math.PI, Math.PI * 2);
      g.fill();
      // The dent itself, darkest where the ball struck, with a little bare soil showing.
      const dent = g.createRadialGradient(32, 36, 1, 32, 34, 20);
      dent.addColorStop(0, "rgba(58, 44, 26, 0.95)");
      dent.addColorStop(0.45, "rgba(40, 62, 30, 0.85)");
      dent.addColorStop(1, "rgba(40, 62, 30, 0)");
      g.fillStyle = dent;
      g.beginPath();
      g.ellipse(32, 35, 17, 22, 0, 0, Math.PI * 2);
      g.fill();
      this.pitchTexture = new THREE.CanvasTexture(canvas);
      this.pitchTexture.colorSpace = THREE.SRGBColorSpace;
    }
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshLambertMaterial({ map: this.pitchTexture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
    );
    const s = 0.16 + 0.12 * Math.max(0, Math.min(1, size));
    mesh.scale.set(s, s * 1.3, 1);
    // Lie flat on the slope, the long side along the ball's travel.
    const e = 0.5;
    const nx = this.terrain.height(x - e, z) - this.terrain.height(x + e, z);
    const nz = this.terrain.height(x, z - e) - this.terrain.height(x, z + e);
    const normal = this.tmpVec.set(nx, 2 * e, nz).normalize();
    const flat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    const len = Math.hypot(dx, dz) || 1;
    // Turned in its own plane first, so the picture's top (the pushed-up lip) faces the way the ball went.
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.atan2(-dx / len, -dz / len));
    mesh.quaternion.copy(flat).multiply(turn);
    mesh.position.set(x, this.terrain.height(x, z) + 0.015, z);
    mesh.renderOrder = 1;
    this.scene.add(mesh);
    this.pitchMarks.push(mesh);
    if (this.pitchMarks.length > 16) {
      const old = this.pitchMarks.shift()!;
      old.removeFromParent();
      (old.material as THREE.Material).dispose();
      old.geometry.dispose();
    }
  }

  clearPitchMarks(): void {
    for (const mark of [...this.pitchMarks, ...this.fixes.map((f) => f.mark)]) {
      mark.removeFromParent();
      (mark.material as THREE.Material).dispose();
      mark.geometry.dispose();
    }
    for (const fix of this.fixes) fix.tool.removeFromParent();
    this.pitchMarks.length = 0;
    this.fixes.length = 0;
  }

  /**
   * The easter egg: a pitch mark under the pointer (x, y as shares of the screen, 0–1 from the top
   * left), or -1. A mark is a hand's breadth across, so it counts from 16 pixels round its middle
   * even when it is small on screen.
   */
  pitchMarkAt(x: number, y: number): number {
    const size = this.renderer.getSize(this.tmpV2);
    let best = -1;
    let bestDistance = Infinity;
    this.pitchMarks.forEach((mark, i) => {
      const p = this.tmpVec.copy(mark.position).project(this.camera);
      if (p.z > 1 || p.z < -1) return;
      const sx = ((p.x + 1) / 2) * size.x;
      const sy = ((1 - p.y) / 2) * size.y;
      const edge = this.tmpVec.copy(mark.position).add(this.tmpVec2.set(0, 0, mark.scale.y * 0.6)).project(this.camera);
      const reach = Math.max(16, Math.hypot(((edge.x + 1) / 2) * size.x - sx, ((1 - edge.y) / 2) * size.y - sy));
      const d = Math.hypot(x * size.x - sx, y * size.y - sy);
      if (d < reach && d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    });
    return best;
  }

  private readonly fixes: { mark: THREE.Mesh; tool: THREE.Group; ring: THREE.Mesh; age: number; scale: THREE.Vector2 }[] = [];
  /** For a test picture: holds every repair at this point of its animation (0–1), or null to let them run. */
  pitchFixHold: number | null = null;

  /**
   * Fixes the i-th pitch mark, as a good golfer would: a little gold repair tool pokes in at the
   * pushed-up lip, levers the turf back, and the dent closes with a glint. Returns false if there is
   * no such mark.
   */
  fixPitchMark(i: number): boolean {
    const mark = this.pitchMarks[i];
    if (!mark) return false;
    this.pitchMarks.splice(i, 1);
    // Lit, not metal: the scene has no reflections for a metal to show, so polished gold drew dull brown.
    const gold = new THREE.MeshLambertMaterial({ color: 0xffcf4a, emissive: 0x6a4a00, transparent: true });
    const tool = new THREE.Group();
    // Life size would be lost on screen: drawn about two and a half times life (a 17 cm tool), like the arcade hands.
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.095, 0.02), gold);
    handle.position.y = 0.125;
    tool.add(handle);
    for (const side of [-1, 1]) {
      const prong = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.09, 0.013), gold);
      prong.position.set(side * 0.02, 0.04, 0);
      tool.add(prong);
    }
    // In at the far side of the dent, where the turf was pushed up.
    const ahead = this.tmpVec.set(0, 1, 0).applyQuaternion(mark.quaternion).multiplyScalar(mark.scale.y * 0.32);
    tool.position.copy(mark.position).add(ahead);
    tool.rotation.y = Math.atan2(ahead.x, ahead.z);
    this.scene.add(tool);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 1, 32),
      new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(mark.position).add(this.tmpVec.set(0, 0.01, 0));
    ring.renderOrder = 2;
    this.scene.add(ring);
    this.fixes.push({ mark, tool, ring, age: 0, scale: new THREE.Vector2(mark.scale.x, mark.scale.y) });
    return true;
  }

  /** Runs the repairs: 0–0.3 s the tool goes in, 0.3–0.75 s it levers and the dent closes, then it lifts away. */
  private runFixes(dt: number): void {
    for (let i = this.fixes.length - 1; i >= 0; i--) {
      const fix = this.fixes[i]!;
      fix.age += dt;
      const t = this.pitchFixHold ?? Math.min(1, fix.age / 1.1);
      const into = Math.min(1, t / 0.27);
      const close = Math.max(0, Math.min(1, (t - 0.27) / 0.41));
      const out = Math.max(0, (t - 0.72) / 0.28);
      // Down into the turf, a lever back (the handle tips away), then up and gone.
      fix.tool.position.y = this.terrain.height(fix.tool.position.x, fix.tool.position.z) + 0.25 * (1 - into) - 0.03 * into + 0.3 * out * out;
      fix.tool.rotation.x = -0.5 * Math.sin(Math.PI * close);
      for (const part of fix.tool.children) ((part as THREE.Mesh).material as THREE.MeshLambertMaterial).opacity = 1 - out;
      const shrink = 1 - close * close;
      fix.mark.scale.set(fix.scale.x * (0.4 + 0.6 * shrink), fix.scale.y * shrink, 1);
      (fix.mark.material as THREE.MeshLambertMaterial).opacity = shrink;
      const glint = Math.max(0, Math.min(1, (t - 0.55) / 0.45));
      fix.ring.scale.setScalar(0.08 + glint * 0.35);
      (fix.ring.material as THREE.MeshBasicMaterial).opacity = glint > 0 ? 0.9 * (1 - glint) : 0;
      if (this.pitchFixHold === null && t >= 1) {
        for (const obj of [fix.mark, fix.ring] as THREE.Mesh[]) {
          obj.removeFromParent();
          (obj.material as THREE.Material).dispose();
          obj.geometry.dispose();
        }
        fix.tool.removeFromParent();
        fix.tool.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) m.geometry.dispose();
        });
        ((fix.tool.children[0] as THREE.Mesh).material as THREE.Material).dispose();
        this.fixes.splice(i, 1);
      }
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
    this.golferModel?.tick(dt);
    if (this.fixes.length) this.runFixes(dt);
    // A celebration moves on its own, whether or not the game re-poses the golfer this frame.
    if (this.golferStyle === "model" && (this.mood === "celebrate" || this.mood === "jump" || this.mood === "dance")) this.golferModel?.setSwing(0, this.mood);
    const k = 1 - Math.exp(-glide * dt);
    this.camera.position.lerp(this.camTarget, k);
    this.look.lerp(this.lookTarget, 1 - Math.exp(-glide * 1.6 * dt));
    this.camera.lookAt(this.look);
    // Crowd: two-frame animation. Idle fans shuffle now and then; excited fans jump.
    this.crowdClock += dt;
    if (this.landmarkMeshes.length) this.moveLandmarks();
    this.excitement = Math.max(0, this.excitement - dt * 0.45);
    // Ant trails on whichever putting grid is showing: move each bead along its piece of line.
    for (const entry of this.greenGrids) {
      const beads = entry.grid.visible ? (entry.grid.children[0] as THREE.InstancedMesh | undefined) : undefined;
      const flow = beads?.userData.flow as Float32Array | undefined;
      if (!beads || !flow) continue;
      const m = beads.instanceMatrix.array;
      for (let i = 0, n = flow.length / 8; i < n; i++) {
        const k = i * 8;
        const f = (this.crowdClock * flow[k + 6]! + flow[k + 7]!) % 1;
        m[i * 16 + 12] = flow[k]! + (flow[k + 3]! - flow[k]!) * f;
        m[i * 16 + 13] = flow[k + 1]! + (flow[k + 4]! - flow[k + 1]!) * f + 0.01;
        m[i * 16 + 14] = flow[k + 2]! + (flow[k + 5]! - flow[k + 2]!) * f;
      }
      beads.instanceMatrix.needsUpdate = true;
    }
    // The cup's light: life size up close, drawn larger further off (up to eight times, about
    // 25 m tall from a long way out), so the target can always be seen.
    if (this.beam?.visible) {
      let scale = Math.min(8, Math.max(1, this.camera.position.distanceTo(this.beam.position) / 22));
      // While a shot is in the air the camera climbs and falls back with the ball. The light must
      // not grow because of that, so in flight it may only settle toward life size.
      if (this.pinsShrinkOnly) scale = Math.min(scale, this.beam.scale.y);
      this.beam.scale.setScalar(scale);
      if (this.cupRainbow) (this.beam.material as THREE.MeshBasicMaterial).color.setHSL((this.crowdClock * 0.25) % 1, 1, 0.55);
    }
    // Excited fans jump, each kind on its own beat.
    for (const kind of this.crowdKinds) {
      const i = kind.beat;
      const hop = this.excitement > 0.05 ? Math.abs(Math.sin(this.crowdClock * (7 + (i % 4)) + i * 1.7)) : 0;
      for (const mesh of kind.meshes) mesh.position.y = hop * 0.28 * Math.min(1, this.excitement);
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
    // The clouds drift: a full turn round the course every hour or so.
    if (this.clouds) this.clouds.rotation.y = (performance.now() / 1000) * 0.0017;
    if (this.glowing()) this.glowPipeline().render();
    else this.renderer.render(this.scene, this.camera);
    this.watchFrames();
  }

  /**
   * Glow (bloom): the brightest things on screen (the sun, the cup light, glints off the water)
   * bleed a soft halo. It is a few extra passes over the screen, so it goes off by itself the
   * first time auto-quality has to lower the resolution, and stays off. Off in automated test
   * browsers unless ?glow=1 (or the test hook turns it on), as they draw in software.
   */
  glowWanted = !navigator.webdriver || new URLSearchParams(window.location.search).get("glow") === "1";
  private readonly glowStart = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
  private pipeline: THREE.RenderPipeline | null = null;

  /** Whether glow is drawn this frame. */
  glowing(): boolean {
    return this.glowWanted && this.quality.ratio >= this.glowStart;
  }

  private glowPipeline(): THREE.RenderPipeline {
    if (this.pipeline) return this.pipeline;
    const scenePass = pass(this.scene, this.camera);
    const color = scenePass.getTextureNode("output");
    // Only what is near full brightness glows (threshold 0.9), softly (strength 0.5).
    this.pipeline = new THREE.RenderPipeline(this.renderer, color.add(bloom(color, 0.5, 0.35, 0.9)));
    return this.pipeline;
  }

  /** The clouds, turned slowly about the course's centre each frame. */
  private clouds: THREE.Group | null = null;
  /** Off in automated browsers (they draw in software, slowly, and their screenshots should stay sharp) unless ?autoq=1. */
  autoQuality = !navigator.webdriver || new URLSearchParams(window.location.search).get("autoq") === "1";
  /** Trades resolution for frame rate on slow devices (see quality.ts). */
  readonly quality = new AutoQuality(Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1));

  /** The render resolution as a multiple of CSS pixels. */
  get pixelRatio(): number {
    return this.quality.ratio;
  }

  private watchFrames(): void {
    if (!this.autoQuality) return;
    if (this.quality.frame(performance.now()) !== null) this.resize();
  }

  start(loop: (timeMs: number) => void): void {
    void this.renderer.setAnimationLoop(loop);
  }

  resize(): void {
    const width = this.canvas.clientWidth || 1;
    const height = this.canvas.clientHeight || 1;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    window.removeEventListener("resize", this.onResize);
    void this.renderer.setAnimationLoop(null);
    this.renderer.dispose();
  }
}

/** A drawn canvas as a texture for backdrop pieces (horizon, clouds, crowd), smoothed when scaled. */
function pixelTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

/** Repeating turf grain: fine speckle in red, broad mottling in green. Both average about one half. */
function grainTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  if (!ctx) return texture;
  const image = ctx.createImageData(size, size);
  const hash = (i: number, j: number, salt: number): number => {
    let n = Math.imul(i & (size - 1), 374761393) ^ Math.imul(j & (size - 1), 668265263) ^ Math.imul(salt, 362437);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  // Value noise that wraps at the texture edge, so the tile has no seams.
  const noise = (x: number, y: number, cell: number, salt: number): number => {
    const period = size / cell;
    const fx = x / cell;
    const fy = y / cell;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const tx = fx - i;
    const ty = fy - j;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const g = (a: number, b: number): number => hash(((a % period) + period) % period, ((b % period) + period) % period, salt + cell);
    const top = g(i, j) + (g(i + 1, j) - g(i, j)) * sx;
    const bottom = g(i, j + 1) + (g(i + 1, j + 1) - g(i, j + 1)) * sx;
    return top + (bottom - top) * sy;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fine = noise(x, y, 2, 1) * 0.5 + noise(x, y, 4, 2) * 0.3 + noise(x, y, 16, 3) * 0.2;
      const broad = noise(x, y, 32, 4) * 0.6 + noise(x, y, 64, 5) * 0.4;
      const k = (y * size + x) * 4;
      image.data[k] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + (fine - 0.5) * 1.5)));
      image.data[k + 1] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + (broad - 0.5) * 1.6)));
      image.data[k + 2] = 128;
      image.data[k + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** A canvas as a mipmapped, smoothly filtered texture. */
function smoothTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/**
 * A painted cloud: overlapping soft puffs, drawn first as a cool grey body and again, smaller and
 * raised, as a white sunlit top, so each puff is lit from above. The base is cut flat with a soft
 * edge, as real cumulus sit on a level. `flat` paints a long thin stratus instead.
 */
function drawSoftCloud(seed: number, flat: boolean): HTMLCanvasElement {
  const width = 512;
  const height = flat ? 96 : 256;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  let state = seed * 2654435761 + 97;
  const random = (): number => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return state / 4294967296;
  };
  const base = flat ? height * 0.62 : height * 0.78;
  const puffs: { x: number; y: number; r: number }[] = [];
  const count = flat ? 26 : 18;
  for (let i = 0; i < count; i++) {
    const along = 0.12 + 0.76 * ((i + random()) / count);
    // Bigger, taller puffs toward the middle: a domed cumulus.
    const middle = 1 - Math.abs(along - 0.5) * 2;
    const r = flat ? 14 + random() * 16 : 30 + middle * 46 + random() * 22;
    const y = base - r * (flat ? 0.5 : 0.35 + middle * 0.55 + random() * 0.3);
    puffs.push({ x: along * width, y, r });
  }
  const puff = (x: number, y: number, r: number, inner: string, outer: string): void => {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, inner);
    gradient.addColorStop(0.6, inner);
    gradient.addColorStop(1, outer);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const p of puffs) puff(p.x, p.y, p.r, "rgba(196,206,226,0.95)", "rgba(196,206,226,0)");
  for (const p of puffs) puff(p.x, p.y - p.r * 0.22, p.r * 0.78, "rgba(255,255,255,0.95)", "rgba(255,255,255,0)");
  // The flat base: everything below it fades out over a few pixels, then a slight grey underside.
  ctx.globalCompositeOperation = "destination-out";
  const cut = ctx.createLinearGradient(0, base - 6, 0, base + 10);
  cut.addColorStop(0, "rgba(0,0,0,0)");
  cut.addColorStop(1, "rgba(0,0,0,1)");
  ctx.fillStyle = cut;
  ctx.fillRect(0, base - 6, width, height - base + 6);
  ctx.globalCompositeOperation = "source-atop";
  const shade = ctx.createLinearGradient(0, base - (flat ? 20 : 60), 0, base);
  shade.addColorStop(0, "rgba(150,160,190,0)");
  shade.addColorStop(1, "rgba(150,160,190,0.55)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, base + 10);
  ctx.globalCompositeOperation = "source-over";
  return canvas;
}

let bladeCache: THREE.CanvasTexture | null = null;

/**
 * Grass blades seen from a few metres: short strokes, mostly upright, light and dark on a mid
 * grey (0.5 meaning unchanged). The strokes wrap at the edges so the tile has no seams. Made once.
 */
function bladeTexture(): THREE.CanvasTexture {
  if (bladeCache) return bladeCache;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  bladeCache = texture;
  if (!ctx) return texture;
  ctx.fillStyle = "rgb(128,128,128)";
  ctx.fillRect(0, 0, size, size);
  let seed = 1234567;
  const random = (): number => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    return seed / 4294967296;
  };
  ctx.lineCap = "round";
  for (let i = 0; i < 2600; i++) {
    const x = random() * size;
    const y = random() * size;
    const lean = (random() - 0.5) * 0.9;
    const long = 3 + random() * 7;
    const shade = random() < 0.5 ? Math.round(55 + random() * 40) : Math.round(175 + random() * 50);
    ctx.strokeStyle = `rgba(${shade},${shade},${shade},${0.55 + random() * 0.4})`;
    ctx.lineWidth = 0.8 + random() * 1.1;
    const dx = Math.sin(lean) * long;
    const dy = -Math.cos(lean) * long;
    // Drawn nine times over (the tile and its neighbours) so strokes crossing an edge wrap.
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox < -12 || x + ox > size + 12 || y + oy < -12 || y + oy > size + 12) continue;
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.lineTo(x + ox + dx, y + oy + dy);
        ctx.stroke();
      }
    }
  }
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** Opaque at one end, fading to nothing at the other: the aim line's texture. */
function fadeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 4;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createLinearGradient(0, 0, 128, 0);
    gradient.addColorStop(0, "rgba(255,255,255,0.95)");
    gradient.addColorStop(0.55, "rgba(255,255,255,0.7)");
    gradient.addColorStop(1, "rgba(255,255,255,0.12)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 4);
  }
  return new THREE.CanvasTexture(canvas);
}

/** A soft-edged disc, for shadows on the ground. */
function softDiscTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.6, "rgba(255,255,255,0.7)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(canvas);
}

const GROUND_TILES = {
  roughGrass: roughGrassTile,
  semiRough: semiRoughTile,
  lightFairway: lightFairwayTile,
  puttingGreen: puttingGreenTile,
  bunkerSand: bunkerSandTile,
  dyingGrass: dyingGrassTile,
  healthyGrass: healthyGrassTile,
  deadGrass: deadGrassTile,
  water: waterTile,
};
type GroundTile = keyof typeof GROUND_TILES;
/** One ground texture in use: which tile, a colour to multiply it by, and how many metres one repeat covers. */
interface GroundLayer {
  tile: GroundTile;
  tint: number;
  metres: number;
}
const loadedTiles = new Map<GroundTile, THREE.Texture>();

/** A ground texture from the studio's set, loaded once and repeated across the course. */
function groundTile(tile: GroundTile): THREE.Texture {
  let texture = loadedTiles.get(tile);
  if (!texture) {
    texture = new THREE.TextureLoader().load(GROUND_TILES[tile]);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    loadedTiles.set(tile, texture);
  }
  return texture;
}

/** A studio prop: a reduced mesh written by tools/extract_prop.mjs (one unit tall, base on the ground) and its texture. */
interface Prop {
  mesh: string;
  skin: string;
}
const PROPS = {
  postRed: { mesh: postRedMesh, skin: postRedSkin },
  postWhite: { mesh: postWhiteMesh, skin: postWhiteSkin },
  postBlue: { mesh: postBlueMesh, skin: postBlueSkin },
} satisfies Record<string, Prop>;
const propMaterials = new Map<string, THREE.MeshLambertMaterial>();

/** One copy of a prop, the given number of metres tall. Its shape arrives a moment after it is created. */
function propMesh(prop: Prop, height: number): THREE.Mesh {
  let material = propMaterials.get(prop.skin);
  if (!material) {
    const texture = new THREE.TextureLoader().load(prop.skin);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = false;
    material = new THREE.MeshLambertMaterial({ map: texture, side: THREE.DoubleSide });
    propMaterials.set(prop.skin, material);
  }
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.visible = false;
  mesh.scale.setScalar(height);
  void loadPoseGeometry(prop.mesh, 10000).then((geometry) => {
    mesh.geometry = geometry;
    mesh.visible = true;
  });
  return mesh;
}

const CROWD_MESHES = import.meta.glob<string>("../assets/crowd/*.bin", { eager: true, query: "?url", import: "default" });
const CROWD_SKINS = import.meta.glob<string>("../assets/crowd/*.jpg", { eager: true, import: "default" });
/** Height in metres of each kind of spectator; anyone not listed is an ordinary 1.76 m. */
const CROWD_HEIGHTS: Record<string, number> = { sasquatch: 2.25, knight: 1.9, robot: 1.9, alien: 1.6, shrub: 1.5, furry: 1.8 };
const ORDINARY = ["male", "athletic", "female", "heavy", "slim", "beach", "dj"];
/** Each kind of spectator: name.bin is the studio's model as supplied, name.1.bin a much lighter copy for the distance. */
const SPECTATORS = Object.keys(CROWD_MESHES)
  .sort()
  .filter((path) => !path.endsWith(".1.bin"))
  .map((path) => {
    const name = path.slice(path.lastIndexOf("/") + 1, -4);
    const far = CROWD_MESHES[path.replace(".bin", ".1.bin")];
    return { name, levels: far ? [CROWD_MESHES[path]!, far] : [CROWD_MESHES[path]!], skin: CROWD_SKINS[path.replace(".bin", ".jpg")] ?? "", height: CROWD_HEIGHTS[name] ?? 1.76 };
  });
/** Who gets picked for each spot in the gallery: ordinary fans appear three times, the oddities once. */
const CASTING = SPECTATORS.flatMap((kind, i) => (ORDINARY.includes(kind.name) ? [i, i, i] : [i]));

const LANDMARK_MESHES = import.meta.glob<string>("../assets/landmarks/*.bin", { eager: true, query: "?url", import: "default" });
const LANDMARK_SKINS = import.meta.glob<string>("../assets/landmarks/*.jpg", { eager: true, import: "default" });
/** The studio's building and creature models by kind (the file name in assets/landmarks), each one unit tall or one unit long. */
const LANDMARK_MODELS: Record<string, { mesh: string; skin: string } | undefined> = {};
for (const path of Object.keys(LANDMARK_MESHES)) {
  LANDMARK_MODELS[path.slice(path.lastIndexOf("/") + 1, -4)] = { mesh: LANDMARK_MESHES[path]!, skin: LANDMARK_SKINS[path.replace(".bin", ".jpg")] ?? "" };
}
const BACKDROP_MESHES = import.meta.glob<string>("../assets/backdrop/*.bin", { eager: true, query: "?url", import: "default" });
const BACKDROP_SKINS = import.meta.glob<string>("../assets/backdrop/*.jpg", { eager: true, import: "default" });
/** Studio mountain and ridge models by name (the file name in assets/backdrop). Each is one unit across its long side. */
const BACKDROP_MODELS: Record<string, { mesh: string; skin: string } | undefined> = {};
for (const path of Object.keys(BACKDROP_MESHES)) {
  BACKDROP_MODELS[path.slice(path.lastIndexOf("/") + 1, -4)] = { mesh: BACKDROP_MESHES[path]!, skin: BACKDROP_SKINS[path.replace(".bin", ".jpg")] ?? "" };
}

const SCENERY_MESHES = import.meta.glob<string>("../assets/scenery/*.bin", { eager: true, query: "?url", import: "default" });
const SCENERY_SKINS = import.meta.glob<string>("../assets/scenery/*.{jpg,webp}", { eager: true, import: "default" });
/** Studio scenery models by name (the file name in assets/scenery). */
/**
 * `mesh` is the most detailed copy; `levels` lists every copy from most to least detailed
 * (name.bin, name.1.bin, name.2.bin), all sharing one texture.
 */
const SCENERY_MODELS: Record<string, { mesh: string; skin: string; levels: string[] } | undefined> = {};
for (const path of Object.keys(SCENERY_MESHES).sort()) {
  const file = path.slice(path.lastIndexOf("/") + 1, -4);
  const dot = file.indexOf(".");
  const name = dot < 0 ? file : file.slice(0, dot);
  // A family of models (qtree-1, qtree-2, ...) shares one texture with cut-out leaves, qtree.webp.
  const folder = path.slice(0, path.lastIndexOf("/") + 1);
  const skin = SCENERY_SKINS[folder + name + ".jpg"] ?? SCENERY_SKINS[folder + name.replace(/-\d+$/, "") + ".webp"] ?? "";
  const model = (SCENERY_MODELS[name] ??= { mesh: "", skin, levels: [] });
  model.levels[dot < 0 ? 0 : Number(file.slice(dot + 1))] = SCENERY_MESHES[path]!;
  if (dot < 0) model.mesh = SCENERY_MESHES[path]!;
}

/** Every model of a family: qtree-1, qtree-2, ... (tools/convert_plants.py). */
const familyOf = (family: string): string[] => Object.keys(SCENERY_MODELS).filter((name) => name.startsWith(family + "-")).sort((a, b) => Number(a.slice(family.length + 1)) - Number(b.slice(family.length + 1)));

/**
 * Other models that may stand in for a plant on the course, for variety: about half of each kind
 * is drawn from these instead. Each is the same sort of plant at the same height, and `squeeze`
 * narrows a broad model to about the width the ball meets (plants.ts), so what you see is still
 * what you hit.
 */
const STAND_INS: Record<string, { family: string; squeeze: number } | undefined> = {
  oak: { family: "qtree", squeeze: 0.95 },
  pine: { family: "qpine", squeeze: 0.6 },
  palm: { family: "qpalm", squeeze: 0.9 },
  saguaro: { family: "qcactus", squeeze: 0.8 },
  azalea: { family: "qbush", squeeze: 0.85 },
  boxwood: { family: "qbush", squeeze: 0.85 },
  euonymus: { family: "qbush", squeeze: 0.85 },
};

/**
 * The woods round the outside of a course, past its edge, where no ball is in play: families, how
 * tall (metres) and how often each comes up. Presentation only.
 */
const WOODS: Record<string, { trees: { family: string; tall: [number, number]; weight: number }[]; spacing: number } | undefined> = {
  parkland: {
    trees: [
      { family: "qtree", tall: [10, 17], weight: 4 },
      { family: "qbirch", tall: [12, 19], weight: 2 },
      { family: "qgold", tall: [12, 18], weight: 0.6 },
      { family: "qpine", tall: [14, 24], weight: 3 },
      { family: "qdead", tall: [8, 13], weight: 0.25 },
    ],
    spacing: 11,
  },
  desert: {
    trees: [
      { family: "qdead", tall: [5, 9], weight: 1 },
      { family: "qcactus", tall: [3, 6], weight: 2 },
      { family: "qpalm", tall: [8, 13], weight: 0.6 },
    ],
    spacing: 30,
  },
};

/** How far the point (x, z) is from the stretch of line between a and b. */
function segmentGap(x: number, z: number, a: { x: number; z: number }, b: { x: number; z: number }): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len2 = dx * dx + dz * dz;
  const t = len2 > 0 ? Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / len2)) : 0;
  return Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
}

type SceneryShape = "oak" | "pine" | "cactus" | "bush" | "rock";

/** One piece of a scenery model: a shape, where it sits, and its colour (darker toward its underside). */
interface Part {
  geometry: THREE.BufferGeometry;
  at: [number, number, number];
  scale: [number, number, number];
  color: number;
}

/** A scenery model one unit tall with its base on the ground, built from a few simple shapes. */
function sceneryGeometry(shape: SceneryShape): THREE.BufferGeometry {
  const blob = (): THREE.BufferGeometry => new THREE.IcosahedronGeometry(1, 1);
  const trunk = (): THREE.BufferGeometry => new THREE.CylinderGeometry(0.7, 1, 1, 7);
  const cone = (): THREE.BufferGeometry => new THREE.ConeGeometry(1, 1, 9);
  const parts: Part[] =
    shape === "oak"
      ? [
          { geometry: trunk(), at: [0, 0.2, 0], scale: [0.05, 0.42, 0.05], color: 0x5a4030 },
          { geometry: blob(), at: [0, 0.62, 0], scale: [0.36, 0.34, 0.36], color: 0x3f8a3a },
          { geometry: blob(), at: [0.2, 0.52, 0.08], scale: [0.24, 0.22, 0.24], color: 0x357a34 },
          { geometry: blob(), at: [-0.18, 0.56, -0.12], scale: [0.26, 0.24, 0.26], color: 0x4a9642 },
          { geometry: blob(), at: [0.02, 0.8, -0.04], scale: [0.22, 0.2, 0.22], color: 0x58a64a },
        ]
      : shape === "pine"
        ? [
            { geometry: trunk(), at: [0, 0.12, 0], scale: [0.04, 0.26, 0.04], color: 0x4e3a2c },
            { geometry: cone(), at: [0, 0.4, 0], scale: [0.27, 0.46, 0.27], color: 0x215e36 },
            { geometry: cone(), at: [0, 0.62, 0], scale: [0.21, 0.4, 0.21], color: 0x2a6e3e },
            { geometry: cone(), at: [0, 0.82, 0], scale: [0.14, 0.36, 0.14], color: 0x337c46 },
          ]
        : shape === "cactus"
          ? [
              { geometry: trunk(), at: [0, 0.5, 0], scale: [0.07, 1, 0.07], color: 0x4f8a4c },
              { geometry: trunk(), at: [0.17, 0.62, 0], scale: [0.045, 0.34, 0.045], color: 0x478044 },
              { geometry: blob(), at: [0.1, 0.46, 0], scale: [0.1, 0.045, 0.045], color: 0x478044 },
              { geometry: trunk(), at: [-0.15, 0.5, 0], scale: [0.04, 0.26, 0.04], color: 0x478044 },
              { geometry: blob(), at: [-0.09, 0.38, 0], scale: [0.09, 0.04, 0.04], color: 0x478044 },
            ]
          : shape === "bush"
            ? [
                { geometry: blob(), at: [0, 0.4, 0], scale: [0.5, 0.42, 0.5], color: 0x7a8a4a },
                { geometry: blob(), at: [0.38, 0.3, 0.1], scale: [0.36, 0.3, 0.36], color: 0x6a7c40 },
                { geometry: blob(), at: [-0.34, 0.34, -0.14], scale: [0.4, 0.34, 0.4], color: 0x889a54 },
              ]
            : [
                { geometry: blob(), at: [0, 0.34, 0], scale: [0.6, 0.42, 0.5], color: 0xa06a48 },
                { geometry: blob(), at: [0.4, 0.2, 0.2], scale: [0.34, 0.26, 0.3], color: 0x8e5c40 },
              ];
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const matrix = new THREE.Matrix4();
  const tint = new THREE.Color();
  for (const part of parts) {
    const geometry = part.geometry.toNonIndexed();
    geometry.applyMatrix4(matrix.compose(new THREE.Vector3(...part.at), new THREE.Quaternion(), new THREE.Vector3(...part.scale)));
    const position = geometry.getAttribute("position");
    const normal = geometry.getAttribute("normal");
    const low = part.at[1] - part.scale[1];
    for (let i = 0; i < position.count; i++) {
      positions.push(position.getX(i), position.getY(i), position.getZ(i));
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      // Darker underneath, as if the piece shaded itself.
      const lift = Math.min(1, Math.max(0, (position.getY(i) - low) / (part.scale[1] * 2)));
      tint.setHex(part.color).multiplyScalar(0.62 + 0.5 * lift);
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return merged;
}

type Tone = [number, number, number];

/** How a biome looks: palette, light, backdrop and what grows there. */
interface BiomeLook {
  skyTop: number;
  haze: number;
  sun: number;
  /** The warm light around the sun, low in the sky. */
  glow: number;
  skyLight: number;
  groundLight: number;
  beyond: number;
  water: number;
  clouds: number;
  /** Dark and light tone for each surface, indexed by SURFACE id. */
  tones: Record<number, [Tone, Tone]>;
  horizon: HorizonStyle;
  /** Far backdrop models: which, how many metres across, and how far (as a share of that width) to sink them. Empty keeps the drawn horizon. */
  mountains: { model: string; width: number; sink: number }[];
  /** Ground textures for rough, fairway (also tees and fringes), greens and sand. */
  ground: { rough: GroundLayer; semi: GroundLayer; fairway: GroundLayer; green: GroundLayer; sand: GroundLayer };
  /** Scenery models: how tall each stands relative to the course's tree heights, and how wide a shadow it throws. */
  /** shape: a studio model's name (a file in assets/scenery) or a stand-in built in code. flat: the model is thin from the side, so it is planted twice, crossed. */
  scenery: { shape: string; height: number; shade: number; flat?: boolean }[];
}

const LOOKS: Record<string, BiomeLook> = {
  // Lush and tree-lined under a clear summer sky.
  parkland: {
    skyTop: 0x2d6fce,
    haze: 0xc4e2f4,
    sun: 0xfff2d8,
    glow: 0xffd49a,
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
    mountains: [
      { model: "alpine", width: 1050, sink: 0.012 },
      { model: "highland", width: 900, sink: 0.01 },
      { model: "snowy", width: 640, sink: 0.02 },
      { model: "highland", width: 820, sink: 0.01 },
    ],
    ground: {
      rough: { tile: "roughGrass", tint: 0xffffff, metres: 5 },
      semi: { tile: "semiRough", tint: 0xd0dcc8, metres: 4 },
      fairway: { tile: "lightFairway", tint: 0xb4c8ac, metres: 4 },
      green: { tile: "puttingGreen", tint: 0xffffff, metres: 3 },
      sand: { tile: "bunkerSand", tint: 0xffffff, metres: 4 },
    },
    scenery: [
      { shape: "oak", height: 1.15, shade: 0.55 },
      // Redwoods tower: 25 to 60 m and more, over everything else on the course.
      { shape: "sequoia", height: 3.6, shade: 0.3 },
      { shape: "pine", height: 1.35, shade: 0.3 },
      { shape: "azalea", height: 0.16, shade: 0.7 },
      { shape: "oak", height: 1.0, shade: 0.55 },
      { shape: "willow", height: 1.05, shade: 0.5, flat: true },
      { shape: "cypress", height: 1.25, shade: 0.12 },
      { shape: "boxwood", height: 0.13, shade: 0.6 },
      { shape: "pine", height: 1.15, shade: 0.3 },
      { shape: "sequoia", height: 2.9, shade: 0.3 },
      { shape: "euonymus", height: 0.14, shade: 0.6 },
      { shape: "hedge", height: 0.12, shade: 0.9, flat: true },
    ],
  },
  // Seaside: pale firm turf, tawny fescue, grey-blue light, the sea all around.
  links: {
    skyTop: 0x5a82b4,
    haze: 0xd2dde4,
    sun: 0xf4f0e6,
    glow: 0xf6dcb8,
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
    mountains: [],
    ground: {
      rough: { tile: "dyingGrass", tint: 0xffffff, metres: 6 },
      semi: { tile: "semiRough", tint: 0xe6dca0, metres: 5 },
      fairway: { tile: "healthyGrass", tint: 0xffffff, metres: 5 },
      green: { tile: "puttingGreen", tint: 0xffffff, metres: 3 },
      sand: { tile: "bunkerSand", tint: 0xffffff, metres: 4 },
    },
    scenery: [{ shape: "linksbush", height: 0.28, shade: 0.7, flat: true }],
  },
  // Ribbons of green through red-orange sand, mesas on the horizon, hard bright light.
  desert: {
    skyTop: 0x2a66c8,
    haze: 0xf0dcc0,
    sun: 0xfff0d0,
    glow: 0xffb878,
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
    mountains: [
      { model: "redrock", width: 900, sink: 0.012 },
      { model: "plateau", width: 820, sink: 0.015 },
      { model: "sedona", width: 300, sink: 0.03 },
      { model: "redrock", width: 760, sink: 0.012 },
      { model: "plateau", width: 700, sink: 0.015 },
      // One smoking volcano on the far skyline (the studio's model; about 240 m tall out there).
      { model: "volcano", width: 280, sink: 0.02 },
    ],
    ground: {
      rough: { tile: "bunkerSand", tint: 0xe8b89c, metres: 6 },
      semi: { tile: "semiRough", tint: 0xc8c090, metres: 4 },
      fairway: { tile: "lightFairway", tint: 0xb4c8ac, metres: 4 },
      green: { tile: "puttingGreen", tint: 0xffffff, metres: 3 },
      sand: { tile: "bunkerSand", tint: 0xffffff, metres: 4 },
    },
    scenery: [
      { shape: "palm", height: 0.95, shade: 0.3 },
      { shape: "saguaro", height: 0.6, shade: 0.14, flat: true },
      { shape: "linksbush", height: 0.16, shade: 0.7, flat: true },
      { shape: "rock", height: 0.2, shade: 0.7 },
      { shape: "saguaro", height: 0.45, shade: 0.14, flat: true },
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
 * Reads a mesh written by tools/normalise_golfer.py or tools/extract_prop.mjs: vertex and index
 * counts, then int16 positions (millimetres for the golfer, 1/10000 of the height for props), uint16 texture coordinates and
 * uint16 indices.
 */
async function loadPoseGeometry(url: string, unitsPerMetre = 1000): Promise<THREE.BufferGeometry> {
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
  for (let i = 0; i < positions.length; i++, offset += 2) positions[i] = view.getInt16(offset, true) / unitsPerMetre;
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
