import type { Project } from '../engine/types';

/** Dawne polskie nazwy nadawane przez aplikację. Aplikacja jest po angielsku, a tabela służy tylko projektom zapisanym przed tą zmianą. */
const EN: Record<string, string> = {
  'Przykładowe biurko': 'Example desk', 'Małe biurko': 'Small desk', 'Przelotka lewa': 'Left grommet', 'Przelotka prawa': 'Right grommet', 'Noga lewa': 'Left leg', 'Noga prawa': 'Right leg', 'Belka ramy': 'Frame beam',
  Listwa: 'Power strip', Gniazdko: 'Wall outlet', 'Monitor lewy': 'Left monitor', 'Monitor prawy': 'Right monitor', 'Zasilacz laptopa': 'Laptop charger', 'Stacja dokująca': 'Dock', Lampka: 'Lamp',
  'Przewód listwy': 'Strip lead', 'Zasilanie monitora L': 'Monitor L power', 'Zasilanie monitora P': 'Monitor R power', 'Ładowanie laptopa': 'Laptop charging', 'Obraz lewy': 'Left video', 'Obraz prawy': 'Right video', 'USB-C do laptopa': 'USB-C to laptop',
  'Monitor środkowy': 'Center monitor', 'Lampka na monitorze': 'Monitor light', 'Zasilacz monitora L': 'Monitor L power brick', 'Zasilacz monitora Ś': 'Monitor C power brick', Komputer: 'Computer',
  'Głośnik lewy': 'Left speaker', 'Głośnik prawy': 'Right speaker', 'Hub USB': 'USB hub', Mikrofon: 'Microphone', Słuchawki: 'Headphones', 'Sterownik biurka': 'Desk controller',
  'Zasilanie komputera': 'Computer power', 'Zasilanie monitora Ś': 'Monitor C power', 'Obraz środkowy': 'Center video', 'Zasilanie głośników': 'Speaker power', 'Dźwięk z komputera': 'Computer audio', 'Przewód między głośnikami': 'Speaker link',
  'Ładowarka stacji': 'Dock charger', 'USB stacji': 'Dock USB', 'USB huba': 'Hub USB cable', 'Zasilanie lampki': 'Light power', 'Zasilanie sterownika': 'Controller power',
  Zasilanie: 'Power', 'Wejście 230 V': 'Mains in', Wyjście: 'Output', 'Do komputera': 'To computer', 'Do laptopa': 'To laptop', Sygnał: 'Signal',
  'Listwa zasilająca': 'Power strip', Zasilacz: 'Power brick', 'Komputer na podłodze': 'Desktop PC on the floor', 'Mini PC pod blatem': 'Mini PC under the desk', Głośnik: 'Speaker', Ładowarka: 'Charger', 'Gniazdko w ścianie': 'Wall outlet', 'Gniazdko sieciowe': 'Network wall jack',
  'Monitor szeroki, zakrzywiony': 'Ultrawide curved monitor', 'Monitor pionowy': 'Portrait monitor', 'Monitor na ramieniu': 'Monitor on an arm', 'Tablet na podstawce': 'Tablet on a stand', 'Komputer na biurku': 'Desktop PC on the desk', 'Konsola do gier': 'Game console', Klawiatura: 'Keyboard', Mysz: 'Mouse',
  'Podkładka na biurko': 'Desk mat', 'Subwoofer na podłodze': 'Subwoofer on the floor', 'Słuchawki na stojaku': 'Headphones on a stand', 'Kamera na monitorze': 'Webcam on the monitor', 'Zasilacz awaryjny UPS': 'UPS battery backup', 'Przełącznik sieciowy': 'Network switch', 'Dysk sieciowy NAS': 'NAS storage', Drukarka: 'Printer',
  'Własne urządzenie': 'Custom device', 'Zasilający IEC C13': 'Mains IEC C13', 'Zasilający płaski / Euro': 'Mains Euro plug', 'Niskonapięciowy DC': 'Low-voltage DC', 'Sieciowy Cat 6': 'Network Cat 6', 'Audio 3,5 mm': 'Audio 3.5 mm', Noga: 'Leg', Belka: 'Beam',
  Szuflada: 'Drawer', 'Mechanizm regulacji': 'Lift mechanism', 'Inna przeszkoda': 'Other obstacle', 'Moje biurko': 'My desk', 'Nowe biurko': 'New desk', Gniazdo: 'Outlet', Obszar: 'Area', Przelotka: 'Grommet',
  Wycięcie: 'Cutout', Własna: 'Custom', 'Własna / Custom': 'Custom',
};
/** Nazwa z tabeli, także z numerem na końcu: „Monitor 2”. Innych nie zmienia. */
const one = (s: string) => { if (Object.hasOwn(EN, s)) return EN[s]; const m = /^(.+) (\d+)$/.exec(s); return m && Object.hasOwn(EN, m[1]) ? `${EN[m[1]]} ${m[2]}` : s; };
/** Kable nazywają się od swoich końców: „Listwa → Monitor, HDMI”. */
const english = (s: string) => (s.includes(' → ') ? s.split(' → ').map(q => q.split(', ').map(one).join(', ')).join(' → ') : one(s));
/** Tłumaczy nazwy nadane przez aplikację w projekcie zapisanym w wersji 1. Nazwy wpisane przez użytkownika zostają. */
export function inEnglish(p: Project): Project {
  const n = <T extends { name: string }>(o: T): T => ({ ...o, name: english(o.name) });
  return { ...n(p), desk: { ...p.desk, cutouts: p.desk.cutouts.map(n) }, obstacles: p.obstacles.map(n), avoid: p.avoid.map(n), printer: n(p.printer), devices: p.devices.map(d => ({ ...n(d), ports: d.ports.map(n) })), cables: p.cables.map(n) };
}
