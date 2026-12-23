import type { Project } from './types';

/** Poziom podłogi względem spodu blatu, dla najwyższego położenia biurka. */
export const floorZ = (pr: Project) => -((pr.desk.sitStand ? pr.desk.heightMax : pr.desk.heightMin) - pr.desk.thickness);
