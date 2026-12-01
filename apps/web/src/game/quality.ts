/**
 * Auto-quality: keeps the frame rate by drawing fewer pixels. Fed the time of every frame, it
 * says when the render resolution (as a multiple of CSS pixels) should change.
 *
 * Every 60 frames the median gap between frames is checked. Slower than 25 ms (about 40 a
 * second), the ratio steps down by 15%, to a floor. Comfortably at 60 a second for four checks in
 * a row, it steps back up, never past a ratio that already proved too slow. A step down that did
 * not raise the frame rate is undone and lowering stops: the rate is held down by something else,
 * like a phone in low-power mode capped at 30. Pauses over a second (a hidden tab, a loading
 * hitch) are left out, and only the median counts, so one shader compile costs nothing.
 */
export class AutoQuality {
  ratio: number;
  /** The median frame gap at the last check, in ms (0 before the first). */
  median = 0;
  /** Each change made, "from->to", for testing. */
  readonly log: string[] = [];
  private gaps: number[] = [];
  private last = 0;
  private quick = 0;
  private ceiling: number;
  private lastStep: { ratio: number; median: number } | null = null;
  private capped = false;

  constructor(
    start: number,
    private readonly floor = 0.75,
  ) {
    this.ratio = start;
    this.ceiling = start;
  }

  /** Call once per frame with a timestamp in ms. Returns the new ratio when it changes, else null. */
  frame(now: number): number | null {
    const gap = now - this.last;
    this.last = now;
    if (gap <= 0 || gap > 1000) return null;
    this.gaps.push(gap);
    if (this.gaps.length < 60) return null;
    const sorted = this.gaps.sort((a, b) => a - b);
    const median = sorted[sorted.length >> 1]!;
    this.gaps = [];
    this.median = Math.round(median);
    const tried = this.lastStep;
    this.lastStep = null;
    if (tried && median > tried.median * 0.9) {
      this.capped = true;
      this.ceiling = tried.ratio;
      return this.set(tried.ratio);
    }
    if (median > 25 && this.ratio > this.floor && !this.capped) {
      this.lastStep = { ratio: this.ratio, median };
      this.ceiling = this.ratio - 0.05;
      this.quick = 0;
      return this.set(Math.max(this.floor, this.ratio * 0.85));
    }
    if (median < 18) {
      this.quick++;
      if (this.quick >= 4 && this.ratio < this.ceiling) {
        this.quick = 0;
        return this.set(Math.min(this.ceiling, this.ratio / 0.85));
      }
      return null;
    }
    this.quick = 0;
    return null;
  }

  private set(ratio: number): number {
    const next = Math.round(ratio * 100) / 100;
    this.log.push(`${this.ratio}->${next}`);
    this.ratio = next;
    return next;
  }
}
