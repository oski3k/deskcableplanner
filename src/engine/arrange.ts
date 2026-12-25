import { bodyPoly, footprint, placedNow } from './devices';
import { clamps, notchRect } from './grid';
import { bounds, depth, frontEnds, inside, norm, outline, placedSolids, rectPoly, rotOf, toDesk, type Pt } from './shape';
import type { Device, Issue, Project, Rect } from './types';

/** Ustawianie sprzętu: obrót, przyciąganie, wolne miejsca i kolizje poza spodem blatu. Bez DOM, żeby dało się testować. */
const r2 = (v: number) => Math.round(v * 100) / 100;
const rectOf = (d: Device): Rect => ({ x: d.x, y: d.y, ...footprint(d) });
const centre = (d: Device): Pt => { const f = footprint(d); return [d.x + f.w / 2, d.y + f.d / 2]; };
/** Sprzęt nie wyższy niż to (podkładka) może leżeć pod innym. */
const FLAT = 8;
/** Dopuszczalne wejście na siebie, żeby stykanie się nie było błędem. */
const TOUCH = 1.5;

/** Obrót wokół środka: sprzęt zostaje w miejscu. */
export function turned(d: Device, rot: number): Pick<Device, 'x' | 'y' | 'rot'> {
  const [cx, cy] = centre(d), n = rotOf({ ...d, rot: norm(rot) }), f = footprint({ ...d, rot: n }); return { rot: n, x: r2(cx - f.w / 2), y: r2(cy - f.d / 2) };
}
/** Zmiana wymiarów, strefy lub mocowania bez przesuwania środka. */
export function keepCentre(d: Device, q: Partial<Device>): Partial<Device> { const [cx, cy] = centre(d), n = { ...d, ...q }, rot = rotOf(n), f = footprint({ ...n, rot }); return { ...q, rot, x: r2(cx - f.w / 2), y: r2(cy - f.d / 2) }; }

/** Miejsce głowy. Domyślne 250 mm przed blatem to założenie, dlatego widać je na rysunku i można przesunąć. */
export function seatOf(pr: Project): { x: number; y: number } {
  if (pr.desk.seat) return pr.desk.seat; const n = notchRect(pr); return n ? { x: n.x + n.w / 2, y: n.d - 250 } : { x: pr.desk.width / 2, y: -250 };
}
/** Kąt, przy którym przód sprzętu patrzy na osobę przy biurku. */
export function facing(pr: Project, d: Device): number {
  const s = seatOf(pr), [cx, cy] = centre(d), x = s.x - cx, y = s.y - cy; return Math.hypot(x, y) < 1 ? norm(d.rot) : norm(Math.round(Math.atan2(x, -y) * 180 / Math.PI));
}

/** Sprzęt zaczepiony na górnej krawędzi monitora, np. lampka. Trzyma go monitor, więc nie potrzebuje podstawki. */
export const onMonitor = (pr: Project, d: Device) => d.zone === 'top' && pr.devices.some(o => o.id !== d.id && o.zone === 'top' && o.template === 'monitor' && Math.abs(o.lift + o.h - d.lift) < 15 && inside(outline(o, rectOf(o), rotOf(o), 30), ...centre(d)));

