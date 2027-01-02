import { create } from 'zustand';
import { track } from '../config/analytics';
import { sampleProject } from '../data/sample';
import { read, write } from './shelf';
import { signature, useStore } from './store';

/** The guided tour. It starts by itself once, over the first finished layout, and again only when asked for in the Project menu. */
interface Tour {
  on: boolean; /** asked for, waiting for a finished layout */ wanted: boolean; /** it runs over the untouched example, so at the end it offers the user's own desk */ example: boolean;
  want(): void; begin(): void; end(how: 'finished' | 'skipped', at: string): void;
}
export const useTour = create<Tour>((set, get) => ({
  on: false, wanted: false, example: false,
  want: () => set({ on: false, wanted: true }),
  begin: () => {
    const asked = get().wanted;
    // remembered at the start, so that a refresh in the middle does not show it again
    write('tour', '1'); track('tour_started', { asked: asked ? 'yes' : 'no' });
    set({ on: true, wanted: false, example: signature(useStore.getState().project) === signature(sampleProject()) });
  },
  end: (how, at) => { if (!get().on) return; track(`tour_${how}`, { tour_step: at }); set({ on: false }); },
}));
/** Someone who already ticks printed or mounted parts knows the app. */
export const firstTime = () => read('tour') === null && !Object.keys(useStore.getState().project.progress).length;
