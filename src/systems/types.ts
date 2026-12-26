/**
 * A system pack: everything that distinguishes Multiboard from another grid.
 * The engine (`src/engine`) knows only this interface, so a new system is a new pack, with no changes to the algorithm.
 */
/** measured: measured on a real part; documented: from a source; assumed: our assumption. */
export type Certainty = 'measured' | 'documented' | 'assumed';

export interface Dim { v: number; c: Certainty; src: string; note?: string }

export interface Source { id: string; title: string; url: string; author: string; licence: string }

export interface Size3 { x: number; y: number; z: number }

/** Sides in the view from below, matching how the part lies in the generator. */
export interface PlateSpec { nx: number; ny: number; borders: { top: boolean; right: boolean; bottom: boolean; left: boolean }; custom: boolean }

export type ChannelKind = 'I' | 'L' | 'T' | 'X' | 'C';

export interface ChannelSpec {
  kind: ChannelKind;
  /** width in cells and inner height in mm */
  w: number; h: number;
  /** I: length; L: arms X and Y beyond the corner cell; C: radius in cells */
  len?: number; lx?: number; ly?: number; r?: number;
  /** side cut-outs for a cable, counted in cells from the start */
  cuts?: number[];
}

export interface HolderSpec { iw: number; id: number; ih: number; openLeft: boolean; openRight: boolean; openEnd: boolean }

/** A spool for spare cable: n is the length of the straight side in cells. */
export interface SpoolSpec { n: number }

export interface PartInfo {
  name: string; size: string; author: string; licence: string; source: string;
  where: string; settings: [string, string][]; print: string; certainty: Certainty;
}

export interface Screw { length: number; seat: number; margin: number; lengths: readonly number[]; info(length: number): PartInfo }

export interface DropPart { size: Size3; mass: number; info: PartInfo }

export interface CatalogEntry {
  id: string; group: string; name: string; source: string;
  use: 'used' | 'catalog' | 'announced';
  lengths: string; capacity: string; mounting: string; printing: string; dims: { label: string; dim: Dim }[]; note?: string;
}

export interface SystemPack {
  id: string; name: string; version: string;
  pitch: number;
  sources: Record<string, Source>;
  plate: {
    thickness: number; maxCells: number; massPerCell: number;
    /** the real outline of the print, with teeth */
    size(s: PlateSpec): Size3;
    info(s: PlateSpec): PartInfo;
    screwsPerPlate: number; minScrews: number;
  };
  channel: {
    widths: number[]; heights: readonly number[]; curves: number[]; maxLen: number;
    /** arm of the T and X shapes and the shortest L arm, in cells */
    arm: number;
    standoff: number;
    outerWidth(w: number): number; innerWidth(w: number): number;
    outerHeight(h: number): number; innerArea(w: number, h: number): number;
    curveRadius(w: number, r: number): number;
    cutWidth: number; cutHeight(h: number): number; maxCuts: number;
    /** print outlines of the base and the lid */
    prints(s: ChannelSpec): { base: Size3; lid: Size3 };
    mass(s: ChannelSpec): number;
    info(s: ChannelSpec): PartInfo;
    floor: number; ceiling: number;
  };
  snap: { mass: number; size: Size3; maxSpacing: number; info: PartInfo };
  /** A screw into the desktop. length: the usual one, seat: how much stays outside the desktop, margin: how much wood should stay under the tip, lengths: the lengths that may be chosen from. */
  screw: Screw;
  holder: {
    wall: number; base: number; back: number; slack: number; holeInset: number; maxSingleDepth: number; minGrip: number;
    size(s: HolderSpec): Size3; mass(s: HolderSpec): number; info(s: HolderSpec, pair: boolean): PartInfo;
  };
  /** Covers for cables going down from the desktop to the floor or wall. */
  drop: {
    chain: { inner: { w: number; h: number }; outer: { w: number; h: number }; pitch: number; /** links beyond the length of the drop */ spare: number; screws: number;
      link: DropPart; top: DropPart; foot: DropPart; screw: Screw };
    sleeve(d: number, length: number): PartInfo;
    /** split sleeve for cables tied together at a device */ braid(d: number, length: number): PartInfo;
  };
  /** A spool put into the line of a channel of width 1. Missing when the system has none. */
  spool?: {
    sizes: SpoolSpec[]; /** depth in cells, including the channel */ depth: number; /** inner height of the channel it fits */ channel: number;
    height: number; inner: number; wall: number; core: number; /** what part of the space can realistically be wound */ fill: number;
    /** connector cells and all the holes: [along the channel, towards the drum] */ snaps(s: SpoolSpec): [number, number][]; holes(s: SpoolSpec): [number, number][];
    /** the smallest axis arc of a stationary mains cord of this diameter */ leadBend(d: number): number; /** resistance of both conductors of the cord [Ω/m] */ ohm(d: number): number; /** how much heat [W] may stay in a closed spool */ heat(s: SpoolSpec): number;
    prints(s: SpoolSpec): { base: Size3; lid: Size3 }; mass(s: SpoolSpec): number; info(s: SpoolSpec): PartInfo;
  };
  plannerNotes: string[];
  catalog: CatalogEntry[];
}
