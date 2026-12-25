/**
 * Pakiet systemu: wszystko, co odróżnia Multiboard od innej siatki.
 * Silnik (`src/engine`) zna tylko ten interfejs, więc nowy system to nowy pakiet, bez zmian w algorytmie.
 */
/** measured: zmierzone na prawdziwym elemencie; documented: ze źródła; assumed: nasze założenie. */
export type Certainty = 'measured' | 'documented' | 'assumed';

export interface Dim { v: number; c: Certainty; src: string; note?: string }

export interface Source { id: string; title: string; url: string; author: string; licence: string }

export interface Size3 { x: number; y: number; z: number }

/** Boki w widoku od spodu, zgodnie z tym, jak element leży w generatorze. */
export interface PlateSpec { nx: number; ny: number; borders: { top: boolean; right: boolean; bottom: boolean; left: boolean }; custom: boolean }

export type ChannelKind = 'I' | 'L' | 'T' | 'X' | 'C';

export interface ChannelSpec {
  kind: ChannelKind;
  /** szerokość w polach i wysokość wewnętrzna w mm */
  w: number; h: number;
  /** I: długość; L: ramiona X i Y poza polem narożnym; C: promień w polach */
  len?: number; lx?: number; ly?: number; r?: number;
  /** wycięcia boczne na kabel, liczone w polach od początku */
  cuts?: number[];
}

export interface HolderSpec { iw: number; id: number; ih: number; openLeft: boolean; openRight: boolean; openEnd: boolean }

/** Szpula na nadmiar kabla: n to długość prostego boku w polach. */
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
    /** prawdziwy obrys wydruku, z zaczepami */
    size(s: PlateSpec): Size3;
    info(s: PlateSpec): PartInfo;
    screwsPerPlate: number; minScrews: number;
  };
  channel: {
    widths: number[]; heights: readonly number[]; curves: number[]; maxLen: number;
    /** ramię kształtu T, X i najkrótsze ramię L, w polach */
    arm: number;
    standoff: number;
    outerWidth(w: number): number; innerWidth(w: number): number;
    outerHeight(h: number): number; innerArea(w: number, h: number): number;
    curveRadius(w: number, r: number): number;
    cutWidth: number; cutHeight(h: number): number; maxCuts: number;
    /** obrysy wydruku podstawy i pokrywy */
    prints(s: ChannelSpec): { base: Size3; lid: Size3 };
    mass(s: ChannelSpec): number;
    info(s: ChannelSpec): PartInfo;
    floor: number; ceiling: number;
  };
  snap: { mass: number; size: Size3; maxSpacing: number; info: PartInfo };
  /** Wkręt do blatu. length: zwykły, seat: ile zostaje poza blatem, margin: ile drewna ma zostać pod czubkiem, lengths: długości, spośród których wolno wybierać. */
  screw: Screw;
  holder: {
    wall: number; base: number; back: number; slack: number; holeInset: number; maxSingleDepth: number; minGrip: number;
    size(s: HolderSpec): Size3; mass(s: HolderSpec): number; info(s: HolderSpec, pair: boolean): PartInfo;
  };
  /** Osłony kabli schodzących spod blatu do podłogi lub ściany. */
  drop: {
    chain: { inner: { w: number; h: number }; outer: { w: number; h: number }; pitch: number; /** ogniwa ponad długość zejścia */ spare: number; screws: number;
      link: DropPart; top: DropPart; foot: DropPart; screw: Screw };
    sleeve(d: number, length: number): PartInfo;
    /** rozcinany oplot na kable spięte przy sprzęcie */ braid(d: number, length: number): PartInfo;
  };
  /** Szpula wpinana w linię kanału szerokości 1. Brak, gdy system takiej nie ma. */
  spool?: {
    sizes: SpoolSpec[]; /** głębokość w polach, razem z kanałem */ depth: number; /** wysokość wewnętrzna kanału, do którego pasuje */ channel: number;
    height: number; inner: number; wall: number; core: number; /** jaka część miejsca daje się realnie nawinąć */ fill: number;
    /** pola łączników i wszystkie otwory: [wzdłuż kanału, w stronę bębna] */ snaps(s: SpoolSpec): [number, number][]; holes(s: SpoolSpec): [number, number][];
    /** najmniejszy łuk osi nieruchomego przewodu zasilającego o tej średnicy */ leadBend(d: number): number; /** opór obu żył przewodu [Ω/m] */ ohm(d: number): number; /** ile ciepła [W] może zostać w zamkniętej szpuli */ heat(s: SpoolSpec): number;
    prints(s: SpoolSpec): { base: Size3; lid: Size3 }; mass(s: SpoolSpec): number; info(s: SpoolSpec): PartInfo;
  };
  plannerNotes: string[];
  catalog: CatalogEntry[];
}
