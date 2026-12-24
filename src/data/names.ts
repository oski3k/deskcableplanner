import type { Device, Project } from '../engine/types';

/** Nazwy nadawane przez aplikację. Nazwy wpisane przez użytkownika zostają bez zmian. */
const EN: Record<string, string> = {
  'Przykładowe biurko': 'Example desk', 'Małe biurko': 'Small desk', 'Przelotka lewa': 'Left grommet', 'Przelotka prawa': 'Right grommet', 'Noga lewa': 'Left leg', 'Noga prawa': 'Right leg', 'Belka ramy': 'Frame beam',
  Listwa: 'Power strip', Gniazdko: 'Wall outlet', 'Monitor lewy': 'Left monitor', 'Monitor prawy': 'Right monitor', 'Zasilacz laptopa': 'Laptop charger', 'Stacja dokująca': 'Dock', Lampka: 'Lamp',
  'Przewód listwy': 'Strip lead', 'Zasilanie monitora L': 'Monitor L power', 'Zasilanie monitora P': 'Monitor R power', 'Ładowanie laptopa': 'Laptop charging', 'Obraz lewy': 'Left video', 'Obraz prawy': 'Right video', 'USB-C do laptopa': 'USB-C to laptop',
  'Monitor środkowy': 'Center monitor', 'Lampka na monitorze': 'Monitor light', 'Zasilacz monitora L': 'Monitor L power brick', 'Zasilacz monitora Ś': 'Monitor C power brick', Komputer: 'Computer',
  'Głośnik lewy': 'Left speaker', 'Głośnik prawy': 'Right speaker', 'Hub USB': 'USB hub', Mikrofon: 'Microphone', Słuchawki: 'Headphones', 'Sterownik biurka': 'Desk controller',
  'Zasilanie komputera': 'Computer power', 'Zasilanie monitora Ś': 'Monitor C power', 'Obraz środkowy': 'Center video', 'Zasilanie głośników': 'Speaker power', 'Dźwięk z komputera': 'Computer audio', 'Przewód między głośnikami': 'Speaker link',
  'Ładowarka stacji': 'Dock charger', 'USB stacji': 'Dock USB', 'USB huba': 'Hub USB cable', 'Zasilanie lampki': 'Light power', 'Zasilanie sterownika': 'Controller power',
  Zasilanie: 'Power', 'Wejście 230 V': 'Mains in', Wyjście: 'Output', 'Do komputera': 'To computer', 'Do laptopa': 'To laptop', Sygnał: 'Signal',
};
export const english = (s: string) => EN[s] ?? s.replace(/^Gniazdo (\d+)$/, 'Outlet $1');
export const portsIn = <D extends Pick<Device, 'ports'>>(lang: 'pl' | 'en', d: D): D => (lang === 'pl' ? d : { ...d, ports: d.ports.map(o => ({ ...o, name: english(o.name) })) });
export function namesIn(lang: 'pl' | 'en', p: Project): Project {
  if (lang === 'pl') return p;
  const n = <T extends { name: string }>(o: T): T => ({ ...o, name: english(o.name) });
  return { ...n(p), desk: { ...p.desk, cutouts: p.desk.cutouts.map(n) }, obstacles: p.obstacles.map(n), devices: p.devices.map(d => portsIn(lang, n(d))), cables: p.cables.map(n) };
}
