/** Differences this small are the light noise some browsers add; the picture still looks right. */
const NOISE = 24;
/** Whether most of the pixels read back are far from the ones that were drawn. */
export function differs(drawn: ArrayLike<number>, read: ArrayLike<number>): boolean {
  let bad = 0; const n = drawn.length / 4;
  for (let i = 0; i < drawn.length; i += 4) if ([0, 1, 2, 3].some(k => Math.abs(drawn[i + k] - read[i + k]) > NOISE)) bad++;
  return bad > n / 4;
}
/**
 * Whether the browser hands the page made-up pixels instead of the picture (Firefox with `privacy.resistFingerprinting`).
 * It affects only pictures read from a canvas: thumbnails and print. Checked every time, because the person may allow reading in the meantime.
 */
export function scrambled(): boolean {
  if (typeof document === 'undefined') return false;
  const c = document.createElement('canvas'), S = c.width = c.height = 16, x = c.getContext('2d', { willReadFrequently: true }); if (!x) return false;
  const drawn = new Uint8ClampedArray(S * S * 4);
  for (let i = 0; i < S * S; i++) { const v = [i % 2 ? 230 : 20, i % 3 ? 40 : 210, i % 5 ? 120 : 250, 255]; drawn.set(v, i * 4); x.fillStyle = `rgb(${v[0]},${v[1]},${v[2]})`; x.fillRect(i % S, Math.floor(i / S), 1, 1); }
  try { return differs(drawn, x.getImageData(0, 0, S, S).data); } catch { return true; }
}
