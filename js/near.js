// The C core for JavaScript. Call near(module) once; a page may pass nothing and use the built-in bytes.
import { NEAR } from './near.wasm.js';
const bytes = () => Uint8Array.from(atob(NEAR), c => c.charCodeAt(0));
export function near(module = new WebAssembly.Module(bytes())) {
  const core = new WebAssembly.Instance(module).exports;
  const B = new Float64Array(core.memory.buffer, core.buf(), core.room());
  // holes: [[[x, y], ...], ...], lines: [{a, b, depth_cm, keep_m}], moves: [[dx, dy], ...], all in metres.
  // Returns the room left at every move: below zero, some line is too close there.
  return (holes, lines, moves, dig_cm, over_cm) => {
    let at = 0;
    for (const hole of holes) { B[at++] = hole.length; for (const [x, y] of hole) { B[at++] = x; B[at++] = y; } }
    for (const l of lines) { B.set([l.a[0], l.a[1], l.b[0], l.b[1], l.depth_cm, l.keep_m], at); at += 6; }
    for (const [x, y] of moves) { B[at++] = x; B[at++] = y; }
    if (core.margins(holes.length, lines.length, moves.length, dig_cm, over_cm) < 0) throw new Error('Too many holes, lines or moves for one question.');
    return Array.from(B.subarray(0, moves.length));
  };
}
