import * as THREE from "three/webgpu";
import { clamp, dot, float, texture as textureNode, triplanarTexture, vec3 } from "three/tsl";
import bodyMeshUrl from "../assets/golfer/body.bin?url";
import bodySkin from "../assets/golfer/body.jpg";
import bodyRegions from "../assets/golfer/body_regions.png";
import patternAtlas from "../assets/patterns/atlas.jpg";
import driverMesh from "../assets/golfer/club_driver.bin?url";
import ironMesh from "../assets/golfer/club_iron.bin?url";
import putterMesh from "../assets/golfer/club_putter.bin?url";
import wedgeMesh from "../assets/golfer/club_wedge.bin?url";
import clipData from "../assets/golfer/clips.json";
import clubSkin from "../assets/golfer/clubs.jpg";
import clubHosels from "../assets/golfer/clubs.json";
import poseData from "../assets/golfer/poses.json";
import bodySkinHd from "../assets/golfer/body_hd.jpg";
import herSkinHd from "../assets/golfer/her/body_hd.jpg";
import m2SkinHd from "../assets/golfer/m2/body_hd.jpg";
import m3SkinHd from "../assets/golfer/m3/body_hd.jpg";
import m4SkinHd from "../assets/golfer/m4/body_hd.jpg";
import m5SkinHd from "../assets/golfer/m5/body_hd.jpg";
import f2SkinHd from "../assets/golfer/f2/body_hd.jpg";
import f3SkinHd from "../assets/golfer/f3/body_hd.jpg";
import f4SkinHd from "../assets/golfer/f4/body_hd.jpg";
import fitReference from "../assets/golfer/fit_reference.json";
import fitSkeleton from "../assets/golfer/fit_skeleton.json";
import himFit from "../assets/golfer/fit.json";
import m2Fit from "../assets/golfer/m2/fit.json";
import m3Fit from "../assets/golfer/m3/fit.json";
import m4Fit from "../assets/golfer/m4/fit.json";
import m5Fit from "../assets/golfer/m5/fit.json";
import herFit from "../assets/golfer/her/fit.json";
import f2Fit from "../assets/golfer/f2/fit.json";
import f3Fit from "../assets/golfer/f3/fit.json";
import f4Fit from "../assets/golfer/f4/fit.json";
import skeletonData from "../assets/golfer/skeleton.json";
import herMeshUrl from "../assets/golfer/her/body.bin?url";
import herSkin from "../assets/golfer/her/body.jpg";
import herRegions from "../assets/golfer/her/body_regions.png";
import herSkeleton from "../assets/golfer/her/skeleton.json";
import f2MeshUrl from "../assets/golfer/f2/body.bin?url";
import f2Skin from "../assets/golfer/f2/body.jpg";
import f2Regions from "../assets/golfer/f2/body_regions.png";
import f2Skeleton from "../assets/golfer/f2/skeleton.json";
import f3MeshUrl from "../assets/golfer/f3/body.bin?url";
import f3Skin from "../assets/golfer/f3/body.jpg";
import f3Regions from "../assets/golfer/f3/body_regions.png";
import f3Skeleton from "../assets/golfer/f3/skeleton.json";
import f4MeshUrl from "../assets/golfer/f4/body.bin?url";
import f4Skin from "../assets/golfer/f4/body.jpg";
import f4Regions from "../assets/golfer/f4/body_regions.png";
import f4Skeleton from "../assets/golfer/f4/skeleton.json";
import m2MeshUrl from "../assets/golfer/m2/body.bin?url";
import m2Skin from "../assets/golfer/m2/body.jpg";
import m2Regions from "../assets/golfer/m2/body_regions.png";
import m2Skeleton from "../assets/golfer/m2/skeleton.json";
import m3MeshUrl from "../assets/golfer/m3/body.bin?url";
import m3Skin from "../assets/golfer/m3/body.jpg";
import m3Regions from "../assets/golfer/m3/body_regions.png";
import m3Skeleton from "../assets/golfer/m3/skeleton.json";
import m4MeshUrl from "../assets/golfer/m4/body.bin?url";
import m4Skin from "../assets/golfer/m4/body.jpg";
import m4Regions from "../assets/golfer/m4/body_regions.png";
import m4Skeleton from "../assets/golfer/m4/skeleton.json";
import m5MeshUrl from "../assets/golfer/m5/body.bin?url";
import m5Skin from "../assets/golfer/m5/body.jpg";
import m5Regions from "../assets/golfer/m5/body_regions.png";
import m5Skeleton from "../assets/golfer/m5/skeleton.json";
import { PATTERN_COLUMNS, paintBody, wornGear, type Loadout, type PatternPixels } from "./locker";
import { FAN_MESHES, FAN_SKINS } from "./fanpack";
import { GEAR_BONE, drapeChain, gearByKey } from "./gear";
import { closeFists, defaultFist, type Fist } from "./hands";

// The fan pack's files live apart from the rest (see fanpack.ts).
const GEAR_MESHES: Record<string, string> = {
  ...import.meta.glob<string>("../assets/gear/*.bin", { eager: true, query: "?url", import: "default" }),
  ...FAN_MESHES,
};
const GEAR_SKINS: Record<string, string> = {
  ...import.meta.glob<string>("../assets/gear/*.jpg", { eager: true, import: "default" }),
  ...FAN_SKINS,
};
/** A gear file's address, wherever it lives. */
const gearFile = (files: Record<string, string>, key: string, extension: string): string | undefined => files[`../assets/gear/${key}.${extension}`] ?? files[`../assets/fanpack/${key}.${extension}`];

const STEAM_PUFFS = 9;
let steamTexture: THREE.Texture | null = null;
/** A soft white puff, drawn once and shared. */
function steamPuff(): THREE.Texture {
  if (steamTexture) return steamTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext("2d");
  if (context) {
    const fade = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, "rgba(255,255,255,1)");
    fade.addColorStop(0.45, "rgba(255,255,255,0.5)");
    fade.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = fade;
    context.fillRect(0, 0, 64, 64);
  }
  steamTexture = new THREE.CanvasTexture(canvas);
  steamTexture.colorSpace = THREE.SRGBColorSpace;
  return steamTexture;
}

/** How big one repeat of a pattern printed on a model is, in metres (the same as on the clothes). */
const PRINT_SIZE = 0.26;
const printTiles = new Map<number, THREE.Texture>();
/** One pattern cut out of the atlas as a texture that repeats. */
function printTile(tile: number): THREE.Texture {
  const known = printTiles.get(tile);
  if (known) return known;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.MirroredRepeatWrapping;
  texture.wrapT = THREE.MirroredRepeatWrapping;
  const image = new Image();
  image.onload = () => {
    const side = image.naturalWidth / PATTERN_COLUMNS;
    canvas.getContext("2d")?.drawImage(image, (tile % PATTERN_COLUMNS) * side, Math.floor(tile / PATTERN_COLUMNS) * side, side, side, 0, 0, 256, 256);
    texture.needsUpdate = true;
  };
  image.src = patternAtlas;
  printTiles.set(tile, texture);
  return texture;
}

/**
 * A model printed with a pattern. The pattern is laid on from three sides, so it runs evenly over
 * the model whatever its own unwrapping; the model's own texture is kept only as light and dark,
 * so panels, seams and soles still read.
 */
function printedMaterial(skin: THREE.Texture, tile: number, width: number): THREE.Material {
  const material = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide });
  const shade = clamp(dot(textureNode(skin).rgb, vec3(0.2126, 0.7152, 0.0722)).mul(0.5).add(0.6), 0.6, 1.1);
  material.colorNode = triplanarTexture(textureNode(printTile(tile)), null, null, float(width / PRINT_SIZE)).rgb.mul(shade);
  return material;
}
/** With model shoes on, the bare feet are drawn this much smaller, about the ankle, so they sit inside the shoes. */
const FOOT_IN_SHOE = 0.66;

/**
 * The studio's rigged golfer and clubs.
 *
 * The body is one skinned mesh on a 24-joint skeleton (tools/extract_skin.mjs).
 * It has no animation clips, so the swing is posed here: a handful of key
 * poses, blended by how far through the swing the player is. Hips, spine and
 * head are turned directly; arms and legs are solved so the hands stay on the
 * grip and the feet stay planted. tools/rig_preview.py is the same method in
 * Python, used to design the poses.
 *
 * Model space: the golfer faces +z, his left (and the target) is +x, y is up,
 * feet on y = 0, life size.
 */

export type ClubKind = "driver" | "iron" | "wedge" | "putter";
/** After a hole: a fist pump (birdie), a jumping fist pump (eagle or better), a walk-off, or none. */
export type Mood = "celebrate" | "jump" | "dance" | "walk" | null;

interface Pose {
  hips: number[];
  hipsRot: number[];
  spine: number[];
  head: number[];
  handL: number[];
  handR: number[];
  stance: number;
  footL: number[];
  footR: number[];
  heelL: number;
  heelR: number;
  club: number[];
  /** The right hand lets go of the club and goes to handR (a fist pump), rather than taking the grip. */
  freeRight?: boolean;
}
type PoseName = "address" | "top" | "through" | "finish" | "celebrate";
const POSES = poseData as Record<PoseName, Pose>;

/**
 * Each club: its model, how long it is drawn, which end of the model is the head, whether the
 * head's broad side lies flat on the ground (a driver) or stands facing the target (irons and the
 * putter), and how far in front of the head's middle the ball sits.
 */
/**
 * The rack clubs (the studio's golf-club.glb, converted by tools/convert_rack_clubs.py): every club
 * one unit long, butt at 0 and head at 1, its head square to the shaft from `hosel` on (as a share
 * of the length from the butt), set to the golfer's lie at load (setLie); one skin for all.
 */
const CLUBS: Record<ClubKind, { mesh: string; skin: string; length: number; headAtTop: boolean; flat: boolean; ballAhead: number; hosel: number }> = {
  driver: { mesh: driverMesh, skin: clubSkin, length: 1.14, headAtTop: true, flat: false, ballAhead: 0.12, hosel: clubHosels.driver },
  iron: { mesh: ironMesh, skin: clubSkin, length: 1.05, headAtTop: true, flat: false, ballAhead: 0.06, hosel: clubHosels.iron },
  wedge: { mesh: wedgeMesh, skin: clubSkin, length: 1.02, headAtTop: true, flat: false, ballAhead: 0.06, hosel: clubHosels.wedge },
  putter: { mesh: putterMesh, skin: clubSkin, length: 1.0, headAtTop: true, flat: false, ballAhead: 0.07, hosel: clubHosels.putter },
};
/** How far down the shaft from the middle of the left fist the right fist holds the club, metres. */
const HAND_GAP = 0.085;
/** How much of the club sticks out above the middle of the lead fist: a real grip shows a finger's width past the hand (D-66). */
const BUTT = 0.06;
const DEG = Math.PI / 180;

