import type { Cable, Device, Port, Project } from '../engine/types';
import { DEFAULT_SYSTEM } from '../systems';
import { turned } from '../engine/arrange';
import { footprint } from '../engine/devices';
import { frontEnds, toDesk } from '../engine/shape';
import { ARM, CABLES, DEVICES, newCable, printer } from './presets';

export const device = (tpl: string, id: string, name: string, x: number, y: number, over: Partial<Device> = {}): Device => ({ ...DEVICES.find(d => d.id === tpl)!.make(), id, name, x, y, ...over });
let count = 0;
/** Cable colours are assigned in turn, so every ready-made project starts them again. */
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
    rules: { mode: 'smart', maxFill: 0.6, spare: 0.2, separatePower: true, pairs: [], preference: 'tidy', slack: 100, maxHeight: 30, minimalGrid: true, hide: true },
    printer: printer('bambu-256'), locks: [], progress: {},
  };
}
/** A port added to the template or replacing its ports. */
const port = (id: string, name: string, kind: Port['kind'], dir: Port['dir'], side: Port['side'], offset: number): Port => ({ id, name, kind, dir, side, offset });
/** The author chose where the strip goes in the example. */
const STRIP = { x: 1320, y: 625 };
/**
 * The creator's desk: the real desk of the person who made the app, arranged by the author in the app. Known for certain: the 1770 × 750 desktop, the lengths of both DisplayPort cables and of the speaker power cable (given by the author)
 * and the monitor outlines (Gigabyte, Xiaomi). The case and the speakers use the dimensions of similar models (SilentiumPC Signum SG1, Edifier MR4). The desktop thickness, the height
 * range, the legs and the beam are estimated by eye, and the device positions come from the author's arrangement. The manufacturers do not give the other lengths, so they stay unknown.
 */
