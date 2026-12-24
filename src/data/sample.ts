import type { Cable, Device, Project } from '../engine/types';
import { DEFAULT_SYSTEM } from '../systems';
import { CABLES, DEVICES, newCable, printer } from './presets';

export const device = (tpl: string, id: string, name: string, x: number, y: number, over: Partial<Device> = {}): Device => ({ ...DEVICES.find(d => d.id === tpl)!.make(), id, name, x, y, ...over });
let count = 0;
export const cable = (tpl: string, id: string, name: string, from: string, to: string, over: Partial<Cable> = {}): Cable => {
  const [a, ap] = from.split('.'), [b, bp] = to.split('.');
  return { ...newCable(CABLES.find(c => c.id === tpl)!, id, 'pl', count++), name, from: { device: a, port: ap }, to: { device: b, port: bp }, ...over };
};
export function emptyProject(): Project {
  return {
    version: 1, name: 'Nowe biurko', system: DEFAULT_SYSTEM,
    desk: { width: 1400, depth: 700, thickness: 25, shape: 'rect', notch: { side: 'left', w: 700, d: 300 }, cutouts: [], wallGap: 50, sitStand: false, heightMin: 740, heightMax: 740, alignX: 'center', alignY: 'center', seat: null },
    removed: [], obstacles: [], devices: [], cables: [], bundles: [], avoid: [],
    rules: { mode: 'auto', maxFill: 0.6, spare: 0.2, separatePower: true, pairs: [], preference: 'tidy', slack: 100, maxHeight: 30, minimalGrid: false, hide: true },
    printer: printer('bambu-256'), locks: [], progress: {},
  };
}
/** Przykład na start: biurko regulowane z laptopem, dwoma monitorami i listwą. */
export function sampleProject(): Project {
  count = 0;
  const p = emptyProject();
  p.name = 'Przykładowe biurko';
  p.desk = { ...p.desk, width: 1600, depth: 750, sitStand: true, heightMin: 720, heightMax: 1180, cutouts: [
    { id: 'g1', name: 'Przelotka lewa', kind: 'grommet', round: true, x: 230, y: 610, w: 80, d: 80 }, { id: 'g2', name: 'Przelotka prawa', kind: 'grommet', round: true, x: 1290, y: 610, w: 80, d: 80 }] };
  p.obstacles = [
    { id: 'o1', name: 'Noga lewa', kind: 'leg', x: 60, y: 90, w: 80, d: 560, h: 700, margin: 10 }, { id: 'o2', name: 'Noga prawa', kind: 'leg', x: 1460, y: 90, w: 80, d: 560, h: 700, margin: 10 },
    { id: 'o3', name: 'Belka ramy', kind: 'beam', x: 140, y: 350, w: 1320, d: 50, h: 40, margin: 5 }];
  p.devices = [
    device('strip', 'strip', 'Listwa', 600, 450), device('wall-power', 'wall', 'Gniazdko', 1050, 800),
    device('monitor', 'mon1', 'Monitor lewy', 170, 500), device('monitor', 'mon2', 'Monitor prawy', 820, 500),
    device('laptop', 'lap', 'Laptop', 1120, 150), device('psu', 'psu', 'Zasilacz laptopa', 900, 450, { watts: 0 }),
    device('dock', 'dock', 'Stacja dokująca', 600, 560), device('lamp', 'lamp', 'Lampka', 1430, 560),
  ];
  p.cables = [
    cable('strip-lead', 'k1', 'Przewód listwy', 'wall.o1', 'strip.in', { owned: 3000 }), cable('c13', 'k2', 'Zasilanie monitora L', 'strip.out1', 'mon1.ac', { owned: 1800 }),
    cable('c13', 'k3', 'Zasilanie monitora P', 'strip.out2', 'mon2.ac', { owned: 1800 }), cable('flat', 'k4', 'Zasilacz laptopa', 'strip.out4', 'psu.ac', { owned: 1000 }),
    cable('dc', 'k5', 'Ładowanie laptopa', 'psu.dc', 'lap.pwr', { owned: 1800 }), cable('flat', 'k6', 'Lampka', 'strip.out5', 'lamp.ac', { owned: 1500 }),
    cable('dp', 'k7', 'Obraz lewy', 'dock.dp1', 'mon1.dp', { owned: 1500 }), cable('dp', 'k8', 'Obraz prawy', 'dock.dp2', 'mon2.dp', { owned: 2000 }),
    cable('usbc', 'k9', 'USB-C do laptopa', 'dock.host', 'lap.usbc', { owned: 2000 }),
  ];
  return p;
}
/** Najmniejszy pełny przebieg: jedna listwa i trzy kable. */
export function smallProject(): Project {
  count = 0;
  const p = emptyProject(); p.name = 'Małe biurko';
  p.desk.width = 1200; p.desk.depth = 600;
  p.devices = [device('strip', 'strip', 'Listwa', 400, 350, { pinned: true }), device('wall-power', 'wall', 'Gniazdko', 900, 650), device('monitor', 'mon', 'Monitor', 300, 350), device('lamp', 'lamp', 'Lampka', 950, 400)];
  p.cables = [cable('strip-lead', 'k1', 'Przewód listwy', 'wall.o1', 'strip.in'), cable('c13', 'k2', 'Monitor', 'strip.out1', 'mon.ac'), cable('flat', 'k3', 'Lampka', 'strip.out4', 'lamp.ac')];
  return p;
}