/** Pary, które zajmują to samo miejsce na tej samej wysokości. */
export function clash(a: Device, b: Device): boolean {
  if (a.zone !== b.zone || a.zone === 'under' || a.zone === 'wall') return false; if (a.zone === 'top' && (a.h <= FLAT || b.h <= FLAT)) return false;
  const B = placedSolids(b, rectOf(b), rotOf(b)); return placedSolids(a, rectOf(a), rotOf(a)).some(p => B.some(q => Math.min(p.z1, q.z1) - Math.max(p.z0, q.z0) > 1 && depth(p.p, q.p) > TOUCH));
}
/** Obrysy części, które na siebie wchodzą, dla każdego sprzętu z kolizją. */
export function clashParts(pr: Project): Map<string, Pt[][]> {
  const out = new Map<string, Pt[][]>(), add = (id: string, p: Pt[]) => { const l = out.get(id) ?? []; if (!l.includes(p)) l.push(p); out.set(id, l); }, S = new Map(pr.devices.map(d => [d.id, placedSolids(d, rectOf(d), rotOf(d))]));
  pr.devices.forEach((a, i) => pr.devices.slice(i + 1).forEach(b => { if (clash(a, b)) for (const p of S.get(a.id)!) for (const q of S.get(b.id)!) if (Math.min(p.z1, q.z1) - Math.max(p.z0, q.z0) > 1 && depth(p.p, q.p) > TOUCH) { add(a.id, p.p); add(b.id, q.p); } }));
  return out;
}
/** Części, którymi sprzęt stoi na blacie. */
const feet = (d: Device) => (d.zone !== 'top' || d.lift > 0 ? [] : placedSolids(d, rectOf(d), rotOf(d)).filter(s => s.z0 < 5));
const offEdge = (pr: Project, d: Device) => { const n = notchRect(pr), t = 5; return feet(d).some(s => s.p.some(([x, y]) => x < -t || y < -t || x > pr.desk.width + t || y > pr.desk.depth + t) || (n && depth(s.p, rectPoly(n)) > t)); };
const covers = (pr: Project, d: Device) => pr.desk.cutouts.filter(q => q.kind === 'grommet' && feet(d).some(s => inside(s.p, q.x + q.w / 2, q.y + q.d / 2)));

export function arrangeIssues(pr: Project): Issue[] {
  const out: Issue[] = [], l = pr.devices, W = pr.desk.width, D = pr.desk.depth, wall = D + pr.desk.wallGap, n = notchRect(pr);
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (clash(l[i], l[j])) out.push({ level: 'warn', code: 'clash', refs: [l[i].id, l[j].id], text: `“${l[i].name}” and “${l[j].name}” take up the same space.`, fix: 'Move one of them, rotate it, or change its height above the desk.' });
  for (const d of l) {
    if (d.zone === 'floor') { const own = placedSolids(d, rectOf(d), rotOf(d))[0], o = pr.obstacles.find(q => q.kind === 'leg' && depth(own.p, rectPoly(q)) > TOUCH); if (o) out.push({ level: 'warn', code: 'clash', refs: [d.id, o.id], text: `“${d.name}” and “${o.name}” take up the same space.`, fix: 'Move the device away from the desk leg.' }); continue; }
    if (d.zone !== 'top') continue; const [x, y] = centre(d), away = x < 0 || y < 0 || x > W || y > D || !!n && x > n.x && x < n.x + n.w && y > n.y && y < n.y + n.d;
    if (d.arm) {
      const c = clamps(pr).find(q => q.id === d.id)!, hit = c.x < 0 || c.x + c.w > W, o = [...pr.obstacles, ...pr.desk.cutouts].find(q => depth(rectPoly(c), rectPoly(q)) > TOUCH);
      if (hit) out.push({ level: 'warn', code: 'clamp', refs: [d.id], text: `The arm clamp of “${d.name}” hangs off the desk.`, fix: 'Move the clamp along the rear edge.' });
      else if (o) out.push({ level: 'warn', code: 'clamp', refs: [d.id, o.id], text: `The arm clamp of “${d.name}” hits “${o.name}”.`, fix: 'Move the clamp along the rear edge.' });
    } else if (away) out.push({ level: 'warn', code: 'off-desk', refs: [d.id], text: `“${d.name}” lies outside the desk.`, fix: 'Move it onto the desk or delete it.' });
    else if (offEdge(pr, d)) out.push({ level: 'warn', code: 'edge', refs: [d.id], text: `The base of “${d.name}” hangs over the edge of the desk.`, fix: 'Move it away from the edge.' });
    if (placedSolids(d, rectOf(d), rotOf(d)).some(s => s.p.some(p => p[1] > wall + 1))) out.push({ level: 'warn', code: 'wall', refs: [d.id], text: `“${d.name}” runs into the wall behind the desk.`, fix: 'Pull it closer, reduce the angle, or move the desk away from the wall.' });
    for (const q of covers(pr, d)) out.push({ level: 'warn', code: 'covered', refs: [d.id, q.id], text: `“${d.name}” covers “${q.name}”.`, fix: 'Move the device so cables can pass there.' });
  }
  return out;
}

