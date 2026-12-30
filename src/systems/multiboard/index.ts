import type { ChannelSpec, HolderSpec, PartInfo, PlateSpec, Size3, SpoolSpec, SystemPack } from '../types';
import { catalog } from './catalog';
import { D, sources } from './dims';
import { both } from '../../i18n/both';

const P = D.pitch.v;
const DENSITY = D.density.v / 1000; // g/mm³
const area = {
  base: (w: number) => D.baseArea.v + (w - 1) * P * D.floor.v,
  lid: (w: number, h: number) => D.lidArea12.v + (h - 12) * D.lidAreaPerMm.v + (w - 1) * P * D.ceiling.v,
};
const uwPrint = both('Flat, no supports. PLA or PETG, 0.2 mm layers. Print base and lid in the same material.', 'Na płasko, bez podpór. PLA lub PETG, warstwa 0,2 mm. Podstawę i pokrywę drukuj z tego samego materiału.');
const uwWhere = both('Underware 2.0 on MakerWorld (customizer) or the OpenSCAD file in the QuackWorks repository', 'Underware 2.0 na MakerWorld (kreator) albo plik OpenSCAD w repozytorium QuackWorks');
const uw = { author: 'Hands on Katie, BlackjackDuck', licence: 'CC BY-NC-SA 4.0', source: 'uw-code', where: uwWhere, get: 'uw-makerworld', print: uwPrint, certainty: 'documented' as const };
const n1 = (v: number) => String(Math.round(v * 10) / 10);

/** Length of the part axis in cells, for estimating mass. */
function axisCells(s: ChannelSpec): number {
  const a = D.arm.v;
  switch (s.kind) {
    case 'I': return s.len!;
    case 'L': return s.lx! + s.ly! + s.w;
    case 'T': return 3 * a + s.w * 1.2;
    case 'X': return 4 * a + s.w;
    case 'C': return 2 + (Math.PI / 2) * curveRadius(s.w, s.r!) / P;
  }
}
/** Radius of the arc axis: the formula from the public C Channel code. */
function curveRadius(w: number, r: number) { return P * (w / 2 + r - 1); }

function footprint(s: ChannelSpec): { x: number; y: number } {
  const a = D.arm.v, o = D.outerExtra.v;
  switch (s.kind) {
    case 'I': return { x: s.w * P + o, y: s.len! * P };
    case 'L': return { x: (s.w + s.lx!) * P + o, y: (s.w + s.ly!) * P + o };
    case 'T': return { x: (s.w + a) * P + o, y: (s.w + 2 * a) * P };
    case 'X': return { x: (s.w + 2 * a) * P, y: (s.w + 2 * a) * P };
    case 'C': { const l = P + s.w * P + curveRadius(s.w, s.r!) - s.w * P / 2; return { x: l + o, y: l + o }; }
  }
}

const borderText = (b: PlateSpec['borders']) => {
  const on = (['top', 'right', 'bottom', 'left'] as const).filter(k => b[k]);
  return on.length ? on.join(' + ') : 'none';
};

