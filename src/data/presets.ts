
import type { Cable, CableKind, Device, Obstacle, Plug, Port, Printer, Zone } from '../engine/types';
import { both } from '../i18n/both';

const port = (id: string, name: string, kind: CableKind, dir: Port['dir'], side: Port['side'], offset: number): Port => ({ id, name, kind, dir, side, offset });

export type Group = 'screen' | 'computer' | 'input' | 'audio' | 'power' | 'net' | 'other';
export const GROUPS: [Group, string][] = [['screen', both('Screens', 'Ekrany')], ['computer', both('Computers', 'Komputery')], ['input', both('Keyboard and small gear', 'Klawiatura i drobny sprzęt')], ['audio', both('Audio and video', 'Dźwięk i obraz')], ['power', both('Power', 'Zasilanie')], ['net', both('Network, hubs and storage', 'Sieć, huby i dyski')], ['other', both('Other', 'Inne')]];
/** find: extra words for the search box */
export interface DeviceTemplate { id: string; group: Group; name: string; find?: string; /** an older preset: still read from saved desks, no longer offered */ old?: true; make: () => Omit<Device, 'id' | 'name' | 'x' | 'y'> }
const base = { rot: 0, z: 0, pinned: true, area: null, anyRot: true, mount: 'holder' as const, airGap: 0, watts: 0, strip: false, stripMax: 0, lift: 0, fixed: false, round: false, curve: 0, arm: null };
/** Monitor arm clamp: the typical size of the jaw under the desktop, for the user to correct. */
export const ARM = { w: 60, d: 90 };
/** Width of a vertical laptop stand: a typical one, for the user to correct. */
export const STAND = 110;
const outlets = (n: number, from: number, step: number, side: Port['side']) => Array.from({ length: n }, (_, i) => port(`out${i + 1}`, `Outlet ${i + 1}`, 'power', 'out', side, from + i * step));