export function creatorProject(): Project {
  count = 0;
  const p = emptyProject(), D = 750, wall = D + 100;
  p.name = CREATOR;
  p.desk = { ...p.desk, width: 1770, depth: D, thickness: 50, wallGap: 100, sitStand: true, heightMin: 720, heightMax: 1180, seat: { x: 930, y: -250 } };
  p.obstacles = [
    { id: 'o1', name: 'Left leg', kind: 'leg', x: 330, y: 60, w: 80, d: 400, h: 700, margin: 10 }, { id: 'o2', name: 'Right leg', kind: 'leg', x: 1360, y: 60, w: 80, d: 400, h: 700, margin: 10 },
    { id: 'o3', name: 'Frame beam', kind: 'beam', x: 410, y: 300, w: 950, d: 50, h: 40, margin: 5 }];
  // both arms come from one clamp below the point where the monitors meet
  const screen = { h: 477, lift: 40, arm: { ...ARM, x: 600 } };
  // about 100 mm is left beside the computer, towards the side edge: the microphone cable runs through there under the desktop to the front
  // the strip lies at the back right with its sockets facing down, so the plugs do not take up the passage between it and the computer. The app chooses the place of the power bricks together with the cables
  p.devices = [
    device('strip', 'strip', 'Power strip', STRIP.x, STRIP.y, { w: 380, pinned: true, ports: [port('in', 'Power', 'power', 'in', 'left', 30), ...[1, 2, 3, 4, 5, 6].map(n => port(`out${n}`, `Outlet ${n}`, 'power', 'out', 'bottom', 10 + n * 50))] }),
    device('wall-power', 'wall', 'Wall outlet', 1450, wall),
    device('router', 'wifi', 'Wi-Fi', 1680, wall, { zone: 'wall', z: 300, w: 80, d: 50, h: 90, weight: 150, watts: 0, ports: [port('lan', 'LAN', 'data', 'both', 'front', 40)] }),
    device('monitor', 'mon1', 'Left monitor', 0, 0, { ...screen, w: 615, rot: 36, watts: 28 }),
    device('monitor', 'mon2', 'Center monitor', 515, 620, { ...screen, w: 613, watts: 65 }),
    device('custom', 'bar', 'Monitor light', 617, 681, { w: 410, d: 30, h: 25, lift: screen.lift + screen.h, watts: 5, weight: 400, ports: [port('usb', 'USB', 'data', 'in', 'back', 205)] }),
    device('psu', 'psu1', 'Monitor L power brick', 640, 385, { watts: 0 }), device('psu', 'psu2', 'Monitor C power brick', 880, 385, { watts: 0 }),
    device('pc-floor', 'pc', 'Computer', 1462, 0, { zone: 'under', mount: 'own', anyRot: false, w: 205, d: 413, h: 448, ports: [port('ac', 'Power', 'power', 'in', 'back', 20), port('dp1', 'DisplayPort 1', 'video', 'out', 'back', 55), port('dp2', 'DisplayPort 2', 'video', 'out', 'back', 80), port('usb1', 'USB 1', 'data', 'out', 'back', 105), port('usb2', 'USB 2', 'data', 'out', 'back', 125), port('usb3', 'USB 3', 'data', 'out', 'back', 145), port('lan', 'LAN', 'data', 'both', 'back', 165), port('aud', 'Audio', 'audio', 'out', 'back', 185)] }),
    device('speaker', 'spk1', 'Left speaker', 48, 532, { rot: 46, w: 140, d: 198, h: 228, watts: 0, ports: [port('in', 'Signal', 'audio', 'in', 'back', 70)] }),
    device('speaker', 'spk2', 'Right speaker', 1584, 531, { rot: 317, w: 140, d: 198, h: 228, watts: 42, ports: [port('ac', 'Power', 'power', 'in', 'back', 35), port('in', 'Signal', 'audio', 'in', 'back', 70), port('out', 'Left speaker', 'audio', 'out', 'back', 105), port('jack', 'Headphones', 'audio', 'out', 'front', 110)] }),
    device('dock', 'dock', 'Dock', 1290, 590, { zone: 'top', pinned: true, airGap: 0, w: 210, d: 160, h: 40, watts: 67, ports: [port('ac', 'Power', 'power', 'in', 'back', 85), port('usb', 'USB', 'data', 'in', 'back', 30), port('host', 'To laptop', 'data', 'out', 'right', 80)] }),
    device('laptop', 'lap', 'Laptop', 1218, 248, { rot: 316, w: 312, d: 221, h: 16, weight: 1600, watts: 0 }),
    device('mic', 'mic', 'Microphone', 1640, 60),
    // wireless, so they have no ports and no cables
    device('keyboard', 'kbd', 'Wireless keyboard', 600, 180, { watts: 0, ports: [] }), device('mouse', 'mouse', 'Wireless mouse', 1080, 190, { watts: 0, ports: [] }),
  ];
  // the speakers and the laptop are given before rotation and are rotated about their centres. The left monitor touches the centre one with its corner
  p.devices = p.devices.map(d => (['spk1', 'spk2', 'lap'].includes(d.id) ? { ...d, ...turned({ ...d, rot: 0 }, d.rot) } : d));
  const mon = (id: string) => p.devices.find(d => d.id === id)!, corner = (d: Device, k: 0 | 1) => toDesk(d, { x: d.x, y: d.y, ...footprint(d) }, d.rot, ...frontEnds(d)[k]), a = corner(mon('mon2'), 0), b = corner(mon('mon1'), 1);
  p.devices = p.devices.map(d => (d.id === 'mon1' ? { ...d, x: Math.round(a[0] - 3 - b[0]), y: Math.round(a[1] - b[1]) } : d));
  // sockets in order: devices on the left from the left, devices on the right from the right, so the cords do not cross
  p.cables = [
    cable('strip-lead', 'k1', 'Strip lead', 'wall.o1', 'strip.in'), cable('c13', 'k2', 'Computer power', 'strip.out4', 'pc.ac'),
    cable('flat', 'k3', 'Monitor L power brick', 'strip.out1', 'psu1.ac'), cable('dc', 'k4', 'Monitor L power', 'psu1.dc', 'mon1.ac'),
    cable('flat', 'k5', 'Monitor C power brick', 'strip.out2', 'psu2.ac'), cable('dc', 'k6', 'Monitor C power', 'psu2.dc', 'mon2.ac'),
    cable('dp', 'k7', 'Left video', 'pc.dp1', 'mon1.dp', { owned: 3000 }), cable('dp', 'k8', 'Center video', 'pc.dp2', 'mon2.dp', { owned: 2000 }),
    // the right speaker is the main one: it has power and the jack from the computer, and a single wire runs from it to the left one under the desktop
    cable('flat', 'k9', 'Speaker power', 'strip.out6', 'spk2.ac', { owned: 1000 }), cable('audio', 'k10', 'Computer audio', 'pc.aud', 'spk2.in'), cable('audio', 'k11', 'Speaker link', 'spk2.out', 'spk1.in'),
    // the 67 W charger sits straight in the strip, so it is the plug of this cable
    cable('usbc', 'k12', 'Dock charger', 'strip.out3', 'dock.ac', { kind: 'power', color: '#ea8a4a', plugA: { w: 50, h: 28, l: 63 } }),
    cable('usbc', 'k13', 'USB-C to laptop', 'dock.host', 'lap.usbc', { way: 'free' }), cable('usba', 'k14', 'Dock USB', 'pc.usb2', 'dock.usb'),
    cable('usba', 'k16', 'Light power', 'pc.usb3', 'bar.usb'), cable('usba', 'k17', 'Microphone', 'pc.usb1', 'mic.usb'),
    cable('lan', 'k18', 'Internet', 'wifi.lan', 'pc.lan'),
  ];
  // the cables of each monitor and those that go from the dock under the desktop are tied together. The USB-C from the dock to the laptop lies on the desktop, so it is not part of the bundle
  p.bundles = [{ device: 'mon1', cables: ['k4', 'k7'] }, { device: 'mon2', cables: ['k6', 'k8'] }, { device: 'dock', cables: ['k12', 'k14'] }];
  return p;
}
/** The name of the creator's desk. */
export const CREATOR = "Creator's desk";
/**
 * The example to start from: the most common setup. One monitor, a desktop PC on the floor, a wired keyboard and mouse and a lamp, all from one power strip.
 * Every dimension is a template default; no cable length is known.
 */
