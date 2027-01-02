/**
 * Polish for the names the app gives by itself. A project always stores the English one, so a saved desk, a link and the
 * engine work the same in both languages, and only the screen shows the other. Every Polish name is used once, so the way back is certain.
 */
export const PL: Record<string, string> = {
  // desks
  'Example desk': 'Przykładowe biurko', "Creator's desk": 'Biurko autora', 'Small desk': 'Małe biurko', 'New desk': 'Nowe biurko', 'My desk': 'Moje biurko',
  // devices
  'Power strip': 'Listwa zasilająca', 'Power brick': 'Zasilacz', 'Desktop PC': 'Komputer stacjonarny', Webcam: 'Kamerka', 'USB hub': 'Hub USB', 'Desktop PC on the floor': 'Komputer na podłodze', 'Mini PC under the desk': 'Mini PC pod blatem', 'Docking station': 'Stacja dokująca', 'Laptop in a vertical stand': 'Laptop w pionowym stojaku', 'Super-ultrawide 49" monitor': 'Bardzo szeroki monitor 49"',
  Speaker: 'Głośnik', Lamp: 'Lampka', Charger: 'Ładowarka', 'Wall outlet': 'Gniazdko w ścianie', 'Network wall jack': 'Gniazdko sieciowe', 'Ultrawide curved monitor': 'Szeroki zakrzywiony monitor', 'Portrait monitor': 'Monitor pionowy',
  'Monitor on an arm': 'Monitor na ramieniu', 'Tablet on a stand': 'Tablet na podstawce', 'Desktop PC on the desk': 'Komputer na biurku', 'Game console': 'Konsola do gier', Keyboard: 'Klawiatura', Mouse: 'Myszka', 'Desk mat': 'Podkładka na biurko',
  'Subwoofer on the floor': 'Subwoofer na podłodze', Microphone: 'Mikrofon', 'Headphones on a stand': 'Słuchawki na stojaku', 'Webcam on the monitor': 'Kamerka na monitorze', 'UPS battery backup': 'Zasilacz awaryjny UPS', 'Network switch': 'Switch sieciowy',
  'NAS storage': 'Dysk sieciowy NAS', Printer: 'Drukarka', 'Custom device': 'Własne urządzenie', 'Laptop charger': 'Zasilacz laptopa', Computer: 'Komputer', Dock: 'Stacja', Headphones: 'Słuchawki',
  'Left monitor': 'Lewy monitor', 'Center monitor': 'Środkowy monitor', 'Right monitor': 'Prawy monitor', 'Left speaker': 'Lewy głośnik', 'Right speaker': 'Prawy głośnik', 'Monitor light': 'Lampka na monitorze',
  'Monitor L power brick': 'Zasilacz lewego monitora', 'Monitor C power brick': 'Zasilacz środkowego monitora', 'Wireless keyboard': 'Klawiatura bezprzewodowa', 'Wireless mouse': 'Myszka bezprzewodowa', 'Desk controller': 'Sterownik biurka',
  // ports
  Power: 'Zasilanie', Outlet: 'Gniazdo', 'Mains in': 'Wejście 230 V', Output: 'Wyjście', Signal: 'Sygnał', 'To computer': 'Do komputera', 'To laptop': 'Do laptopa', 'To other speaker': 'Do drugiego głośnika',
  // cables
  'Mains IEC C13': 'Zasilający IEC C13', 'Mains Euro plug': 'Zasilający z płaską wtyczką', 'Power strip lead': 'Przewód listwy zasilającej', 'Low-voltage DC': 'Niskonapięciowy DC', 'Network Cat 6': 'Sieciowy Cat 6', 'Audio 3.5 mm': 'Audio 3,5 mm',
  'Strip lead': 'Przewód listwy', 'Computer power': 'Zasilanie komputera', 'Monitor power': 'Zasilanie monitora', Video: 'Obraz', 'Monitor L power': 'Zasilanie lewego monitora', 'Monitor R power': 'Zasilanie prawego monitora', 'Monitor C power': 'Zasilanie środkowego monitora',
  'Left video': 'Obraz na lewy monitor', 'Center video': 'Obraz na środkowy monitor', 'Right video': 'Obraz na prawy monitor', 'Speaker power': 'Zasilanie głośników', 'Computer audio': 'Dźwięk z komputera', 'Speaker link': 'Kabel między głośnikami',
  'Dock charger': 'Ładowarka stacji', 'USB-C to laptop': 'USB-C do laptopa', 'Dock USB': 'USB stacji', 'Hub USB cable': 'Kabel USB huba', 'Light power': 'Zasilanie lampki', 'Laptop charging': 'Ładowanie laptopa', 'Controller power': 'Zasilanie sterownika',
  // the underside, areas and the printer
  Leg: 'Noga', Beam: 'Belka', Drawer: 'Szuflada', 'Lift mechanism': 'Mechanizm podnoszenia', 'Other obstacle': 'Inna przeszkoda', 'Left leg': 'Lewa noga', 'Right leg': 'Prawa noga', 'Frame beam': 'Belka ramy',
  Grommet: 'Przelotka', 'Left grommet': 'Lewa przelotka', 'Right grommet': 'Prawa przelotka', Cutout: 'Wycięcie', Area: 'Obszar', Custom: 'Inna',
};
const EN = Object.fromEntries(Object.entries(PL).map(([en, pl]) => [pl, en]));
/** A name from the table, also with a number at the end: “Monitor 2”. Other names stay as they are. */
const one = (l: Record<string, string>) => (s: string) => { if (Object.hasOwn(l, s)) return l[s]; const m = /^(.+) (\d+)$/.exec(s); return m && Object.hasOwn(l, m[1]) ? `${l[m[1]]} ${m[2]}` : s; };
/** Cables are named after their ends: “Power strip → Monitor, HDMI”. */
const whole = (l: Record<string, string>) => { const f = one(l); return (s: string) => (s.includes(' → ') ? s.split(' → ').map(q => (Object.hasOwn(l, q) ? f(q) : q.split(', ').map(f).join(', '))).join(' → ') : f(s)); };
/** The Polish form of a stored name. */
export const plName = whole(PL);
/** The stored form of a name typed or shown in Polish. */
export const enName = whole(EN);
