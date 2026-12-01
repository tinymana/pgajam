/**
 * Smooth edges for the ground's surface map. The engine knows surfaces only per 1 m cell, so
 * drawn straight from the cells every edge between them is a staircase. Here each surface's
 * cells are turned into a signed distance field (metres to its edge, positive inside), which
 * can be sampled between cells: its contours are smooth curves, as a mower's line is.
 */

const FAR = 1e9;

/** Squared distance transform of one row or column (Felzenszwalb and Huttenlocher), in place. */
function transform1d(f: Float64Array, n: number, v: Int32Array, z: Float64Array, out: Float64Array): void {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
    while (s <= z[k]!) {
      k--;
      s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1]! < q) k++;
    const d = q - v[k]!;
    out[q] = d * d + f[v[k]!]!;
  }
}

/** Distance from every cell to the nearest cell where `on` is true, in cells (exact Euclidean). */
function distanceTo(on: (i: number) => boolean, cols: number, rows: number): Float32Array {
  const size = Math.max(cols, rows);
  const f = new Float64Array(size);
  const out = new Float64Array(size);
  const v = new Int32Array(size);
  const z = new Float64Array(size + 1);
  const grid = new Float64Array(cols * rows);
  for (let i = 0; i < cols * rows; i++) grid[i] = on(i) ? 0 : FAR;
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) f[y] = grid[y * cols + x]!;
    transform1d(f, rows, v, z, out);
    for (let y = 0; y < rows; y++) grid[y * cols + x] = out[y]!;
  }
  const result = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) f[x] = grid[y * cols + x]!;
    transform1d(f, cols, v, z, out);
    for (let x = 0; x < cols; x++) result[y * cols + x] = Math.sqrt(out[x]!);
  }
  return result;
}

/**
 * Signed distance to the edge of the cells where `inside` holds, in metres for 1 m cells:
 * positive inside, negative outside, zero halfway between an inside and an outside cell.
 */
export function signedDistance(inside: (i: number) => boolean, cols: number, rows: number): Float32Array {
  const toInside = distanceTo(inside, cols, rows);
  const toOutside = distanceTo((i) => !inside(i), cols, rows);
  const sdf = new Float32Array(cols * rows);
  for (let i = 0; i < sdf.length; i++) sdf[i] = inside(i) ? toOutside[i]! - 0.5 : -(toInside[i]! - 0.5);
  return sdf;
}

/** A field sampled between cell centres (cell i's centre at i + 0.5), clamped at the borders. */
export function sampleField(field: Float32Array, cols: number, rows: number, x: number, z: number): number {
  const fx = Math.min(cols - 1, Math.max(0, x - 0.5));
  const fz = Math.min(rows - 1, Math.max(0, z - 0.5));
  const i = Math.min(cols - 2, Math.floor(fx));
  const j = Math.min(rows - 2, Math.floor(fz));
  const tx = fx - i;
  const tz = fz - j;
  const a = field[j * cols + i]!;
  const b = field[j * cols + i + 1]!;
  const c = field[(j + 1) * cols + i]!;
  const d = field[(j + 1) * cols + i + 1]!;
  return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
}
