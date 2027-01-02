import type { Cable, Device, P3, Project } from './types';

/** Floor level relative to the underside of the desktop, for the highest position of the desk. */
export const floorZ = (pr: Project) => -((pr.desk.sitStand ? pr.desk.heightMax : pr.desk.heightMin) - pr.desk.thickness);

/** A device set into the wall, such as an outlet: everything plugs into its front. Other devices on the wall stand out in front of it. */
export const flush = (d: Pick<Device, 'zone' | 'ports'>) => d.zone === 'wall' && d.ports.length > 0 && d.ports.every(p => p.side === 'front');
/** Free space between the back of a device and the wall: room for the plugs and a gentle bend behind it. An assumption for the user to correct; a power strip and a lamp are screwed straight to the wall. */
export const STANDOFF = 90;
export const standoff = (d: Pick<Device, 'zone' | 'ports' | 'strip' | 'template' | 'out'>) => (d.zone !== 'wall' || flush(d) ? 0 : d.out ?? (d.strip || d.template === 'lamp' ? 0 : STANDOFF));
/** Height of the ports above the bottom of a device on the wall. An assumption, the same as for devices on the desktop. */
export const wallPort = (d: Pick<Device, 'zone' | 'ports' | 'template' | 'h'>) => (flush(d) ? d.h / 2 : d.template === 'monitor' ? d.h * 0.44 : Math.min(d.h / 2, 60));
/** Whether a device on the wall has its ports above the underside of the desktop, so that its cables come down behind the desk. */
export const isHigh = (pr: Project, d: Device) => d.zone === 'wall' && floorZ(pr) + d.z + wallPort(d) > 0;
/** From which side of the desktop a device is seen: what hangs above the desk is seen from above. */
export const seenFrom = (pr: Project, d: Device) => (isHigh(pr, d) ? 'top' : d.zone);

/** Linia za tylną krawędzią, którą kabel schodzi. Gdy sam opada z gniazda dalej za blatem, zostaje tam, dokąd pozwala ściana. */
export const behindY = (pr: Project, sy: number) => { const D = pr.desk.depth, gap = pr.desk.wallGap; return Math.max(D + Math.min(gap / 2, 10), Math.min(sy, D + gap - 5)); };
/** The start of a cable of a device above the desk: from the port to the line behind the rear edge on which it comes down. */
export function wallLead(pr: Project, d: Device, w: { x: number; y: number; z: number }): P3[] {
  const z = floorZ(pr) + d.z + w.z, y = behindY(pr, w.y), low = Math.max(Math.min(z, pr.desk.thickness + 5), z - 50); return Math.abs(y - w.y) < 1 ? [[w.x, w.y, z]] : [[w.x, w.y, z], [w.x, y, low]];
}
/** How much more cable a standing desk needs in its lowest position: a device above it on the wall does not move with the desk. */
export function swing(pr: Project, c: Pick<Cable, 'from' | 'to'>): number {
  if (!pr.desk.sitStand) return 0; const l = [c.from, c.to].map(e => pr.devices.find(d => d.id === e.device)), high = l.filter(d => d && isHigh(pr, d)).length;
  return high === 1 && l.some(d => d && (d.zone === 'top' || d.zone === 'under')) ? pr.desk.heightMax - pr.desk.heightMin : 0;
}
