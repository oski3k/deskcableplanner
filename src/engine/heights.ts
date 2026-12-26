import type { Project } from './types';

/** Floor level relative to the underside of the desktop, for the highest position of the desk. */
export const floorZ = (pr: Project) => -((pr.desk.sitStand ? pr.desk.heightMax : pr.desk.heightMin) - pr.desk.thickness);