/** Template dimensions are typical values for the user to correct, not data of specific models. */
export const DEVICES: DeviceTemplate[] = [
  { id: 'strip', group: 'power', name: 'Power strip', find: 'przedłużacz', make: () => ({ ...base, template: 'strip', zone: 'under', pinned: false, w: 330, d: 60, h: 45, weight: 700, strip: true, stripMax: 2300, ports: [port('in', 'Power', 'power', 'in', 'left', 30), ...outlets(5, 60, 50, 'front')] }) },
  { id: 'psu', group: 'power', name: 'Power brick', make: () => ({ ...base, template: 'psu', zone: 'under', pinned: false, w: 150, d: 65, h: 35, weight: 500, airGap: 25, watts: 100, ports: [port('ac', 'Mains in', 'power', 'in', 'left', 32), port('dc', 'Output', 'power', 'out', 'right', 32)] }) },
  { id: 'hub', group: 'net', name: 'USB hub', make: () => ({ ...base, template: 'hub', zone: 'under', pinned: false, w: 110, d: 45, h: 20, weight: 120, watts: 10, ports: [port('up', 'To computer', 'data', 'in', 'left', 22), port('p1', 'USB 1', 'data', 'out', 'front', 20), port('p2', 'USB 2', 'data', 'out', 'front', 55), port('p3', 'USB 3', 'data', 'out', 'front', 90)] }) },
  { id: 'pc-floor', group: 'computer', name: 'Desktop PC', find: 'pc tower stacjonarny', make: () => ({ ...base, template: 'pc-floor', zone: 'floor', w: 220, d: 450, h: 460, weight: 11000, watts: 450, ports: [port('ac', 'Power', 'power', 'in', 'back', 60), port('dp1', 'DisplayPort 1', 'video', 'out', 'back', 100), port('dp2', 'DisplayPort 2', 'video', 'out', 'back', 130), port('usb1', 'USB 1', 'data', 'out', 'back', 160), port('usb2', 'USB 2', 'data', 'out', 'back', 180), port('lan', 'LAN', 'data', 'both', 'back', 200), port('aud', 'Audio', 'audio', 'out', 'back', 210)] }) },
  { id: 'pc-under', group: 'computer', name: 'Mini PC', make: () => ({ ...base, template: 'pc-under', zone: 'under', pinned: false, w: 130, d: 130, h: 50, weight: 700, airGap: 25, watts: 65, ports: [port('ac', 'Power', 'power', 'in', 'back', 20), port('hdmi', 'HDMI', 'video', 'out', 'back', 55), port('usb1', 'USB', 'data', 'out', 'back', 85), port('lan', 'LAN', 'data', 'both', 'back', 112)] }) },
  { id: 'laptop', group: 'computer', name: 'Laptop', make: () => ({ ...base, template: 'laptop', zone: 'top', w: 330, d: 230, h: 20, weight: 1800, watts: 100, ports: [port('usbc', 'USB-C', 'data', 'both', 'left', 170), port('pwr', 'Power', 'power', 'in', 'left', 200), port('hdmi', 'HDMI', 'video', 'out', 'right', 190), port('usb', 'USB', 'data', 'out', 'right', 140), port('aud', 'Audio', 'audio', 'out', 'left', 140)] }) },
  { id: 'laptop-stand', group: 'computer', name: 'Laptop in a vertical stand', find: 'laptop closed clamshell dock pion stojak stand zamknięty', make: () => ({ ...base, template: 'laptop', zone: 'top', upright: true, w: STAND, d: 330, h: 240, weight: 1800, watts: 100, ports: [port('usbc', 'USB-C', 'data', 'both', 'back', 18), port('pwr', 'Power', 'power', 'in', 'back', 37), port('hdmi', 'HDMI', 'video', 'out', 'back', 55), port('usb', 'USB', 'data', 'out', 'back', 73), port('aud', 'Audio', 'audio', 'out', 'back', 92)] }) },
  { id: 'monitor', group: 'screen', name: 'Monitor', find: 'ekran', make: () => ({ ...base, template: 'monitor', zone: 'top', w: 610, d: 200, h: 450, weight: 5000, watts: 45, ports: [port('ac', 'Power', 'power', 'in', 'back', 250), port('dp', 'DisplayPort', 'video', 'in', 'back', 330), port('usb', 'USB', 'data', 'in', 'back', 370)] }) },
  { id: 'dock', group: 'net', name: 'Docking station', find: 'dok', make: () => ({ ...base, template: 'dock', zone: 'under', pinned: false, w: 200, d: 80, h: 30, weight: 400, airGap: 25, watts: 90, ports: [port('ac', 'Power', 'power', 'in', 'back', 25), port('host', 'To laptop', 'data', 'out', 'back', 60), port('dp1', 'DisplayPort 1', 'video', 'out', 'back', 100), port('dp2', 'DisplayPort 2', 'video', 'out', 'back', 135), port('lan', 'LAN', 'data', 'both', 'back', 170), port('usb', 'USB', 'data', 'out', 'left', 40), port('aud', 'Audio', 'audio', 'out', 'right', 40)] }) },
  { id: 'speaker', group: 'audio', name: 'Speaker', make: () => ({ ...base, template: 'speaker', zone: 'top', w: 150, d: 180, h: 240, weight: 2500, watts: 30, ports: [port('ac', 'Power', 'power', 'in', 'back', 50), port('in', 'Signal', 'audio', 'in', 'back', 100), port('out', 'To other speaker', 'audio', 'out', 'back', 130)] }) },
  { id: 'lamp', group: 'other', name: 'Lamp', find: 'światło', make: () => ({ ...base, template: 'lamp', zone: 'top', w: 160, d: 160, h: 420, weight: 1200, watts: 12, ports: [port('ac', 'Power', 'power', 'in', 'back', 80)] }) },
  { id: 'charger', group: 'power', name: 'Charger', make: () => ({ ...base, template: 'charger', zone: 'under', pinned: false, w: 100, d: 70, h: 32, weight: 300, airGap: 25, watts: 100, ports: [port('ac', 'Power', 'power', 'in', 'back', 35), port('c1', 'USB-C 1', 'power', 'out', 'front', 30), port('c2', 'USB-C 2', 'power', 'out', 'front', 70)] }) },
  { id: 'router', group: 'net', name: 'Router', make: () => ({ ...base, template: 'router', zone: 'top', w: 220, d: 150, h: 40, weight: 450, watts: 12, ports: [port('ac', 'Power', 'power', 'in', 'back', 30), port('lan1', 'LAN 1', 'data', 'both', 'back', 90), port('lan2', 'LAN 2', 'data', 'both', 'back', 120), port('wan', 'WAN', 'data', 'both', 'back', 180)] }) },
  { id: 'wall-power', group: 'power', name: 'Wall outlet', find: 'kontakt prąd', make: () => ({ ...base, template: 'wall-power', zone: 'wall', w: 80, d: 10, h: 80, z: 300, weight: 0, ports: [port('o1', 'Outlet 1', 'power', 'out', 'front', 25), port('o2', 'Outlet 2', 'power', 'out', 'front', 55)] }) },
  { id: 'wall-lan', group: 'net', name: 'Network wall jack', make: () => ({ ...base, template: 'wall-lan', zone: 'wall', w: 80, d: 10, h: 80, z: 300, weight: 0, ports: [port('lan', 'LAN', 'data', 'both', 'front', 40)] }) },
  { id: 'monitor-wide', group: 'screen', name: 'Ultrawide curved monitor', find: 'ultrawide 34 ekran', make: () => ({ ...base, template: 'monitor', zone: 'top', w: 810, d: 240, h: 460, weight: 8000, watts: 60, curve: 1500, ports: [port('ac', 'Power', 'power', 'in', 'back', 330), port('dp', 'DisplayPort', 'video', 'in', 'back', 440), port('usb', 'USB', 'data', 'in', 'back', 490)] }) },
  { id: 'monitor-49', group: 'screen', name: 'Super-ultrawide 49" monitor', find: 'ultrawide curved 32:9 odyssey g9 dual ekran zakrzywiony pbp', make: () => ({ ...base, template: 'monitor', zone: 'top', w: 1200, d: 350, h: 525, weight: 14000, watts: 100, curve: 1800, ports: [port('ac', 'Power', 'power', 'in', 'back', 480), port('dp1', 'DisplayPort 1', 'video', 'in', 'back', 620), port('dp2', 'DisplayPort 2', 'video', 'in', 'back', 660), port('hdmi', 'HDMI', 'video', 'in', 'back', 700), port('usb', 'USB', 'data', 'in', 'back', 740)] }) },
  { id: 'monitor-tall', group: 'screen', name: 'Portrait monitor', find: 'pivot vertical ekran', make: () => ({ ...base, template: 'monitor', zone: 'top', w: 350, d: 200, h: 790, weight: 5000, watts: 45, ports: [port('ac', 'Power', 'power', 'in', 'back', 130), port('dp', 'DisplayPort', 'video', 'in', 'back', 190), port('usb', 'USB', 'data', 'in', 'back', 230)] }) },
  { id: 'monitor-arm', group: 'screen', name: 'Monitor on an arm', find: 'vesa mount uchwyt ekran', make: () => ({ ...base, template: 'monitor', zone: 'top', w: 610, d: 200, h: 450, weight: 5000, watts: 45, arm: { x: 0, ...ARM }, ports: [port('ac', 'Power', 'power', 'in', 'back', 250), port('dp', 'DisplayPort', 'video', 'in', 'back', 330), port('usb', 'USB', 'data', 'in', 'back', 370)] }) },
  { id: 'tablet', group: 'screen', name: 'Tablet on a stand', find: 'ipad', make: () => ({ ...base, template: 'tablet', zone: 'top', w: 250, d: 120, h: 180, weight: 700, watts: 20, ports: [port('usbc', 'USB-C', 'power', 'in', 'right', 40)] }) },
  { id: 'pc-desk', old: true, group: 'computer', name: 'Desktop PC on the desk', find: 'pc tower stacjonarny', make: () => ({ ...base, template: 'pc-desk', zone: 'top', w: 210, d: 420, h: 440, weight: 9000, watts: 450, ports: [port('ac', 'Power', 'power', 'in', 'back', 40), port('dp1', 'DisplayPort 1', 'video', 'out', 'back', 75), port('dp2', 'DisplayPort 2', 'video', 'out', 'back', 100), port('usb1', 'USB 1', 'data', 'out', 'back', 125), port('usb2', 'USB 2', 'data', 'out', 'back', 145), port('lan', 'LAN', 'data', 'both', 'back', 165), port('aud', 'Audio', 'audio', 'out', 'back', 185)] }) },
  { id: 'console', group: 'computer', name: 'Game console', find: 'playstation xbox', make: () => ({ ...base, template: 'console', zone: 'top', w: 300, d: 270, h: 75, weight: 4000, watts: 200, ports: [port('ac', 'Power', 'power', 'in', 'back', 50), port('hdmi', 'HDMI', 'video', 'out', 'back', 120), port('lan', 'LAN', 'data', 'both', 'back', 170), port('usb1', 'USB', 'data', 'both', 'back', 220)] }) },
  { id: 'keyboard', group: 'input', name: 'Keyboard', make: () => ({ ...base, template: 'keyboard', zone: 'top', w: 440, d: 135, h: 32, weight: 900, watts: 2, ports: [port('usb', 'USB', 'data', 'in', 'back', 220)] }) },
  { id: 'mouse', group: 'input', name: 'Mouse', find: 'mysz', make: () => ({ ...base, template: 'mouse', zone: 'top', w: 65, d: 120, h: 40, weight: 90, watts: 1, ports: [port('usb', 'USB', 'data', 'in', 'back', 32)] }) },
  { id: 'mat', group: 'input', name: 'Desk mat', find: 'mousepad mouse pad', make: () => ({ ...base, template: 'mat', zone: 'top', w: 900, d: 400, h: 4, weight: 600, ports: [] }) },
  { id: 'soundbar', group: 'audio', name: 'Soundbar', find: 'speaker', make: () => ({ ...base, template: 'soundbar', zone: 'top', w: 600, d: 90, h: 65, weight: 2000, watts: 40, ports: [port('ac', 'Power', 'power', 'in', 'back', 230), port('in', 'Signal', 'audio', 'in', 'back', 320), port('usb', 'USB', 'data', 'in', 'back', 370)] }) },
  { id: 'subwoofer', group: 'audio', name: 'Subwoofer', find: 'speaker', make: () => ({ ...base, template: 'subwoofer', zone: 'floor', w: 260, d: 300, h: 300, weight: 7000, watts: 80, ports: [port('ac', 'Power', 'power', 'in', 'back', 70), port('in', 'Signal', 'audio', 'in', 'back', 160)] }) },
  { id: 'mic', group: 'audio', name: 'Microphone', make: () => ({ ...base, template: 'mic', zone: 'top', w: 110, d: 110, h: 230, weight: 700, watts: 3, round: true, ports: [port('usb', 'USB', 'data', 'in', 'back', 55)] }) },
  { id: 'headphones', group: 'audio', name: 'Headphones on a stand', make: () => ({ ...base, template: 'headphones', zone: 'top', w: 170, d: 110, h: 270, weight: 600, ports: [port('jack', 'Audio', 'audio', 'in', 'back', 85)] }) },
  { id: 'webcam', group: 'audio', name: 'Webcam', find: 'camera', make: () => ({ ...base, template: 'webcam', zone: 'top', w: 90, d: 45, h: 45, weight: 150, watts: 3, ports: [port('usb', 'USB', 'data', 'in', 'back', 45)] }) },
  { id: 'ups', group: 'power', name: 'UPS battery backup', make: () => ({ ...base, template: 'ups', zone: 'floor', w: 140, d: 330, h: 230, weight: 8000, ports: [port('ac', 'Power', 'power', 'in', 'back', 25), port('out1', 'Outlet 1', 'power', 'out', 'back', 60), port('out2', 'Outlet 2', 'power', 'out', 'back', 100), port('usb', 'USB', 'data', 'both', 'back', 125)] }) },
  { id: 'switch', group: 'net', name: 'Network switch', find: 'lan ethernet', make: () => ({ ...base, template: 'switch', zone: 'under', pinned: false, w: 160, d: 100, h: 28, weight: 350, watts: 5, ports: [port('ac', 'Power', 'power', 'in', 'back', 20), port('lan1', 'LAN 1', 'data', 'both', 'back', 55), port('lan2', 'LAN 2', 'data', 'both', 'back', 80), port('lan3', 'LAN 3', 'data', 'both', 'back', 105), port('lan4', 'LAN 4', 'data', 'both', 'back', 130)] }) },
  { id: 'nas', group: 'net', name: 'NAS storage', make: () => ({ ...base, template: 'nas', zone: 'top', w: 110, d: 225, h: 165, weight: 2500, watts: 30, ports: [port('ac', 'Power', 'power', 'in', 'back', 25), port('lan', 'LAN', 'data', 'both', 'back', 60)] }) },
  { id: 'printer', group: 'other', name: 'Printer', make: () => ({ ...base, template: 'printer', zone: 'top', w: 420, d: 340, h: 170, weight: 6000, watts: 30, ports: [port('ac', 'Power', 'power', 'in', 'back', 60), port('usb', 'USB', 'data', 'in', 'back', 340)] }) },
  { id: 'custom', group: 'other', name: 'Custom device', make: () => ({ ...base, template: 'custom', zone: 'top', w: 150, d: 100, h: 50, weight: 300, ports: [port('p1', 'Port 1', 'data', 'both', 'back', 50)] }) },
];