const JOINTS = skeletonData.joints;

/**
 * Motion-captured swings (Mixamo, converted by tools/convert_mixamo.mjs). Each frame holds every
 * joint's turn away from the mocap's T-pose, its hips' place, and where its hands are from the top
 * of its spine. The rig adds its own correction from our A-pose to that T-pose, reaches our golfer's
 * hands to the mocap's, and keeps the club in the left hand as the mocap's hand turns.
 */
interface Clip {
  fps: number;
  restDirs: (number[] | null)[];
  frames: number[][];
  hips: number[][];
  handsL: number[][];
  handsR: number[][];
  marks: { address: number; top: number; impact: number; finish: number };
}
type ClipName = "drive" | "chip" | "putt";
const CLIPS = clipData.clips as Record<ClipName, Clip>;
/** standTaller: how much of each spine joint's bend from the one below it keeps (the rest is straightened out). */
const STAND_TALLER: [string, number][] = [["Spine02", 0.65], ["Spine01", 0.55], ["Spine", 0.55], ["neck", 0.6], ["Head", 0.8]];
/** Which swing each club uses: the full swing for the driver and irons, the chip for wedges. */
const CLIP_FOR: Record<ClubKind, ClipName> = { driver: "drive", iron: "drive", wedge: "chip", putter: "putt" };
/** Each joint's bone, as two joints (from, to), for the A-to-T correction: the same pairs the converter used. */
const BONE_OF: Record<string, [string, string]> = { Spine02: ["Spine02", "Spine01"], Spine01: ["Spine01", "Spine"], Spine: ["Spine", "neck"], neck: ["neck", "Head"], Head: ["Head", "head_end"] };
for (const side of ["Left", "Right"]) {
  Object.assign(BONE_OF, {
    [`${side}Shoulder`]: [`${side}Shoulder`, `${side}Arm`],
    [`${side}Arm`]: [`${side}Arm`, `${side}ForeArm`],
    [`${side}ForeArm`]: [`${side}ForeArm`, `${side}Hand`],
    [`${side}Hand`]: [`${side}ForeArm`, `${side}Hand`],
    [`${side}UpLeg`]: [`${side}UpLeg`, `${side}Leg`],
    [`${side}Leg`]: [`${side}Leg`, `${side}Foot`],
    [`${side}Foot`]: [`${side}Foot`, `${side}ToeBase`],
    [`${side}ToeBase`]: [`${side}Foot`, `${side}ToeBase`],
  });
}
const INDEX: Record<string, number> = {};
JOINTS.forEach((joint, i) => (INDEX[joint.name] = i));
/** Rest position of every joint, from the fourth column of its rest matrix. */
const restOf = (joints: { world: number[] }[]): THREE.Vector3[] => joints.map((joint) => new THREE.Vector3(joint.world[12], joint.world[13], joint.world[14]));

/**
 * The golfers a player can be. Both are the studio's models on the same 24-joint skeleton, joint
 * for joint (tools/build_body.py), so one set of poses and one rig serves both; only where the
 * joints sit, the mesh and the skin differ.
 */
export type BodyKind = "him" | "m2" | "m3" | "m4" | "m5" | "her" | "f2" | "f3" | "f4";
/** Each golfer: mesh, skin, region map, rest joints, and the skin's own colour (for skin tones; see paintBody). */
interface Box { min: number[]; max: number[] }
/** A body's head and feet as its mesh fills them at rest (tools/measure_fit.py): hats and shoes are fitted to these. */
interface Fit { head: Box; footL: Box; footR: Box }
const BODIES: Record<BodyKind, { mesh: string; skin: string; regions: string; rest: THREE.Vector3[]; skinBase?: [number, number, number]; fit: Fit; skinHd: string }> = {
  him: { mesh: bodyMeshUrl, skin: bodySkin, regions: bodyRegions, rest: restOf(JOINTS), skinBase: [181, 125, 88], fit: himFit, skinHd: bodySkinHd },
  m2: { mesh: m2MeshUrl, skin: m2Skin, regions: m2Regions, rest: restOf(m2Skeleton.joints), skinBase: [122, 67, 20], fit: m2Fit, skinHd: m2SkinHd },
  m3: { mesh: m3MeshUrl, skin: m3Skin, regions: m3Regions, rest: restOf(m3Skeleton.joints), skinBase: [182, 136, 104], fit: m3Fit, skinHd: m3SkinHd },
  m4: { mesh: m4MeshUrl, skin: m4Skin, regions: m4Regions, rest: restOf(m4Skeleton.joints), skinBase: [132, 74, 32], fit: m4Fit, skinHd: m4SkinHd },
  m5: { mesh: m5MeshUrl, skin: m5Skin, regions: m5Regions, rest: restOf(m5Skeleton.joints), skinBase: [133, 71, 13], fit: m5Fit, skinHd: m5SkinHd },
  her: { mesh: herMeshUrl, skin: herSkin, regions: herRegions, rest: restOf(herSkeleton.joints), skinBase: [206, 135, 98], fit: herFit, skinHd: herSkinHd },
  f2: { mesh: f2MeshUrl, skin: f2Skin, regions: f2Regions, rest: restOf(f2Skeleton.joints), skinBase: [140, 75, 35], fit: f2Fit, skinHd: f2SkinHd },
  f3: { mesh: f3MeshUrl, skin: f3Skin, regions: f3Regions, rest: restOf(f3Skeleton.joints), skinBase: [206, 144, 106], fit: f3Fit, skinHd: f3SkinHd },
  f4: { mesh: f4MeshUrl, skin: f4Skin, regions: f4Regions, rest: restOf(f4Skeleton.joints), skinBase: [156, 96, 55], fit: f4Fit, skinHd: f4SkinHd },
};
/** The joints of the first studio golfer, whom every hat, chain and shoe was fitted on (he has since been replaced; D-56). */
const FIT_REST = restOf(fitSkeleton.joints);
const FIT_BOX: Fit = fitReference;
/** A foot's box, sound: a rig can weight one heel to the leg, which cuts that foot's box short; then the other foot, mirrored, stands in. */
function footBox(fit: Fit, side: 1 | -1): Box {
  const len = (b: Box): number => (b.max[2] ?? 0) - (b.min[2] ?? 0);
  const mirror = (b: Box): Box => ({ min: [-(b.max[0] ?? 0), b.min[1] ?? 0, b.min[2] ?? 0], max: [-(b.min[0] ?? 0), b.max[1] ?? 0, b.max[2] ?? 0] });
  const own = side === 1 ? fit.footL : fit.footR;
  const other = side === 1 ? fit.footR : fit.footL;
  return len(own) < len(other) * 0.85 ? mirror(other) : own;
}
/** The Pro Shop's GOLFER items, by body. */
const BODY_OF: Record<string, BodyKind> = { "body-him": "him", "body-him-2": "m2", "body-him-3": "m3", "body-him-4": "m4", "body-him-5": "m5", "body-her": "her", "body-her-2": "f2", "body-her-3": "f3", "body-her-4": "f4" };

function mix(a: number[], b: number[], t: number): number[] {
  return a.map((v, i) => v + ((b[i] ?? v) - v) * t);
}

function blend(a: Pose, b: Pose, t: number): Pose {
  return {
    hips: mix(a.hips, b.hips, t),
    hipsRot: mix(a.hipsRot, b.hipsRot, t),
    spine: mix(a.spine, b.spine, t),
    head: mix(a.head, b.head, t),
    handL: mix(a.handL, b.handL, t),
    handR: mix(a.handR, b.handR, t),
    stance: a.stance + (b.stance - a.stance) * t,
    footL: mix(a.footL, b.footL, t),
    footR: mix(a.footR, b.footR, t),
    heelL: a.heelL + (b.heelL - a.heelL) * t,
    heelR: a.heelR + (b.heelR - a.heelR) * t,
    club: mix(a.club, b.club, t),
  };
}

const ease = (t: number): number => t * t * (3 - 2 * t);

export class GolferRig {
  /** Add this to the scene. Its origin is the golfer's feet; +x is toward the target. */
  readonly group = new THREE.Group();
  /** Where the club head rests at address, in model space: the ball goes here. */
  readonly ball = { x: 0.02, z: 0.64 };

  private readonly bones: THREE.Bone[] = [];
  private readonly rot: THREE.Quaternion[] = JOINTS.map(() => new THREE.Quaternion());
  /** Where this golfer's joints sit at rest: copied from the body in use, and changed in place when another is chosen. */
  private readonly rest: THREE.Vector3[] = BODIES.him.rest.map((p) => p.clone());
  private readonly pos: THREE.Vector3[] = BODIES.him.rest.map((p) => p.clone());
  private bodyKind: BodyKind = "him";
  /** Where each body's closed hands hold the shaft, once its mesh has loaded. */
  private readonly fists = new Map<BodyKind, { left: Fist; right: Fist }>();
  private readonly q1 = new THREE.Quaternion();
  private readonly skinned: THREE.SkinnedMesh;
  private readonly inverses: THREE.Matrix4[] = [];
  private readonly bodyGeometry = new Map<BodyKind, Promise<THREE.BufferGeometry>>();
  private readonly material: THREE.MeshLambertMaterial;
  private readonly clubs = {} as Record<ClubKind, THREE.Mesh>;
  private club: ClubKind = "driver";
  private clubSet = false;
  /** Which side of the shaft each club's toe is on in its model: +1 or −1 along the model's x. */
  private readonly toe: Record<ClubKind, number> = { driver: 1, iron: 1, wedge: 1, putter: 1 };
  leftHanded = false;
  private address: Pose = POSES.address;
  private readonly grip = new THREE.Vector3();
  private readonly below = new THREE.Vector3();
  private readonly clubDir = new THREE.Vector3(0, -0.8, 0.6);
  private last = Number.NaN;
  /** Per body: each joint's turn from our A-pose to the mocap's T-pose. */
  private readonly clipFix = new Map<BodyKind, THREE.Quaternion[]>();
  /** The shaft's direction in the left hand's own frame, set at the clip's address (per club and body). */
  private clubInHand: { key: string; dir: THREE.Vector3 } | null = null;
  /** The clip frame where the head reaches the ball (found per club and body: the mocap's own mark is a frame or so early for our longer arms). */
  private impactAt = 0;
  /** Where the follow-through ends: the clip's finish, or for a putt, as far through as it went back. */
  private finishAt = 0;
  private readonly handQ = new THREE.Quaternion();
  private readonly qa = new THREE.Quaternion();
  private readonly qb = new THREE.Quaternion();
  private readonly qc = new THREE.Quaternion();

