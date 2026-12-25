import type { ChannelSpec, HolderSpec, PartInfo, PlateSpec, SpoolSpec, Size3 } from '../systems/types';

/**
 * Układ współrzędnych (zawsze, w całych danych): widok Z GÓRY, oczami osoby siedzącej przy biurku.
 * x rośnie w prawo, y od przedniej krawędzi do tyłu, z=0 to spód blatu, w dół ujemne. Milimetry.
 * Widok od spodu odbija wyłącznie rysunek.
 */
export type Cell = readonly [number, number];
export type P3 = [number, number, number];
export interface Rect { x: number; y: number; w: number; d: number }

export interface Cutout extends Rect { id: string; name: string; kind: 'grommet' | 'cutout'; round: boolean }
export interface Obstacle extends Rect { id: string; name: string; kind: 'leg' | 'beam' | 'drawer' | 'mechanism' | 'other'; margin: number; h: number }
export interface Desk {
  width: number; depth: number; thickness: number; shape: 'rect' | 'L';
  /** wycięty przedni róg biurka L */
  notch: { side: 'left' | 'right'; w: number; d: number };
  cutouts: Cutout[]; wallGap: number;
  sitStand: boolean; heightMin: number; heightMax: number;
  alignX: 'left' | 'center' | 'right'; alignY: 'front' | 'center' | 'back';
  /** gdzie jest głowa osoby przy biurku; null: na środku, tuż przed blatem */
  seat: { x: number; y: number } | null;
}
export type Side = 'left' | 'right' | 'front' | 'back' | 'bottom';
export type CableKind = 'power' | 'data' | 'video' | 'audio';
export interface Port { id: string; name: string; kind: CableKind; dir: 'in' | 'out' | 'both'; side: Side; offset: number }
export type Zone = 'under' | 'top' | 'floor' | 'wall';
/** Rejon blatu widziany z góry: strona, a po myślniku głębokość. */
export type Area = `${'left' | 'center' | 'right'}-${'front' | 'center' | 'back'}`;
export interface Device {
  id: string; name: string; template: string; zone: Zone;
  /** lewy przedni róg obrysu po obrocie */
  x: number; y: number; z: number;
  /** stopnie 0–359 przeciwnie do ruchu wskazówek, patrząc z góry; 0: przód do osoby przy biurku */
  rot: number;
  w: number; d: number; h: number; weight: number; ports: Port[];
  /** true: stoi dokładnie w (x, y) i aplikacja go nie rusza */ pinned: boolean;
  /** pod blatem, gdy nieprzypięte: rejon, z którego aplikacja nie może wyjść */ area: Area | null; /** czy aplikacja może je obracać */ anyRot: boolean;
  mount: 'holder' | 'own'; airGap: number;
  /** pobór mocy [W]; dla listwy maksymalne obciążenie z etykiety */
  watts: number; strip: boolean; stripMax: number;
  /** wysokość nad blatem (podstawka, półka, wierzch monitora) */ lift: number;
  /** użytkownik zablokował miejsce przed przypadkowym przesunięciem */ fixed: boolean;
  /** okrągła obudowa zamiast prostokątnej */ round: boolean;
  /** promień krzywizny ekranu, 0: płaski */ curve: number;
  /** ramię monitora: środek zacisku na tylnej krawędzi blatu i miejsce, które zacisk zajmuje od spodu */ arm: { x: number; w: number; d: number } | null;
}
export interface Plug { w: number; h: number; l: number }
export interface End { device: string; port: string; /** gniazdo listwy wskazała osoba, więc układ go nie zmienia; bez tego silnik wybiera spośród takich samych gniazd */ kept?: true }
export interface Cable {
  id: string; name: string; kind: CableKind; from: End; to: End;
  diameter: number; minBend: number; /** promień podał użytkownik, więc trzymamy się go także na szpuli; bez tego to wartość typowa dla rodzaju kabla */ bendKnown?: boolean; plugA: Plug; plugB: Plug; /** długość kabla, który użytkownik ma; null: jeszcze nieznana */ owned: number | null; color: string;
  /** free: bez kanału, po blacie, ścianie lub podłodze */ way: 'auto' | 'free';
  /** true: własna prowadnica, false: może dzielić, brak: jak zasada dla biurka */ solo?: boolean;
  via: Cell[];
}
export interface AvoidZone extends Rect { id: string; name: string; cables: string[] }
/** Kable jednego urządzenia spięte w plecionkę: pod blat wchodzą razem, w jednym miejscu. */
export interface Bundle { device: string; cables: string[] }
/** tidy: połączona sieć z odgałęzieniami zamiast osobnych kawałków i wycięć */
export type Preference = 'tidy' | 'shortest' | 'bends' | 'filament' | 'easy';
export interface Rules {
  /** smart: wspólne prowadnice osobno dla lewej, środkowej i prawej strony biurka; auto: wspólne bez podziału */ mode: 'smart' | 'auto' | 'together' | 'separate'; maxFill: number; spare: number; separatePower: boolean;
  pairs: { a: string; b: string; rule: 'together' | 'apart' }[];
  preference: Preference; slack: number; maxHeight: number; minimalGrid: boolean; /** zapas kabli na szpulach, zejścia do podłogi i ściany w osłonie */ hide: boolean;
}
export interface Printer { id: string; name: string; x: number; y: number; z: number; margin: number; diagonal: boolean }
/** w: szerokość kanału, dla której powstała blokada; cells: pola osi (początki bloków W×W) po kolei */
export interface Lock { id: string; kind: 'cable' | 'run'; cables: string[]; cells: Cell[]; w: number }
export interface Progress { printed: number; mounted: number }
export interface Project {
  version: 2; name: string; system: string; desk: Desk; removed: string[]; obstacles: Obstacle[]; devices: Device[]; cables: Cable[]; bundles: Bundle[];
  avoid: AvoidZone[]; rules: Rules; printer: Printer; locks: Lock[]; progress: Record<string, Progress>;
  /** odcisk układu, który wybrała osoba (`layoutPrint`); brak: najlepszy znaleziony */ chosen?: string;
  /** układ i siatka, przy których ostatnio coś odhaczono */ built?: { layout: string; lean: boolean; /** tego układu już nie ma i użytkownik o tym wie */ gone?: true };
}