/** Najbliższe wolne miejsce na urządzenie. Gdy nie ma żadnego, zostaje tam, gdzie miało stać. */
/** Kara za złe miejsce: sprzęt na podkładce pod klawiaturę albo coś wysokiego przed ekranem. */
function awkward(pr: Project, d: Device): number {
  if (d.zone !== 'top' || d.h <= FLAT || d.lift > 0) return 0; const f = footprint(d), [cx, cy] = centre(d), low = ['keyboard', 'mouse', 'laptop', 'tablet'].includes(d.template);
  return pr.devices.reduce((s, o) => { if (o.id === d.id || o.zone !== 'top') return s; const r = rectOf(o); if (o.h <= FLAT) return s + (!low && depth(rectPoly({ x: d.x, y: d.y, ...f }), rectPoly(r)) > TOUCH ? 400 : 0); return s + (o.template === 'monitor' && !low && d.template !== 'monitor' && d.h > 90 && cy < r.y + r.d / 2 && cx > r.x - f.w / 2 && cx < r.x + r.w + f.w / 2 ? 400 : 0); }, 0);
}
export function freeSpot(pr: Project, d: Device): Device {
  const others = pr.devices.filter(o => o.id !== d.id && o.zone === d.zone), f = footprint(d), cost = (q: Device) => (others.some(o => clash(q, o)) || offEdge(pr, q) ? Infinity : Math.hypot(q.x - d.x, q.y - d.y) + covers(pr, q).length * 300 + awkward(pr, q));
  let best = d, bs = cost(d); if (!bs) return d;
  for (let y = 0; y + f.d <= pr.desk.depth; y += 20) for (let x = 0; x + f.w <= pr.desk.width; x += 20) { const q = { ...d, x: r2(x), y: r2(y) }; if (Math.hypot(q.x - d.x, q.y - d.y) >= bs) continue; const s = cost(q); if (s < bs) { bs = s; best = q; } }
  return best;
}
/** O tyle najwyżej obracamy monitor w stronę osoby. Więcej tylko wtedy, gdy inaczej się nie zmieści. */
const TURN = 20;
const lean = (deg: number, max: number) => norm(Math.max(-max, Math.min(max, deg > 180 ? deg - 360 : deg)));
const frontCorner = (o: Device, k: 0 | 1) => toDesk(o, rectOf(o), rotOf(o), ...frontEnds(o)[k]);