  // Scratch values, reused every frame.
  private readonly e = new THREE.Euler(0, 0, 0, "YXZ");
  private readonly q = new THREE.Quaternion();
  private readonly v1 = new THREE.Vector3();
  private readonly v2 = new THREE.Vector3();
  private readonly v3 = new THREE.Vector3();
  private readonly v4 = new THREE.Vector3();
  private readonly v5 = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();

  constructor() {
    const texture = new THREE.TextureLoader().load(bodySkin);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = false;
    this.material = new THREE.MeshLambertMaterial({ map: texture });

    // Bones are kept flat (no parent-child links): each frame every bone is given its finished
    // place in model space, so a bone's inverse is just "move back from its rest position".
    JOINTS.forEach((_, i) => {
      const bone = new THREE.Bone();
      bone.position.copy(this.rest[i]!);
      this.bones.push(bone);
      this.group.add(bone);
      this.inverses.push(new THREE.Matrix4().makeTranslation(-this.rest[i]!.x, -this.rest[i]!.y, -this.rest[i]!.z));
    });
    const skeleton = new THREE.Skeleton(this.bones, this.inverses);
    const body = new THREE.SkinnedMesh(new THREE.BufferGeometry(), this.material);
    body.frustumCulled = false;
    body.visible = false;
    body.bind(skeleton, new THREE.Matrix4());
    this.group.add(body);
    this.skinned = body;
    void this.meshOf("him").then((geometry) => {
      if (this.bodyKind !== "him") return;
      body.geometry = geometry;
      body.visible = true;
    });

    for (const kind of Object.keys(CLUBS) as ClubKind[]) {
      const spec = CLUBS[kind];
      const skin = new THREE.TextureLoader().load(spec.skin);
      skin.colorSpace = THREE.SRGBColorSpace;
      skin.flipY = false;
      // A little shine, so the chrome and gold catch the sun.
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshPhongMaterial({ map: skin, side: THREE.DoubleSide, shininess: 60, specular: 0x8a8a8a }));
      mesh.visible = false;
      mesh.frustumCulled = false;
      // (The converter already draws the shaft and grip a little thicker than life.)
      mesh.scale.setScalar(spec.length);
      this.clubs[kind] = mesh;
      this.group.add(mesh);
      void loadStatic(spec.mesh).then((geometry) => {
        if (!spec.flat) this.toe[kind] = setLie(geometry, spec.headAtTop, this.lieAngle(kind), spec.hosel);
        mesh.geometry = geometry;
        mesh.visible = kind === this.club;
        this.last = Number.NaN;
        this.setSwing(0, null);
      });
    }
    this.setClub("driver");
  }

  private meshOf(kind: BodyKind): Promise<THREE.BufferGeometry> {
    let mesh = this.bodyGeometry.get(kind);
    if (!mesh) {
      // The hands are modelled open; they are closed as the mesh loads (hands.ts).
      mesh = loadSkinned(BODIES[kind].mesh).then((geometry) => {
        this.fists.set(kind, closeFists(geometry, BODIES[kind].rest, INDEX));
        return geometry;
      });
      this.bodyGeometry.set(kind, mesh);
    }
    return mesh;
  }

  /**
   * Becomes the other golfer: her joints, mesh and skin in place of his (or back). The worn models
   * are taken off, to be put back on at her joints, and the clothes are painted again on her skin.
   */
  private useBody(kind: BodyKind): void {
    if (kind === this.bodyKind) return;
    this.bodyKind = kind;
    const body = BODIES[kind];
    body.rest.forEach((p, i) => {
      this.rest[i]!.copy(p);
      this.inverses[i]!.makeTranslation(-p.x, -p.y, -p.z);
    });
    for (const meshes of this.gear.values()) for (const mesh of meshes) mesh.removeFromParent();
    this.gear.clear();
    this.hanging.length = 0;
    this.worn = [];
    this.paintSource = null;
    this.outfitKey = "";
    this.skinned.visible = false;
    void this.meshOf(kind).then((geometry) => {
      if (this.bodyKind !== kind) return;
      this.skinned.geometry = geometry;
      this.skinned.visible = true;
    });
    // The club is fitted to her reach, and the next frame poses her from scratch.
    this.last = Number.NaN;
    const club = this.club;
    this.club = club === "driver" ? "iron" : "driver";
    this.setClub(club);
  }

  /** How steeply this club's shaft drops from the hands to the ground at address (the downward share of its direction). */
  private dropOf(kind: ClubKind): number {
    const clip = CLIPS[CLIP_FOR[kind]];
    if (clip) this.solveClip(clip, clip.marks.address);
    else this.solve(POSES.address);
    return Math.min(0.985, Math.max(0.2, (this.grip.y - 0.02) / (CLUBS[kind].length - BUTT)));
  }

  /** The angle the head must be set at, against a head square to the shaft, for its sole to lie flat at address. */
  private lieAngle(kind: ClubKind): number {
    const drop = this.dropOf(kind);
    return Math.atan2(Math.sqrt(1 - drop * drop), drop);
  }

  private outfit: Loadout | null = null;
  private outfitKey = "";
  private paintSource: Promise<{ base: Uint8ClampedArray; regions: Uint8ClampedArray; size: number; half: number; patterns: PatternPixels }> | null = null;

  private readonly gear = new Map<string, THREE.Mesh[]>();

  /** Puts on the studio models the loadout calls for (hat, shades, chain, shoes) and takes off the rest. */
  private wear(keys: string[]): void {
    // A model only shows once its shape has loaded: the WebGPU renderer keeps the first form it draws
    // a mesh in, so one shown while still empty stayed invisible after its shape arrived. That is
    // what left a golfer bare after switching between him and her.
    for (const [key, meshes] of this.gear) for (const mesh of meshes) mesh.visible = keys.includes(key) && mesh.geometry.getAttribute("position") !== undefined;
    let shod = false;
    for (const worn of keys) {
      // A printed model is `<key>#<pattern>`; it is its own entry, with its own material.
      const [key = "", print] = worn.split("#");
      const gear = gearByKey(key);
      if (!gear) continue;
      if (gear.slot === "shoes") shod = true;
      if (this.gear.has(worn)) continue;
      const url = gearFile(GEAR_MESHES, key, "bin");
      if (!url) continue;
      const skin = new THREE.TextureLoader().load(gearFile(GEAR_SKINS, key, "jpg") ?? "");
      skin.colorSpace = THREE.SRGBColorSpace;
      skin.flipY = false;
      const material = print === undefined ? new THREE.MeshLambertMaterial({ map: skin, side: THREE.DoubleSide }) : printedMaterial(skin, Number(print), gear.width);
      const geometry = new THREE.BufferGeometry();
      // Shoes come as one model (a right shoe), worn on both feet, mirrored for the left.
      const sides = gear.slot === "shoes" ? [1, -1] : [1];
      const meshes = sides.map((side) => {
        if (gear.slot === "bag") {
          // A bag stands on the ground beside the golfer and does not move with the swing.
          const mesh = new THREE.Mesh(geometry, material);
          mesh.position.set(gear.at[0], gear.at[1], gear.at[2]);
          mesh.rotation.set(0, (gear.yaw ?? 0) * DEG, 0);
          mesh.scale.setScalar(gear.width);
          mesh.visible = false;
          mesh.frustumCulled = false;
          this.group.add(mesh);
          return mesh;
        }
        if (gear.slot === "bottom") {
          // A skirt hangs from the hips but does not tip as far as they do: placed each frame (see hang).
          const mesh = new THREE.Mesh(geometry, material);
          mesh.scale.setScalar(gear.width);
          mesh.visible = false;
          mesh.frustumCulled = false;
          this.group.add(mesh);
          const hips = FIT_REST[INDEX["Hips"]!]!;
          const offset = new THREE.Vector3(gear.at[0], gear.at[1], gear.at[2]).sub(hips);
          this.hanging.push({ mesh, offset });
          // Placed now as well as every frame: a golfer standing still is not re-posed.
          this.hang();
          return mesh;
        }
        const boneName = gear.slot === "shoes" ? (side === 1 ? "LeftFoot" : "RightFoot") : GEAR_BONE[gear.slot];
        const bone = this.bones[INDEX[boneName]!]!;
        const rest = this.rest[INDEX[boneName]!]!;
        const mesh = new THREE.Mesh(geometry, material);
        // The foot bones are shrunk while shoes are on; the shoe rides on one, so it is sized back up to match.
        const undo = gear.slot === "shoes" ? 1 / FOOT_IN_SHOE : 1;
        // Fits were set on the first golfer. A chain moves with the neck (FIT_REST). Hats and shades,
        // and shoes, are carried from his head and feet onto this body's, as its mesh fills them
        // (FIT_BOX against the body's own fit), and sized to match.
        const shift = this.v5.set(0, 0, 0);
        if (gear.drape) shift.copy(this.rest[INDEX["neck"]!]!).sub(FIT_REST[INDEX["neck"]!]!);
        const fit = BODIES[this.bodyKind].fit;
        if (gear.drape) {
          // A draped chain's points are already in the body's rest space; it only needs carrying by its bone.
          mesh.position.set(shift.x - rest.x, shift.y - rest.y, shift.z - rest.z);
        } else {
          let at = new THREE.Vector3(gear.at[0] * side, gear.at[1], gear.at[2]);
          let width = gear.width;
          let tall = 1;
          if (gear.slot === "hat" || gear.slot === "eyewear") {
            // Anchored at the top of the head, in the middle; as wide and deep as the head, but only
            // as much taller as the head is (the new golfers' heads are broad with hair, not tall),
            // so a cap's brim stays at the forehead instead of dropping over the eyes.
            const from = FIT_BOX.head;
            const to = fit.head;
            const extent = (b: Box, k: number): number => (b.max[k] ?? 0) - (b.min[k] ?? 0);
            const s = (extent(to, 0) / extent(from, 0) + extent(to, 2) / extent(from, 2)) / 2;
            tall = extent(to, 1) / extent(from, 1) / s;
            const anchor = (b: Box): THREE.Vector3 => new THREE.Vector3(((b.min[0] ?? 0) + (b.max[0] ?? 0)) / 2, b.max[1] ?? 0, ((b.min[2] ?? 0) + (b.max[2] ?? 0)) / 2);
            at = at.sub(anchor(from)).multiply(new THREE.Vector3(s, s * tall, s)).add(anchor(to));
            width *= s;
          } else if (gear.slot === "shoes") {
            // Anchored at the heel, under the middle of the foot, on the ground; scaled by the foot's length.
            // (Worked on the left foot; the right is its mirror.)
            const from = footBox(FIT_BOX, 1);
            const to = footBox(fit, side === 1 ? 1 : -1);
            const len = (b: Box): number => (b.max[2] ?? 0) - (b.min[2] ?? 0);
            const s = len(to) / len(from);
            const left = new THREE.Vector3(gear.at[0], gear.at[1], gear.at[2]);
            const heel = new THREE.Vector3(((from.min[0] ?? 0) + (from.max[0] ?? 0)) / 2, 0, from.min[2] ?? 0);
            const placed = left.sub(heel).multiplyScalar(s);
            at = new THREE.Vector3(((to.min[0] ?? 0) + (to.max[0] ?? 0)) / 2 + placed.x * side, gear.at[1], (to.min[2] ?? 0) + placed.z);
            width *= s;
          }
          mesh.position.set((at.x - rest.x) * undo, (at.y - rest.y) * undo, (at.z - rest.z) * undo);
          mesh.rotation.set((gear.pitch ?? 0) * DEG, (gear.yaw ?? 0) * DEG * side, 0, "XYZ");
          // The shoe models are right shoes (toe along -x, so their sides are along z). Flipping z
          // swaps a shoe's inside and outside without turning it round: the left foot gets a left shoe.
          const across = gear.slot === "shoes" ? -1 : 1;
          mesh.scale.set(width * side * undo, width * tall * undo, width * across * undo);
        }
        mesh.visible = false;
        mesh.frustumCulled = false;
        bone.add(mesh);
        return mesh;
      });
      this.gear.set(worn, meshes);
      void loadStatic(url).then((loaded) => {
        // A fresh geometry, handed to the meshes, rather than filling in the empty one they were made with.
        const shaped = loaded.clone();
        if (gear.drape) {
          const position = shaped.getAttribute("position");
          shaped.setAttribute("position", new THREE.BufferAttribute(drapeChain(position.array, gear.width), 3));
          shaped.computeVertexNormals();
        }
        for (const mesh of meshes) {
          mesh.geometry = shaped;
          mesh.visible = this.worn.includes(worn);
        }
      });
    }
    this.worn = keys;
    const size = shod ? FOOT_IN_SHOE : 1;
    for (const name of ["LeftFoot", "LeftToeBase", "RightFoot", "RightToeBase"]) this.bones[INDEX[name]!]!.scale.setScalar(size);
    this.tuckFeet(shod);
  }

  /** Each body's mesh positions as loaded (fists closed), kept while its feet are tucked into model shoes. */
  private readonly untucked = new Map<BodyKind, Float32Array>();

  /**
   * The studio's newer golfers wear modelled sneakers, and some rigs weight the heel to the leg, so
   * shrinking the foot bones (FOOT_IN_SHOE) leaves part of the sneaker poking out of a Pro Shop
   * shoe. With model shoes on, everything in the foot's box below the ankle is drawn in toward the
   * foot's middle as well; taken off, the mesh goes back as it was.
   */
  private tuckFeet(on: boolean): void {
    const kind = this.bodyKind;
    void this.meshOf(kind).then((geometry) => {
      if (this.bodyKind !== kind) return;
      const position = geometry.getAttribute("position") as THREE.BufferAttribute;
      const array = position.array as Float32Array;
      let original = this.untucked.get(kind);
      if (!on) {
        if (!original) return;
        array.set(original);
        this.untucked.delete(kind);
        position.needsUpdate = true;
        return;
      }
      if (original) return;
      original = array.slice();
      this.untucked.set(kind, original);
      const fit = BODIES[kind].fit;
      for (const side of [1, -1] as const) {
        const box = footBox(fit, side);
        const x0 = (box.min[0] ?? 0) - 0.03;
        const x1 = (box.max[0] ?? 0) + 0.03;
        const z0 = (box.min[2] ?? 0) - 0.03;
        const z1 = (box.max[2] ?? 0) + 0.03;
        const top = (box.max[1] ?? 0.12) + 0.01;
        const cx = ((box.min[0] ?? 0) + (box.max[0] ?? 0)) / 2;
        const cz = ((box.min[2] ?? 0) + (box.max[2] ?? 0)) / 2;
        for (let i = 0; i < position.count; i++) {
          const x = original[i * 3]!;
          const y = original[i * 3 + 1]!;
          const z = original[i * 3 + 2]!;
          if (y > top || x < x0 || x > x1 || z < z0 || z > z1) continue;
          // Drawn in most at the sole, a little less toward the collar (the sock above stays put).
          const t = 0.66 + 0.18 * (y / top);
          array[i * 3] = cx + (x - cx) * t;
          array[i * 3 + 1] = 0.03 + (y - 0.03) * (0.85 + 0.15 * (y / top));
          array[i * 3 + 2] = cz + (z - cz) * t;
        }
      }
      position.needsUpdate = true;
    });
  }
  private worn: string[] = [];
  /** Models hung from the hips (a skirt), and where each sits from the hip joint at rest. */
  private readonly hanging: { mesh: THREE.Mesh; offset: THREE.Vector3 }[] = [];
  private readonly q2 = new THREE.Quaternion();
  private readonly q3 = new THREE.Quaternion();

  /**
   * Hangs a skirt from the hips: it turns with them fully, but tips only half as far as they do
   * when the golfer bends over the ball, as cloth would.
   */
  private hang(): void {
    if (this.hanging.length === 0) return;
    const hips = INDEX["Hips"]!;
    const turned = this.rot[hips]!;
    const ahead = this.v1.set(0, 0, 1).applyQuaternion(turned);
    this.q2.setFromAxisAngle(this.v2.set(0, 1, 0), Math.atan2(ahead.x, ahead.z));
    this.q3.copy(this.q2).slerp(turned, 0.5);
    for (const { mesh, offset } of this.hanging) {
      mesh.quaternion.copy(this.q3);
      mesh.position.copy(offset).applyQuaternion(this.q3).add(this.pos[hips]!);
    }
  }

  /** For tests: each model worn, whether it shows, and whether it is attached to the body. */
  /**
   * For tests: where each worn shoe sits on its foot, in metres, in the golfer group's own space.
   * `sole` is the lowest point of the shoe (0 is the ground he stands on); `heelGap` is how far the
   * ankle joint is behind the shoe's middle, along the foot; `ankle` the ankle joint's height.
   */
  shoeState(): { key: string; side: number; sole: number; ankle: number; heelGap: number; size: number }[] {
    const out: { key: string; side: number; sole: number; ankle: number; heelGap: number; size: number }[] = [];
    this.group.updateMatrixWorld(true);
    const toGroup = new THREE.Matrix4().copy(this.group.matrixWorld).invert();
    for (const [key, meshes] of this.gear) {
      if (!key.startsWith("shoe")) continue;
      meshes.forEach((mesh, i) => {
        if (!mesh.geometry.getAttribute("position")) return;
        const box = new THREE.Box3().setFromObject(mesh).applyMatrix4(toGroup);
        const bone = mesh.parent;
        const ankle = bone ? bone.getWorldPosition(new THREE.Vector3()).applyMatrix4(toGroup) : new THREE.Vector3();
        const centre = box.getCenter(new THREE.Vector3());
        out.push({ key, side: i === 0 ? 1 : -1, sole: box.min.y, ankle: ankle.y, heelGap: Math.hypot(centre.x - ankle.x, centre.z - ankle.z), size: box.getSize(new THREE.Vector3()).length() });
      });
    }
    return out;
  }

  gearState(): { key: string; visible: boolean; attached: boolean }[] {
    return [...this.gear].map(([key, meshes]) => ({ key, visible: meshes.every((mesh) => mesh.visible), attached: meshes.every((mesh) => mesh.parent !== null) }));
  }

  /** Dresses the golfer: paints the loadout's clothes, hair and skin tone onto the body texture, and puts on its models. */
  setOutfit(loadout: Loadout): void {
    this.useBody(BODY_OF[loadout.body] ?? "him");
    this.wear(wornGear(loadout));
    const key = [loadout.body, loadout.skin, loadout.hair, loadout.top, loadout.bottom, loadout.shoes, loadout.glove].join("|");
    if (key === this.outfitKey) return;
    this.outfitKey = key;
    this.outfit = loadout;
    const body = BODIES[this.bodyKind];
    this.paintSource ??= Promise.all([pixelsOf(this.hd ? body.skinHd : body.skin), pixelsOf(body.regions), pixelsOf(patternAtlas)]).then(([base, regions, atlas]) => ({
      base: base.data,
      regions: regions.data,
      size: base.width,
      half: regions.height,
      patterns: { data: atlas.data, width: atlas.width, tile: atlas.width / PATTERN_COLUMNS },
    }));
    void this.paintSource.then(
      (source) => this.paint(source, key),
      () => {
        // The pictures would not load: try again on the next change of clothes, and meanwhile wear
        // the body's own texture, unpainted, rather than show a black figure.
        this.paintSource = null;
        this.outfitKey = "";
        if (!this.material.map) {
          const plain = new THREE.TextureLoader().load(this.hd ? body.skinHd : body.skin);
          plain.colorSpace = THREE.SRGBColorSpace;
          plain.flipY = false;
          this.material.map = plain;
          this.material.needsUpdate = true;
        }
      },
    );
  }

  private paint(source: Awaited<NonNullable<GolferRig["paintSource"]>>, key: string): void {
    {
      if (this.outfitKey !== key || !this.outfit) return;
      const pixels = paintBody(source.base, source.size, source.regions, source.half, this.outfit, source.patterns, BODIES[this.bodyKind].skinBase);
      const texture = new THREE.DataTexture(new Uint8Array(pixels.buffer), source.size, source.size, THREE.RGBAFormat);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.flipY = false;
      texture.magFilter = THREE.LinearFilter;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.generateMipmaps = true;
      texture.anisotropy = 8;
      texture.needsUpdate = true;
      const old = this.material.map;
      this.material.map = texture;
      this.material.needsUpdate = true;
      old?.dispose();
    }
  }

  /** Right- or left-handed. A left-hander is the mirror image, standing on the other side of the ball. */
  setHanded(left: boolean): void {
    this.leftHanded = left;
    this.group.scale.z = left ? -1 : 1;
    this.material.side = left ? THREE.DoubleSide : THREE.FrontSide;
    this.material.needsUpdate = true;
  }

  /** Puts a different club in his hands and re-fits the address so its head rests on the ground. */
  setClub(kind: ClubKind): void {
    // (Not keyed on `last`: a celebration keeps that unset, and setting the club every frame then
    // re-posed the golfer at address every frame, restarting the fist pump.)
    if (kind === this.club && this.clubSet) return;
    this.clubSet = true;
    this.club = kind;
    for (const name of Object.keys(this.clubs) as ClubKind[]) {
      const mesh = this.clubs[name];
      mesh.visible = name === kind && mesh.geometry.getAttribute("position") !== undefined;
    }
    // Solve the address once to find the hands, then aim the shaft so the head just touches the ground.
    this.address = POSES.address;
    const reach = CLUBS[kind].length - BUTT;
    if (this.calibrateClip(kind, reach)) {
      this.last = Number.NaN;
      this.setSwing(0, null);
      return;
    }
    this.solve(this.address);
    const drop = Math.min(0.985, Math.max(0.2, (this.grip.y - 0.02) / reach));
    this.address = { ...POSES.address, club: [0, -drop, Math.sqrt(1 - drop * drop)] };
    // The head rests just behind the ball, which sits on the target side of it.
    this.ball.x = this.grip.x + CLUBS[kind].ballAhead;
    this.ball.z = this.grip.z + Math.sqrt(1 - drop * drop) * reach;
    this.last = Number.NaN;
    this.setSwing(0, null);
  }

  /** swing: −1 top of the backswing, 0 address, +1 full finish. mood overrides it after the hole. */
  setSwing(swing: number, mood: Mood): void {
    // A celebration moves, so it is posed afresh every frame; everything else only when it changes.
    // At address the golfer waggles now and then (below), so that is posed every frame too.
    const idle = mood === null && swing === 0 && this.clubInHand !== null && (!this.still || this.waggleAt !== null);
    const moving = mood === "celebrate" || mood === "jump" || mood === "dance";
    const key = moving || idle ? Number.NaN : mood === "walk" ? 8 : swing;
    if (key === this.last) return;
    this.last = key;
    // The celebration runs on the wall clock from when it starts, so a slow frame rate cannot stall it.
    if (!moving) this.cheerStart = -1;
    else if (this.cheerStart < 0) this.cheerStart = performance.now();
    // The club is put down for a dance.
    const dance = mood === "dance" ? this.danceClip() : null;
    this.clubs[this.club].visible = dance === null && this.clubs[this.club].geometry.getAttribute("position") !== undefined;
    if (dance) {
      this.solveDance(dance, (performance.now() - this.cheerStart) / 1000);
      this.writeBones();
      return;
    }
    if (mood === null && this.clubInHand) {
      const clip = CLIPS[CLIP_FOR[this.club]];
      const m = clip.marks;
      // Back: address to the top. Through (the ball is away): impact to the finish.
      let at = swing <= 0 ? m.address + (m.top - m.address) * Math.min(1, -swing) : this.impactAt + (this.finishAt - this.impactAt) * Math.min(1, swing);
      if (idle) at = m.address + (m.top - m.address) * this.waggle();
      this.solveClip(clip, at);
      this.writeBones();
      return;
    }
    let pose: Pose;
    // (A dance still loading falls back on the fist pump.)
    if (mood === "celebrate" || mood === "jump" || mood === "dance") pose = this.celebration(mood === "jump");
    else if (mood === "walk") pose = blend(this.address, POSES.celebrate, 0.25);
    else if (this.club === "putter") {
      // A putt is a pendulum: the hands and putter rock back and through, the body stays still.
      const t = Math.max(-1, Math.min(1, swing));
      const a = this.address;
      const rock = t < 0 ? -0.13 * ease(-t) : 0.16 * ease(t);
      pose = {
        ...a,
        spine: [a.spine[0] ?? 0, rock * 45, 0],
        handL: [(a.handL[0] ?? 0) + rock, a.handL[1] ?? 0, a.handL[2] ?? 0],
        handR: [(a.handR[0] ?? 0) + rock, a.handR[1] ?? 0, a.handR[2] ?? 0],
        club: [rock * 1.7, a.club[1] ?? -1, a.club[2] ?? 0],
      };
    } else if (swing <= 0) pose = blend(this.address, POSES.top, ease(Math.min(1, -swing)));
    else if (swing < 0.45) pose = blend(this.address, POSES.through, ease(swing / 0.45));
    else pose = blend(POSES.through, POSES.finish, ease(Math.min(1, (swing - 0.45) / 0.55)));
    this.solve(pose);
    this.writeBones();
  }

  private writeBones(): void {
    this.bones.forEach((bone, i) => {
      // A flat bone at rest sits at its rest position with no turn; posed, it is turned about that
      // point and moved to where the joint now is.
      bone.quaternion.copy(this.rot[i]!);
      bone.position.copy(this.pos[i]!);
    });
    this.hang();
    this.placeClub();
    this.placeFootShadows();
  }

  /** The studio's dances (tools/convert_dances.mjs), loaded the first time one is wanted. */
  private dances: Record<string, Clip & { loops: boolean }> | null = null;
  private dancesLoading = false;
  private danceName = "";

  /** Picks the dance for the next celebration (a given one, or one at random), loading them if need be. */
  pickDance(name?: string): void {
    if (!this.dances && !this.dancesLoading) {
      this.dancesLoading = true;
      void import("../assets/golfer/dances.json").then(
        (data) => {
          this.dances = (data.default as unknown as { dances: Record<string, Clip & { loops: boolean }> }).dances;
          if (!this.danceName) this.pickDance(name);
        },
        () => {
          this.dancesLoading = false;
        },
      );
    }
    // (The putt-victory reaction lives with the dances but is only ever asked for by name.)
    const names = this.dances ? Object.keys(this.dances).filter((key) => key !== "victory") : [];
    this.danceName = name ?? names[Math.floor(Math.random() * names.length)] ?? name ?? "";
  }

  private danceClip(): (Clip & { loops: boolean }) | null {
    return (this.dances && this.dances[this.danceName]) || null;
  }

  /**
   * Poses a dance at `t` seconds: the mocap's turns on our bones, hips moving as the dancer's do
   * (scaled to this golfer's height), feet kept out of the ground. Short dances loop; long ones hold
   * their last frame.
   */
  private solveDance(clip: Clip & { loops: boolean }, t: number): void {
    const last = clip.frames.length - 1;
    let f = t * clip.fps;
    f = clip.loops ? f % last : Math.min(last, f);
    const i0 = Math.floor(f);
    const i1 = Math.min(last, i0 + 1);
    const a = f - i0;
    const r0 = clip.frames[i0]!;
    const r1 = clip.frames[i1]!;
    const fix = this.fixFor(clip);
    JOINTS.forEach((_, i) => {
      this.qa.set(r0[i * 4]!, r0[i * 4 + 1]!, r0[i * 4 + 2]!, r0[i * 4 + 3]!);
      this.qb.set(r1[i * 4]!, r1[i * 4 + 1]!, r1[i * 4 + 2]!, r1[i * 4 + 3]!);
      this.rot[i]!.slerpQuaternions(this.qa, this.qb, a).multiply(fix[i]!);
    });
    const hips = INDEX["Hips"]!;
    const size = this.rest[hips]!.y / 1.015;
    const h0 = clip.hips[i0]!;
    const h1 = clip.hips[i1]!;
    const hx = h0[0]! + (h1[0]! - h0[0]!) * a;
    const hy = h0[1]! + (h1[1]! - h0[1]!) * a;
    const hz = h0[2]! + (h1[2]! - h0[2]!) * a;
    this.pos[hips]!.set(this.rest[hips]!.x + hx * size, hy * size, this.rest[hips]!.z + hz * size);
    JOINTS.forEach((joint, i) => {
      if (joint.parent < 0) return;
      this.pos[i]!.copy(this.rest[i]!).sub(this.rest[joint.parent]!).applyQuaternion(this.rot[joint.parent]!).add(this.pos[joint.parent]!);
    });
    // Our legs aren't the dancer's: never let a foot sink into the ground (a jump may still leave it).
    const sink = (side: string): number => this.rest[INDEX[`${side}Foot`]!]!.y - this.pos[INDEX[`${side}Foot`]!]!.y;
    const lift = Math.max(0, sink("Left"), sink("Right"));
    for (const p of this.pos) p.y += lift;
  }

  /** Skins at 2048 rather than 1024: set on desktops (see SceneView), before the first outfit. */
  hd = false;

  /** Hold still at address (no waggle): automated browsers do, so test pictures repeat. */
  still = false;
  /** For test pictures: where in the waggle to hold (0–1), or null for the clock. */
  waggleAt: number | null = null;

  /**
   * How far into the backswing the waggle has the club, now: every few seconds the golfer takes the
   * club back a touch and returns it, twice, the way golfers loosen up over the ball. Taken from the
   * clip's own first frames of the backswing, so it moves like the swing does.
   */
  private waggle(): number {
    const period = 4.6;
    const length = 1.5;
    const phase = this.waggleAt !== null ? this.waggleAt * length : ((performance.now() / 1000) % period) - (period - length);
    if (phase < 0) return 0;
    const p = phase / length;
    const depth = this.club === "putter" ? 0.1 : 0.065;
    return depth * (1 - Math.cos(p * Math.PI * 4)) * 0.5;
  }

  /**
   * Takes some of the curl out of the mocap golfer's back and neck: on our big-headed golfers his
   * posture read as hunched. Each spine joint keeps only part of its bend from the joint below
   * (the hips' own tilt, the hinge at the waist, is kept whole), so the chest stands taller and the
   * head sits up while the hands, reached for separately, still find the club.
   */
  private standTaller(): void {
    for (const [name, keep] of STAND_TALLER) {
      const i = INDEX[name]!;
      const parent = JOINTS[i]!.parent;
      // The bend from the joint below as the mocap has it, against the joint below as it now stands.
      const own = this.q1.copy(this.straightened[parent] ?? this.rot[parent]!).invert().multiply(this.rot[i]!);
      this.straightened[i] = this.rot[i]!.clone();
      this.rot[i]!.copy(this.rot[parent]!).multiply(this.qa.identity().slerp(own, keep));
    }
    // The shoulders ride on the top of the spine: they turn with it.
    const chest = INDEX["Spine"]!;
    const moved = this.qb.copy(this.straightened[chest]!).invert().premultiply(this.rot[chest]!);
    for (const name of ["LeftShoulder", "RightShoulder"]) this.rot[INDEX[name]!]!.premultiply(moved);
    this.straightened.length = 0;
  }
  /** Scratch for standTaller: each spine joint's turn before it was straightened. */
  private readonly straightened: THREE.Quaternion[] = [];

  /** The A-to-T correction for the body in use (see Clip). */
  private fixFor(clip: Clip): THREE.Quaternion[] {
    let fix = this.clipFix.get(this.bodyKind);
    if (fix) return fix;
    fix = JOINTS.map((joint, i) => {
      const pair = BONE_OF[joint.name];
      const to = clip.restDirs[i];
      if (!pair || !to) return new THREE.Quaternion();
      const from = this.rest[INDEX[pair[1]]!]!.clone().sub(this.rest[INDEX[pair[0]]!]!).normalize();
      return new THREE.Quaternion().setFromUnitVectors(from, new THREE.Vector3(to[0], to[1], to[2]).normalize());
    });
    // A toe takes its foot's correction. Our rigs have no toe tip, so the toe's own line is unknown;
    // matching the foot's line (sloping down from the ankle) to the mocap's toe line (level) bent
    // every toe up about 40°, which drew the shoes as curled-up elf shoes (D-65).
    for (const side of ["Left", "Right"]) fix[INDEX[`${side}ToeBase`]!] = fix[INDEX[`${side}Foot`]!]!.clone();
    this.clipFix.set(this.bodyKind, fix);
    return fix;
  }

  /**
   * Poses the golfer from a clip at frame `at` (fractional): joint turns from the mocap, positions
   * from our own bone lengths, feet set on the ground, the left hand reached to where the mocap's is
   * and the shaft kept in it, the right hand on the grip below it as in every other pose.
   */
  private solveClip(clip: Clip, at: number): void {
    const last = clip.frames.length - 1;
    const f = Math.max(0, Math.min(last, at));
    const i0 = Math.floor(f);
    const i1 = Math.min(last, i0 + 1);
    const a = f - i0;
    const r0 = clip.frames[i0]!;
    const r1 = clip.frames[i1]!;
    const fix = this.fixFor(clip);
    JOINTS.forEach((_, i) => {
      this.qa.set(r0[i * 4]!, r0[i * 4 + 1]!, r0[i * 4 + 2]!, r0[i * 4 + 3]!);
      this.qb.set(r1[i * 4]!, r1[i * 4 + 1]!, r1[i * 4 + 2]!, r1[i * 4 + 3]!);
      this.rot[i]!.slerpQuaternions(this.qa, this.qb, a).multiply(fix[i]!);
    });
    // The feet are measured from the clip's first frame (address), not its rest pose: there the
    // soles sit flat on the ground as our golfers' do at rest, and from there they move as the
    // mocap's do (the trail heel rising, the toes flexing, in the finish). The mocap's feet slope
    // further down than ours, which otherwise left them tipped onto their toes at address.
    const first = clip.frames[0]!;
    for (const side of ["Left", "Right"]) {
      const foot = INDEX[`${side}Foot`]!;
      this.qc.set(first[foot * 4]!, first[foot * 4 + 1]!, first[foot * 4 + 2]!, first[foot * 4 + 3]!).invert();
      for (const i of [foot, INDEX[`${side}ToeBase`]!]) {
        this.qa.set(r0[i * 4]!, r0[i * 4 + 1]!, r0[i * 4 + 2]!, r0[i * 4 + 3]!);
        this.qb.set(r1[i * 4]!, r1[i * 4 + 1]!, r1[i * 4 + 2]!, r1[i * 4 + 3]!);
        this.rot[i]!.slerpQuaternions(this.qa, this.qb, a).multiply(this.qc);
      }
    }
    this.standTaller();
    const lerp3 = (list: number[][], out: THREE.Vector3): THREE.Vector3 => {
      const p = list[i0]!;
      const q = list[i1]!;
      return out.set(p[0]! + (q[0]! - p[0]!) * a, p[1]! + (q[1]! - p[1]!) * a, p[2]! + (q[2]! - p[2]!) * a);
    };
    const hipsAt = lerp3(clip.hips, this.v1);
    const hips = INDEX["Hips"]!;
    // The mocap's hips moves are for its own hip height (1.015 m once converted); a golfer with shorter
    // legs moves less. (Height itself is set by the feet, just below.)
    const size = this.rest[hips]!.y / 1.015;
    this.pos[hips]!.set(this.rest[hips]!.x + hipsAt.x * size, hipsAt.y * size, this.rest[hips]!.z + hipsAt.z * size);
    JOINTS.forEach((joint, i) => {
      if (joint.parent < 0) return;
      this.pos[i]!.copy(this.rest[i]!).sub(this.rest[joint.parent]!).applyQuaternion(this.rot[joint.parent]!).add(this.pos[joint.parent]!);
    });
    // Feet on the ground: the lower ankle goes back to its height at rest (our legs are not the mocap's).
    // Each ankle is measured against its own rest height: a rig's two ankles need not be level.
    const sink = (side: string): number => this.rest[INDEX[`${side}Foot`]!]!.y - this.pos[INDEX[`${side}Foot`]!]!.y;
    const lift = Math.max(sink("Left"), sink("Right"));
    for (const p of this.pos) p.y += lift;
    // The mocap left hand's turn, kept before the reach below replaces it: the shaft follows it.
    this.handQ.copy(this.rot[INDEX["LeftHand"]!]!);
    // Where the left hand goes. The mocap's joint turns on our bones put each hand where the mocap's
    // arms would, elbows bent as much as its were, but our shoulders are wider, so the hands land
    // apart. They meet halfway, set from each other as the mocap's hands were.
    const apart = lerp3(clip.handsL, new THREE.Vector3()).sub(lerp3(clip.handsR, this.v3)).multiplyScalar(size);
    const target = this.pos[INDEX["LeftHand"]!]!.clone().add(this.pos[INDEX["RightHand"]!]!).multiplyScalar(0.5).addScaledVector(apart, 0.5);
    // Up to impact the lead arm is nearly straight, as a golfer's is: the hands go out along their line from
    // the shoulder until it is (our arms and the mocap's differ, which otherwise leaves the elbow bent).
    // It eases off over the frames after impact, as the arms fold into the finish.
    const straight = Math.max(0, Math.min(1, (this.impactAt + 6 - f) / 4));
    if (straight > 0) {
      const shoulder = this.pos[INDEX["LeftArm"]!]!;
      const arm = this.rest[INDEX["LeftForeArm"]!]!.distanceTo(this.rest[INDEX["LeftArm"]!]!) + this.rest[INDEX["LeftHand"]!]!.distanceTo(this.rest[INDEX["LeftForeArm"]!]!);
      const out = target.distanceTo(shoulder);
      const want = out + (arm * 0.985 - out) * straight;
      if (out > 0.01 && out < want) target.sub(shoulder).multiplyScalar(want / out).add(shoulder);
    }
    const hint = this.v2.copy(this.pos[INDEX["LeftForeArm"]!]!).sub(this.pos[INDEX["LeftArm"]!]!).clone();
    this.reach("LeftArm", "LeftForeArm", "LeftHand", target, hint);
    if (this.clubInHand) this.clubDir.copy(this.clubInHand.dir).applyQuaternion(this.handQ).normalize();
    this.holdShaft("Left");
    this.fistCentre("Left", this.grip);
    const below = this.below.copy(this.grip).addScaledVector(this.clubDir, HAND_GAP);
    const rightHint = new THREE.Vector3(-0.5, -1, -0.3).applyQuaternion(this.rot[INDEX["Spine"]!]!);
    this.reach("RightArm", "RightForeArm", "RightHand", below, rightHint);
    this.holdShaft("Right");
    target.copy(this.pos[INDEX["RightHand"]!]!).add(below).sub(this.fistCentre("Right", this.v5));
    this.reach("RightArm", "RightForeArm", "RightHand", target, rightHint);
    this.holdShaft("Right");
  }

  /**
   * Sets the clip's address up for this club: aims the shaft so the head just touches the ground in
   * front of the hands, notes that direction in the left hand's own frame, and puts the ball at the
   * head. False when the club has no clip (then the hand-made poses are used).
   */
  private calibrateClip(kind: ClubKind, reach: number): boolean {
    const clip = CLIPS[CLIP_FOR[kind]];
    if (!clip) {
      this.clubInHand = null;
      return false;
    }
    this.clubInHand = null;
    // First pass with a rough shaft, to find the hands; second with the shaft aimed from the grip.
    this.clubDir.set(0, -0.8, 0.6).normalize();
    for (let pass = 0; pass < 2; pass++) {
      this.solveClip(clip, clip.marks.address);
      const drop = Math.min(0.985, Math.max(0.2, (this.grip.y - 0.02) / reach));
      this.clubDir.set(0, -drop, Math.sqrt(1 - drop * drop));
      this.clubInHand = { key: `${kind}:${this.bodyKind}`, dir: this.clubDir.clone().applyQuaternion(this.handQ.clone().invert()) };
    }
    this.solveClip(clip, clip.marks.address);
    const drop = -this.clubDir.y;
    this.ball.x = this.grip.x + CLUBS[kind].ballAhead;
    this.ball.z = this.grip.z + Math.sqrt(Math.max(0, 1 - drop * drop)) * reach;
    // Through: from where the head comes back to the ball.
    this.impactAt = clip.marks.impact;
    for (let f = clip.marks.top; f <= clip.marks.finish; f += 0.25) {
      this.solveClip(clip, f);
      if (this.clubDir.y < -0.5 && this.grip.x + this.clubDir.x * reach >= this.ball.x) {
        this.impactAt = f;
        break;
      }
    }
    // A putt's clip goes on to lift the putter away; the stroke itself ends as far through as it went back.
    this.finishAt = kind === "putter" ? Math.min(clip.marks.finish, this.impactAt + (this.impactAt - clip.marks.top)) : clip.marks.finish;
    return true;
  }

  /** A soft shadow under each foot (made by the scene, which has the texture), so shoes sit on the grass. */
  private footShadows: THREE.Mesh[] = [];

  setFootShadows(left: THREE.Mesh, right: THREE.Mesh): void {
    this.footShadows = [left, right];
    this.group.add(left, right);
    this.placeFootShadows();
  }

  /** Each foot's shadow lies under the foot, along it, fading as the heel comes up (the finish). */
  private placeFootShadows(): void {
    this.footShadows.forEach((mesh, n) => {
      const side = n === 0 ? "Left" : "Right";
      const ankle = this.pos[INDEX[`${side}Foot`]!]!;
      const toe = this.pos[INDEX[`${side}ToeBase`]!]!;
      const dx = toe.x - ankle.x;
      const dz = toe.z - ankle.z;
      mesh.position.set(ankle.x + dx * 0.45, 0.012, ankle.z + dz * 0.45);
      mesh.rotation.y = Math.atan2(dx, dz);
      const lift = Math.max(0, ankle.y - (this.rest[INDEX[`${side}Foot`]!]!.y + 0.01));
      (mesh.material as THREE.MeshBasicMaterial).opacity = 0.62 * Math.max(0, 1 - lift / 0.12);
    });
  }

  /** When the celebration started (performance.now, ms), or −1 when there is none. */
  private cheerStart = -1;

  /**
   * The celebration after a birdie or better: club down in the left hand, right fist punched up
   * and pumping, head back. An eagle or better adds a jump, both feet leaving the ground.
   */
  private celebration(jump: boolean): Pose {
    const t = (performance.now() - this.cheerStart) / 1000;
    const base = POSES.celebrate;
    // The fist goes up over the first third of a second, then pumps.
    const rise = Math.min(1, t / 0.32);
    const pump = rise < 1 ? 0 : Math.sin((t - 0.32) * 11) * 0.07;
    const hop = jump ? Math.max(0, Math.sin(t * 7.5)) * 0.16 : 0;
    return {
      ...base,
      freeRight: true,
      hips: [base.hips[0] ?? 0, (base.hips[1] ?? 0) + hop, base.hips[2] ?? 0],
      head: [-18, 0, 0],
      handR: [-0.2, -0.25 + rise * (0.82 + pump), 0.1 + rise * 0.05],
      footL: [0, hop, 0],
      footR: [0, hop, 0],
    };
  }

  /** On Fire: the golfer steams. (He used to glow red; the creative director asked for steam instead.) */
  setFire(on: boolean): void {
    this.steaming = on;
    if (on && this.steam.length === 0) {
      const map = steamPuff();
      for (let i = 0; i < STEAM_PUFFS; i++) {
        const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 }));
        puff.visible = false;
        this.group.add(puff);
        this.steam.push(puff);
      }
    }
    if (!on) for (const puff of this.steam) puff.visible = false;
  }
  private steaming = false;
  private readonly steam: THREE.Sprite[] = [];
  private steamClock = 0;

  /** Moves the steam along. Called once a frame. */
  tick(dt: number): void {
    if (!this.steaming) return;
    this.steamClock += dt;
    this.steam.forEach((puff, i) => {
      // Each puff has its own place on the shoulders and head and its own beat; it rises, swells and thins out.
      const seed = i * 2.399;
      const life = (this.steamClock * 0.55 + i / STEAM_PUFFS) % 1;
      const round = Math.floor(this.steamClock * 0.55 + i / STEAM_PUFFS);
      const spot = seed + round * 1.7;
      const drift = Math.sin(spot * 3.1 + life * 2.4) * 0.05;
      puff.position.set(Math.sin(spot) * 0.2 + drift, 1.42 + Math.abs(Math.cos(spot * 1.3)) * 0.22 + life * 0.55, Math.cos(spot * 0.7) * 0.1 + drift * 0.5);
      puff.scale.setScalar(0.12 + life * 0.3);
      puff.material.opacity = Math.sin(Math.PI * Math.min(1, life * 1.15)) * 0.34;
      puff.visible = true;
    });
  }

  // --- Posing -----------------------------------------------------------------------

  private turn(name: string, degrees: number[], scale = 1): void {
    const i = INDEX[name]!;
    const parent = JOINTS[i]!.parent;
    this.e.set((degrees[0] ?? 0) * DEG * scale, (degrees[1] ?? 0) * DEG * scale, (degrees[2] ?? 0) * DEG * scale, "YXZ");
    this.q.setFromEuler(this.e);
    if (parent < 0) {
      this.rot[i]!.copy(this.q);
      this.pos[i]!.copy(this.rest[i]!);
    } else {
      this.rot[i]!.copy(this.rot[parent]!).multiply(this.q);
      this.pos[i]!.copy(this.rest[i]!).sub(this.rest[parent]!).applyQuaternion(this.rot[parent]!).add(this.pos[parent]!);
    }
  }

  /** Two-bone reach: bends the limb so its end lands on the target, with the middle joint pushed toward the hint. */
  private reach(upper: string, middle: string, end: string, target: THREE.Vector3, hint: THREE.Vector3): void {
    const u = INDEX[upper]!;
    const m = INDEX[middle]!;
    const e = INDEX[end]!;
    const l1 = this.rest[m]!.distanceTo(this.rest[u]!);
    const l2 = this.rest[e]!.distanceTo(this.rest[m]!);
    const start = this.pos[u]!;
    const dir = this.v1.copy(target).sub(start);
    const dist = Math.min(dir.length(), (l1 + l2) * 0.999);
    dir.normalize();
    const along = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
    const out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const side = this.v2.copy(hint).addScaledVector(dir, -hint.dot(dir)).normalize();
    this.pos[m]!.copy(start).addScaledVector(dir, along).addScaledVector(side, out);
    this.pos[e]!.copy(start).addScaledVector(dir, dist);
    this.rot[u]!.setFromUnitVectors(this.v3.copy(this.rest[m]!).sub(this.rest[u]!).normalize(), this.v4.copy(this.pos[m]!).sub(start).normalize());
    this.rot[m]!.setFromUnitVectors(this.v3.copy(this.rest[e]!).sub(this.rest[m]!).normalize(), this.v4.copy(this.pos[e]!).sub(this.pos[m]!).normalize());
    this.rot[e]!.copy(this.rot[m]!);
  }

  /** Where a hand's fist holds the shaft, for the body being worn. */
  private fistOf(side: "Left" | "Right"): Fist {
    const known = this.fists.get(this.bodyKind);
    if (known) return side === "Left" ? known.left : known.right;
    return defaultFist(this.rest[INDEX[`${side}ForeArm`]!]!, this.rest[INDEX[`${side}Hand`]!]!, side === "Left");
  }

  /** The middle of a fist as the hand stands now, written into `out`. */
  private fistCentre(side: "Left" | "Right", out: THREE.Vector3): THREE.Vector3 {
    const hand = INDEX[`${side}Hand`]!;
    return out.copy(this.fistOf(side).centre).applyQuaternion(this.rot[hand]!).add(this.pos[hand]!);
  }

  /**
   * Sets a hand on the shaft as in a real grip (the creative director's reference photo): the
   * fist's grip line along the shaft, thumb side toward the club head, and turned about the shaft
   * by the club face. The lead hand's back faces where the face looks (its palm away from the
   * target, at address); the trail hand's palm faces the same way as the club face, over the lead
   * thumb. The forearm takes half the hand's roll about it, so the wrist does not wring.
   */
  private holdShaft(side: "Left" | "Right"): void {
    const hand = INDEX[`${side}Hand`]!;
    const forearm = INDEX[`${side}ForeArm`]!;
    const fist = this.fistOf(side);
    const shaft = this.v1.copy(this.clubDir).normalize();
    // Where the club face looks, as placeClub turns the head: square to the shaft, toward the target at address.
    const away = this.v2.set(0, 0, 1).addScaledVector(shaft, -shaft.z);
    if (away.lengthSq() < 1e-6) away.set(1, 0, 0).addScaledVector(shaft, -shaft.x);
    const face = this.v3.crossVectors(away.normalize(), shaft).normalize();
    const palm = face.multiplyScalar(side === "Left" ? -1 : 1);
    this.mRest.makeBasis(fist.thumb, fist.palm, this.v4.crossVectors(fist.thumb, fist.palm));
    this.mWant.makeBasis(shaft, palm, this.v5.crossVectors(shaft, palm));
    const before = this.qHold.copy(this.rot[hand]!);
    this.rot[hand]!.setFromRotationMatrix(this.mWant.multiply(this.mRest.transpose()));
    // Half the roll about the forearm goes to the forearm (turning it about its own line leaves the wrist where it is).
    const axis = this.v4.copy(this.pos[hand]!).sub(this.pos[forearm]!).normalize();
    const change = this.q1.copy(this.rot[hand]!).multiply(before.invert());
    const twist = this.qHold.set(change.x, change.y, change.z, change.w);
    const along = twist.x * axis.x + twist.y * axis.y + twist.z * axis.z;
    twist.set(axis.x * along, axis.y * along, axis.z * along, change.w);
    if (twist.lengthSq() > 1e-12) {
      twist.normalize();
      this.rot[forearm]!.premultiply(this.q1.identity().slerp(twist, 0.5));
    }
  }
  private readonly mRest = new THREE.Matrix4();
  private readonly mWant = new THREE.Matrix4();
  private readonly qHold = new THREE.Quaternion();

  private solve(pose: Pose): void {
    this.turn("Hips", pose.hipsRot);
    this.pos[INDEX["Hips"]!]!.add(this.v1.set(pose.hips[0] ?? 0, pose.hips[1] ?? 0, pose.hips[2] ?? 0));
    for (const name of ["Spine02", "Spine01", "Spine"]) this.turn(name, pose.spine, 1 / 3);
    this.turn("neck", pose.head, 0.5);
    this.turn("Head", pose.head, 0.5);
    for (const name of ["head_end", "headfront", "LeftShoulder", "RightShoulder", "LeftArm", "RightArm", "LeftUpLeg", "RightUpLeg"]) this.turn(name, [0, 0, 0]);

    const chest = this.rot[INDEX["Spine"]!]!;
    const origin = this.pos[INDEX["Spine"]!]!;
    const target = new THREE.Vector3();
    const hint = new THREE.Vector3();
    // The left hand goes where the pose puts it and holds the top of the grip.
    target.set(pose.handL[0] ?? 0, pose.handL[1] ?? 0, pose.handL[2] ?? 0).applyQuaternion(chest).add(origin);
    hint.set(0.5, -1, -0.3).applyQuaternion(chest);
    this.reach("LeftArm", "LeftForeArm", "LeftHand", target, hint);
    this.clubDir.set(pose.club[0] ?? 0, pose.club[1] ?? -1, pose.club[2] ?? 0).normalize();
    // The left fist turns to run along the shaft, and the shaft goes through its middle.
    this.holdShaft("Left");
    this.fistCentre("Left", this.grip);
    // The right hand takes the grip just below the left, a hand's width down the shaft, so the two
    // hands sit one under the other instead of on top of each other. Its wrist is found in two
    // passes: reach for the spot, then back the wrist off by the length of the palm.
    // (Its own vector: reach() uses the shared scratch ones, and once wiped this out between the two passes,
    // which left the right hand pointing at the ground through the whole swing.)
    if (pose.freeRight) {
      // Off the club: the right fist goes where the pose puts it (a fist pump), elbow out to the side.
      target.set(pose.handR[0] ?? 0, pose.handR[1] ?? 0, pose.handR[2] ?? 0).applyQuaternion(chest).add(origin);
      hint.set(-1, -0.2, 0.2).applyQuaternion(chest);
      this.reach("RightArm", "RightForeArm", "RightHand", target, hint);
    } else {
      const below = this.below.copy(this.grip).addScaledVector(this.clubDir, HAND_GAP);
      hint.set(-0.5, -1, -0.3).applyQuaternion(chest);
      this.reach("RightArm", "RightForeArm", "RightHand", below, hint);
      this.holdShaft("Right");
      // Second pass: move the wrist so the middle of the right fist, not the wrist, is on the spot.
      target.copy(this.pos[INDEX["RightHand"]!]!).add(below).sub(this.fistCentre("Right", this.v5));
      this.reach("RightArm", "RightForeArm", "RightHand", target, hint);
      this.holdShaft("Right");
    }
    const hips = this.rot[INDEX["Hips"]!]!;
    for (const [side, sign, foot, heel] of [["Left", 1, pose.footL, pose.heelL], ["Right", -1, pose.footR, pose.heelR]] as const) {
      const f = INDEX[`${side}Foot`]!;
      const t = INDEX[`${side}ToeBase`]!;
      target.copy(this.rest[f]!).add(this.v3.set(sign * pose.stance + (foot[0] ?? 0), foot[1] ?? 0, foot[2] ?? 0));
      hint.set(sign * 0.15, 0, 1).applyQuaternion(hips);
      this.reach(`${side}UpLeg`, `${side}Leg`, `${side}Foot`, target, hint);
      this.e.set(heel * DEG, 0, 0, "YXZ");
      this.rot[f]!.setFromEuler(this.e);
      this.rot[t]!.copy(this.rot[f]!);
      this.pos[t]!.copy(this.rest[t]!).sub(this.rest[f]!).applyQuaternion(this.rot[f]!).add(this.pos[f]!);
    }
  }

  /** The club runs from just above the hands, along the shaft direction; its head is turned to sit square behind the ball. */
  private placeClub(): void {
    const spec = CLUBS[this.club];
    const mesh = this.clubs[this.club];
    const along = this.v1.copy(this.clubDir);
    const up = this.v3.copy(along).multiplyScalar(spec.headAtTop ? 1 : -1);
    if (spec.flat) {
      // A driver's head lies with its broad side up: turn the model's flat side as near to the sky as the shaft allows.
      const sky = this.v4.set(0, 1, 0).addScaledVector(up, -up.y);
      if (sky.lengthSq() < 1e-6) sky.set(0, 0, 1).addScaledVector(up, -up.z);
      sky.normalize();
      // The model's face looks along its +x, so the head is turned to put that toward the target (the golfer's left).
      this.basis.makeBasis(this.v2.crossVectors(sky, up), up, sky.negate());
    } else {
      // An iron or putter head runs away from the golfer (his +z), its face toward the target.
      const away = this.v2.set(0, 0, 1).addScaledVector(along, -along.z);
      if (away.lengthSq() < 1e-6) away.set(1, 0, 0).addScaledVector(along, -along.x);
      away.normalize();
      away.multiplyScalar(this.toe[this.club]);
      this.basis.makeBasis(away, up, this.v4.crossVectors(away, up));
    }
    mesh.quaternion.setFromRotationMatrix(this.basis);
    // Models with the head at the top start at the grip; the putter's model starts at its head.
    mesh.position.copy(this.grip).addScaledVector(along, spec.headAtTop ? -BUTT : spec.length - BUTT);
  }
}

