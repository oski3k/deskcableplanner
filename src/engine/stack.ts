/** Odstęp między kablami leżącymi obok siebie w kanale [mm]. */
export const CABLE_GAP = 0.4;
/** Luz między kablem a ścianką kanału, z każdej strony [mm]. */
export const WALL = 0.2;

/**
 * Układa kable w kanale o szerokości wnętrza `innerW` warstwami, od podstawy: najpierw grube, każdy w pierwszej warstwie z wolnym miejscem.
 * Zwraca indeksy kabli w warstwach; w warstwie zostaje podana kolejność boczna.
 */
export function stackRows(diameters: number[], innerW: number): number[][] {
  const rows: { ids: number[]; w: number }[] = [];
  for (const i of diameters.map((_, k) => k).sort((a, b) => diameters[b] - diameters[a] || a - b)) {
    const d = diameters[i], q = rows.find(o => o.w + CABLE_GAP + d <= innerW + 1e-9);
    if (q) { q.ids.push(i); q.w += CABLE_GAP + d; } else rows.push({ ids: [i], w: d });
  }
  return rows.map(q => q.ids.sort((a, b) => a - b));
}
/** Wysokość potrzebna na te warstwy: suma najgrubszych kabli każdej z nich. */
export const stackHeight = (diameters: number[], innerW: number) => stackRows(diameters, innerW).reduce((a, q) => a + Math.max(...q.map(i => diameters[i])), 0);
