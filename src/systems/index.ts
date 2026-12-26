import { multiboard } from './multiboard';
import type { SystemPack } from './types';

/** Another system (e.g. openGrid) only has to be added here. */
export const SYSTEMS: Record<string, SystemPack> = { [multiboard.id]: multiboard };
export const DEFAULT_SYSTEM = multiboard.id;
export const getSystem = (id: string): SystemPack => SYSTEMS[id] ?? multiboard;