function bytesOf(url: string): Promise<Uint8Array> {
  if (url.startsWith("data:")) {
    // Inlined in the single-file build: decode directly rather than fetching.
    const text = atob(url.slice(url.indexOf(",") + 1));
    const bytes = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
    return Promise.resolve(bytes);
  }
  return fetch(url)
    .then((response) => response.arrayBuffer())
    .then((buffer) => new Uint8Array(buffer));
}

/** Reads a body mesh written by tools/extract_skin.mjs. */
async function loadSkinned(url: string): Promise<THREE.BufferGeometry> {
  const bytes = await bytesOf(url);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const vertexCount = view.getUint32(0, true);
  const indexCount = view.getUint32(4, true);
  let offset = 8;
  const positions = new Float32Array(vertexCount * 3);
  for (let i = 0; i < positions.length; i++, offset += 2) positions[i] = view.getInt16(offset, true) / 10000;
  const uvs = new Float32Array(vertexCount * 2);
  for (let i = 0; i < uvs.length; i++, offset += 2) uvs[i] = view.getUint16(offset, true) / 65535;
  const joints = new Uint16Array(vertexCount * 4);
  for (let i = 0; i < joints.length; i++, offset += 1) joints[i] = view.getUint8(offset);
  const weights = new Float32Array(vertexCount * 4);
  for (let i = 0; i < weights.length; i++, offset += 1) weights[i] = view.getUint8(offset) / 255;
  const indices = new Uint16Array(indexCount);
  for (let i = 0; i < indexCount; i++, offset += 2) indices[i] = view.getUint16(offset, true);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute("skinIndex", new THREE.BufferAttribute(joints, 4));
  geometry.setAttribute("skinWeight", new THREE.BufferAttribute(weights, 4));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  return geometry;
}