export const multiboard: SystemPack = {
  id: 'multiboard-original', name: 'MultiBuild Multiboard (Original)', version: '1', pitch: P, sources,
  plate: {
    thickness: D.plateThickness.v, maxCells: D.plateMaxCells.v, massPerCell: D.plateMassPerCell.v,
    screwsPerPlate: D.screwsPerPlate.v, minScrews: 2,
    size: (s): Size3 => ({
      x: s.nx * P + (s.borders.right ? 0 : D.tooth.v),
      y: s.ny * P + (s.borders.top ? 0 : D.tooth.v),
      z: D.plateThickness.v,
    }),
    info: (s): PartInfo => {
      const count = Object.values(s.borders).filter(Boolean).length;
      const type = count === 0 ? both('center', 'środkowa') : count === 1 ? both('edge', 'brzegowa')
        : count === 2 ? both('corner', 'narożna') : both('bordered', 'z obramowaniem');
      return {
        name: `MultiBoard Octagon Plate ${s.nx}×${s.ny}, ${type}`,
        size: `${s.nx}×${s.ny} MU${count ? ' ' + (s.borders.top ? '↑' : '') + (s.borders.right ? '→' : '') + (s.borders.bottom ? '↓' : '') + (s.borders.left ? '←' : '') : ''}`,
        author: 'Jonathan Kobylanski, MultiBuild', licence: 'MultiBuild License', source: 'mb-generator', certainty: 'documented',
        where: both('“Original Octagon Plate Generator” on multibuild.io (free account required)', '„Original Octagon Plate Generator” na multibuild.io (potrzebne darmowe konto)'), get: 'mb-generator',
        settings: [
          ['X', String(s.nx)], ['Y', String(s.ny)],
          ['Borders', borderText(s.borders)],
          ['Clip Points', 'off'], ['Stack Type', 'None'],
          ...(s.custom ? [['Edit Tiles', both('remove the crossed-out edge diamonds', 'usuń przekreślone romby na krawędziach')] as [string, string]] : []),
        ],
        print: both('Flat, no supports. PLA (MultiBuild suggests matte), 0.4 mm nozzle, 0.2 mm layers, 3 walls, 15% infill.', 'Na płasko, bez podpór. PLA (MultiBuild poleca matowe), dysza 0,4 mm, warstwa 0,2 mm, 3 ścianki, wypełnienie 15%.'),
      };
    },
  },
  channel: {
    widths: [1, 2], heights: D.heights, curves: [2, 3], maxLen: 40, arm: D.arm.v, standoff: D.standoff.v,
    floor: D.floor.v, ceiling: D.ceiling.v,
    outerWidth: w => w * P + D.outerExtra.v,
    innerWidth: w => w * P - D.innerLoss.v,
    outerHeight: h => h + D.floor.v + D.ceiling.v,
    innerArea: (w, h) => D.innerArea12.v + (h - 12) * D.innerTopWidth.v + (w - 1) * P * h,
    curveRadius,
    cutWidth: D.cutWidth.v, cutHeight: h => h - 2, maxCuts: 2,
    prints: s => {
      const f = footprint(s);
      return { base: { ...f, z: D.baseHeight.v }, lid: { ...f, z: D.lidHeight12.v + s.h - 12 } };
    },
    mass: s => axisCells(s) * P * (area.base(s.w) + area.lid(s.w, s.h)) * DENSITY * D.solidity.v,
    info: (s): PartInfo => {
      const common: [string, string][] = [['Base_Top_or_Both', 'Both']];
      const h: [string, string] = ['Channel_Internal_Height', String(s.h)];
      const w: [string, string] = ['Channel_Width_in_Units', String(s.w)];
      const mount: [string, string] = ['Mounting_Method', 'Threaded Snap Connector'];
      const hx = `H${s.h}`;
      switch (s.kind) {
        case 'I': {
          const cuts = s.cuts ?? [];
          const c: [string, string][] = cuts.length ? [
            ['Number_of_Cord_Cutouts', String(cuts.length)], ['Cord_Side_Cutouts', 'Both Sides'], ['Cord_Cutout_Width', String(D.cutWidth.v)],
            ['Distance_Between_Cutouts', n1(cuts.length > 1 ? (cuts[1] - cuts[0]) * P : P)],
            ['Shift_Cutouts_Forward_or_Back', n1(((cuts[0] + cuts[cuts.length - 1]) / 2 + 0.5 - s.len! / 2) * P)],
          ] : [];
          return { ...uw, name: `Underware Straight Channel ${s.w}×${s.len}${cuts.length ? both(' with cutout', ' z wycięciem') : ''}`, size: `${s.w}×${s.len} ${hx}`, settings: [...common, w, h, ['Channel_Length_Units', String(s.len)], mount, ...c] };
        }
        case 'L': return { ...uw, name: `Underware L Channel ${s.lx}×${s.ly}`, size: `w${s.w} ${s.lx}×${s.ly} ${hx}`, settings: [...common, w, h, ['L_Channel_Length_in_Units_X_Axis', String(s.lx)], ['L_Channel_Length_in_Units_Y_Axis', String(s.ly)], mount] };
        case 'T': return { ...uw, name: 'Underware T Intersection', size: `w${s.w} ${hx}`, settings: [...common, w, h, mount, ['Corner_Style', 'Sharp']] };
        case 'X': return { ...uw, name: 'Underware X Intersection', size: `${s.w}×${s.w} ${hx}`, settings: [...common, ['Channel_X_Width_X_in_Units', String(s.w)], ['Channel_Y_Width_in_Units', String(s.w)], h, mount] };
        case 'C': return { ...uw, name: `Underware C Curve Channel R${s.r}`, size: `w${s.w} R${s.r} ${hx}`, settings: [...common, w, h, ['Curve_Radius_in_Units', String(s.r)], mount] };
      }
    },
  },
  snap: {
    mass: D.snapMass.v, maxSpacing: D.snapSpacing.v, size: { x: 23, y: 23, z: 12.8 },
    info: {
      ...uw, name: 'Underware Threaded Snap Connector', size: both('3 mm offset', 'odsunięcie 3 mm'),
      where: both('Underware 2.0: “Connectors” part (Snap Connector for Multiboard)', 'Underware 2.0: część „Connectors” (Snap Connector for Multiboard)'),
      settings: [['Show_Part', 'Snap Connector'], ['Snap_Connector_Height', '3'], ['Snap_Thread_Height', '3.6'], ['Snap_Holding_Tolerance', '1'], ['Split_Printing', 'true']],
      print: both('Orientation from the file (split, on its side), no supports. Print 2 first and check the fit.', 'Ułożenie z pliku (podzielony, na boku), bez podpór. Najpierw wydrukuj 2 i sprawdź pasowanie.'),
    },
  },
  screw: {
    length: D.screwLength.v, seat: D.screwSeat.v, margin: D.screwMargin.v, lengths: [D.screwShort.v, D.screwLength.v],
    info: l => ({
      name: l === D.screwLength.v ? both('Wood screw 4.0 × 15 mm (#8 × 5/8")', 'Wkręt do drewna 4,0 × 15 mm (#8 × 5/8")') : both(`Wood screw 4.0 × ${l} mm`, `Wkręt do drewna 4,0 × ${l} mm`), size: `4×${l}`, author: '', licence: '', source: l === D.screwLength.v ? 'mb-mounting' : 'own', certainty: l === D.screwLength.v ? 'documented' : 'assumed',
      where: both('Hardware store', 'Sklep budowlany'), settings: [],
      print: both('Drill a shallow pilot hole.', 'Nawierć płytki otwór prowadzący.'),
    }),
  },
  holder: {
    wall: 2, base: 3, back: D.holderBack.v, slack: 0.6, holeInset: 13.494, maxSingleDepth: 120, minGrip: 30,
    size: s => ({ x: s.iw + 4, y: s.ih + 2 + D.holderBack.v, z: s.id + 3 }),
    mass: s => {
      const plate = (s.iw + 4) * (s.id + 3) * D.holderBack.v, sides = 2 * 2 * s.ih * s.id, floor = 3 * s.iw * s.ih, front = 2 * (s.iw * 7 + 6 * s.id);
      return (plate + sides + floor + front) * DENSITY * D.solidity.v;
    },
    info: (s: HolderSpec, pair: boolean): PartInfo => ({
      ...uw, name: pair ? both('Underware Item Holder, half', 'Underware Item Holder, połówka') : 'Underware Item Holder',
      size: `${n1(s.iw)}×${n1(s.id)}×${n1(s.ih)} mm`,
      where: both('Underware 2.0: “Item Holder” part', 'Underware 2.0: część „Item Holder”'),
      settings: [
        ['Mounting_Style', 'Threaded Snap'], ['Mounting_Surface', 'Multiboard'], ['Internal_Width', n1(s.iw)], ['Internal_Depth', n1(s.id)], ['Internal_Height', n1(s.ih)],
        ['frontCutout', 'true'], ['bottomCutout', String(s.openEnd)], ['leftCutout', String(s.openLeft)], ['rightCutout', String(s.openRight)],
      ],
      print: both('Upright, closed end on the bed. PETG, 3–4 walls. Use a brim on tall parts.', 'Pionowo, zamkniętym końcem na stole. PETG, 3–4 ścianki. Przy wysokich częściach włącz brim.'),
    }),
  },
  drop: {
    sleeve: (d, length): PartInfo => ({
      name: both('Hook-and-loop cable sleeve', 'Rzepowa osłona na kable'), size: both(`⌀${d} × ${n1(length / 10)} cm`, `⌀${d} × ${n1(length / 10).replace('.', ',')} cm`), author: '', licence: '', source: 'own', certainty: 'assumed', settings: [],
      where: both('Electronics or hardware store', 'Sklep z elektroniką lub budowlany'), print: both('It opens lengthwise, so no plug has to be threaded.', 'Otwiera się wzdłuż, więc nie trzeba przeciągać wtyczek.'),
    }),
    braid: (d, length): PartInfo => ({
      name: both('Split braided cable sleeve', 'Rozcięty oplot na kable'), size: both(`⌀${d} × ${n1(length / 10)} cm`, `⌀${d} × ${n1(length / 10).replace('.', ',')} cm`), author: '', licence: '', source: 'own', certainty: 'assumed', settings: [],
      where: both('Electronics or hardware store', 'Sklep z elektroniką lub budowlany'), print: both('Choose a split, self-closing sleeve: it goes on from the side, so no plug has to be threaded. The diameter includes some room to spare.', 'Wybierz oplot rozcięty, samozamykający się: zakłada się go z boku, więc nie trzeba przeciągać wtyczek. Średnica uwzględnia niewielki zapas.'),
    }),
  },
  spool: {
    sizes: [{ n: 3 }, { n: 6 }], depth: D.spoolDepth.v, channel: 12, height: D.spoolHeight.v, inner: D.spoolHeight.v - D.floor.v - D.ceiling.v, wall: D.spoolWall.v, core: D.spoolCore.v, fill: D.spoolFill.v,
    leadBend: v => (D.leadBend.v + 0.5) * v, ohm: v => 2 * (v < 6.5 ? D.leadOhmThin.v : D.leadOhm.v),
    heat: s => { const x = s.n * P, y = D.spoolDepth.v * P; return D.spoolWarm.v * D.spoolCooling.v * (x * y + 2 * (x + y) * D.spoolHeight.v) / 1e6; },
    // holes counted from the author's photos; connectors at most every 3 cells, as in channels
    holes: s => s.n === 3 ? [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [1, 2]] : [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [1, 2], [2, 2], [3, 2], [4, 2]],
    snaps: s => s.n === 3 ? [[0, 0], [2, 0], [1, 2]] : [[0, 0], [3, 0], [5, 0], [1, 2], [4, 2]],
    prints: s => { const f = { x: s.n * P, y: D.spoolDepth.v * P }; return { base: { ...f, z: D.spoolHeight.v - D.ceiling.v }, lid: { ...f, z: D.spoolHeight.v - D.floor.v } }; },
    mass: s => (s.n === 3 ? D.spoolMass3.v : D.spoolMass6.v),
    info: (s: SpoolSpec): PartInfo => ({
      name: s.n === 3 ? 'Underware Cable Spool' : 'Underware Cable Spool [3x6]',
      size: `3×${s.n}`, author: 'JoshPrints', licence: 'MakerWorld Exclusive License', source: s.n === 3 ? 'uw-spool' : 'uw-spool-36', certainty: 'assumed', settings: [], get: s.n === 3 ? 'uw-spool' : 'uw-spool-36',
      where: both(`MakerWorld, by JoshPrints: “Underware Cable Spool${s.n === 3 ? '' : ' [3x6]'}”`, `MakerWorld, autor JoshPrints: „Underware Cable Spool${s.n === 3 ? '' : ' [3x6]'}”`),
      print: s.n === 3 ? both('Author’s profile: 0.2 mm layers, 2 walls, 9% infill, supports from the file. If the lid will not go on, the author suggests breaking off the 3 pins on the straight side.', 'Profil autora: warstwa 0,2 mm, 2 ścianki, wypełnienie 9%, podpory z pliku. Jeśli pokrywa nie chce wejść, autor radzi odłamać 3 kołki na prostym boku.')
        : both('Author’s profile: 0.2 mm layers, 2 walls, 15% infill. Reviews say this version’s lid can be loose, so check it before mounting it under the desk.', 'Profil autora: warstwa 0,2 mm, 2 ścianki, wypełnienie 15%. Według opinii pokrywa tej wersji bywa luźna, więc sprawdź ją przed montażem pod biurkiem.'),
    }),
  },
  plannerNotes: [
    both('Channel dimensions come from the public Underware 2.0 source. The fit has not been checked on a print.', 'Wymiary kanałów pochodzą z publicznego kodu Underware 2.0. Pasowania nie sprawdzono na wydruku.'),
    both('The authors publish no load rating for downward-facing mounts.', 'Autorzy nie podają nośności dla mocowań skierowanych w dół.'),
  ],
  catalog,
};
