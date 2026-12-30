/** A capital letter at the start of the text after a colon. Changes only an ordinary lower-case word: “k5”, a quotation mark and names from the project stay as they are. */
export function capital(text: string, names: string[] = []): string {
  if (!/^\p{Ll}+(?![\p{L}\d_])/u.test(text)) return text;
  if (names.some(n => n && text.startsWith(n) && !/[\p{L}\d_]/u.test(text[n.length] ?? ''))) return text;
  return text[0].toUpperCase() + text.slice(1);
}
/** Splits an engine message into a title (the first sentence) and a body. The body starts with a capital letter. */
export function splitIssue(full: string, names: string[] = []): { title: string; more: string } {
  /* “Cables: 3. The rest…”: the number belongs to the title, and alone at the start of a paragraph it looks like a list number */
  const sum = /^([^.]*: \d+)\.\s+(.+)$/s.exec(full), cut = full.length > 90 ? full.indexOf(': ') : -1;
  const [title, ...rest] = sum ? [sum[1], sum[2]] : cut > 0 ? [full.slice(0, cut), full.slice(cut + 2)] : full.split(/(?<=[^\s.]{3})\.\s+(?=[\p{Lu}“„])/u);
  return { title, more: capital(rest.join('. '), names) };
}