/** Kolejny monitor: styka się przednim rogiem z sąsiadem i patrzy na osobę przy biurku. */
export function besideMonitor(pr: Project, d: Device): Device | null {
  const l = pr.devices.filter(o => o.id !== d.id && o.zone === 'top' && o.template === 'monitor'); if (!l.length) return null;
  const by = [...l].sort((a, b) => centre(a)[0] - centre(b)[0]), left = by[0], right = by[by.length - 1], corner = (o: Device, k: 0 | 1) => toDesk(o, rectOf(o), rotOf(o), ...frontEnds(o)[k]), room = [corner(left, 0)[0], pr.desk.width - corner(right, 1)[0]];
  for (const [max, side] of [TURN, 180].flatMap(m => (room[0] >= room[1] ? [0, 1] as const : [1, 0] as const).map(s => [m, s] as const))) {
    const a = corner(side ? right : left, side), to: Pt = [a[0] + (side ? 3 : -3), a[1]]; let q: Device = { ...d, rot: rotOf(side ? right : left) };
    for (let n = 0; n < 12; n++) { const c = corner(q, side ? 0 : 1); q = { ...q, x: r2(q.x + to[0] - c[0]), y: r2(q.y + to[1] - c[1]) }; const rot = lean(facing(pr, q), max); if (rot === q.rot) break; if (n < 11) q = { ...q, ...turned(q, rot) }; }
    if (q.x >= 0 && q.x + footprint(q).w <= pr.desk.width && !pr.devices.some(o => o.id !== d.id && clash(q, o)) && !arrangeIssues({ ...pr, devices: [...pr.devices.filter(o => o.id !== d.id), q] }).some(i => i.refs?.includes(d.id) && (i.code === 'edge' || i.code === 'off-desk' || i.code === 'wall'))) return q;
  }
  return null;
}
/** Zacisk ramienia możliwie blisko x, z dala od nóg, przelotek i innych zacisków. */
export function clampAt(pr: Project, d: Device, x: number): Device {
  if (!d.arm) return d; const { w, d: D } = d.arm, block: Rect[] = [...pr.obstacles, ...pr.desk.cutouts, ...clamps(pr).filter(q => q.id !== d.id)], ok = (v: number) => v >= w / 2 && v <= pr.desk.width - w / 2 && !block.some(q => depth(rectPoly({ x: v - w / 2, y: pr.desk.depth - D, w, d: D }), rectPoly(q)) > TOUCH), at = Math.round(x / 5) * 5;
  for (let k = 0; k <= pr.desk.width; k += 5) for (const v of [at - k, at + k]) if (ok(v)) return { ...d, arm: { ...d.arm, x: v } };
  return { ...d, arm: { ...d.arm, x: Math.min(pr.desk.width - w / 2, Math.max(w / 2, at)) } };
}
/** Miejsce dla świeżo dodanego urządzenia: tam, gdzie takie rzeczy zwykle stoją, i bez wchodzenia na inne. */
export function settle(pr: Project, d: Device): Device {
  const W = pr.desk.width, D = pr.desk.depth, f = footprint(d), mid = r2((W - f.w) / 2), five = (v: number) => Math.round(v / 5) * 5, back = Math.max(0, five(D - f.d - 30));
  if (d.zone === 'wall') { let x = five(mid); const l = pr.devices.filter(o => o.zone === 'wall'); while (x + f.w < W && l.some(o => x < o.x + o.w + 10 && o.x < x + f.w + 10)) x += 10; return { ...d, x, y: D + pr.desk.wallGap }; }
  if (d.zone === 'under') return { ...d, x: five(mid), y: back };
  if (d.zone === 'floor') return freeSpot(pr, { ...d, x: five(W * 0.75), y: five(D * 0.3) });
  if (d.template === 'monitor') { const q = besideMonitor(pr, d) ?? freeSpot(pr, { ...d, x: five(mid), y: back }); return clampAt(pr, q, centre(q)[0]); }
  if (d.template === 'webcam') { const m = pr.devices.find(o => o.zone === 'top' && o.template === 'monitor'); if (m) { const q = { ...d, rot: rotOf(m), lift: r2(m.lift + m.h) }, g = footprint(q), [cx, cy] = centre(m); return { ...q, x: r2(cx - g.w / 2), y: r2(cy - g.d / 2) }; } }
  const at: Record<string, [number, number]> = { keyboard: [mid, 70], mat: [mid, 20], mouse: [W / 2 + 270, 90], tablet: [W * 0.12, 90], laptop: [mid, 60], mic: [W * 0.25, D * 0.4], 'pc-desk': [W - f.w - 30, back], headphones: [W * 0.86, D * 0.45], lamp: [W - f.w - 20, back], printer: [W - f.w - 30, back] }, p = at[d.template];
  const twin = d.template === 'speaker' ? pr.devices.filter(o => o.template === 'speaker' && o.zone === 'top') : [];
  const want = p ?? (d.template === 'speaker' ? (twin.length % 2 ? [W - twin[twin.length - 1].x - footprint(twin[twin.length - 1]).w, twin[twin.length - 1].y] : [20, back]) : [mid, back]);
  const q = { ...d, x: five(Math.max(0, Math.min(want[0], W - f.w))), y: five(Math.max(0, Math.min(want[1], D - f.d))) }; return d.h <= FLAT ? q : freeSpot(pr, q);
}

/** Sprzęt na blacie, którego miejsce wybrała aplikacja i nikt go potem nie ruszył: przeciągnięcie ustawia `pinned`. */
const loose = (d: Device) => d.zone === 'top' && !d.pinned && !d.fixed;

