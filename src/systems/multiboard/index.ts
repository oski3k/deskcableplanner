import type { ChannelSpec, HolderSpec, PartInfo, PlateSpec, Size3, SpoolSpec, SystemPack } from '../types';
import { catalog } from './catalog';
import { D, sources } from './dims';

const P = D.pitch.v;
const DENSITY = D.density.v / 1000; // g/mm³
const area = {
  base: (w: number) => D.baseArea.v + (w - 1) * P * D.floor.v,
  lid: (w: number, h: number) => D.lidArea12.v + (h - 12) * D.lidAreaPerMm.v + (w - 1) * P * D.ceiling.v,
};
const uwPrint = {
  pl: 'Płasko, bez podpór. PLA lub PETG, warstwa 0,2 mm. Podstawę i pokrywę drukuj z tego samego materiału.',
  en: 'Flat, no supports. PLA or PETG, 0.2 mm layers. Print base and lid in the same material.',
};
const uwWhere = {
  pl: 'Underware 2.0 na MakerWorld (konfigurator) albo plik OpenSCAD z repozytorium QuackWorks',
  en: 'Underware 2.0 on MakerWorld (customizer) or the OpenSCAD file in the QuackWorks repository',
};
const uw = { author: 'Hands on Katie, BlackjackDuck', licence: 'CC BY-NC-SA 4.0', source: 'uw-code', where: uwWhere, print: uwPrint, certainty: 'documented' as const };
const n1 = (v: number) => String(Math.round(v * 10) / 10);

/** Długość osi elementu w polach, do szacowania masy. */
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
/** Promień osi łuku: wzór z publicznego kodu C Channel. */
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

const borderText = (b: PlateSpec['borders'], pl: boolean) => {
  const names = pl ? { top: 'góra', right: 'prawo', bottom: 'dół', left: 'lewo' } : { top: 'top', right: 'right', bottom: 'bottom', left: 'left' };
  const on = (['top', 'right', 'bottom', 'left'] as const).filter(k => b[k]).map(k => names[k]);
  return on.length ? on.join(' + ') : pl ? 'brak' : 'none';
};

