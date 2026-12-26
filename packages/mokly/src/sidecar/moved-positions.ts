import { originReader, type CodeChange } from "./change-maps.js";

/** The start and the length of a JSX tag, up to the end of its name. */
export interface Tag {
  offset: number;
  length: number;
}

const jsxTag = /<(?:>|[\p{ID_Start}$_][\p{ID_Continue}$.:-]*)/gu;

/** The opening JSX tags of a code, and text that looks like one, such as a type argument. */
export function jsxTags(code: string): Tag[] {
  return Array.from(code.matchAll(jsxTag), ({ 0: { length }, index }) => ({
    offset: index,
    length,
  }));
}

/**
 * Lead the tags of the new code of a change to the same tags in the old code. A
 * tag without a proven place gives undefined.
 */
export function originalTags(
  change: CodeChange,
  file: string,
  tags: readonly (Tag | undefined)[],
): (Tag | undefined)[] {
  const places = mapped(change, file) ?? unchanged(change);
  return tags.map((tag) => {
    const offset = tag && places.get(tag.offset);
    return offset === undefined ? undefined : { ...tag!, offset };
  });
}

/** The offset in the old code of each tag of the new code that has a proven place. */
type Places = Map<number, number>;

function mapped(change: CodeChange, file: string): Places | undefined {
  const origin = originReader(change, file);
  if (!origin) return;
  const { before, after } = change;
  const authored = tagTexts(before);
  const exact = new Map<number, number>();
  const near = new Map<number, number[]>();
  const tags = tagTexts(after);
  for (const [start, text] of tags) {
    const entry = origin(start);
    if (!entry) continue;
    const { offset, gap } = entry;
    const behind = offset + gap.length;
    if (before.startsWith(gap, offset) && authored.get(behind) === text) {
      if (gap) near.set(behind, [...(near.get(behind) ?? []), start]);
      else exact.set(start, behind);
    } else if (!gap.includes("<") && authored.get(offset) === text)
      // A printer adds no second entry for one place, such as for the tag in `t1 = <Card />`.
      near.set(offset, [...(near.get(offset) ?? []), start]);
  }
  // A tag that a plugin added has no entry. The entry in front of it can lead to the place of another tag.
  const places = new Map(exact);
  const taken = new Set(exact.values());
  for (const [offset, [start, ...others]] of near)
    if (!others.length && !taken.has(offset)) places.set(start!, offset);
  return enoughFound([...places.values()], Math.min(tags.size, authored.size))
    ? places
    : undefined;
}

function tagTexts(code: string): Map<number, string> {
  return new Map(
    jsxTags(code).map(({ offset, length }) => [
      offset,
      code.slice(offset, offset + length),
    ]),
  );
}

/** A map that belongs to other code leads only a few tags to an equal tag. */
export function enoughFound(
  found: readonly unknown[],
  expected: number,
): boolean {
  const places = new Set(found);
  places.delete(undefined);
  return places.size * 2 > expected;
}

/**
 * Without a usable source map, a tag keeps its place on the lines before the
 * first and after the last changed line. The lines between them must hold no
 * tag, because an added tag can look like the tag next to it.
 */
function unchanged({ before, after }: CodeChange): Places {
  const old = before.split("\n");
  const now = after.split("\n");
  const length = Math.min(old.length, now.length);
  let start = 0;
  while (start < length && old[start] === now[start]) start++;
  let end = 0;
  while (end < length - start && old.at(-1 - end) === now.at(-1 - end)) end++;
  const changed = [old, now].map((lines) =>
    lines.slice(start, lines.length - end).join("\n"),
  );
  if (changed.some((text) => jsxTags(text).length)) return new Map();
  const first = now.slice(0, start).join("\n").length;
  const shift = before.length - after.length;
  return new Map(
    jsxTags(after).map(({ offset }) => [
      offset,
      offset < first ? offset : offset + shift,
    ]),
  );
}