/**
 * Where a device can reasonably be, by its template. The first place is the usual one. One place means there is nothing to ask about.
 * A saved desk may still have a device somewhere else: it stays there until the user moves it.
 */
const ANY: Zone[] = ['top', 'under', 'floor', 'wall'];
const PLACES: Record<string, Zone[]> = {
  monitor: ['top', 'wall'], tablet: ['top'], laptop: ['top'], 'pc-floor': ['floor', 'top', 'under', 'wall'], 'pc-desk': ANY, 'pc-under': ['under', 'top', 'floor', 'wall'], console: ANY,
  keyboard: ['top'], mouse: ['top'], mat: ['top'], speaker: ['top', 'floor', 'wall'], soundbar: ['top', 'wall'], subwoofer: ['floor', 'top', 'wall'], mic: ['top'], headphones: ['top'], webcam: ['top', 'wall'],
  lamp: ['top', 'wall'], strip: ['under', 'top', 'floor', 'wall'], psu: ['under', 'top', 'floor'], charger: ['under', 'top', 'floor'], ups: ['floor', 'top', 'under'], 'wall-power': ['wall'], 'wall-lan': ['wall'],
  dock: ['under', 'top'], hub: ['under', 'top'], router: ANY, switch: ['under', 'top', 'floor', 'wall'], nas: ['top', 'floor'], printer: ['top', 'floor'], custom: ANY,
};
export const placesOf = (template: string): Zone[] => PLACES[template] ?? ANY;
/** Presets offered when adding a device. */
export const OFFERED = DEVICES.filter(d => !d.old);

