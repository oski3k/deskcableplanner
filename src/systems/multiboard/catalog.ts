import type { CatalogEntry, Dim, Text } from '../types';
import { D } from './dims';

const t = (pl: string, en: string): Text => ({ pl, en });
const L = (pl: string, en: string, dim: Dim) => ({ label: t(pl, en), dim });
const G = {
  plate: t('Płytki', 'Plates'), mount: t('Mocowania', 'Mounting'), chan: t('Kanały', 'Channels'), hold: t('Uchwyty', 'Holders'),
};
const profile = [
  L('Szerokość zewnętrzna ponad 25·w', 'Outer width beyond 25·w', D.outerExtra), L('Strata szerokości wewnątrz', 'Inner width loss', D.innerLoss),
  L('Dno', 'Floor', D.floor), L('Sufit pokrywy', 'Lid ceiling', D.ceiling),
];
const capacity = t('231 mm² przy wysokości 12 mm i szerokości 1; każde 6 mm wysokości dodaje 126 mm²', '231 mm² at height 12 mm, width 1; each 6 mm of height adds 126 mm²');
const heights = 'H 12–72 mm / 6 mm';
const snapMount = t('Threaded Snap Connector w każdym polu osi; w kodzie także wkręt, magnes i mała śruba', 'Threaded Snap Connector in any axis cell; the source also has wood screw, magnet and small bolt');
const endMount = t('Otwory tylko w polach na końcach', 'Holes only in the end cells');
const flat = t('Płasko, bez podpór', 'Flat, no supports');
const uw = (id: string, name: Text, use: CatalogEntry['use'], lengths: Text, mounting: Text, dims: CatalogEntry['dims'] = profile, note?: Text): CatalogEntry =>
  ({ id, group: G.chan, name, source: 'uw-code', use, lengths, capacity, mounting, printing: flat, dims, note });
const none = t('nie dotyczy', 'n/a');

