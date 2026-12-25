import type { Cable, Device, Port, Project } from '../engine/types';
import { DEFAULT_SYSTEM } from '../systems';
import { facing, turned } from '../engine/arrange';
import { footprint } from '../engine/devices';
import { frontEnds, toDesk } from '../engine/shape';
import { ARM, CABLES, DEVICES, newCable, printer } from './presets';

export const device = (tpl: string, id: string, name: string, x: number, y: number, over: Partial<Device> = {}): Device => ({ ...DEVICES.find(d => d.id === tpl)!.make(), id, name, x, y, ...over });
let count = 0;
/** Kolory kabli idą po kolei, więc każdy gotowy projekt zaczyna je od nowa. */
export const restartColors = () => { count = 0; };
export const cable = (tpl: string, id: string, name: string, from: string, to: string, over: Partial<Cable> = {}): Cable => {
  const [a, ap] = from.split('.'), [b, bp] = to.split('.');
  return { ...newCable(CABLES.find(c => c.id === tpl)!, id, count++), name, from: { device: a, port: ap }, to: { device: b, port: bp }, ...over };
};
export function emptyProject(): Project {
  return {
    version: 2, name: 'New desk', system: DEFAULT_SYSTEM,
    desk: { width: 1400, depth: 700, thickness: 25, shape: 'rect', notch: { side: 'left', w: 700, d: 300 }, cutouts: [], wallGap: 50, sitStand: false, heightMin: 740, heightMax: 740, alignX: 'center', alignY: 'center', seat: null },
    removed: [], obstacles: [], devices: [], cables: [], bundles: [], avoid: [],
    rules: { mode: 'smart', maxFill: 0.6, spare: 0.2, separatePower: true, pairs: [], preference: 'tidy', slack: 100, maxHeight: 30, minimalGrid: false, hide: true },
    printer: printer('bambu-256'), locks: [], progress: {},
  };
}
/** Port dopisany do wzoru albo zastępujący jego porty. */
const port = (id: string, name: string, kind: Port['kind'], dir: Port['dir'], side: Port['side'], offset: number): Port => ({ id, name, kind, dir, side, offset });
/** Miejsce listwy w przykładzie wskazał autor. Po nim poznajemy też, czy zapamiętany przykład jest już nowy. */
const STRIP = { x: 1358, y: 583 };
/**
 * Przykład na start: prawdziwe biurko autora, odczytane ze zdjęć. Pewne są: blat 1770 × 650, długości obu DisplayPortów i zasilania głośników (podał je autor)
 * i obrysy monitorów (Gigabyte, Xiaomi). Obudowę i głośniki opisują wymiary podobnych modeli (SilentiumPC Signum SG1, Edifier MR4). Grubość blatu, zakres
 * wysokości, nogi, belka i miejsca sprzętu są ocenione na oko. Pozostałych długości producenci nie podają, więc zostają nieznane.
 */
