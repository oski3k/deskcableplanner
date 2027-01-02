import type { ChannelSpec, HolderSpec, PartInfo, PlateSpec, SpoolSpec, Size3 } from '../systems/types';

/**
 * Coordinate system (always, in all data): seen FROM ABOVE, by the person seated at the desk.
 * x grows to the right, y from the front edge to the back, z=0 is the underside of the desktop, down is negative. Millimetres.
 * The view from below mirrors only the drawing.
 */
export type Cell = readonly [number, number];
export type P3 = [number, number, number];
export interface Rect { x: number; y: number; w: number; d: number }

export interface Cutout extends Rect { id: string; name: string; kind: 'grommet' | 'cutout'; round: boolean }
export interface Obstacle extends Rect { id: string; name: string; kind: 'leg' | 'beam' | 'drawer' | 'mechanism' | 'other'; margin: number; h: number }
export interface Desk {
  width: number; depth: number; thickness: number; shape: 'rect' | 'L';
  /** the cut-out front corner of an L-shaped desk */
  notch: { side: 'left' | 'right'; w: number; d: number };
  cutouts: Cutout[]; wallGap: number;
  sitStand: boolean; heightMin: number; heightMax: number;
  alignX: 'left' | 'center' | 'right'; alignY: 'front' | 'center' | 'back';
  /** where the head of the person at the desk is; null: in the middle, just in front of the desktop */
  seat: { x: number; y: number } | null;
}
export type Side = 'left' | 'right' | 'front' | 'back' | 'bottom';
export type CableKind = 'power' | 'data' | 'video' | 'audio';
export interface Port { id: string; name: string; kind: CableKind; dir: 'in' | 'out' | 'both'; side: Side; offset: number }
export type Zone = 'under' | 'top' | 'floor' | 'wall';
/** An area of the desktop seen from above: the side and, after the hyphen, the depth. */
export type Area = `${'left' | 'center' | 'right'}-${'front' | 'center' | 'back'}`;
export interface Device {
  id: string; name: string; template: string; zone: Zone;
  /** front left corner of the outline after rotation */
  x: number; y: number; z: number;
  /** degrees 0–359 counter-clockwise, seen from above; 0: front towards the person at the desk */
  rot: number;
  w: number; d: number; h: number; weight: number; ports: Port[];
  /** true: it stands exactly at (x, y) and the app does not move it */ pinned: boolean;
  /** under the desktop, when not pinned: the area the app must not leave */ area: Area | null; /** whether the app may rotate it */ anyRot: boolean;
  mount: 'holder' | 'own'; airGap: number;
  /** power draw [W]; for a strip the maximum load from its label */
  watts: number; strip: boolean; stripMax: number;
  /** height above the desktop (stand, shelf, top of a monitor) */ lift: number;
  /** the user locked the place against accidental moves */ fixed: boolean;
  /** a round case instead of a rectangular one */ round: boolean;
  /** radius of the screen curvature, 0: flat */ curve: number;
  /** a closed laptop on its edge in a vertical stand: w is the width of the stand, d the length of the laptop */ upright?: true;
  /** a monitor that shows two computers or two pictures side by side, each through its own video cable */ feeds?: 2;
  /** free space between the back of a device on the wall and the wall itself; missing: the usual one, see `standoff` */ out?: number;
  /** monitor arm: the middle of the clamp on the back edge of the desktop and the space the clamp takes underneath */ arm: { x: number; w: number; d: number } | null;
}
export interface Plug { w: number; h: number; l: number }
export interface End { device: string; port: string; /** the person chose the strip socket, so the layout does not change it; otherwise the engine chooses among identical sockets */ kept?: true }
export interface Cable {
  id: string; name: string; kind: CableKind; from: End; to: End;
  diameter: number; minBend: number; /** the user gave the radius, so it is respected on a spool too; otherwise it is a value typical of the cable kind */ bendKnown?: boolean; plugA: Plug; plugB: Plug; /** length of the cable the user has; null: not known yet */ owned: number | null; color: string;
  /** free: without a channel, over the desktop, wall or floor */ way: 'auto' | 'free';
  /** true: a channel of its own, false: may share, missing: as the rule for the desk */ solo?: boolean;
  via: Cell[];
}
export interface AvoidZone extends Rect { id: string; name: string; cables: string[] }
/** Cables of one device tied into a bundle: they go under the desktop together, in one place. */
export interface Bundle { device: string; cables: string[] }
/** tidy: a connected network with branches instead of separate pieces and cut-outs */
export type Preference = 'tidy' | 'shortest' | 'bends' | 'filament' | 'easy';
export interface Rules {
  /** smart: shared channels separately for the left, centre and right side of the desk; auto: shared without the division */ mode: 'smart' | 'auto' | 'together' | 'separate'; maxFill: number; spare: number; separatePower: boolean;
  pairs: { a: string; b: string; rule: 'together' | 'apart' }[];
  preference: Preference; slack: number; maxHeight: number; minimalGrid: boolean; /** spare cable on spools, drops to the floor and wall in a cover */ hide: boolean;
}
export interface Printer { id: string; name: string; x: number; y: number; z: number; margin: number; diagonal: boolean }
/** w: the channel width the lock was made for; cells: axis cells (origins of W×W blocks) in order */
export interface Lock { id: string; kind: 'cable' | 'run'; cables: string[]; cells: Cell[]; w: number }
export interface Progress { printed: number; mounted: number }
export interface Project {
  version: 2; name: string; system: string; desk: Desk; removed: string[]; obstacles: Obstacle[]; devices: Device[]; cables: Cable[]; bundles: Bundle[];
  avoid: AvoidZone[]; rules: Rules; printer: Printer; locks: Lock[]; progress: Record<string, Progress>;
  /** fingerprint of the layout the person chose (`layoutPrint`); missing: the best one found */ chosen?: string;
  /** the layout and grid for which something was last ticked */ built?: { layout: string; lean: boolean; /** this layout no longer exists and the user knows it */ gone?: true };
}

