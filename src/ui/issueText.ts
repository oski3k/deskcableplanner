/** Wielka litera na początku treści po dwukropku. Zmienia tylko zwykłe słowo pisane małymi literami: „k5”, cudzysłów i nazwy z projektu zostają takie, jakie są. */
export function capital(text: string, names: string[] = []): string {
  if (!/^[a-z]+(?!\w)/.test(text)) return text;
  if (names.some(n => n && text.startsWith(n) && !/\w/.test(text[n.length] ?? ''))) return text;
  return text[0].toUpperCase() + text.slice(1);
}
/** Dzieli komunikat silnika na tytuł (pierwsze zdanie) i treść. Treść zaczyna się wielką literą. */
export function splitIssue(full: string, names: string[] = []): { title: string; more: string } {
  /* „Kabli: 3. Reszta…”: liczba należy do tytułu, a sama na początku akapitu wygląda jak numer listy */
  const sum = /^([^.]*: \d+)\.\s+(.+)$/s.exec(full), cut = full.length > 90 ? full.indexOf(': ') : -1;
  const [title, ...rest] = sum ? [sum[1], sum[2]] : cut > 0 ? [full.slice(0, cut), full.slice(cut + 2)] : full.split(/(?<=[^\s.]{3})\.\s+(?=[A-Z“])/);
  return { title, more: capital(rest.join('. '), names) };
}
