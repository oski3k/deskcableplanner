import type { Text } from '../systems/types';
import type { Cable, CableKind, Device, Obstacle, Plug, Port, Printer } from '../engine/types';

const t = (pl: string, en: string): Text => ({ pl, en });
const port = (id: string, name: string, kind: CableKind, dir: Port['dir'], side: Port['side'], offset: number): Port => ({ id, name, kind, dir, side, offset });

export type Group = 'screen' | 'computer' | 'input' | 'audio' | 'power' | 'net' | 'other';
export const GROUPS: [Group, Text][] = [['screen', t('Ekrany', 'Screens')], ['computer', t('Komputery', 'Computers')], ['input', t('Klawiatura i drobiazgi', 'Keyboard and small gear')], ['audio', t('Dźwięk i obraz', 'Audio and video')], ['power', t('Zasilanie', 'Power')], ['net', t('Sieć, huby i dyski', 'Network, hubs and storage')], ['other', t('Inne', 'Other')]];
/** find: dodatkowe słowa dla wyszukiwarki */
export interface DeviceTemplate { id: string; group: Group; name: Text; find?: string; make: () => Omit<Device, 'id' | 'name' | 'x' | 'y'> }
const base = { rot: 0, z: 0, pinned: true, area: null, anyRot: true, mount: 'holder' as const, airGap: 0, watts: 0, strip: false, stripMax: 0, lift: 0, fixed: false, round: false, curve: 0, arm: null };
/** Zacisk ramienia monitora: typowy rozmiar szczęki pod blatem, do poprawienia przez użytkownika. */
export const ARM = { w: 60, d: 90 };
const outlets = (n: number, from: number, step: number, side: Port['side']) => Array.from({ length: n }, (_, i) => port(`out${i + 1}`, `Gniazdo ${i + 1}`, 'power', 'out', side, from + i * step));

