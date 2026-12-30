import { vi } from 'vitest';

/** The older tests check English messages word for word, so for them the engine writes English only. `languages.test.ts` turns this off and checks both languages. */
vi.mock('../../src/i18n/both', async real => ({ ...await real<typeof import('../../src/i18n/both')>(), both: (en: string) => en, nom: (name: string) => name, quo: (name: string) => `“${name}”` }));
