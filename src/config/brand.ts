/** Jedyne miejsce z nazwą aplikacji. Zmień tutaj, a zmieni się wszędzie (także tytuł i opis strony, przez `vite.config.ts`). */
export const BRAND = {
  name: 'Desk Cable Planner',
  /** Adres główny. deskcableplanner.com przekierowuje tutaj. */
  url: 'https://www.deskcableplanner.com/',
  title: 'Desk Cable Planner: free under-desk cable planner for Multiboard',
  description: 'Plan the cables under your desk for free. Add your devices and get cable routes, a list of parts to 3D print for Multiboard and step-by-step assembly instructions. Unofficial tool.',
  /** Kod źródłowy i autor (stopka, okno About). */
  github: 'https://github.com/oski3k/deskcableplanner',
  portfolio: 'https://oskarsledz.com/',
  instagram: 'https://www.instagram.com/oski3k/',
  /** Dawna nazwa GridRoute. Nie zmieniaj: pod tym kluczem przeglądarki trzymają zapisane biurka. */
  storageKey: 'gridroute',
  fileExt: 'Desk-Cable-Planner.json',
} as const;
