/** Zestaw próbny: lista części z ustawieniami i trzy własne przymiary STL (proste graniastosłupy, bez cudzej geometrii). */
import { mkdirSync, writeFileSync } from 'node:fs';
import { ShapeUtils, Vector2 } from 'three';
import { multiboard as pack } from '../src/systems/multiboard';
import type { PartInfo } from '../src/systems/types';

type P2 = [number, number];
/** Wyciąga wielokąt (CCW) na wysokość h i zapisuje binarny STL. */
export function prism(poly: P2[], h: number): Buffer {
  const v = poly.map(([x, y]) => new Vector2(x, y)), f = ShapeUtils.triangulateShape(v, []), t: number[][][] = [];
  for (const [a, b, c] of f) { const A = poly[a], B = poly[b], C = poly[c]; t.push([[...A, h], [...B, h], [...C, h]], [[...A, 0], [...C, 0], [...B, 0]]); }
  poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; t.push([[...a, 0], [...b, 0], [...b, h]], [[...a, 0], [...b, h], [...a, h]]); });
  const o = Buffer.alloc(84 + t.length * 50); o.write('GridRoute przymiar'); o.writeUInt32LE(t.length, 80);
  t.forEach(([a, b, c], i) => { const u = b.map((q, k) => q - a[k]), w = c.map((q, k) => q - a[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; [...n.map(q => q / l), ...a, ...b, ...c].forEach((q, k) => o.writeFloatLE(q, 84 + i * 50 + k * 4)); });
  return o;
}
const T = pack.plate.thickness, n = 4, L = n * pack.pitch, full = pack.plate.size({ nx: n, ny: n, borders: { top: false, right: false, bottom: false, left: false }, custom: false }).x;
/** Schodek 100 / 108 mm z karbem co 25 mm, grubości płytki. */
export const ruler: P2[] = [[0, 0], [full, 0], [full, 8], [L, 8], [L, 16], ...[3, 2, 1].flatMap((k): P2[] => [[k * pack.pitch + 1, 16], [k * pack.pitch, 14], [k * pack.pitch - 1, 16]]), [0, 16]];
/** Wnętrze kanału szerokości 1 i wysokości 12 mm: do sprawdzenia, czy pęk się mieści. */
const iw = pack.channel.innerWidth(1), ih = 12;
export const gauge: P2[] = [[0, 0], [iw + 6, 0], [iw + 6, ih + 3], [iw + 3, ih + 3], [iw + 3, 3], [3, 3], [3, ih + 3], [0, ih + 3]];
/** Grzebień 4–9 mm do mierzenia średnicy kabla. */
const slots = [4, 5, 6, 7, 8, 9]; let x = 4; const top: P2[] = []; for (const s of slots) { top.push([x, 18], [x, 6], [x + s, 6], [x + s, 18]); x += s + 4; }
export const comb: P2[] = [[0, 0], [x, 0], [x, 18], ...top.reverse(), [0, 18]];
export const FILES: [string, P2[], number, string][] = [
  ['przymiar-plytki.stl', ruler, T, `Schodek ${L} mm i ${full} mm, karby co ${pack.pitch} mm, grubość ${T} mm. Przyłóż do płytki ${n}×${n}: krótsza krawędź to pola, dłuższa to pola z zaczepami, a grubość ma być równa.`],
  ['przymiar-kanalu.stl', gauge, 30, `Światło ${iw} × ${ih} mm, jak w kanale szerokości 1. Włóż planowany pęk kabli, zanim wydrukujesz kanały.`],
  ['przymiar-kabli.stl', comb, 3, `Szczeliny ${slots.join(', ')} mm. Najwęższa, w którą kabel wchodzi, to jego średnica do wpisania w aplikacji.`],
];
if (!process.env.VITEST) {
  mkdirSync('zestaw-probny', { recursive: true });
  for (const [f, poly, h] of FILES) writeFileSync(`zestaw-probny/${f}`, prism(poly, h));
  const no = { top: false, right: false, bottom: true, left: true }, items: [number, PartInfo, string][] = [
    [1, pack.plate.info({ nx: 4, ny: 4, borders: no, custom: false }), 'Czy wymiar z zaczepami to 108 mm.'],
    [1, pack.plate.info({ nx: 4, ny: 4, borders: { top: false, right: true, bottom: true, left: false }, custom: false }), 'Czy zaczepy pierwszej płytki wchodzą w drugą.'],
    [4, pack.snap.info, 'Czy snap klika w płytkę i nie wypada przy pociągnięciu w dół.'],
    [1, pack.channel.info({ kind: 'I', w: 1, h: 12, len: 3 }), 'Czy podstawa siedzi na snapach, a pokrywa się zatrzaskuje.'],
    [1, pack.channel.info({ kind: 'L', w: 1, h: 12, lx: 1, ly: 1 }), 'Czy zakręt schodzi się z odcinkiem prostym.'],
    [1, pack.holder.info({ iw: 61, id: 33.6, ih: 45.5, openLeft: true, openRight: false, openEnd: true }, true), 'Czy połówka uchwytu trzyma Twoją listwę. Najpierw popraw wymiary na swoje.'],
  ];
  writeFileSync('zestaw-probny/CZYTAJ.md', ['# Zestaw próbny', '', 'Wydrukuj go przed całym biurkiem. Plik tworzy `npm run zestaw-probny`.', '', '## Przymiary w tym folderze', '', 'Własna, prosta geometria GridRoute. Nie zawiera modeli MultiBuild ani Underware. Druk na płasko, bez podpór.', '', ...FILES.map(([f, , , d]) => `- \`${f}\`: ${d}`), '',
    '## Części do pobrania u autorów', '', 'Plików nie ma w projekcie, bo licencje na to nie pozwalają albo wymagają pobrania u źródła.', '', '| Ile | Część | Ustawienia | Co sprawdzić |', '|---|---|---|---|', ...items.map(([k, i, w]) => `| ${k} | ${i.name.pl}, ${i.size}. ${i.author}, ${i.licence} | ${i.settings.map(([a, b]) => `${a}: ${b}`).join('; ')} | ${w} |`), '', '## Kolejność', '', '1. Porównaj płytkę z przymiarem. Inny wymiar wpisz w `src/systems/multiboard/dims.ts` z pewnością `measured`.', '2. Złącz płytki i wciśnij snapy.', '3. Przykręć płytkę 4 wkrętami 4,0 × 15 mm do kawałka blatu lub deski, spodem do dołu.', '4. Załóż kanał, włóż kable, zamknij pokrywę. Zostaw na dobę i sprawdź, czy nic nie opadło.', ''].join('\n'));
  console.log('zestaw-probny: 3 pliki STL i CZYTAJ.md');
}
