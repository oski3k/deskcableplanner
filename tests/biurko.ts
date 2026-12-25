import { cable, device, emptyProject, restartColors } from '../src/data/sample';
import type { Project } from '../src/engine/types';

/** Stałe biurko do testów i porównań: regulowane, z laptopem, dwoma monitorami i listwą. Przykład w aplikacji może się zmieniać, to nie. */
export function benchProject(): Project {
  restartColors();
  const p = emptyProject(); /* biurko pomiarowe ma pełną siatkę, niezależnie od domyślnej w nowych projektach */ p.rules.minimalGrid = false;
  p.name = 'Przykładowe biurko'; p.rules.mode = 'auto';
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