/** Wymiary wzorów to typowe wartości do poprawienia przez użytkownika, nie dane konkretnych modeli. */
export const DEVICES: DeviceTemplate[] = [
  { id: 'strip', group: 'power', name: t('Listwa zasilająca', 'Power strip'), make: () => ({ ...base, template: 'strip', zone: 'under', pinned: false, w: 330, d: 60, h: 45, weight: 700, strip: true, stripMax: 2300, ports: [port('in', 'Zasilanie', 'power', 'in', 'left', 30), ...outlets(5, 60, 50, 'front')] }) },
  { id: 'psu', group: 'power', name: t('Zasilacz', 'Power brick'), make: () => ({ ...base, template: 'psu', zone: 'under', pinned: false, w: 150, d: 65, h: 35, weight: 500, airGap: 25, watts: 100, ports: [port('ac', 'Wejście 230 V', 'power', 'in', 'left', 32), port('dc', 'Wyjście', 'power', 'out', 'right', 32)] }) },
  { id: 'hub', group: 'net', name: t('Hub USB', 'USB hub'), make: () => ({ ...base, template: 'hub', zone: 'under', pinned: false, w: 110, d: 45, h: 20, weight: 120, watts: 10, ports: [port('up', 'Do komputera', 'data', 'in', 'left', 22), port('p1', 'USB 1', 'data', 'out', 'front', 20), port('p2', 'USB 2', 'data', 'out', 'front', 55), port('p3', 'USB 3', 'data', 'out', 'front', 90)] }) },
  { id: 'pc-floor', group: 'computer', name: t('Komputer na podłodze', 'Desktop PC on the floor'), make: () => ({ ...base, template: 'pc-floor', zone: 'floor', w: 220, d: 450, h: 460, weight: 11000, watts: 450, ports: [port('ac', 'Zasilanie', 'power', 'in', 'back', 60), port('dp1', 'DisplayPort 1', 'video', 'out', 'back', 100), port('dp2', 'DisplayPort 2', 'video', 'out', 'back', 130), port('usb1', 'USB 1', 'data', 'out', 'back', 160), port('usb2', 'USB 2', 'data', 'out', 'back', 180), port('lan', 'LAN', 'data', 'both', 'back', 200), port('aud', 'Audio', 'audio', 'out', 'back', 210)] }) },
  { id: 'pc-under', group: 'computer', name: t('Mini PC pod blatem', 'Mini PC under the desk'), make: () => ({ ...base, template: 'pc-under', zone: 'under', pinned: false, w: 130, d: 130, h: 50, weight: 700, airGap: 25, watts: 65, ports: [port('ac', 'Zasilanie', 'power', 'in', 'back', 20), port('hdmi', 'HDMI', 'video', 'out', 'back', 55), port('usb1', 'USB', 'data', 'out', 'back', 85), port('lan', 'LAN', 'data', 'both', 'back', 112)] }) },
  { id: 'laptop', group: 'computer', name: t('Laptop', 'Laptop'), make: () => ({ ...base, template: 'laptop', zone: 'top', w: 330, d: 230, h: 20, weight: 1800, watts: 100, ports: [port('usbc', 'USB-C', 'data', 'both', 'left', 170), port('pwr', 'Zasilanie', 'power', 'in', 'left', 200), port('hdmi', 'HDMI', 'video', 'out', 'right', 190)] }) },
  { id: 'monitor', group: 'screen', name: t('Monitor', 'Monitor'), make: () => ({ ...base, template: 'monitor', zone: 'top', w: 610, d: 200, h: 450, weight: 5000, watts: 45, ports: [port('ac', 'Zasilanie', 'power', 'in', 'back', 250), port('dp', 'DisplayPort', 'video', 'in', 'back', 330), port('usb', 'USB', 'data', 'in', 'back', 370)] }) },
  { id: 'dock', group: 'net', name: t('Stacja dokująca', 'Docking station'), make: () => ({ ...base, template: 'dock', zone: 'top', w: 200, d: 80, h: 30, weight: 400, watts: 90, ports: [port('ac', 'Zasilanie', 'power', 'in', 'back', 25), port('host', 'Do laptopa', 'data', 'out', 'back', 60), port('dp1', 'DisplayPort 1', 'video', 'out', 'back', 100), port('dp2', 'DisplayPort 2', 'video', 'out', 'back', 135), port('lan', 'LAN', 'data', 'both', 'back', 170)] }) },
  { id: 'speaker', group: 'audio', name: t('Głośnik', 'Speaker'), make: () => ({ ...base, template: 'speaker', zone: 'top', w: 150, d: 180, h: 240, weight: 2500, watts: 30, ports: [port('ac', 'Zasilanie', 'power', 'in', 'back', 50), port('in', 'Sygnał', 'audio', 'in', 'back', 100)] }) },
  { id: 'lamp', group: 'other', name: t('Lampka', 'Lamp'), make: () => ({ ...base, template: 'lamp', zone: 'top', w: 160, d: 160, h: 420, weight: 1200, watts: 12, ports: [port('ac', 'Zasilanie', 'power', 'in', 'back', 80)] }) },
  { id: 'charger', group: 'power', name: t('Ładowarka', 'Charger'), make: () => ({ ...base, template: 'charger', zone: 'under', pinned: false, w: 100, d: 70, h: 32, weight: 300, airGap: 25, watts: 100, ports: [port('ac', 'Zasilanie', 'power', 'in', 'back', 35), port('c1', 'USB-C 1', 'power', 'out', 'front', 30), port('c2', 'USB-C 2', 'power', 'out', 'front', 70)] }) },
  { id: 'router', group: 'net', name: t('Router', 'Router'), make: () => ({ ...base, template: 'router', zone: 'top', w: 220, d: 150, h: 40, weight: 450, watts: 12, ports: [port('ac', 'Zasilanie', 'power', 'in', 'back', 30), port('lan1', 'LAN 1', 'data', 'both', 'back', 90), port('lan2', 'LAN 2', 'data', 'both', 'back', 120), port('wan', 'WAN', 'data', 'both', 'back', 180)] }) },
  { id: 'wall-power', group: 'power', name: t('Gniazdko w ścianie', 'Wall outlet'), make: () => ({ ...base, template: 'wall-power', zone: 'wall', w: 80, d: 10, h: 80, z: 300, weight: 0, ports: [port('o1', 'Gniazdo 1', 'power', 'out', 'front', 25), port('o2', 'Gniazdo 2', 'power', 'out', 'front', 55)] }) },
  { id: 'wall-lan', group: 'net', name: t('Gniazdko sieciowe', 'Network wall jack'), make: () => ({ ...base, template: 'wall-lan', zone: 'wall', w: 80, d: 10, h: 80, z: 300, weight: 0, ports: [port('lan', 'LAN', 'data', 'both', 'front', 40)] }) },
  { id: 'monitor-wide', group: 'screen', name: t('Monitor szeroki, zakrzywiony', 'Ultrawide curved monitor'), find: 'ultrawide 34', make: () => ({ ...base, template: 'monitor', zone: 'top', w: 810, d: 240, h: 460, weight: 8000, watts: 60, curve: 1500, ports: [port('ac', 'Zasilanie', 'power', 'in', 'back', 330), port('dp', 'DisplayPort', 'video', 'in', 'back', 440), port('usb', 'USB', 'data', 'in', 'back', 490)] }) },
  { id: 'monitor-tall', group: 'screen', name: t('Monitor pionowy', 'Portrait monitor'), find: 'pivot vertical', make: () => ({ ...base, template: 'monitor', zone: 'top', w: 350, d: 200, h: 790, weight: 5000, watts: 45, ports: [port('ac', 'Zasilanie', 'power', 'in', 'back', 130), port('dp', 'DisplayPort', 'video', 'in', 'back', 190), port('usb', 'USB', 'data', 'in', 'back', 230)] }) },
  { id: 'monitor-arm', group: 'screen', name: t('Monitor na ramieniu', 'Monitor on an arm'), find: 'vesa uchwyt mount', make: () => ({ ...base, template: 'monitor', zone: 'top', w: 610, d: 200, h: 450, weight: 5000, watts: 45, arm: { x: 0, ...ARM }, ports: [port('ac', 'Zasilanie', 'power', 'in', 'back', 250), port('dp', 'DisplayPort', 'video', 'in', 'back', 330), port('usb', 'USB', 'data', 'in', 'back', 370)] }) },
  { id: 'tablet', group: 'screen', name: t('Tablet na podstawce', 'Tablet on a stand'), find: 'ipad', make: () => ({ ...base, template: 'tablet', zone: 'top', w: 250, d: 120, h: 180, weight: 700, watts: 20, ports: [port('usbc', 'USB-C', 'power', 'in', 'right', 40)] }) },
  { id: 'pc-desk', group: 'computer', name: t('Komputer na biurku', 'Desktop PC on the desk'), find: 'pc tower wieża', make: () => ({ ...base, template: 'pc-desk', zone: 'top', w: 210, d: 420, h: 440, weight: 9000, watts: 450, ports: [port('ac', 'Zasilanie', 'power', 'in', 'back', 40), port('dp1', 'DisplayPort 1', 'video', 'out', 'back', 75), port('dp2', 'DisplayPort 2', 'video', 'out', 'back', 100), port('usb1', 'USB 1', 'data', 'out', 'back', 125), port('usb2', 'USB 2', 'data', 'out', 'back', 145), port('lan', 'LAN', 'data', 'both', 'back', 165), port('aud', 'Audio', 'audio', 'out', 'back', 185)] }) },
  { id: 'console', group: 'computer', name: t('Konsola do gier', 'Game console'), find: 'playstation xbox', make: () => ({ ...base, template: 'console', zone: 'top', w: 300, d: 270, h: 75, weight: 4000, watts: 200, ports: [port('ac', 'Zasilanie', 'power', 'in', 'back', 50), port('hdmi', 'HDMI', 'video', 'out', 'back', 120), port('lan', 'LAN', 'data', 'both', 'back', 170), port('usb1', 'USB', 'data', 'both', 'back', 220)] }) },
  { id: 'keyboard', group: 'input', name: t('Klawiatura', 'Keyboard'), make: () => ({ ...base, template: 'keyboard', zone: 'top', w: 440, d: 135, h: 32, weight: 900, watts: 2, ports: [port('usb', 'USB', 'data', 'in', 'back', 220)] }) },
  { id: 'mouse', group: 'input', name: t('Mysz', 'Mouse'), make: () => ({ ...base, template: 'mouse', zone: 'top', w: 65, d: 120, h: 40, weight: 90, watts: 1, ports: [port('usb', 'USB', 'data', 'in', 'back', 32)] }) },
  { id: 'mat', group: 'input', name: t('Podkładka na biurko', 'Desk mat'), find: 'mata pod mysz mousepad', make: () => ({ ...base, template: 'mat', zone: 'top', w: 900, d: 400, h: 4, weight: 600, ports: [] }) },
  { id: 'soundbar', group: 'audio', name: t('Soundbar', 'Soundbar'), find: 'głośnik speaker', make: () => ({ ...base, template: 'soundbar', zone: 'top', w: 600, d: 90, h: 65, weight: 2000, watts: 40, ports: [port('ac', 'Zasilanie', 'power', 'in', 'back', 230), port('in', 'Sygnał', 'audio', 'in', 'back', 320), port('usb', 'USB', 'data', 'in', 'back', 370)] }) },
  { id: 'subwoofer', group: 'audio', name: t('Subwoofer na podłodze', 'Subwoofer on the floor'), find: 'głośnik speaker', make: () => ({ ...base, template: 'subwoofer', zone: 'floor', w: 260, d: 300, h: 300, weight: 7000, watts: 80, ports: [port('ac', 'Zasilanie', 'power', 'in', 'back', 70), port('in', 'Sygnał', 'audio', 'in', 'back', 160)] }) },
  { id: 'mic', group: 'audio', name: t('Mikrofon', 'Microphone'), make: () => ({ ...base, template: 'mic', zone: 'top', w: 110, d: 110, h: 230, weight: 700, watts: 3, round: true, ports: [port('usb', 'USB', 'data', 'in', 'back', 55)] }) },
  { id: 'headphones', group: 'audio', name: t('Słuchawki na stojaku', 'Headphones on a stand'), make: () => ({ ...base, template: 'headphones', zone: 'top', w: 170, d: 110, h: 270, weight: 600, ports: [port('jack', 'Audio', 'audio', 'in', 'back', 85)] }) },
  { id: 'webcam', group: 'audio', name: t('Kamera na monitorze', 'Webcam on the monitor'), find: 'kamerka camera', make: () => ({ ...base, template: 'webcam', zone: 'top', w: 90, d: 45, h: 45, weight: 150, watts: 3, ports: [port('usb', 'USB', 'data', 'in', 'back', 45)] }) },
  { id: 'ups', group: 'power', name: t('Zasilacz awaryjny UPS', 'UPS battery backup'), make: () => ({ ...base, template: 'ups', zone: 'floor', w: 140, d: 330, h: 230, weight: 8000, ports: [port('ac', 'Zasilanie', 'power', 'in', 'back', 25), port('out1', 'Gniazdo 1', 'power', 'out', 'back', 60), port('out2', 'Gniazdo 2', 'power', 'out', 'back', 100), port('usb', 'USB', 'data', 'both', 'back', 125)] }) },
  { id: 'switch', group: 'net', name: t('Przełącznik sieciowy', 'Network switch'), find: 'lan ethernet', make: () => ({ ...base, template: 'switch', zone: 'under', pinned: false, w: 160, d: 100, h: 28, weight: 350, watts: 5, ports: [port('ac', 'Zasilanie', 'power', 'in', 'back', 20), port('lan1', 'LAN 1', 'data', 'both', 'back', 55), port('lan2', 'LAN 2', 'data', 'both', 'back', 80), port('lan3', 'LAN 3', 'data', 'both', 'back', 105), port('lan4', 'LAN 4', 'data', 'both', 'back', 130)] }) },
  { id: 'nas', group: 'net', name: t('Dysk sieciowy NAS', 'NAS storage'), make: () => ({ ...base, template: 'nas', zone: 'top', w: 110, d: 225, h: 165, weight: 2500, watts: 30, ports: [port('ac', 'Zasilanie', 'power', 'in', 'back', 25), port('lan', 'LAN', 'data', 'both', 'back', 60)] }) },
  { id: 'printer', group: 'other', name: t('Drukarka', 'Printer'), make: () => ({ ...base, template: 'printer', zone: 'top', w: 420, d: 340, h: 170, weight: 6000, watts: 30, ports: [port('ac', 'Zasilanie', 'power', 'in', 'back', 60), port('usb', 'USB', 'data', 'in', 'back', 340)] }) },
  { id: 'custom', group: 'other', name: t('Własne urządzenie', 'Custom device'), make: () => ({ ...base, template: 'custom', zone: 'top', w: 150, d: 100, h: 50, weight: 300, ports: [port('p1', 'Port 1', 'data', 'both', 'back', 50)] }) },
];

