import { multiboard } from './multiboard';
import type { SystemPack } from './types';

/** Kolejny system (np. openGrid) wystarczy dopisać tutaj. */
export const SYSTEMS: Record<string, SystemPack> = { [multiboard.id]: multiboard };
export const DEFAULT_SYSTEM = multiboard.id;
export const getSystem = (id: string): SystemPack => SYSTEMS[id] ?? multiboard;
