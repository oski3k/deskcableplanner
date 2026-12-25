import type { CatalogEntry, Dim } from '../types';
import { D } from './dims';

const L = (label: string, dim: Dim) => ({ label, dim });
const G = {
  plate: 'Plates', mount: 'Mounting', chan: 'Channels', hold: 'Holders',
};
const profile = [
  L('Outer width beyond 25·w', D.outerExtra), L('Inner width loss', D.innerLoss),
  L('Floor', D.floor), L('Lid ceiling', D.ceiling),
];
const capacity = '231 mm² at height 12 mm, width 1; each 6 mm of height adds 126 mm²';
const heights = 'H 12–72 mm / 6 mm';
const snapMount = 'Threaded Snap Connector in any axis cell; the source also has wood screw, magnet and small bolt';
const endMount = 'Holes only in the end cells';
const flat = 'Flat, no supports';
const uw = (id: string, name: string, use: CatalogEntry['use'], lengths: string, mounting: string, dims: CatalogEntry['dims'] = profile, note?: string): CatalogEntry =>
  ({ id, group: G.chan, name, source: 'uw-code', use, lengths, capacity, mounting, printing: flat, dims, note });
const none = 'n/a';

export const catalog: CatalogEntry[] = [
  {
    id: 'plate', group: G.plate, name: 'MultiBoard Octagon Plate (Original)', source: 'mb-generator', use: 'used',
    lengths: 'X and Y are free in the generator; the planner uses up to 12 cells', capacity: none,
    mounting: '4 screws 4.0×15 mm in the small holes near the corners', printing: flat,
    dims: [L('Pitch', D.pitch), L('Teeth on the right and top', D.tooth), L('Thickness', D.plateThickness), L('Mass per cell [g]', D.plateMassPerCell), L('Largest plate', D.plateMaxCells)],
    note: 'Center: no borders. Edge: one border. Corner: two borders.',
  },
  {
    id: 'medium-plate', group: G.plate, name: 'Medium Plate / Large Plate (Default)', source: 'mb-mounting', use: 'catalog',
    lengths: '1–12 cells in the library', capacity: none, mounting: '4 screws; optional Dual Clips every 50 mm', printing: flat, dims: [L('Pitch', D.pitch)],
    note: 'New generation, unthreaded large holes. Fit with Underware snaps is unconfirmed, so the planner does not use it.',
  },
  {
    id: 'screw', group: G.mount, name: 'Screw 4.0 × 15 mm', source: 'mb-mounting', use: 'used', lengths: '15 mm; 12 mm in a thin desktop', capacity: none, mounting: 'Small plate hole', printing: none,
    dims: [L('Length', D.screwLength), L('Length for a thin desktop', D.screwShort), L('Stays in the plate', D.screwSeat), L('Desktop left under the tip', D.screwMargin), L('Per plate', D.screwsPerPlate)],
  },
  {
    id: 'snap', group: G.mount, name: 'Threaded Snap Connector', source: 'uw-code', use: 'used', lengths: 'one size', capacity: none,
    mounting: 'Large plate hole and a thread in the channel. Works under a desk, load rating unknown.', printing: 'Split, on its side',
    dims: [L('Standoff', D.standoff), L('Mass [g]', D.snapMass), L('Snap spacing [cells]', D.snapSpacing)],
  },
  {
    id: 'ds-snap', group: G.mount, name: 'DS Snap (Part A and B)', source: 'mb-docs', use: 'catalog', lengths: 'one size', capacity: none, mounting: 'Joins neighbouring plates, 6.25 mm offset', printing: 'as in the file',
    dims: [L('Offset', { v: 6.25, c: 'documented', src: 'mb-docs' })], note: 'Not needed because every plate is screwed straight to the desk.',
  },
  {
    id: 'weight-snap', group: G.mount, name: 'Moderate / Heavy Weight Bearing Snaps', source: 'mb-docs', use: 'catalog', lengths: 'one size', capacity: none, mounting: 'Wall only: they hold in one direction', printing: 'as in the file', dims: [],
    note: 'Not for hanging under a desk.',
  },
  uw('I', 'Straight Channel (I)', 'used', `Any number of cells, w 1–2; ${heights}`, snapMount, [...profile, L('Base height', D.baseHeight), L('Lid height (H12)', D.lidHeight12), L('Side cutout', D.cutWidth)]),
  uw('L', 'L Channel', 'used', `Arms from 1 cell; ${heights}`, snapMount),
  uw('T', 'T Intersection', 'used', `Fixed shape; ${heights}`, snapMount, [...profile, L('Arm', D.arm)]),
  uw('X', 'X Intersection', 'used', `Fixed shape; ${heights}`, snapMount, [...profile, L('Arm', D.arm)]),
  uw('C', 'C Curve Channel', 'used', `Radius 2 or 3 cells; ${heights}`, endMount, profile, 'Used when a cable cannot keep its bend radius in an L.'),
  uw('S', 'S Channel', 'catalog', 'Offset 1–10 cells', endMount),
  uw('diagonal', 'Diagonal Channel (Forward, Turn)', 'catalog', 'Offset up to 10 cells, straight part from 12.5 mm', endMount),
  uw('Y', 'Y Channel (Forward, Turn)', 'catalog', 'Parametric', endMount),
  uw('branch', 'Branch Split Channel', 'catalog', 'Branch 1–10 cells', endMount),
  uw('height', 'Height Change Channel', 'catalog', 'From 3 cells; two heights', snapMount),
  uw('transition', 'Transition Channel', 'catalog', 'From 3 cells; two widths and heights', snapMount),
  uw('mitre', 'Mitered Channel (Top)', 'catalog', 'Parametric', 'Lid only'),
  uw('deskedge', 'Desk Edge Channel (in progress)', 'announced', 'not settled', 'not settled', []),
  ...([[3, 'Underware Cable Spool', 'uw-spool', D.spoolMass3], [6, 'Underware Cable Spool [3x6]', 'uw-spool-36', D.spoolMass6]] as const).map(([n, name, source, mass]): CatalogEntry => ({
    id: `spool-${n}`, group: G.chan, name: name, source, use: 'used', lengths: `3 × ${n} cells`, capacity: 'Not stated by the author; the planner estimates it from the dimensions', mounting: 'Threaded Snap Connector, like the channels', printing: 'Supports are included in the author’s file',
    dims: [L('Depth in cells', D.spoolDepth), L('Height', D.spoolHeight), L('Wall', D.spoolWall), L('Core radius', D.spoolCore), L('Cable fill', D.spoolFill), L('Allowed warming [°C]', D.spoolWarm), L('Mass [g]', mass)],
    note: 'For spare cable. The height is estimated from photos, so measure your print.',
  })),
  {
    id: 'holder', group: G.hold, name: 'Item Holder', source: 'uw-code', use: 'used', lengths: 'Inner size in 0.1 mm steps', capacity: 'One device',
    mounting: 'Threaded Snaps every 25 mm, centred on the back', printing: 'Upright, closed end on the bed', dims: [L('Back wall', D.holderBack)],
    note: 'Long devices use two identical halves.',
  },
  {
    id: 'chain', group: G.hold, name: 'Cable Drag Chain for Adjustable Height Desk', source: 'mw-chain', use: 'used', lengths: 'Any number of links', capacity: '30 × 19 mm opening',
    mounting: 'Top with 4 screws, bottom taped to the desk leg', printing: 'as in the file',
    dims: [L('Inner width', D.chainInnerW), L('Inner height', D.chainInnerH), L('Outer width', D.chainOuterW), L('Outer height', D.chainOuterH), L('Link pitch', D.chainPitch), L('Link length', D.chainLinkLength), L('Base outline', D.chainBase), L('Top base screws', D.chainScrews), L('Screw length', D.chainScrew), L('Screw length for a thin desktop', D.chainScrewShort), L('Screw part in the base and plate', D.chainScrewSeat), L('Spare links', D.chainSpare)],
    note: 'For height-adjustable desks. The plug must pass through a link, so cables with larger plugs get a hook-and-loop sleeve.',
  },
  ...([['hooks', 'Hooks'], ['cable-loop', 'Cable Loop Holder'], ['keyhole', 'Snap Keyhole']] as const).map(([id, n]): CatalogEntry => ({
    id, group: G.hold, name: n, source: 'uw-code', use: 'catalog', lengths: 'Parametric', capacity: 'depends on parameters', mounting: id === 'keyhole' ? 'Threaded Snap' : 'Multiconnect', printing: flat, dims: [],
    ...(id === 'keyhole' ? { note: 'Good for a strip with keyholes; check the hole spacing.' } : {}),
  })),
  {
    id: 'mb-cable', group: G.chan, name: 'MultiBuild Cable Management', source: 'mb-roadmap', use: 'announced', lengths: 'unknown', capacity: 'unknown', mounting: 'unknown', printing: 'unknown', dims: [],
    note: 'Announced on the roadmap with a generator, first as a member beta.',
  },
];