export function sampleProject(): Project {
  count = 0;
  const p = emptyProject(), D = 650, wall = D + 100;
  p.name = 'Example desk';
  p.desk = { ...p.desk, width: 1770, depth: D, thickness: 50, wallGap: 100, sitStand: true, heightMin: 720, heightMax: 1180, seat: { x: 930, y: -250 } };
  p.obstacles = [
    { id: 'o1', name: 'Left leg', kind: 'leg', x: 330, y: 60, w: 80, d: 400, h: 700, margin: 10 }, { id: 'o2', name: 'Right leg', kind: 'leg', x: 1360, y: 60, w: 80, d: 400, h: 700, margin: 10 },
    { id: 'o3', name: 'Frame beam', kind: 'beam', x: 410, y: 300, w: 950, d: 50, h: 40, margin: 5 }];
  // oba ramiona wychodzą z jednego zacisku pod miejscem, w którym stykają się monitory
  const screen = { h: 477, lift: 40, arm: { ...ARM, x: 600 } };
  // obok komputera, od strony boku, zostaje 105 mm: tędy kabel mikrofonu idzie pod blatem do przodu, a kable prawego głośnika wychodzą bokiem
  // listwa leży w tylnym prawym rogu, gniazdami w dół, więc wtyczki nie zajmują przejścia między nią a komputerem. Zasilacze stoją przy belce, żeby nie zagradzały drogi za zaciskiem ramion
  p.devices = [
    device('strip', 'strip', 'Power strip', STRIP.x, STRIP.y, { w: 380, pinned: true, ports: [port('in', 'Power', 'power', 'in', 'left', 30), ...[1, 2, 3, 4, 5, 6].map(n => port(`out${n}`, `Outlet ${n}`, 'power', 'out', 'bottom', 10 + n * 50))] }),
    device('wall-power', 'wall', 'Wall outlet', 1450, wall),
    device('router', 'wifi', 'Wi-Fi', 1680, wall, { zone: 'wall', z: 300, w: 80, d: 50, h: 90, weight: 150, watts: 0, ports: [port('lan', 'LAN', 'data', 'both', 'front', 40)] }),
    device('monitor', 'mon1', 'Left monitor', 0, 0, { ...screen, w: 615, rot: 36, watts: 28 }),
    device('monitor', 'mon2', 'Center monitor', 515, 550, { ...screen, w: 613, watts: 65 }),
    device('custom', 'bar', 'Monitor light', 617, 610, { w: 410, d: 30, h: 25, lift: screen.lift + screen.h, watts: 5, weight: 400, ports: [port('usb', 'USB', 'data', 'in', 'back', 205)] }),
    device('psu', 'psu1', 'Monitor L power brick', 640, 385, { watts: 0, pinned: true }), device('psu', 'psu2', 'Monitor C power brick', 880, 385, { watts: 0, pinned: true }),
    device('pc-floor', 'pc', 'Computer', 1460, 30, { zone: 'under', mount: 'own', anyRot: false, w: 205, d: 413, h: 448, ports: [port('ac', 'Power', 'power', 'in', 'back', 20), port('dp1', 'DisplayPort 1', 'video', 'out', 'back', 55), port('dp2', 'DisplayPort 2', 'video', 'out', 'back', 80), port('usb1', 'USB 1', 'data', 'out', 'back', 105), port('usb2', 'USB 2', 'data', 'out', 'back', 125), port('usb3', 'USB 3', 'data', 'out', 'back', 145), port('lan', 'LAN', 'data', 'both', 'back', 165), port('aud', 'Audio', 'audio', 'out', 'back', 185)] }),
    device('speaker', 'spk1', 'Left speaker', 60, 435, { w: 140, d: 198, h: 228, watts: 0, ports: [port('in', 'Signal', 'audio', 'in', 'back', 70)] }),
    device('speaker', 'spk2', 'Right speaker', 1573, 428, { w: 140, d: 198, h: 228, watts: 42, ports: [port('ac', 'Power', 'power', 'in', 'back', 35), port('in', 'Signal', 'audio', 'in', 'back', 70), port('out', 'Left speaker', 'audio', 'out', 'back', 105), port('jack', 'Headphones', 'audio', 'out', 'front', 110)] }),
    device('dock', 'dock', 'Dock', 1290, 470, { w: 210, d: 160, h: 40, watts: 67, ports: [port('ac', 'Power', 'power', 'in', 'back', 85), port('usb', 'USB', 'data', 'in', 'back', 30), port('host', 'To laptop', 'data', 'out', 'right', 80)] }),
    device('laptop', 'lap', 'Laptop', 1250, 130, { w: 312, d: 221, h: 16, weight: 1600, watts: 0 }),
    device('hub', 'hub', 'USB hub', 0, 0), device('mic', 'mic', 'Microphone', 1640, 60),
  ];
  // głośniki i laptop patrzą na osobę, a lewy monitor dotyka rogiem środkowego, który stoi równo z tylną krawędzią
  p.devices = p.devices.map(d => (['spk1', 'spk2', 'lap'].includes(d.id) ? { ...d, ...turned(d, facing(p, d)) } : d));
  const mon = (id: string) => p.devices.find(d => d.id === id)!, corner = (d: Device, k: 0 | 1) => toDesk(d, { x: d.x, y: d.y, ...footprint(d) }, d.rot, ...frontEnds(d)[k]), a = corner(mon('mon2'), 0), b = corner(mon('mon1'), 1);
  p.devices = p.devices.map(d => (d.id === 'mon1' ? { ...d, x: Math.round(a[0] - 3 - b[0]), y: Math.round(a[1] - b[1]) } : d));
  // gniazda po kolei: od lewej sprzęt z lewej, od prawej sprzęt z prawej, więc przewody się nie krzyżują
  p.cables = [
    cable('strip-lead', 'k1', 'Strip lead', 'wall.o1', 'strip.in'), cable('c13', 'k2', 'Computer power', 'strip.out4', 'pc.ac'),
    cable('flat', 'k3', 'Monitor L power brick', 'strip.out1', 'psu1.ac'), cable('dc', 'k4', 'Monitor L power', 'psu1.dc', 'mon1.ac'),
    cable('flat', 'k5', 'Monitor C power brick', 'strip.out2', 'psu2.ac'), cable('dc', 'k6', 'Monitor C power', 'psu2.dc', 'mon2.ac'),
    cable('dp', 'k7', 'Left video', 'pc.dp1', 'mon1.dp', { owned: 3000 }), cable('dp', 'k8', 'Center video', 'pc.dp2', 'mon2.dp', { owned: 2000 }),
    // prawy głośnik jest główny: ma zasilanie i jack z komputera, a do lewego idzie z niego jeden przewód pod blatem
    cable('flat', 'k9', 'Speaker power', 'strip.out6', 'spk2.ac', { owned: 1000 }), cable('audio', 'k10', 'Computer audio', 'pc.aud', 'spk2.in'), cable('audio', 'k11', 'Speaker link', 'spk2.out', 'spk1.in'),
    // ładowarka 67 W siedzi prosto w listwie, więc jest wtyczką tego kabla
    cable('usbc', 'k12', 'Dock charger', 'strip.out3', 'dock.ac', { kind: 'power', color: '#ea8a4a', plugA: { w: 50, h: 28, l: 63 } }),
    cable('usbc', 'k13', 'USB-C to laptop', 'dock.host', 'lap.usbc', { way: 'free' }), cable('usba', 'k14', 'Dock USB', 'pc.usb2', 'dock.usb'),
    cable('usba', 'k15', 'Hub USB cable', 'pc.usb3', 'hub.up'), cable('usba', 'k16', 'Light power', 'hub.p1', 'bar.usb'), cable('usba', 'k17', 'Microphone', 'pc.usb1', 'mic.usb'),
    cable('lan', 'k18', 'Internet', 'wifi.lan', 'pc.lan'),
  ];
  // kable każdego monitora i te, które od stacji idą pod blat, są spięte. USB-C ze stacji do laptopa leży na blacie, więc do plecionki nie należy
  p.bundles = [{ device: 'mon1', cables: ['k4', 'k7'] }, { device: 'mon2', cables: ['k6', 'k8'] }, { device: 'dock', cables: ['k12', 'k14'] }];
  return p;
}
/** Numer wersji przykładu. Podnieś po każdej zmianie, a poprzedni wygląd dopisz do `isOldSample`. */
export const SAMPLE = '12';
/** Sprzęt, po którym poznajemy przykład, także z dołożoną myszą lub innym drobiazgiem. */
const GEAR = ['strip', 'wall', 'wifi', 'mon1', 'mon2', 'bar', 'psu1', 'psu2', 'pc', 'spk1', 'spk2', 'dock', 'lap', 'hub', 'mic'];
/** Czy to wcześniejszy przykład aplikacji, który przeglądarka zapamiętała jako projekt: biurko 1600 × 750 albo 1770 × 650 z listwą w innym miejscu niż teraz lub sprzed układu inteligentnego, bez spiętych kabli. */
export const isOldSample = (p: Project) => {
  const ids = p.devices.map(d => d.id), size = `${p.desk.width}x${p.desk.depth}`; if (p.name !== 'Example desk') return false;
  return (size === '1600x750' && ids.join() === 'strip,wall,mon1,mon2,lap,psu,dock,lamp' && p.cables.length === 9) || (size === '1770x650' && GEAR.every(id => ids.includes(id)) && (p.devices.some(d => d.id === 'strip' && (d.x !== STRIP.x || d.y !== STRIP.y)) || (p.rules.mode === 'auto' && !p.bundles.length)));
};
/** Najmniejszy pełny przebieg: jedna listwa i trzy kable. */
export function smallProject(): Project {
  count = 0;
  const p = emptyProject(); p.name = 'Small desk';
  p.desk.width = 1200; p.desk.depth = 600;
  p.devices = [device('strip', 'strip', 'Power strip', 400, 350, { pinned: true }), device('wall-power', 'wall', 'Wall outlet', 900, 650), device('monitor', 'mon', 'Monitor', 300, 350), device('lamp', 'lamp', 'Lamp', 950, 400)];
  p.cables = [cable('strip-lead', 'k1', 'Strip lead', 'wall.o1', 'strip.in'), cable('c13', 'k2', 'Monitor', 'strip.out1', 'mon.ac'), cable('flat', 'k3', 'Lamp', 'strip.out4', 'lamp.ac')];
  return p;
}
