import { readFileSync } from "node:fs";
import * as THREE from "three/webgpu";
import { describe, expect, it } from "vitest";
import hosels from "../assets/golfer/clubs.json";
import { setLie } from "./golferRig";

function load(kind: string): THREE.BufferGeometry {
  const buf = readFileSync(`src/assets/golfer/club_${kind}.bin`);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const count = view.getUint32(0, true);
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < positions.length; i++) positions[i] = view.getInt16(8 + i * 2, true) / 10000;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  return geometry;
}

describe("the clubs", () => {
  // The rack clubs' heads run from the hosel toward -x, faces toward -z (D-61): held toe away
  // from the golfer, the face then looks at the target. setLie must find that toe, which needs
  // shaft points below the hosel; with none it gave up, and every head pointed back at the golfer.
  for (const kind of ["driver", "iron", "wedge", "putter"] as const) {
    it(`finds the ${kind}'s toe and lays its head`, () => {
      const geometry = load(kind);
      const before = Float32Array.from(geometry.getAttribute("position").array as Float32Array);
      expect(setLie(geometry, true, (28 * Math.PI) / 180, hosels[kind])).toBe(-1);
      const after = geometry.getAttribute("position").array as Float32Array;
      expect(after.some((v, i) => Math.abs(v - before[i]!) > 1e-4)).toBe(true);
    });
  }
});
