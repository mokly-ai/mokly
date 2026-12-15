/** One source range of the rendered HTML and its new text. */
export interface Replacement {
  start: number;
  end: number;
  text: string;
}

/**
 * Apply replacements of source ranges to the rendered HTML. Disjoint ranges
 * join in one pass, so the cost grows with the length of the HTML, not with
 * the length times the number of replacements. Overlapping ranges, and ranges
 * with one start, keep the sequential splice from the last start, so they
 * keep their bytes. Only a rewritten link on an extracted `<style>` element
 * gives such ranges.
 */
export function splice(
  html: string,
  replacements: readonly Replacement[],
): string {
  const ordered = [...replacements].sort((a, b) => a.start - b.start);
  if (!disjoint(ordered)) return sequential(html, replacements);
  const pieces: string[] = [];
  let at = 0;
  for (const replacement of ordered) {
    pieces.push(html.slice(at, replacement.start), replacement.text);
    at = replacement.end;
  }
  pieces.push(html.slice(at));
  return pieces.join("");
}

/** Each range starts after the start, and at or after the end, of the range before it. */
function disjoint(ordered: readonly Replacement[]): boolean {
  for (let index = 1; index < ordered.length; index++) {
    const previous = ordered[index - 1]!;
    const current = ordered[index]!;
    if (current.start <= previous.start || current.start < previous.end)
      return false;
  }
  return true;
}

/** Splice each replacement into the whole string, from the last start to the first. */
function sequential(
  html: string,
  replacements: readonly Replacement[],
): string {
  for (const replacement of [...replacements].sort((a, b) => b.start - a.start))
    html =
      html.slice(0, replacement.start) +
      replacement.text +
      html.slice(replacement.end);
  return html;
}
