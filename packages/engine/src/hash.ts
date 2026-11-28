/**
 * Bit-exact hashing of numeric results, used to compare simulation output
 * across browsers and against the server. Any single-bit difference in any
 * double changes the hash.
 */
export class BitHasher {
  private h1 = 0x811c9dc5;
  private h2 = 0x9747b28c;
  private readonly view = new DataView(new ArrayBuffer(8));

  u32(value: number): this {
    this.h1 = Math.imul(this.h1 ^ (value >>> 0), 0x01000193);
    this.h2 = Math.imul(this.h2 ^ (value >>> 0), 0x85ebca6b);
    this.h2 ^= this.h2 >>> 13;
    return this;
  }

  /** Hash the exact IEEE 754 bit pattern of a double (little-endian, explicit). */
  f64(value: number): this {
    // Canonicalise NaN so differing NaN payloads never cause false mismatches.
    this.view.setFloat64(0, value !== value ? NaN : value, true);
    this.u32(this.view.getUint32(0, true));
    this.u32(this.view.getUint32(4, true));
    return this;
  }

  digest(): string {
    const hex = (n: number): string => (n >>> 0).toString(16).padStart(8, "0");
    return hex(this.h1) + hex(this.h2);
  }
}