export interface CableTemplate { id: string; name: string; kind: CableKind; diameter: number; minBend: number; plugA: Plug; plugB: Plug }
/** Diameters and radii are typical values. The radius is about 4 diameters, about 5 for video. */
export const CABLES: CableTemplate[] = [
  { id: 'c13', name: 'Mains IEC C13', kind: 'power', diameter: 7, minBend: 28, plugA: { w: 38, h: 38, l: 45 }, plugB: { w: 28, h: 20, l: 45 } },
  { id: 'flat', name: 'Mains Euro plug', kind: 'power', diameter: 5.5, minBend: 22, plugA: { w: 36, h: 14, l: 35 }, plugB: { w: 20, h: 12, l: 30 } },
  { id: 'strip-lead', name: 'Power strip lead', kind: 'power', diameter: 8, minBend: 32, plugA: { w: 38, h: 38, l: 50 }, plugB: { w: 12, h: 12, l: 20 } },
  { id: 'dc', name: 'Low-voltage DC', kind: 'power', diameter: 4, minBend: 16, plugA: { w: 11, h: 11, l: 30 }, plugB: { w: 11, h: 11, l: 30 } },
  { id: 'usbc', name: 'USB-C', kind: 'data', diameter: 4.5, minBend: 18, plugA: { w: 12, h: 7, l: 28 }, plugB: { w: 12, h: 7, l: 28 } },
  { id: 'usba', name: 'USB-A', kind: 'data', diameter: 4.5, minBend: 18, plugA: { w: 16, h: 8, l: 35 }, plugB: { w: 12, h: 11, l: 35 } },
  { id: 'dp', name: 'DisplayPort', kind: 'video', diameter: 7.3, minBend: 36, plugA: { w: 21, h: 12, l: 45 }, plugB: { w: 21, h: 12, l: 45 } },
  { id: 'hdmi', name: 'HDMI', kind: 'video', diameter: 7, minBend: 35, plugA: { w: 21, h: 12, l: 42 }, plugB: { w: 21, h: 12, l: 42 } },
  { id: 'lan', name: 'Network Cat 6', kind: 'data', diameter: 6, minBend: 24, plugA: { w: 14, h: 13, l: 35 }, plugB: { w: 14, h: 13, l: 35 } },
  { id: 'audio', name: 'Audio 3.5 mm', kind: 'audio', diameter: 3.5, minBend: 14, plugA: { w: 9, h: 9, l: 30 }, plugB: { w: 9, h: 9, l: 30 } },
];
export const KIND_COLORS: Record<CableKind, string[]> = {
  power: ['#d8381c', '#e4683a', '#b02a14', '#ea8a4a', '#8f2a1c'], data: ['#1467cf', '#3d8ae0', '#0f4f9e', '#5aa3ea', '#2a5f8f'],
  video: ['#6a3fd0', '#8b62e0', '#4f2ca6', '#a584ea'], audio: ['#b98a00', '#d3a520', '#8f6b00'],
};
export function newCable(tp: CableTemplate, id: string, n: number): Omit<Cable, 'from' | 'to'> {
  const c = KIND_COLORS[tp.kind]; return { id, name: tp.name, kind: tp.kind, diameter: tp.diameter, minBend: tp.minBend, plugA: tp.plugA, plugB: tp.plugB, owned: null, way: 'auto', color: c[n % c.length], via: [] };
}

