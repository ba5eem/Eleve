/**
 * Test-only switch that makes the engine give the same output on every run:
 * a fixed clock and seeded ids. The golden-file generator (Node) and the Swift
 * tests (JavaScriptCore) both turn it on before each case, so their results can
 * be compared byte for byte. The app never turns it on.
 */

const RealDate = Date;
const realRandom = Math.random;
let fixedNow: number | null = null;

class EngineDate extends RealDate {
  constructor(...args: unknown[]) {
    if (args.length === 0 && fixedNow !== null) super(fixedNow);
    else super(...(args as unknown as [number]));
  }
  static now(): number {
    return fixedNow ?? RealDate.now();
  }
}

let installed = false;
function install() {
  if (installed) return;
  installed = true;
  (globalThis as { Date: DateConstructor }).Date = EngineDate as unknown as DateConstructor;
}

/** Small, fast seeded generator (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fix the clock and seed ids; pass nulls to go back to real time and randomness. */
export function setDeterministic(now: number | null, seed: number | null = null): void {
  install();
  fixedNow = now;
  Math.random = seed === null ? realRandom : seeded(seed);
}