export const catalog: CatalogEntry[] = [
  {
    id: 'plate', group: G.plate, name: t('MultiBoard Octagon Plate (Original)', 'MultiBoard Octagon Plate (Original)'), source: 'mb-generator', use: 'used',
    lengths: t('X i Y dowolne w generatorze; planer używa do 12 pól', 'X and Y are free in the generator; the planner uses up to 12 cells'), capacity: none,
    mounting: t('4 wkręty 4,0×15 mm w małych otworach blisko rogów', '4 screws 4.0×15 mm in the small holes near the corners'), printing: flat,
    dims: [L('Rozstaw', 'Pitch', D.pitch), L('Zaczep po prawej i u góry', 'Teeth on the right and top', D.tooth), L('Grubość', 'Thickness', D.plateThickness), L('Masa pola [g]', 'Mass per cell [g]', D.plateMassPerCell), L('Największa płytka', 'Largest plate', D.plateMaxCells)],
    note: t('Środkowa: bez obramowania. Krawędziowa: obramowanie z jednego boku. Narożna: z dwóch.', 'Center: no borders. Edge: one border. Corner: two borders.'),
  },
  {
    id: 'medium-plate', group: G.plate, name: t('Medium Plate / Large Plate (Default)', 'Medium Plate / Large Plate (Default)'), source: 'mb-mounting', use: 'catalog',
    lengths: t('1–12 pól w bibliotece', '1–12 cells in the library'), capacity: none, mounting: t('4 wkręty; opcjonalnie Dual Clips co 50 mm', '4 screws; optional Dual Clips every 50 mm'), printing: flat, dims: [L('Rozstaw', 'Pitch', D.pitch)],
    note: t('Nowa generacja, duże otwory bez gwintu. Zgodność ze snapami Underware niepotwierdzona, więc planer jej nie używa.', 'New generation, unthreaded large holes. Fit with Underware snaps is unconfirmed, so the planner does not use it.'),
  },
  {
    id: 'screw', group: G.mount, name: t('Wkręt 4,0 × 15 mm', 'Screw 4.0 × 15 mm'), source: 'mb-mounting', use: 'used', lengths: t('15 mm', '15 mm'), capacity: none, mounting: t('Mały otwór płytki', 'Small plate hole'), printing: none,
    dims: [L('Długość', 'Length', D.screwLength), L('Zostaje w płytce', 'Stays in the plate', D.screwSeat), L('Sztuk na płytkę', 'Per plate', D.screwsPerPlate)],
  },
  {
    id: 'snap', group: G.mount, name: t('Threaded Snap Connector', 'Threaded Snap Connector'), source: 'uw-code', use: 'used', lengths: t('jeden rozmiar', 'one size'), capacity: none,
    mounting: t('Duży otwór płytki i gwint w kanale. Można pod blatem, nośność nieznana.', 'Large plate hole and a thread in the channel. Works under a desk, load rating unknown.'), printing: t('Dzielony, na boku', 'Split, on its side'),
    dims: [L('Odstęp od płytki', 'Standoff', D.standoff), L('Masa [g]', 'Mass [g]', D.snapMass), L('Odstęp między snapami [pola]', 'Snap spacing [cells]', D.snapSpacing)],
  },
  {
    id: 'ds-snap', group: G.mount, name: t('DS Snap (Part A i B)', 'DS Snap (Part A and B)'), source: 'mb-docs', use: 'catalog', lengths: t('jeden rozmiar', 'one size'), capacity: none, mounting: t('Łączy sąsiednie płytki, odsuwa je o 6,25 mm', 'Joins neighbouring plates, 6.25 mm offset'), printing: t('jak w pliku', 'as in the file'),
    dims: [L('Odsunięcie', 'Offset', { v: 6.25, c: 'documented', src: 'mb-docs' })], note: t('Niepotrzebny, bo każda płytka jest przykręcona wprost do blatu.', 'Not needed because every plate is screwed straight to the desk.'),
  },
  {
    id: 'weight-snap', group: G.mount, name: t('Snapy Moderate / Heavy Weight Bearing', 'Moderate / Heavy Weight Bearing Snaps'), source: 'mb-docs', use: 'catalog', lengths: t('jeden rozmiar', 'one size'), capacity: none, mounting: t('Tylko na ścianę: trzymają w jednym kierunku', 'Wall only: they hold in one direction'), printing: t('jak w pliku', 'as in the file'), dims: [],
    note: t('Nie do pracy w dół pod blatem.', 'Not for hanging under a desk.'),
  },
  uw('I', t('Straight Channel (I)', 'Straight Channel (I)'), 'used', t(`Dowolna liczba pól, w ${1}–2; ${heights}`, `Any number of cells, w 1–2; ${heights}`), snapMount, [...profile, L('Wysokość podstawy', 'Base height', D.baseHeight), L('Wysokość pokrywy (H12)', 'Lid height (H12)', D.lidHeight12), L('Wycięcie boczne', 'Side cutout', D.cutWidth)]),
  uw('L', t('L Channel', 'L Channel'), 'used', t(`Ramiona od 1 pola; ${heights}`, `Arms from 1 cell; ${heights}`), snapMount),
  uw('T', t('T Intersection', 'T Intersection'), 'used', t(`Stały kształt; ${heights}`, `Fixed shape; ${heights}`), snapMount, [...profile, L('Ramię', 'Arm', D.arm)]),
  uw('X', t('X Intersection', 'X Intersection'), 'used', t(`Stały kształt; ${heights}`, `Fixed shape; ${heights}`), snapMount, [...profile, L('Ramię', 'Arm', D.arm)]),
  uw('C', t('C Curve Channel', 'C Curve Channel'), 'used', t(`Promień 2 lub 3 pola; ${heights}`, `Radius 2 or 3 cells; ${heights}`), endMount, profile, t('Używany, gdy kabel nie zmieści promienia zgięcia w L.', 'Used when a cable cannot keep its bend radius in an L.')),
  uw('S', t('S Channel', 'S Channel'), 'catalog', t('Przesunięcie 1–10 pól', 'Offset 1–10 cells'), endMount),
  uw('diagonal', t('Diagonal Channel (Forward, Turn)', 'Diagonal Channel (Forward, Turn)'), 'catalog', t('Przesunięcie do 10 pól, prosty odcinek od 12,5 mm', 'Offset up to 10 cells, straight part from 12.5 mm'), endMount),
  uw('Y', t('Y Channel (Forward, Turn)', 'Y Channel (Forward, Turn)'), 'catalog', t('Parametryczny', 'Parametric'), endMount),
  uw('branch', t('Branch Split Channel', 'Branch Split Channel'), 'catalog', t('Odgałęzienie 1–10 pól', 'Branch 1–10 cells'), endMount),
  uw('height', t('Height Change Channel', 'Height Change Channel'), 'catalog', t('Od 3 pól; dwie wysokości', 'From 3 cells; two heights'), snapMount),
  uw('transition', t('Transition Channel', 'Transition Channel'), 'catalog', t('Od 3 pól; dwie szerokości i wysokości', 'From 3 cells; two widths and heights'), snapMount),
  uw('mitre', t('Mitered Channel (Top)', 'Mitered Channel (Top)'), 'catalog', t('Parametryczny', 'Parametric'), t('Sama pokrywa', 'Lid only')),
  uw('deskedge', t('Desk Edge Channel (w przygotowaniu)', 'Desk Edge Channel (in progress)'), 'announced', t('nieustalone', 'not settled'), t('nieustalone', 'not settled'), []),
  ...([[3, 'Underware Cable Spool', 'uw-spool', D.spoolMass3], [6, 'Underware Cable Spool [3x6]', 'uw-spool-36', D.spoolMass6]] as const).map(([n, name, source, mass]): CatalogEntry => ({
    id: `spool-${n}`, group: G.chan, name: t(name, name), source, use: 'used', lengths: t(`3 × ${n} pól`, `3 × ${n} cells`), capacity: t('Autor nie podaje; planer szacuje z wymiarów', 'Not stated by the author; the planner estimates it from the dimensions'), mounting: t('Threaded Snap Connector, jak kanały', 'Threaded Snap Connector, like the channels'), printing: t('Podpory są w pliku autora', 'Supports are included in the author’s file'),
    dims: [L('Głębokość w polach', 'Depth in cells', D.spoolDepth), L('Wysokość', 'Height', D.spoolHeight), L('Ścianka', 'Wall', D.spoolWall), L('Rdzeń, promień', 'Core radius', D.spoolCore), L('Wypełnienie kablem', 'Cable fill', D.spoolFill), L('Masa [g]', 'Mass [g]', mass)],
    note: t('Na nadmiar kabla. Wysokość oceniona ze zdjęć, więc zmierz swój wydruk.', 'For spare cable. The height is estimated from photos, so measure your print.'),
  })),
  {
    id: 'holder', group: G.hold, name: t('Item Holder', 'Item Holder'), source: 'uw-code', use: 'used', lengths: t('Wymiar wnętrza co 0,1 mm', 'Inner size in 0.1 mm steps'), capacity: t('Jedno urządzenie', 'One device'),
    mounting: t('Threaded Snap co 25 mm, wyśrodkowane na tylnej ściance', 'Threaded Snaps every 25 mm, centred on the back'), printing: t('Pionowo, dnem na stole', 'Upright, closed end on the bed'), dims: [L('Tylna ścianka', 'Back wall', D.holderBack)],
    note: t('Długie urządzenia trzymają dwie takie same połówki. Dwie połówki z zamkniętym przodem i wycięciem na kabel tworzą pudełko na zapas kabli.', 'Long devices use two identical halves. Two halves with a closed front and a cord cutout make a box for spare cable.'),
  },
  {
    id: 'chain', group: G.hold, name: t('Cable Drag Chain for Adjustable Height Desk', 'Cable Drag Chain for Adjustable Height Desk'), source: 'mw-chain', use: 'used', lengths: t('Dowolna liczba ogniw', 'Any number of links'), capacity: t('Światło 30 × 19 mm', '30 × 19 mm opening'),
    mounting: t('Góra na 4 wkręty, dół taśmą dwustronną do nogi biurka', 'Top with 4 screws, bottom taped to the desk leg'), printing: t('jak w pliku', 'as in the file'),
    dims: [L('Szerokość wewnątrz', 'Inner width', D.chainInnerW), L('Wysokość wewnątrz', 'Inner height', D.chainInnerH), L('Szerokość zewnętrzna', 'Outer width', D.chainOuterW), L('Wysokość zewnętrzna', 'Outer height', D.chainOuterH), L('Rozstaw osi ogniw', 'Link pitch', D.chainPitch), L('Długość ogniwa', 'Link length', D.chainLinkLength), L('Obrys podstaw', 'Base outline', D.chainBase), L('Wkręty w górnej podstawie', 'Top base screws', D.chainScrews), L('Długość wkręta', 'Screw length', D.chainScrew), L('Zapasowe ogniwa', 'Spare links', D.chainSpare)],
    note: t('Do biurka regulowanego. Wtyczka musi przejść przez ogniwo, dlatego kable z większymi wtyczkami dostają osłonę na rzep.', 'For height-adjustable desks. The plug must pass through a link, so cables with larger plugs get a hook-and-loop sleeve.'),
  },
  ...([['hooks', 'Hooks'], ['cable-loop', 'Cable Loop Holder'], ['keyhole', 'Snap Keyhole']] as const).map(([id, n]): CatalogEntry => ({
    id, group: G.hold, name: t(n, n), source: 'uw-code', use: 'catalog', lengths: t('Parametryczny', 'Parametric'), capacity: t('zależnie od parametrów', 'depends on parameters'), mounting: t(id === 'keyhole' ? 'Threaded Snap' : 'Multiconnect', id === 'keyhole' ? 'Threaded Snap' : 'Multiconnect'), printing: flat, dims: [],
    ...(id === 'keyhole' ? { note: t('Dobry do listwy z otworami do wieszania; sprawdź rozstaw otworów.', 'Good for a strip with keyholes; check the hole spacing.') } : {}),
  })),
  {
    id: 'mb-cable', group: G.chan, name: t('MultiBuild Cable Management', 'MultiBuild Cable Management'), source: 'mb-roadmap', use: 'announced', lengths: t('nieznane', 'unknown'), capacity: t('nieznane', 'unknown'), mounting: t('nieznane', 'unknown'), printing: t('nieznane', 'unknown'), dims: [],
    note: t('Zapowiedziane w planach razem z generatorem, najpierw jako beta dla członków.', 'Announced on the roadmap with a generator, first as a member beta.'),
  },
];