export interface Issue {
  level: 'error' | 'warn' | 'info'; code: string; text: string; fix?: string; refs?: string[];
}

export interface PlacedDevice { id: string; rect: Rect; rot: number; /** obrys uchwytu */ outer: Rect; holder: HolderPlan | null }
export interface HolderPlan {
  pair: boolean; spec: HolderSpec; /** obrysy części uchwytu i środki otworów */ parts: { rect: Rect; holes: [number, number][]; closed: Side }[];
}
export interface PlateInst { id: string; i: number; j: number; spec: PlateSpec; screws: Cell[]; /** wierzchołki z zaczepem na obrysie */ teeth: Cell[]; mass: number }
export interface ChannelInst {
  id: string; spec: ChannelSpec; cells: Cell[]; /** pole początkowe (I) albo narożne/środkowe */ at: Cell;
  /** I: [kierunek osi]; pozostałe: kierunki ramion, w kolejności X, Y dla L i C */
  dirs: number[]; snaps: Cell[]; cables: string[]; comp: number; mass: number;
}
export interface HolderInst { id: string; device: string; spec: HolderSpec; pair: boolean; rect: Rect; closed: Side; snaps: Cell[]; mass: number }
/** Wspólne zejście kabli do podłogi lub ściany. rect: miejsce pod blatem, foot: wysokość dolnego końca, d: średnica pęku w osłonie. */
export interface DropInst { id: string; kind: 'chain' | 'sleeve'; cables: string[]; rect: Rect; cells: Cell[]; foot: number; links: number; length: number; d: number }
/** Plecionka na kablach jednego urządzenia. path: wspólna droga od miejsca, w którym się schodzą, do rozejścia pod blatem; way i hole: którędy pęk mija blat; reach: jak daleko od końca drogi zaczynają się kanały; rect i cells: miejsce pod blatem na pęk z podłogi. */
export interface BundleInst { id: string; device: string; cables: string[]; way: 'grommet' | 'rear' | 'floor'; hole: string | null; path: P3[]; reach: number; rect: Rect | null; cells: Cell[]; d: number; length: number }
/** Zwój na szpuli: najciaśniejszy promień, pętle i wysokość kabli, które przechodzą pod nim prosto. */
export interface Wound { id: string; r: number; loops: number; under: number }
/** Zwinięty nadmiar kabla. at: środek zwoju pod blatem, null gdy trzeba go zostawić poza nim. */
export interface Coil {
  end: 'a' | 'b'; at: [number, number] | null; r: number; loops: number; spare: number; box: Rect | null; /** szpule, na które trafia nadmiar, w kolejności od początku kabla */ spools: Wound[]; /** ile nadmiaru nie wejdzie na szpulę i zostaje jako luz przy wtyczkach */ left: number; /** luźny zwój: numer kanału albo uchwytu tuż obok, za którym przejdzie opaska; null, gdy nie ma się czego trzymać */ tie?: string | null;
  /** dlaczego bez szpuli: za sztywny, za długi nadmiar, za duży prąd, za mało wysokości, brak miejsca */ why: 'stiff' | 'long' | 'hot' | 'low' | 'room' | null;
}
/** at: pole początkowe prostego boku, dir: jego kierunek; bęben leży po lewej stronie tego kierunku. inline: szpula zastępuje kawałek kanału. */
export interface SpoolInst { id: string; /** jedyny kabel, który się tu zawija */ cable: string; /** kable, które tylko przechodzą prostym bokiem */ pass: string[]; spec: SpoolSpec; at: Cell; dir: number; /** najpierw prosty bok, potem bęben */ cells: Cell[]; snaps: Cell[]; /** ile kabla widać na dojściu do szpuli stojącej obok trasy */ loose: number; inline: boolean; mass: number }
export interface CableRoute {
  id: string; direct: boolean; /** dlaczego bez kanału: sąsiednie urządzenia, oba końce poza biurkiem, wybór użytkownika, za krótki, brak zejścia */ why: 'near' | 'off' | 'chosen' | 'short' | 'nopass' | null; coil: Coil | null; /** pola osi kanału */ nodes: Cell[]; startFree: P3[]; endFree: P3[]; exitA: Cell | null; exitB: Cell | null;
  length: number; channelLength: number; bends: number; needed: number;
}
export interface Metrics { cableLength: number; bends: number; parts: number; filament: number }
export interface BomRow {
  key: string; group: 'plates' | 'mounts' | 'straight' | 'joints' | 'spools' | 'holders' | 'buy'; info: PartInfo; qty: number; ids: string[]; mass: number;
  /** obrysy wydruków jednej sztuki */ prints: { label: string; size: Size3 }[]; thumb: { plate?: PlateSpec; channel?: ChannelSpec; holder?: HolderSpec; spool?: SpoolSpec; drop?: 'link' | 'top' | 'foot' | 'sleeve' | 'braid'; snap?: true; /** długość wkrętu [mm] */ screw?: number };
  /** wkręt przebiłby ten blat: jest na liście tylko po to, żeby o tym powiedzieć */ avoid?: true;
}
export interface Solution {
  id: string; title: string; preference: Preference; width: number; ok: boolean;
  /** czy płytki są tylko tam, gdzie coś trzymają */ lean: boolean; /** ten sam układ z drugą siatką: pełną albo oszczędną */ twin: Solution | null;
  devices: PlacedDevice[]; routes: CableRoute[]; channels: ChannelInst[]; plates: PlateInst[]; holders: HolderInst[]; spools: SpoolInst[]; drops: DropInst[]; bundles: BundleInst[];
  cells: Cell[]; issues: Issue[]; failed: { cable: string; issue: Issue }[]; metrics: Metrics; /** błędy i ostrzeżenia tego układu, bez samych informacji */ warnings: number; /** milimetry kabla na widoku: na blacie i pod nim poza kanałem */ exposed: number; bom: BomRow[];
  /** gniazda listwy inne niż w projekcie: kabel i port. Projekt z tymi gniazdami daje `wired` */ ports?: Record<string, string>;
}
export interface SolveResult { solutions: Solution[]; issues: Issue[] }