/** Build volume according to the manufacturers. The user sets the margin and the diagonal option. */
export const PRINTERS: Omit<Printer, 'margin' | 'diagonal'>[] = [
  { id: 'bambu-256', name: 'Bambu Lab X1C / P1S / P1P / A1', x: 256, y: 256, z: 250 },
  { id: 'bambu-a1mini', name: 'Bambu Lab A1 mini', x: 180, y: 180, z: 180 },
  { id: 'prusa-mk4', name: 'Prusa MK4 / MK4S / MK3S+', x: 250, y: 210, z: 210 },
  { id: 'prusa-mini', name: 'Prusa MINI+', x: 180, y: 180, z: 180 },
  { id: 'prusa-xl', name: 'Prusa XL', x: 360, y: 360, z: 360 },
  { id: 'ender3', name: 'Creality Ender-3 / V2 / S1 / V3 SE', x: 220, y: 220, z: 250 },
  { id: 'k1max', name: 'Creality K1 Max', x: 300, y: 300, z: 300 },
  { id: 'kobra2', name: 'Anycubic Kobra 2', x: 220, y: 220, z: 250 },
  { id: 'voron-350', name: 'Voron 2.4 350', x: 350, y: 350, z: 330 },
  { id: 'custom', name: 'Custom', x: 220, y: 220, z: 220 },
];
export const printer = (id: string): Printer => ({ ...(PRINTERS.find(p => p.id === id) ?? PRINTERS[0]), margin: 2, diagonal: false });
export const OBSTACLES: { kind: Obstacle['kind']; name: string; w: number; d: number; h: number; margin: number }[] = [
  { kind: 'leg', name: 'Leg', w: 60, d: 60, h: 700, margin: 10 }, { kind: 'beam', name: 'Beam', w: 1000, d: 40, h: 40, margin: 10 },
  { kind: 'drawer', name: 'Drawer', w: 400, d: 350, h: 100, margin: 15 }, { kind: 'mechanism', name: 'Lift mechanism', w: 300, d: 120, h: 80, margin: 20 }, { kind: 'other', name: 'Other obstacle', w: 100, d: 100, h: 50, margin: 10 },
];