/** Szerszy brzeg otwartego kosza, żeby zwój nie wypadł. Parametr z publicznego kodu, wartość nasza. */
const RIM = 18, rim = (s: HolderSpec) => (s.cord ? RIM : 7);
const chainInfo = (name: PartInfo['name'], size: string): PartInfo => ({
  name, size, author: sources['mw-chain'].author, licence: sources['mw-chain'].licence, source: 'mw-chain', certainty: 'documented',
  where: { pl: 'MakerWorld: „Cable Drag Chain for Adjustable Height Desk” (model 430223)', en: 'MakerWorld: “Cable Drag Chain for Adjustable Height Desk” (model 430223)' }, settings: [],
  print: { pl: 'Ustawienia z profilu autora. Najpierw wydrukuj 2 ogniwa i sprawdź, czy się składają.', en: 'Settings from the author’s profile. Print 2 links first and check that they join.' },
});
const linkMass = (D.chainOuterW.v * D.chainOuterH.v - D.chainInnerW.v * D.chainInnerH.v) * D.chainPitch.v * DENSITY * 0.6, base = D.chainBase.v;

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
      const type = count === 0 ? { pl: 'środkowa', en: 'center' } : count === 1 ? { pl: 'krawędziowa', en: 'edge' }
        : count === 2 ? { pl: 'narożna', en: 'corner' } : { pl: 'z obramowaniem', en: 'bordered' };
      return {
        name: { pl: `MultiBoard Octagon Plate ${s.nx}×${s.ny}, ${type.pl}`, en: `MultiBoard Octagon Plate ${s.nx}×${s.ny}, ${type.en}` },
        size: `${s.nx}×${s.ny} MU${count ? ' ' + (s.borders.top ? '↑' : '') + (s.borders.right ? '→' : '') + (s.borders.bottom ? '↓' : '') + (s.borders.left ? '←' : '') : ''}`,
        author: 'Jonathan Kobylanski, MultiBuild', licence: 'MultiBuild License', source: 'mb-generator', certainty: 'documented',
        where: { pl: 'Generator „Original Octagon Plate Generator” na multibuild.io (wymaga darmowego konta)', en: '“Original Octagon Plate Generator” on multibuild.io (free account required)' },
        settings: [
          ['X', String(s.nx)], ['Y', String(s.ny)],
          ['Borders / obramowanie', `${borderText(s.borders, false)} / ${borderText(s.borders, true)}`],
          ['Clip Points', 'off / wył.'], ['Stack Type', 'None'],
          ...(s.custom ? [['Edit Tiles', 'remove edge diamonds marked on the plan / usuń romby zaznaczone na planie'] as [string, string]] : []),
        ],
        print: { pl: 'Płasko, bez podpór. PLA (MultiBuild poleca matowe), dysza 0,4 mm, warstwa 0,2 mm, 3 obrysy, wypełnienie 15%.', en: 'Flat, no supports. PLA (MultiBuild suggests matte), 0.4 mm nozzle, 0.2 mm layers, 3 walls, 15% infill.' },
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
          return { ...uw, name: { pl: `Underware Straight Channel ${s.w}×${s.len}${cuts.length ? ' z wycięciem' : ''}`, en: `Underware Straight Channel ${s.w}×${s.len}${cuts.length ? ' with cutout' : ''}` }, size: `${s.w}×${s.len} ${hx}`, settings: [...common, w, h, ['Channel_Length_Units', String(s.len)], mount, ...c] };
        }
        case 'L': return { ...uw, name: { pl: `Underware L Channel ${s.lx}×${s.ly}`, en: `Underware L Channel ${s.lx}×${s.ly}` }, size: `w${s.w} ${s.lx}×${s.ly} ${hx}`, settings: [...common, w, h, ['L_Channel_Length_in_Units_X_Axis', String(s.lx)], ['L_Channel_Length_in_Units_Y_Axis', String(s.ly)], mount] };
        case 'T': return { ...uw, name: { pl: 'Underware T Intersection', en: 'Underware T Intersection' }, size: `w${s.w} ${hx}`, settings: [...common, w, h, mount, ['Corner_Style', 'Sharp']] };
        case 'X': return { ...uw, name: { pl: 'Underware X Intersection', en: 'Underware X Intersection' }, size: `${s.w}×${s.w} ${hx}`, settings: [...common, ['Channel_X_Width_X_in_Units', String(s.w)], ['Channel_Y_Width_in_Units', String(s.w)], h, mount] };
        case 'C': return { ...uw, name: { pl: `Underware C Curve Channel R${s.r}`, en: `Underware C Curve Channel R${s.r}` }, size: `w${s.w} R${s.r} ${hx}`, settings: [...common, w, h, ['Curve_Radius_in_Units', String(s.r)], mount] };
      }
    },
  },
  snap: {
    mass: D.snapMass.v, maxSpacing: D.snapSpacing.v, size: { x: 23, y: 23, z: 12.8 },
    info: {
      ...uw, name: { pl: 'Underware Threaded Snap Connector', en: 'Underware Threaded Snap Connector' }, size: '3 mm offset',
      where: { pl: 'Underware 2.0: część „Connectors” (Snap Connector for Multiboard)', en: 'Underware 2.0: “Connectors” part (Snap Connector for Multiboard)' },
      settings: [['Show_Part', 'Snap Connector'], ['Snap_Connector_Height', '3'], ['Snap_Thread_Height', '3.6'], ['Snap_Holding_Tolerance', '1'], ['Split_Printing', 'true']],
      print: { pl: 'Ustawienie z pliku (dzielony druk na boku), bez podpór. Najpierw wydrukuj 2 sztuki i sprawdź pasowanie.', en: 'Orientation from the file (split, on its side), no supports. Print 2 first and check the fit.' },
    },
  },
  screw: {
    length: D.screwLength.v, seat: D.screwSeat.v,
    info: {
      name: { pl: 'Wkręt do drewna 4,0 × 15 mm', en: 'Wood screw 4.0 × 15 mm (#8 × 5/8")' }, size: '4,0×15', author: '', licence: '', source: 'mb-mounting', certainty: 'documented',
      where: { pl: 'Sklep budowlany', en: 'Hardware store' }, settings: [],
      print: { pl: 'Element do kupienia. Nawierć płytki otwór prowadzący.', en: 'Buy this. Drill a shallow pilot hole.' },
    },
  },
  holder: {
    wall: 2, base: 3, back: D.holderBack.v, slack: 0.6, holeInset: 13.494, maxSingleDepth: 120, minGrip: 30,
    size: s => ({ x: s.iw + 4, y: s.ih + 2 + D.holderBack.v, z: s.id + 3 }),
    mass: s => {
      const plate = (s.iw + 4) * (s.id + 3) * D.holderBack.v, sides = 2 * 2 * s.ih * s.id, floor = 3 * s.iw * s.ih, front = s.shut ? 2 * s.iw * s.id : 2 * (s.iw * rim(s) + 2 * (s.cord ? RIM : 3) * s.id);
      return (plate + sides + floor + front) * DENSITY * D.solidity.v;
    },
    info: (s: HolderSpec, pair: boolean): PartInfo => ({
      ...uw, name: s.cord ? { pl: 'Underware Item Holder, połówka na zapas kabli', en: 'Underware Item Holder, half for spare cable' } : pair ? { pl: 'Underware Item Holder, połówka', en: 'Underware Item Holder, half' } : { pl: 'Underware Item Holder', en: 'Underware Item Holder' },
      size: `${n1(s.iw)}×${n1(s.id)}×${n1(s.ih)} mm`,
      where: { pl: 'Underware 2.0: część „Item Holder”', en: 'Underware 2.0: “Item Holder” part' },
      settings: [
        ['Mounting_Style', 'Threaded Snap'], ['Mounting_Surface', 'Multiboard'], ['Internal_Width', n1(s.iw)], ['Internal_Depth', n1(s.id)], ['Internal_Height', n1(s.ih)],
        ['frontCutout', String(!s.shut)], ...(s.cord && !s.shut ? [['frontLowerCapture', String(RIM)], ['frontLateralCapture', String(RIM)]] as [string, string][] : []), ['bottomCutout', String(s.openEnd)], ['leftCutout', String(s.openLeft)], ['rightCutout', String(s.openRight)],
        ...(s.cord ? [['cordCutout', 'true'], ['cordCutoutDiameter', String(s.cord)]] as [string, string][] : []),
      ],
      print: { pl: 'Pionowo, dnem na stole, otwarciem do góry. PETG, 3–4 obrysy. Przy wyższych sztukach włącz brim.', en: 'Upright, closed end on the bed. PETG, 3–4 walls. Use a brim on tall parts.' },
    }),
  },
  drop: {
    chain: {
      inner: { w: D.chainInnerW.v, h: D.chainInnerH.v }, outer: { w: D.chainOuterW.v, h: D.chainOuterH.v }, pitch: D.chainPitch.v, spare: D.chainSpare.v, screws: D.chainScrews.v,
      link: { size: { x: D.chainOuterW.v, y: D.chainLinkLength.v, z: D.chainOuterH.v }, mass: linkMass, info: chainInfo({ pl: 'Łańcuch na kable, ogniwo', en: 'Cable chain, link' }, `${D.chainInnerW.v}×${D.chainInnerH.v} mm`) },
      top: { size: { x: base, y: base, z: 30 }, mass: 2 * linkMass, info: chainInfo({ pl: 'Łańcuch na kable, podstawa pod blat', en: 'Cable chain, deskside base' }, 'deskside base') },
      foot: { size: { x: base, y: base, z: 30 }, mass: 2 * linkMass, info: chainInfo({ pl: 'Łańcuch na kable, podstawa przy podłodze', en: 'Cable chain, floorside base' }, 'floorside base') },
      screw: { name: { pl: 'Wkręt do drewna 4,0 × 20 mm', en: 'Wood screw 4.0 × 20 mm' }, size: '4,0×20', author: '', licence: '', source: 'own', certainty: 'assumed', where: { pl: 'Sklep budowlany', en: 'Hardware store' }, settings: [], print: { pl: 'Do górnej podstawy łańcucha. Sprawdź grubość podstawy, żeby wkręt nie przebił blatu.', en: 'For the top chain base. Check the base thickness so the screw does not pierce the desktop.' } },
    },
    sleeve: (d, length): PartInfo => ({
      name: { pl: 'Osłona kabli zapinana na rzep', en: 'Hook-and-loop cable sleeve' }, size: `⌀${d} × ${n1(length / 10)} cm`, author: '', licence: '', source: 'own', certainty: 'assumed', settings: [],
      where: { pl: 'Sklep z elektroniką lub budowlany', en: 'Electronics or hardware store' }, print: { pl: 'Element do kupienia. Rozpina się wzdłuż, więc wtyczek nie trzeba przewlekać.', en: 'Buy this. It opens lengthwise, so no plug has to be threaded.' },
    }),
    braid: (d, length): PartInfo => ({
      name: { pl: 'Oplot na kable, rozcinany wzdłuż', en: 'Split braided cable sleeve' }, size: `⌀${d} × ${n1(length / 10)} cm`, author: '', licence: '', source: 'own', certainty: 'assumed', settings: [],
      where: { pl: 'Sklep z elektroniką lub budowlany', en: 'Electronics or hardware store' }, print: { pl: 'Element do kupienia. Weź rozcinany (samozwijający się), żeby założyć go z boku, bez przewlekania wtyczek. Średnica jest dobrana z zapasem.', en: 'Buy this. Choose a split, self-closing sleeve: it goes on from the side, so no plug has to be threaded. The diameter includes some room to spare.' },
    }),
  },
  spool: {
    sizes: [{ n: 3 }, { n: 6 }], depth: D.spoolDepth.v, channel: 12, height: D.spoolHeight.v, inner: D.spoolHeight.v - D.floor.v - D.ceiling.v, wall: D.spoolWall.v, core: D.spoolCore.v, fill: D.spoolFill.v,
    // otwory policzone ze zdjęć autora; łączniki najwyżej co 3 pola, jak w kanałach
    holes: s => s.n === 3 ? [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [1, 2]] : [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [1, 2], [2, 2], [3, 2], [4, 2]],
    snaps: s => s.n === 3 ? [[0, 0], [2, 0], [1, 2]] : [[0, 0], [3, 0], [5, 0], [1, 2], [4, 2]],
    prints: s => { const f = { x: s.n * P, y: D.spoolDepth.v * P }; return { base: { ...f, z: D.spoolHeight.v - D.ceiling.v }, lid: { ...f, z: D.spoolHeight.v - D.floor.v } }; },
    mass: s => (s.n === 3 ? D.spoolMass3.v : D.spoolMass6.v),
    info: (s: SpoolSpec): PartInfo => ({
      name: s.n === 3 ? { pl: 'Underware Cable Spool', en: 'Underware Cable Spool' } : { pl: 'Underware Cable Spool [3x6]', en: 'Underware Cable Spool [3x6]' },
      size: `3×${s.n}`, author: 'JoshPrints', licence: 'MakerWorld Exclusive License', source: s.n === 3 ? 'uw-spool' : 'uw-spool-36', certainty: 'assumed', settings: [],
      where: { pl: `MakerWorld, autor JoshPrints: „Underware Cable Spool${s.n === 3 ? '' : ' [3x6]'}”`, en: `MakerWorld, by JoshPrints: “Underware Cable Spool${s.n === 3 ? '' : ' [3x6]'}”` },
      print: s.n === 3 ? { pl: 'Profil autora: warstwa 0,2 mm, 2 obrysy, wypełnienie 9%, podpory z pliku. Gdy pokrywa nie daje się założyć, autor radzi odłamać 3 zaczepy na prostym boku.', en: 'Author’s profile: 0.2 mm layers, 2 walls, 9% infill, supports from the file. If the lid will not go on, the author suggests breaking off the 3 pins on the straight side.' }
        : { pl: 'Profil autora: warstwa 0,2 mm, 2 obrysy, wypełnienie 15%. W opiniach pokrywa tej wersji bywa luźna, więc sprawdź ją przed montażem pod blatem.', en: 'Author’s profile: 0.2 mm layers, 2 walls, 15% infill. Reviews say this version’s lid can be loose, so check it before mounting it under the desk.' },
    }),
  },
  plannerNotes: [
    { pl: 'Wymiary kanałów pochodzą z publicznego kodu Underware 2.0. Pasowanie nie było sprawdzone na wydruku.', en: 'Channel dimensions come from the public Underware 2.0 source. The fit has not been checked on a print.' },
    { pl: 'Autorzy nie podają nośności mocowań pracujących w dół.', en: 'The authors publish no load rating for downward-facing mounts.' },
  ],
  catalog,
};
