import type { Project } from '../engine/types';

/** Braki w podłączeniu, na przykład monitor bez obrazu. Każdy tekst to gotowe zdanie, `device` to id sprzętu, którego dotyczy. */
export function gaps(_p: Project): { device: string; text: string }[] { return []; }