export interface Issue {
  level: 'error' | 'warn' | 'info'; code: string; text: string; fix?: string; refs?: string[];
}

export interface PlacedDevice { id: string; rect: Rect; rot: number; /** outline of the holder */ outer: Rect; holder: HolderPlan | null }
export interface HolderPlan {
  pair: boolean; spec: HolderSpec; /** outlines of the holder parts and the hole centres */ parts: { rect: Rect; holes: [number, number][]; closed: Side }[];
}
export interface PlateInst { id: string; i: number; j: number; spec: PlateSpec; screws: Cell[]; /** vertices with a tooth on the outline */ teeth: Cell[]; mass: number }
export interface ChannelInst {
  id: string; spec: ChannelSpec; cells: Cell[]; /** starting cell (I) or corner/centre cell */ at: Cell;
  /** I: [axis direction]; others: directions of the arms, in the order X, Y for L and C */
  dirs: number[]; snaps: Cell[]; cables: string[]; comp: number; mass: number;
}
export interface HolderInst { id: string; device: string; spec: HolderSpec; pair: boolean; rect: Rect; closed: Side; snaps: Cell[]; mass: number }
/** A shared drop of cables to the floor or wall. rect: the place under the desktop, foot: height of the lower end, d: diameter of the bunch in its cover. */
export interface DropInst { id: string; cables: string[]; rect: Rect; cells: Cell[]; foot: number; length: number; d: number }
/** A bundle on the cables of one device. path: the shared path from where they gather to where they spread out under the desktop; way and hole: which way the bunch crosses the desktop; reach: how far from the end of the path the channels start; rect and cells: the place under the desktop for a bunch from the floor. */
export interface BundleInst { id: string; device: string; cables: string[]; way: 'grommet' | 'rear' | 'floor'; hole: string | null; path: P3[]; reach: number; rect: Rect | null; cells: Cell[]; d: number; length: number }
/** A coil on a spool: the tightest radius, the loops and the height of the cables that pass straight under it. */
export interface Wound { id: string; r: number; loops: number; under: number }
/** Coiled spare cable. at: centre of the coil under the desktop, null when it has to be left elsewhere. */
export interface Coil {
  end: 'a' | 'b'; at: [number, number] | null; r: number; loops: number; spare: number; box: Rect | null; /** the spools the spare length goes onto, in order from the start of the cable */ spools: Wound[]; /** how much spare length does not fit on a spool and stays as slack at the plugs */ left: number; /** loose coil: the number of the channel or holder right next to it, behind which the strap will pass; null when there is nothing to hold on to */ tie?: string | null;
  /** why without a spool: too stiff, too much spare length, too much current, too little height, no room */ why: 'stiff' | 'long' | 'hot' | 'low' | 'room' | null;
}
/** at: starting cell of the straight side, dir: its direction; the drum lies to the left of it. inline: the spool replaces a piece of channel. */
export interface SpoolInst { id: string; /** the only cable wound here */ cable: string; /** cables that only pass through the straight side */ pass: string[]; spec: SpoolSpec; at: Cell; dir: number; /** first the straight side, then the drum */ cells: Cell[]; snaps: Cell[]; /** how much cable is visible on the way to a spool standing next to the route */ loose: number; inline: boolean; mass: number }
export interface CableRoute {
  id: string; direct: boolean; /** why without a channel: neighbouring devices, both ends away from the desk, the user's choice, too short, no way down */ why: 'near' | 'off' | 'chosen' | 'short' | 'nopass' | null; coil: Coil | null; /** cells of the channel axis */ nodes: Cell[]; startFree: P3[]; endFree: P3[]; exitA: Cell | null; exitB: Cell | null;
  length: number; channelLength: number; bends: number; needed: number;
}
export interface Metrics { cableLength: number; bends: number; parts: number; filament: number }
export interface BomRow {
  key: string; group: 'plates' | 'mounts' | 'straight' | 'joints' | 'spools' | 'holders' | 'buy'; info: PartInfo; qty: number; ids: string[]; mass: number;
  /** print outlines of one piece */ prints: { label: string; size: Size3 }[]; thumb: { plate?: PlateSpec; channel?: ChannelSpec; holder?: HolderSpec; spool?: SpoolSpec; drop?: 'sleeve' | 'braid'; snap?: true; /** screw length [mm] */ screw?: number };
  /** the screw would go through this desktop: it is listed only to say so */ avoid?: true;
}
export interface Solution {
  id: string; title: string; preference: Preference; width: number; ok: boolean;
  /** whether plates are only where they hold something */ lean: boolean; /** the same layout with the other grid: full or minimal */ twin: Solution | null;
  devices: PlacedDevice[]; routes: CableRoute[]; channels: ChannelInst[]; plates: PlateInst[]; holders: HolderInst[]; spools: SpoolInst[]; drops: DropInst[]; bundles: BundleInst[];
  cells: Cell[]; issues: Issue[]; failed: { cable: string; issue: Issue }[]; metrics: Metrics; /** errors and warnings of this layout, without plain information */ warnings: number; /** millimetres of visible cable: on the desktop and under it outside channels */ exposed: number; bom: BomRow[];
  /** strip sockets different from the project: cable and port. `wired` gives the project with these sockets */ ports?: Record<string, string>;
}
export interface SolveResult { solutions: Solution[]; issues: Issue[] }
