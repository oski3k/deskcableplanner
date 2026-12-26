/** The only place that holds the app name. Change it here and it changes everywhere (including the page title and description, through `vite.config.ts`). */
export const BRAND = {
  name: 'Desk Cable Planner',
  /** Main address. deskcableplanner.com redirects here. */
  url: 'https://www.deskcableplanner.com/',
  title: 'Desk Cable Planner: free under-desk cable planner for Multiboard',
  description: 'Plan the cables under your desk for free. Add your devices and get cable routes, a list of parts to 3D print for Multiboard and step-by-step assembly instructions. Unofficial tool.',
  /** Source code and author (footer, About window). */
  github: 'https://github.com/oski3k/deskcableplanner',
  portfolio: 'https://oskarsledz.com/',
  instagram: 'https://www.instagram.com/oski3k/',
  /** The former name, GridRoute. Do not change it: browsers keep saved desks under this key. */
  storageKey: 'gridroute',
  fileExt: 'Desk-Cable-Planner.json',
} as const;
