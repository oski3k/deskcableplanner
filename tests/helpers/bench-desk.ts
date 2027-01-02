import { cable, device, emptyProject, restartColors } from '../../src/data/sample';
import type { Project } from '../../src/engine/types';

/** A fixed desk for tests and comparisons: height-adjustable, with a laptop, two monitors and a power strip. The example in the app may change, this one does not. */
export function benchProject(): Project {
  restartColors();
  const p = emptyProject(); /* the benchmark desk has a full grid, whatever the default in new projects */ p.rules.minimalGrid = false;
  p.name = 'Example desk'; p.rules.mode = 'auto';
  p.desk = { ...p.desk, width: 1600, depth: 750, sitStand: true, heightMin: 720, heightMax: 1180, cutouts: [
    { id: 'g1', name: 'Left grommet', kind: 'grommet', round: true, x: 230, y: 610, w: 80, d: 80 }, { id: 'g2', name: 'Right grommet', kind: 'grommet', round: true, x: 1290, y: 610, w: 80, d: 80 }] };
  p.obstacles = [
    { id: 'o1', name: 'Left leg', kind: 'leg', x: 60, y: 90, w: 80, d: 560, h: 700, margin: 10 }, { id: 'o2', name: 'Right leg', kind: 'leg', x: 1460, y: 90, w: 80, d: 560, h: 700, margin: 10 },
    { id: 'o3', name: 'Frame beam', kind: 'beam', x: 140, y: 350, w: 1320, d: 50, h: 40, margin: 5 }];
  p.devices = [
    device('strip', 'strip', 'Power strip', 600, 450), device('wall-power', 'wall', 'Wall outlet', 1050, 800),
    device('monitor', 'mon1', 'Left monitor', 170, 500), device('monitor', 'mon2', 'Right monitor', 820, 500),
    device('laptop', 'lap', 'Laptop', 1120, 150), device('psu', 'psu', 'Laptop charger', 900, 450, { watts: 0 }),
    device('dock', 'dock', 'Dock', 600, 560, { zone: 'top', pinned: true, airGap: 0 }), device('lamp', 'lamp', 'Lamp', 1430, 560),
  ];
  p.cables = [
    cable('strip-lead', 'k1', 'Strip lead', 'wall.o1', 'strip.in', { owned: 3000 }), cable('c13', 'k2', 'Monitor L power', 'strip.out1', 'mon1.ac', { owned: 1800 }),
    cable('c13', 'k3', 'Monitor R power', 'strip.out2', 'mon2.ac', { owned: 1800 }), cable('flat', 'k4', 'Laptop charger', 'strip.out4', 'psu.ac', { owned: 1000 }),
    cable('dc', 'k5', 'Laptop charging', 'psu.dc', 'lap.pwr', { owned: 1800 }), cable('flat', 'k6', 'Lamp', 'strip.out5', 'lamp.ac', { owned: 1500 }),
    cable('dp', 'k7', 'Left video', 'dock.dp1', 'mon1.dp', { owned: 1500 }), cable('dp', 'k8', 'Right video', 'dock.dp2', 'mon2.dp', { owned: 2000 }),
    cable('usbc', 'k9', 'USB-C to laptop', 'dock.host', 'lap.usbc', { owned: 2000 }),
  ];
  return p;
}
