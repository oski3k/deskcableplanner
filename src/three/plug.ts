import * as THREE from 'three';
import { isOutlet, type Fit } from '../engine/plugs';
import type { Cable, Device, Plug, Port } from '../engine/types';
import { cord, lit } from './materials';
import { box, ext, kept, loft, merge, rounded2, rrect, type V2 } from './shapes';

/** Plugs drawn from the cable dimensions. The z axis comes out of the port, x is the plug width, z = 0 on the wall of the case. */
const BODY = 0x34363b;
/** Radius of an ordinary socket and its ring, for which the shapes were drawn. */
export const OUTLET = 21.5;
/** Radius of the sockets on one panel: as much as their spacing and the height of the case allow. */
export function outletR(d: Device, side: Port['side']): number {
  const at = d.ports.filter(p => p.side === side && isOutlet(d, p)).map(p => p.offset).sort((a, b) => a - b), gap = Math.min(50, ...at.slice(1).map((v, i) => v - at[i]));
  return Math.max(6, Math.min(OUTLET, gap / 2 - 1, (side === 'bottom' ? d.d : d.h) / 2 - 3));
}
/** A solid between two outlines, from thickness z0 to z1. */
const frame = (out: THREE.Shape, hole: THREE.Shape, z0: number, z1: number) => { out.holes.push(new THREE.Path(hole.getPoints(8).reverse())); return ext(out, z0, z1, 0.4, 8); };
const ring = (a: number, b: number, h: number) => loft(48, [[a, -0.4], [a, h - 0.4], [a - 0.4, h], [b + 0.4, h], [b, h - 0.4], [b, -0.4]], 0, true);

/** Plug housing, strain relief and port rim. `cable` is the cable radius, `R` the radius of a mains socket, or null for a port. */
export function plugShapes(p: Plug, len: number, cable: number, R: number | null): Record<'body' | 'boot' | 'halo', () => THREE.BufferGeometry> {
  const { w, h } = p, small = Math.min(w, h) / 2, round = Math.abs(w - h) <= 2, flat = R !== null && !round && h <= 18, neck = Math.min(16, len * 0.36), b = len - neck, r = Math.min(small, cable + 2.4);
  return {
    body: () => {
      if (round && small > 12) return loft(48, [[small - 0.8, 0], [small, 0.8], [small, b * 0.42], [small * 0.93, b * 0.56], [small * 0.66, b * 0.86], [small * 0.6, b], [0.01, b]]);
      if (round) return loft(32, [[small * 0.9, 0], [small, 1], [small, b - 1.2], [small - 1.2, b], [0.01, b]]);
      if (flat) return ext(rounded2([[-w / 2, 0], [w / 2, 0], [w / 2, b * 0.45], [r + 3, b], [-r - 3, b], [-w / 2, b * 0.45]], 3), -h / 2, h / 2, 1.6, 8).rotateX(Math.PI / 2);
      return box(-w / 2, -h / 2, 0, w, h, b, h * 0.3, 1.2);
    },
    boot: () => loft(28, [[r, b - 1], [r, b + neck * 0.25], [cable + 0.9, len - 0.8], [cable + 0.2, len], [0.01, len]]),
    // only a thin frame around the port itself glows, so neighbouring ports do not merge
    halo: () => { if (R !== null) return ring(Math.max(R, round ? small + 1.5 : 0) + 1, Math.max(R - 2, round ? small + 0.2 : 0), 2); if (round) return ring(small + 2, small - 0.2, 1.8); const m = 1.8, q = h * 0.3; return frame(rrect(-w / 2 - m, -h / 2 - m, w + 2 * m, h + 2 * m, q + m), rrect(-w / 2 + 0.3, -h / 2 + 0.3, w - 0.6, h - 0.6, q), -0.4, 1.8); },
  };
}
/** The plug of one cable end: a dark housing, a strain relief in the cable colour and a glowing port rim. */
export function plugObject(c: Cable, p: Plug, f: Fit, d: Device, port: Port): THREE.Group {
  const g = new THREE.Group(), R = isOutlet(d, port) ? outletR(d, port.side) : null, cable = Math.max(c.diameter / 2, 2.2), q = plugShapes(p, f.len, cable, R), get = (k: keyof typeof q) => kept(JSON.stringify(['plug', k, p, f.len, cable, R]), q[k]);
  g.add(new THREE.Mesh(get('body'), cord(BODY, 0.5)), new THREE.Mesh(get('boot'), cord(c.color)), new THREE.Mesh(get('halo'), lit(c.color)));
  const x = new THREE.Vector3(...f.w), z = new THREE.Vector3(...f.u); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z)); return g;
}

/** Dimensions of an empty port by kind; mains ones are recognised by the port label. */
function hole(d: Device, p: Port): [number, number] {
  if (p.kind === 'power') return d.template.startsWith('pc-') && d.template !== 'pc-under' ? [24, 16] : [10, 10];
  return p.kind === 'video' ? [17, 6.5] : p.kind === 'audio' ? [7, 7] : /lan|wan|rj45|eth/i.test(p.id) ? [13, 11] : [13, 5.5];
}
/** The empty ports of a case in their own coordinates: `on` puts a shape on the panel. */
export function sockets(d: Device, used: Set<string>, on: (p: Port, g: THREE.BufferGeometry) => THREE.BufferGeometry): { rim: THREE.BufferGeometry | null; dark: THREE.BufferGeometry | null; metal: THREE.BufferGeometry | null } {
  const rim: THREE.BufferGeometry[] = [], dark: THREE.BufferGeometry[] = [], metal: THREE.BufferGeometry[] = [], join = (l: THREE.BufferGeometry[]) => (l.length ? merge(l) : null);
  for (const p of d.ports) {
    if (isOutlet(d, p)) {
      const k = outletR(d, p.side) / OUTLET, face = (prof: V2[], n = 36, x = 0, y = 0) => on(p, loft(n, prof).translate(x, y, 0).scale(k, k, 1)); dark.push(face([[19.4, 0.12], [0.01, 0.12]])); if (used.has(p.id)) continue;
      rim.push(face([[21.5, -0.15], [21.5, 0.9], [19.6, 0.9], [19.4, -0.1]])); for (const e of [-9.5, 9.5]) metal.push(face([[3, 0.13], [3, 0.3], [2, 0.3], [2, 0.13]], 16, e)); metal.push(face([[2.4, 0], [2.4, 3.5], [0.01, 4.5]], 16, 0, 10));
    } else if (!used.has(p.id)) { const [w, h] = hole(d, p); dark.push(on(p, box(-w / 2, -h / 2, -0.6, w, h, 0.7, Math.min(w, h) * 0.3, 0))); }
  }
  return { rim: join(rim), dark: join(dark), metal: join(metal) };
}