/** Monitory w rzędzie od lewej, stykające się przednimi rogami, na środku i z tyłu blatu, lekko skierowane do osoby. */
function row(pr: Project, list: Device[]): Device[] {
  const W = pr.desk.width, D = pr.desk.depth;
  /** hard: kąt narzucony, gdy przy patrzeniu na osobę rząd się nie mieści */
  const build = (max: number, hard = false) => {
    let q = list.map(d => ({ ...d, x: 0, y: 0, rot: 0 }));
    for (let n = 0; n < 6; n++) {
      q = q.map((d, i) => ({ ...d, rot: hard ? norm(Math.sign((q.length - 1) / 2 - i) * max) : n ? lean(facing(pr, d), max) : 0 }));
      for (let i = 1; i < q.length; i++) { const a = frontCorner(q[i - 1], 1), b = frontCorner(q[i], 0); q[i] = { ...q[i], x: q[i].x + a[0] + 3 - b[0], y: q[i].y + a[1] - b[1] }; }
      const box = bounds(q.flatMap(d => rectPoly(rectOf(d)))), dx = (W - box.w) / 2 - box.x, dy = Math.max(0, D - 30 - box.d) - box.y;
      q = q.map(d => ({ ...d, x: r2(d.x + dx), y: r2(d.y + dy) }));
    }
    return { q, w: bounds(q.flatMap(d => rectPoly(rectOf(d)))).w };
  };
  for (const max of [TURN, 15, 10, 5, 0]) { const r = build(max); if (r.w <= W) return r.q; }
  for (const max of [30, 40, 45]) { const r = build(max, true); if (r.w <= W) return r.q; }
  // za wąski blat: monitory zachodzą na siebie, ale żaden nie wystaje, a ostrzeżenie o kolizji to pokaże
  return build(0).q.map(d => ({ ...d, x: r2(Math.max(0, Math.min(W - footprint(d).w, d.x))) }));
}
/** Przesuwa cały rząd w bok, żeby ominąć to, co ustawił użytkownik. */
function around(pr: Project, q: Device[], still: Device[]): Device[] {
  const box = bounds(q.flatMap(d => rectPoly(rectOf(d))));
  for (let k = 0; k <= pr.desk.width; k += 10) for (const dx of [-k, k]) {
    if (k && (box.x + dx < 0 || box.x + box.w + dx > pr.desk.width)) continue;
    const moved = q.map(d => ({ ...d, x: r2(d.x + dx) })); if (!moved.some(d => offEdge(pr, d) || still.some(o => clash(d, o)))) return moved;
  }
  return q;
}

/** Głośniki parami po obu stronach, lustrzanie i możliwie z tyłu. Pojedynczy staje po lewej, z miejscem na drugi po prawej. */
function flank(pr: Project, list: Device[], still: Device[]): Device[] {
  const W = pr.desk.width, D = pr.desk.depth, out: Device[] = [];
  for (let i = 0; i < list.length; i += 2) {
    const a = list[i], b = list[i + 1], fa = footprint({ ...a, rot: 0 }), fb = b ? footprint({ ...b, rot: 0 }) : fa, taken = [...still, ...out], free = (q: Device) => !offEdge(pr, q) && !taken.some(o => clash(q, o));
    let pair: Device[] | null = null;
    for (let y = Math.max(0, Math.floor((D - Math.max(fa.d, fb.d) - 30) / 5) * 5); y >= 0 && !pair; y -= 5) for (const x of [20, 10, 0]) {
      const l = { ...a, rot: 0, x, y }, r = { ...(b ?? a), id: b?.id ?? `${a.id}'`, rot: 0, x: W - fb.w - x, y };
      if (free(l) && free(r) && !clash(l, r)) { pair = b ? [l, r] : [l]; break; }
    }
    // bez symetrycznego miejsca każdy szuka sam
    out.push(...(pair ?? list.slice(i, i + 2).reduce<Device[]>((done, d) => [...done, settle({ ...pr, devices: [...taken, ...done] }, { ...d, rot: 0 })], [])));
  }
  return out;
}

