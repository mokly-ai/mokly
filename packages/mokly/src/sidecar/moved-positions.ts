import { entryReader, type CodeChange, type MapEntry } from "./change-maps.js";
import { TextLines } from "./text-lines.js";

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
  const places =
    transformed(change) ??
    mapped(change, file) ??
    // A swap of equal tags has no proof when the map finds too few of the others.
    (change.before === change.after ? new Map() : unchanged(change));
  return tags.map((tag) => {
    const offset = tag && places.get(tag.offset);
    return offset === undefined ? undefined : { ...tag!, offset };
  });
}

/** Whether a change that keeps the text of the code gives a tag the place of another tag. */
export function swapsTags(change: CodeChange, file: string): boolean {
  const found = foundTags(change, file);
  return !!found && [...found.places].some(([tag, place]) => tag !== place);
}

/** The offset in the old code of each tag of the new code that has a proven place. */
type Places = Map<number, number>;

function transformed({ before, after, sites }: CodeChange): Places | undefined {
  if (!sites) return;
  const old = new TextLines(before);
  const now = new TextLines(after);
  return new Map(
    sites.map(([line, compiled, authored]) => [
      now.offset(line - 1, compiled - 1),
      old.offset(line - 1, authored - 1),
    ]),
  );
}

function mapped(change: CodeChange, file: string): Places | undefined {
  const found = foundTags(change, file);
  if (!found) return;
  const { places, expected } = found;
  return enoughFound([...places.values()], expected) ? places : undefined;
}

/** The tags that the source map of a change finds, and the number that it can find. */
function foundTags(
  change: CodeChange,
  file: string,
): { places: Places; expected: number } | undefined {
  const entryAt = entryReader(change, file);
  if (!entryAt) return;
  const { before, after } = change;
  const authored = tagTexts(before);
  const exact = new Map<number, number>();
  /** The tag at each place, or nothing when several tags can have it. */
  const near = new Map<number, number | undefined>();
  const tags = tagTexts(after);
  const addNear = (offset: number, tag: number) =>
    near.set(offset, near.has(offset) ? undefined : tag);
  for (const [tag, text] of tags) {
    const entry = entryAt(tag);
    if (!entry) continue;
    const { start } = entry;
    const offset = entry.authored + tag - start;
    if (tag === start) {
      if (authored.get(offset) === text) exact.set(tag, offset);
    } else if (equalTag(entry, tag, after, entryAt)) addNear(offset, tag);
    else if (
      after.indexOf("<", start) === tag &&
      authored.get(entry.authored) === text
    )
      // A printer adds no second entry for one place, such as for the tag in `t1 = <Card />`.
      addNear(entry.authored, tag);
  }
  // A tag that a plugin added has no entry. The entry in front of it can lead to the place of another tag.
  const places = new Map(exact);
  const taken = new Set(exact.values());
  for (const [offset, tag] of near)
    if (tag !== undefined && !taken.has(offset)) places.set(tag, offset);
  return { places, expected: Math.min(tags.size, authored.size) };
}

/**
 * Without its own entry, a tag must be part of the text that is equal in both
 * codes. The text can end at the next tag, at the next entry, or with the line.
 * When it ends in the tag, a plugin can have put another tag in its place.
 */
function equalTag(
  { equalEnd, start }: MapEntry,
  tag: number,
  after: string,
  entryAt: (offset: number) => MapEntry | undefined,
): boolean {
  const next = after.indexOf("<", tag + 1);
  const limit = next < 0 ? after.length : next;
  const end = equalEnd(limit);
  if (end <= tag) return false;
  return (
    end === next ||
    /^(?:\n|$)/u.test(after.slice(end, end + 1)) ||
    entryAt(end)?.start !== start
  );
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