export function sampleProject(): Project {
  count = 0;
  const p = emptyProject(); p.name = 'Example desk';
  p.desk = { ...p.desk, seat: { x: 700, y: -250 } };
  p.devices = [
    device('wall-power', 'wall', 'Wall outlet', 1100, 750), device('strip', 'strip', 'Power strip', 800, 600, { pinned: true }),
    device('monitor', 'mon', 'Monitor', 395, 450), device('pc-floor', 'pc', 'Computer', 1120, 150),
    device('keyboard', 'kbd', 'Keyboard', 400, 150), device('mouse', 'mouse', 'Mouse', 900, 160), device('lamp', 'lamp', 'Lamp', 1220, 330),
  ];
  p.cables = [
    cable('strip-lead', 'k1', 'Strip lead', 'wall.o1', 'strip.in'), cable('c13', 'k2', 'Computer power', 'strip.out1', 'pc.ac'), cable('c13', 'k3', 'Monitor power', 'strip.out2', 'mon.ac'),
    cable('flat', 'k4', 'Lamp', 'strip.out4', 'lamp.ac'), cable('dp', 'k5', 'Video', 'pc.dp1', 'mon.dp'), cable('usba', 'k6', 'Keyboard', 'pc.usb1', 'kbd.usb'), cable('usba', 'k7', 'Mouse', 'pc.usb2', 'mouse.usb'),
  ];
  return p;
}
/** Version number of the example. Raise it after every change and add the previous look to `isOldSample`. */
export const SAMPLE = '16';
/** The devices the example is recognised by, also when a mouse or another small thing has been added. */
const GEAR = ['strip', 'wall', 'wifi', 'mon1', 'mon2', 'bar', 'psu1', 'psu2', 'pc', 'spk1', 'spk2', 'dock', 'lap', 'mic'];
/** Whether this is an earlier example that the browser remembered as a project: any of the creator's desk saved under the example's name, or a 1600 × 750 or 1770 × 650 desk, also with the depth already changed by the author but still with the hub that does not exist, or with speakers facing away from the person. */
export const isOldSample = (p: Project) => {
  const ids = p.devices.map(d => d.id), size = `${p.desk.width}x${p.desk.depth}`; if (p.name !== 'Example desk') return false;
  return (p.desk.width === 1770 && GEAR.every(id => ids.includes(id))) || (size === '1600x750' && ids.join() === 'strip,wall,mon1,mon2,lap,psu,dock,lamp' && p.cables.length === 9) || (p.desk.width === 1770 && GEAR.every(id => ids.includes(id)) && (p.desk.depth === 650 || (p.desk.depth === 750 && (ids.includes('hub') || p.devices.some(d => (d.id === 'spk1' && d.rot === 314) || (d.id === 'bar' && d.y === 610))))));
};
/** The smallest complete run: one strip and three cables. */
export function smallProject(): Project {
  count = 0;
  const p = emptyProject(); p.name = 'Small desk';
  p.desk.width = 1200; p.desk.depth = 600;
  p.devices = [device('strip', 'strip', 'Power strip', 400, 350, { pinned: true }), device('wall-power', 'wall', 'Wall outlet', 900, 650), device('monitor', 'mon', 'Monitor', 300, 350), device('lamp', 'lamp', 'Lamp', 950, 400)];
  p.cables = [cable('strip-lead', 'k1', 'Strip lead', 'wall.o1', 'strip.in'), cable('c13', 'k2', 'Monitor', 'strip.out1', 'mon.ac'), cable('flat', 'k3', 'Lamp', 'strip.out4', 'lamp.ac')];
  return p;
}