/** Dostawia urządzenie. Kto pierwszy: sprzęt ustawiony przez użytkownika, monitory, głośniki, reszta. Kto stoi tam, gdzie postawiła go aplikacja, ustępuje. */
export function place(pr: Project, d: Device): Device[] {
  const top = d.zone === 'top', mine = (q: Device): Device => (top ? { ...q, pinned: false } : q);
  const mates = pr.devices.filter(o => o.zone === 'top' && o.template === 'monitor'), pairs = pr.devices.filter(o => o.zone === 'top' && o.template === 'speaker');
  const group = top && d.template === 'monitor' && mates.every(loose), speaker = top && d.template === 'speaker' && pairs.every(loose);
  if (!group && !speaker) return [...pr.devices, mine(settle(pr, d))];
  // to, co wisi na monitorze (kamera, lampka), jedzie razem z nim
  const riders = new Map(pr.devices.filter(o => o.template !== 'monitor' && onMonitor(pr, o)).map(o => [o.id, mates.find(m => inside(outline(m, rectOf(m), rotOf(m), 30), ...centre(o)) || Math.abs(m.lift + m.h - o.lift) < 15)!]));
  const user = pr.devices.filter(o => !loose(o) && o.template !== 'monitor' && !riders.has(o.id));
  let screens = mates;
  if (group) {
    // nowy staje po lewej, a dotychczasowe zachowują kolejność
    screens = around(pr, row(pr, [mine(d), ...[...mates].sort((a, b) => centre(a)[0] - centre(b)[0])]), user.filter(o => o.zone === 'top'));
    screens = screens.map((m, i) => clampAt({ ...pr, devices: screens.slice(0, i) }, m, centre(m)[0]));
  }
  const at = new Map(screens.map(m => [m.id, m]));
  const done: Device[] = [...screens, ...user, ...pr.devices.filter(o => riders.has(o.id)).map(o => {
    const m = riders.get(o.id)!, [ax, ay] = centre(m), [bx, by] = centre(at.get(m.id)!); return { ...o, x: r2(o.x + bx - ax), y: r2(o.y + by - ay) };
  })];
  if (speaker || pairs.every(loose)) {
    const list = [...[...pairs].filter(o => !riders.has(o.id)).sort((a, b) => centre(a)[0] - centre(b)[0]), ...(speaker ? [mine(d)] : [])];
    done.push(...flank(pr, list, done.filter(o => o.zone === 'top')));
  }
  for (const o of pr.devices) if (!done.some(q => q.id === o.id)) {
    const now = { ...pr, devices: done };
    done.push(done.some(q => clash(o, q)) || (loose(o) && awkward(now, o)) ? settle(now, o) : o);
  }
  return [...pr.devices.map(o => done.find(q => q.id === o.id)!), done.find(o => o.id === d.id)!];
}

/** Po zmianie blatu: sprzęt ustawiony przez aplikację układa się od nowa, ustawiony przez użytkownika zostaje (poza blatem ostrzega o nim arrangeIssues). */
export function resettle(pr: Project): Project {
  const lo = pr.devices.filter(loose); if (!lo.length) return pr;
  const riders = new Map(lo.filter(o => o.template !== 'monitor' && onMonitor(pr, o)).map(o => [o.id, pr.devices.find(m => m.zone === 'top' && m.template === 'monitor' && (inside(outline(m, rectOf(m), rotOf(m), 30), ...centre(o)) || Math.abs(m.lift + m.h - o.lift) < 15))!]));
  // od prawej, bo każdy kolejny monitor staje po lewej
  const order = [...lo.filter(o => o.template === 'monitor').sort((a, b) => centre(b)[0] - centre(a)[0]), ...lo.filter(o => o.template !== 'monitor' && !riders.has(o.id))];
  let devices = pr.devices.filter(o => !loose(o));
  for (const d of order) devices = place({ ...pr, devices }, { ...d, rot: 0, x: 0, y: 0 });
  const at = new Map(devices.map(o => [o.id, o]));
  for (const [id, m] of riders) { const o = lo.find(q => q.id === id)!, [ax, ay] = centre(m), [bx, by] = centre(at.get(m.id)!); at.set(id, { ...o, x: r2(o.x + bx - ax), y: r2(o.y + by - ay) }); }
  const moved = new Set(pr.devices.filter(o => { const q = at.get(o.id)!; return q.x !== o.x || q.y !== o.y || q.rot !== o.rot; }).map(o => o.id)); if (!moved.size) return pr;
  // zablokowana trasa nie pasuje do urządzenia w nowym miejscu
  const own = new Set(pr.cables.filter(c => moved.has(c.from.device) || moved.has(c.to.device)).map(c => c.id));
  return { ...pr, devices: pr.devices.map(o => at.get(o.id)!), locks: pr.locks.filter(l => l.kind !== 'cable' || !l.cables.some(c => own.has(c))) };
}