/** Reads a club mesh written by tools/extract_prop.mjs: one unit long, running up from y = 0. */
async function loadStatic(url: string): Promise<THREE.BufferGeometry> {
  const bytes = await bytesOf(url);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const vertexCount = view.getUint32(0, true);
  const indexCount = view.getUint32(4, true);
  let offset = 8;
  const positions = new Float32Array(vertexCount * 3);
  for (let i = 0; i < positions.length; i++, offset += 2) positions[i] = view.getInt16(offset, true) / 10000;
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

/**
 * The studio's irons and putter are modelled with the head square to the shaft, like a capital L.
 * A real club's head is set at an angle (its lie) so the sole sits flat while the shaft leans.
 * This turns the head about the point where it meets the shaft by that angle, in place, and
 * returns which side of the shaft the toe is on (+1 or −1 along the model's x).
 */
export function setLie(geometry: THREE.BufferGeometry, headAtTop: boolean, angle: number, hoselAt: number): number {
  const position = geometry.getAttribute("position");
  // The hosel is where the head starts (as a share of the length, from the butt).
  const hosel = headAtTop ? hoselAt : 1 - hoselAt;
  const inHead = (y: number): boolean => (headAtTop ? y > hosel : y < hosel);
  let shaftX = 0;
  let shaftCount = 0;
  let shaftZ = 0;
  let headX = 0;
  let headZ = 0;
  let headCount = 0;
  // The shaft just short of the hosel (on the shaft's side of it). A shaft modelled as a plain
  // cylinder has points only at its ends, so if none fall that close, look further down it. (With
  // none at all the toe went unfound and the head unlaid: the rack clubs' heads pointed back at
  // the golfer, D-61.)
  for (const reach of [0.06, 0.4]) {
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i);
      if (headAtTop ? y > hosel - reach && y < hosel - 0.003 : y < hosel + reach && y > hosel + 0.003) {
        shaftX += position.getX(i);
        shaftZ += position.getZ(i);
        shaftCount += 1;
      }
    }
    if (shaftCount > 0) break;
  }
  for (let i = 0; i < position.count; i++) {
    if (inHead(position.getY(i))) {
      headX += position.getX(i);
      headZ += position.getZ(i);
      headCount += 1;
    }
  }
  if (shaftCount === 0 || headCount === 0) return 1;
  shaftX /= shaftCount;
  shaftZ /= shaftCount;
  // A head that sits out to one side of the shaft (an iron) has an obvious toe. A centre-shafted
  // head (a mallet putter) does not, so it is turned by its depth instead: its bulk trails behind
  // the face, and the face must look at the target.
  const offset = headX / headCount - shaftX;
  const toe = Math.abs(offset) > 0.008 ? (offset >= 0 ? 1 : -1) : headZ / headCount >= shaftZ ? 1 : -1;
  // Tip the toe side further along the shaft (past its end), which is "down and flat" once the shaft leans.
  const turn = angle * toe * (headAtTop ? 1 : -1);
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    if (!inHead(y)) continue;
    const dx = position.getX(i) - shaftX;
    const dy = y - hosel;
    position.setXY(i, shaftX + dx * cos - dy * sin, hosel + dx * sin + dy * cos);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return toe;
}

/** An image, loaded. Waits for its load event (image.decode() fails spuriously on some Android browsers with "The source image cannot be decoded"), and tries up to three times. */
async function loadImage(url: string): Promise<HTMLImageElement> {
  let last: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`could not load ${url.slice(0, 60)}`));
        image.src = url;
      });
    } catch (error) {
      last = error;
      await new Promise((wait) => setTimeout(wait, 250 * (attempt + 1)));
    }
  }
  throw last;
}

/** The pixels of an image, as RGBA bytes. */
async function pixelsOf(url: string): Promise<ImageData> {
  const image = await loadImage(url);
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("no 2D canvas");
  context.drawImage(image, 0, 0);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}