export interface CableTemplate { id: string; name: Text; kind: CableKind; diameter: number; minBend: number; plugA: Plug; plugB: Plug }
/** Średnice i promienie to typowe wartości. Promień ok. 4 średnic, dla wideo ok. 5. */
export const CABLES: CableTemplate[] = [
  { id: 'c13', name: t('Zasilający IEC C13', 'Mains IEC C13'), kind: 'power', diameter: 7, minBend: 28, plugA: { w: 38, h: 38, l: 45 }, plugB: { w: 28, h: 20, l: 45 } },
  { id: 'flat', name: t('Zasilający płaski / Euro', 'Mains Euro plug'), kind: 'power', diameter: 5.5, minBend: 22, plugA: { w: 36, h: 14, l: 35 }, plugB: { w: 20, h: 12, l: 30 } },
  { id: 'strip-lead', name: t('Przewód listwy', 'Power strip lead'), kind: 'power', diameter: 8, minBend: 32, plugA: { w: 38, h: 38, l: 50 }, plugB: { w: 12, h: 12, l: 20 } },
  { id: 'dc', name: t('Niskonapięciowy DC', 'Low-voltage DC'), kind: 'power', diameter: 4, minBend: 16, plugA: { w: 11, h: 11, l: 30 }, plugB: { w: 11, h: 11, l: 30 } },
  { id: 'usbc', name: t('USB-C', 'USB-C'), kind: 'data', diameter: 4.5, minBend: 18, plugA: { w: 12, h: 7, l: 28 }, plugB: { w: 12, h: 7, l: 28 } },
  { id: 'usba', name: t('USB-A', 'USB-A'), kind: 'data', diameter: 4.5, minBend: 18, plugA: { w: 16, h: 8, l: 35 }, plugB: { w: 12, h: 11, l: 35 } },
  { id: 'dp', name: t('DisplayPort', 'DisplayPort'), kind: 'video', diameter: 7.3, minBend: 36, plugA: { w: 21, h: 12, l: 45 }, plugB: { w: 21, h: 12, l: 45 } },
  { id: 'hdmi', name: t('HDMI', 'HDMI'), kind: 'video', diameter: 7, minBend: 35, plugA: { w: 21, h: 12, l: 42 }, plugB: { w: 21, h: 12, l: 42 } },
  { id: 'lan', name: t('Sieciowy Cat 6', 'Network Cat 6'), kind: 'data', diameter: 6, minBend: 24, plugA: { w: 14, h: 13, l: 35 }, plugB: { w: 14, h: 13, l: 35 } },
  { id: 'audio', name: t('Audio 3,5 mm', 'Audio 3.5 mm'), kind: 'audio', diameter: 3.5, minBend: 14, plugA: { w: 9, h: 9, l: 30 }, plugB: { w: 9, h: 9, l: 30 } },
];
export const KIND_COLORS: Record<CableKind, string[]> = {
  power: ['#d8381c', '#e4683a', '#b02a14', '#ea8a4a', '#8f2a1c'], data: ['#1467cf', '#3d8ae0', '#0f4f9e', '#5aa3ea', '#2a5f8f'],
  video: ['#6a3fd0', '#8b62e0', '#4f2ca6', '#a584ea'], audio: ['#b98a00', '#d3a520', '#8f6b00'],
};
export function newCable(tp: CableTemplate, id: string, lang: 'pl' | 'en', n: number): Omit<Cable, 'from' | 'to'> {
  const c = KIND_COLORS[tp.kind]; return { id, name: tp.name[lang], kind: tp.kind, diameter: tp.diameter, minBend: tp.minBend, plugA: tp.plugA, plugB: tp.plugB, owned: null, way: 'auto', color: c[n % c.length], via: [] };
}

/** Pole robocze według producentów. Margines i skos ustawia użytkownik. */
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
  { id: 'custom', name: 'Własna / Custom', x: 220, y: 220, z: 220 },
];
export const printer = (id: string): Printer => ({ ...(PRINTERS.find(p => p.id === id) ?? PRINTERS[0]), margin: 2, diagonal: false });
export const OBSTACLES: { kind: Obstacle['kind']; name: Text; w: number; d: number; h: number; margin: number }[] = [
  { kind: 'leg', name: t('Noga', 'Leg'), w: 60, d: 60, h: 700, margin: 10 }, { kind: 'beam', name: t('Belka', 'Beam'), w: 1000, d: 40, h: 40, margin: 10 },
  { kind: 'drawer', name: t('Szuflada', 'Drawer'), w: 400, d: 350, h: 100, margin: 15 }, { kind: 'mechanism', name: t('Mechanizm regulacji', 'Lift mechanism'), w: 300, d: 120, h: 80, margin: 20 }, { kind: 'other', name: t('Inna przeszkoda', 'Other obstacle'), w: 100, d: 100, h: 50, margin: 10 },
];
