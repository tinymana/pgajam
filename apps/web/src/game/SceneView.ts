import { SURFACE, type Terrain } from "@pgajam/engine";
import * as THREE from "three/webgpu";

/**
 * Everything drawn in 3D. Presentation only: it reads course data and is told
 * where the ball is; nothing here feeds back into the simulation.
 */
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
  private readonly clubPivot = new THREE.Group();
  private readonly splashRing: THREE.Mesh;
  private splashAge = 99;
  private fire = false;
  /** When set, a camera move of more than 45 m cuts instead of gliding. */
  cutWhenFar = false;

  private readonly camTarget = new THREE.Vector3(300, 160, 700);
  private readonly lookTarget = new THREE.Vector3(300, 0, 350);
  private readonly look = new THREE.Vector3(300, 0, 350);
  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpColor = new THREE.Color();
  private readonly onResize = (): void => this.resize();

  static async create(canvas: HTMLCanvasElement, terrain: Terrain, forceWebGL: boolean): Promise<SceneView> {
    const renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL });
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

    scene.add(this.buildTerrain());
    this.buildWater();
    this.buildTrees();
    this.buildPins();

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
    texture.anisotropy = 8;
    texture.needsUpdate = true;
    return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map: texture }));
  }

  /** Paints the surface map as a saturated, striped arcade texture: two pixels per metre. */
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
    const base: Record<number, [number, number, number]> = {
      [SURFACE.TEE]: [120, 224, 96],
      [SURFACE.FAIRWAY]: [86, 204, 62],
      [SURFACE.FRINGE]: [104, 214, 78],
      [SURFACE.GREEN]: [140, 236, 122],
      [SURFACE.ROUGH]: [44, 138, 46],
      [SURFACE.SAND]: [246, 226, 160],
      [SURFACE.WATER]: [38, 112, 190],
      [SURFACE.OB]: [30, 98, 40],
    };
    let seed = 1234567;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const surface = c.surfaces[Math.floor(y / scale) * c.surfaceCols + Math.floor(x / scale)] ?? SURFACE.ROUGH;
        const [r, g, b] = base[surface] ?? [44, 138, 46];
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        let shade = 1 + ((seed >>> 24) / 255 - 0.5) * 0.06;
        const mx = x / scale;
        const mz = y / scale;
        if (surface === SURFACE.FAIRWAY) shade *= Math.floor((mx + mz) / 7) % 2 === 0 ? 1.06 : 0.95;
        else if (surface === SURFACE.GREEN) shade *= (Math.floor(mx / 2.5) + Math.floor(mz / 2.5)) % 2 === 0 ? 1.04 : 0.97;
        else if (surface === SURFACE.ROUGH || surface === SURFACE.OB) shade *= 1 + ((seed >>> 16) & 255) / 255 * 0.12 - 0.06;
        const k = (y * w + x) * 4;
        data[k] = Math.min(255, r * shade);
        data[k + 1] = Math.min(255, g * shade);
        data[k + 2] = Math.min(255, b * shade);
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

  private buildTrees(): void {
    const trees = this.terrain.course.trees;
    const foliage = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7), new THREE.MeshLambertMaterial({ color: 0xffffff }), trees.length);
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.22, 1, 6), new THREE.MeshLambertMaterial({ color: 0x7a4a26 }), trees.length);
    const m = this.tmpMatrix;
    const q = new THREE.Quaternion();
    trees.forEach((tree, i) => {
      const y = this.terrain.height(tree.x, tree.z);
      const trunk = tree.height * 0.28;
      m.compose(new THREE.Vector3(tree.x, y + trunk / 2, tree.z), q, new THREE.Vector3(tree.radius * 0.8, trunk, tree.radius * 0.8));
      trunks.setMatrixAt(i, m);
      const crown = tree.height - trunk * 0.6;
      m.compose(new THREE.Vector3(tree.x, y + trunk * 0.6 + crown / 2, tree.z), q, new THREE.Vector3(tree.radius, crown, tree.radius));
      foliage.setMatrixAt(i, m);
      const tint = 0.75 + ((i * 37) % 100) / 100 * 0.4;
      foliage.setColorAt(i, this.tmpColor.setRGB(0.1 * tint, 0.5 * tint, 0.17 * tint));
    });
    foliage.instanceMatrix.needsUpdate = true;
    trunks.instanceMatrix.needsUpdate = true;
    if (foliage.instanceColor) foliage.instanceColor.needsUpdate = true;
    this.scene.add(foliage, trunks);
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

  /** A chunky, big-headed arcade golfer built from primitives. Origin is the ball; target is -z. */
  private buildGolfer(): void {
    const skin = new THREE.MeshLambertMaterial({ color: 0xf0b98d });
    const jersey = new THREE.MeshLambertMaterial({ color: 0xff3d2e });
    const trim = new THREE.MeshLambertMaterial({ color: 0xffd23f });
    const shorts = new THREE.MeshLambertMaterial({ color: 0x1d2b6b });
    const dark = new THREE.MeshLambertMaterial({ color: 0x1b1b22 });
    const steel = new THREE.MeshLambertMaterial({ color: 0xd9dde4 });
    const body = new THREE.Group();
    body.position.set(-0.85, 0, 0.05);

    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      body.add(mesh);
      return mesh;
    };
    add(new THREE.CapsuleGeometry(0.13, 0.5, 4, 10), shorts, 0, 0.42, -0.16);
    add(new THREE.CapsuleGeometry(0.13, 0.5, 4, 10), shorts, 0, 0.42, 0.16);
    add(new THREE.BoxGeometry(0.3, 0.12, 0.2), dark, 0.05, 0.06, -0.16);
    add(new THREE.BoxGeometry(0.3, 0.12, 0.2), dark, 0.05, 0.06, 0.16);
    const torso = add(new THREE.CapsuleGeometry(0.27, 0.42, 6, 14), jersey, 0.06, 1.08, 0);
    torso.rotation.z = -0.28;
    add(new THREE.BoxGeometry(0.5, 0.09, 0.56), trim, 0.06, 0.88, 0);
    // The big head.
    add(new THREE.SphereGeometry(0.36, 20, 16), skin, 0.2, 1.78, 0);
    const cap = add(new THREE.SphereGeometry(0.375, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2.1), trim, 0.2, 1.82, 0);
    cap.rotation.z = -0.15;
    add(new THREE.BoxGeometry(0.34, 0.04, 0.4), trim, 0.5, 1.84, 0);
    add(new THREE.SphereGeometry(0.045, 8, 6), dark, 0.53, 1.76, -0.12);
    add(new THREE.SphereGeometry(0.045, 8, 6), dark, 0.53, 1.76, 0.12);

    // Arms and club swing together around the hands.
    this.clubPivot.position.set(-0.42, 0.98, 0);
    const shaftLength = 1.07;
    const dir = new THREE.Vector3(0.42, -0.98, 0).normalize();
    const align = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, shaftLength, 6), steel);
    shaft.quaternion.copy(align);
    shaft.position.copy(dir).multiplyScalar(shaftLength / 2);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.16), dark);
    head.position.copy(dir).multiplyScalar(shaftLength);
    const arms = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.42, 4, 8), skin);
    arms.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-0.35, 0.5, 0).normalize());
    arms.position.set(-0.16, 0.22, 0);
    this.clubPivot.add(shaft, head, arms);

    this.golfer.add(body, this.clubPivot);
    this.golfer.visible = false;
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

  /** Golfer at the ball, aimed along the compass bearing (radians). */
  setGolfer(x: number, z: number, bearing: number, visible: boolean): void {
    this.golfer.visible = visible;
    if (!visible) return;
    this.golfer.position.set(x, this.terrain.height(x, z), z);
    this.golfer.rotation.y = -bearing;
  }

  /** swing: -1 = top of backswing, 0 = address, +1 = full follow-through. */
  setSwingPose(swing: number): void {
    this.clubPivot.rotation.x = swing < 0 ? swing * 2.5 : swing * 2.3;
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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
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