export interface Snap { x: number; y: number; /** linie pomocnicze na blacie */ guides: [Pt, Pt][] }
/** Przyciąga urządzenie do rogów i krawędzi sąsiadów, do krawędzi blatu i do jego osi. */
export function magnet(pr: Project, d: Device, x: number, y: number, tol: number): Snap {
  const q = { ...d, x, y }, f = footprint(q), W = pr.desk.width, D = pr.desk.depth, near = pr.devices.flatMap(o => { if (o.id === d.id || o.zone !== d.zone) return []; const a = placedNow(o, null); return a ? [{ o, a }] : []; });
  if (d.zone === 'top' || d.zone === 'floor') {
    let best: { dx: number; dy: number; at: Pt } | null = null, bd = tol; const own = frontEnds(q).map(p => toDesk(q, { x, y, ...f }, rotOf(q), ...p));
    for (const { o, a } of near) if (o.template === d.template) for (const p of frontEnds(o).map(v => toDesk(o, a.rect, a.rot, ...v))) for (const c of own) { const l = Math.hypot(p[0] - c[0], p[1] - c[1]); if (l < bd) { bd = l; best = { dx: p[0] - c[0], dy: p[1] - c[1], at: p }; } }
    if (best) { const [px, py] = best.at, s = tol * 1.5; return { x: r2(x + best.dx), y: r2(y + best.dy), guides: [[[px - s, py], [px + s, py]], [[px, py - s], [px, py + s]]] }; }
  }
  const guides: [Pt, Pt][] = [], one = (lo: number, len: number, all: number, ax: 0 | 1) => {
    let best = 0, bd = tol, line: [Pt, Pt] | null = null; const cross = ax ? x : y, clen = ax ? f.w : f.d;
    const test = (own: number, to: number, a: number, b: number) => { const v = Math.abs(to - own); if (v < bd) { bd = v; best = to - own; const u = Math.min(a, cross), w = Math.max(b, cross + clen); line = ax ? [[u, to], [w, to]] : [[to, u], [to, w]]; } }, L = ax ? W : D;
    if (d.zone !== 'wall') { test(lo, 0, 0, L); test(lo + len, all, 0, L); } test(lo + len / 2, all / 2, 0, L);
    for (const { o, a } of near) { const b = bounds(bodyPoly(o, a)), s = ax ? b.y : b.x, e = s + (ax ? b.d : b.w), m = ax ? b.x : b.y, n = m + (ax ? b.w : b.d); for (const own of [lo, lo + len]) for (const to of [s, e]) test(own, to, m, n); test(lo + len / 2, (s + e) / 2, m, n); }
    if (line) guides.push(line); return r2(lo + best);
  };
  const X = one(x, f.w, W, 0), Y = d.zone === 'wall' ? y : one(y, f.d, D, 1); return { x: X, y: Y, guides };
}
/** Kopia obok oryginału, bez kabli. */
export function duplicate(pr: Project, d: Device, id: string, name: string): Device {
  const q: Device = { ...d, id, name, fixed: false, ports: d.ports.map(p => ({ ...p })) };
  if (d.zone === 'under') return { ...q, pinned: false }; if (d.template === 'monitor' && d.zone === 'top') return settle(pr, q);
  const f = footprint(d); return d.zone === 'wall' ? settle(pr, q) : freeSpot(pr, { ...q, x: r2(d.x + f.w + 10 + f.w > pr.desk.width ? d.x - f.w - 10 : d.x + f.w + 10) });
}
