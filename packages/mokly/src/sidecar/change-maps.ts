import { SourceMap } from "node:module";
import path from "node:path";

import type { Rollup } from "vite";

import { jsonObject } from "./config-json.js";
import type { Edit, StorySite } from "./story-body-edits.js";
import { TextLines } from "./text-lines.js";

/** One change of a module's code, and the source map that came with it. */
export interface CodeChange {
  before: string;
  after: string;
  map?: unknown;
  /** The JSX tags of the new code, when the source transform made the change. */
  sites?: readonly StorySite[] | undefined;
}

/** The map entry in front of a position in the new code. */
export interface MapEntry {
  /** The offset of the entry in the old code. */
  authored: number;
  /** The offset of the entry in the new code. */
  start: number;
  /** The end in the new code of the text from the entry that is equal in both codes, on its line. */
  equalEnd: () => number;
}

/**
 * Read the source map of a change of `file`. It gives nothing when no source of
 * the map is the old code.
 */
export function entryReader(
  { before, after, map }: CodeChange,
  file: string,
): ((offset: number) => MapEntry | undefined) | undefined {
  const value = mapObject(map);
  if (!value?.mappings) return;
  const { mappings, sources = [], sourcesContent = [], sourceRoot } = value;
  const names = Array.isArray(sources) ? sources : [];
  const contents = Array.isArray(sourcesContent) ? sourcesContent : [];
  const read = names.map((name: unknown, index) => {
    const content: unknown = contents[index];
    return typeof content === "string"
      ? content === before
      : namesFile(name, sourceRoot, file);
  });
  if (!read.includes(true)) return;
  const entries = new SourceMap({
    file: "",
    version: 3,
    sources: names.map((_, index) => String(index)),
    sourcesContent: [],
    names: [],
    mappings,
    sourceRoot: "",
  });
  const old = new TextLines(before);
  const now = new TextLines(after);
  const found = new Map<number, MapEntry>();
  return (offset) => {
    const [line, column] = now.position(offset);
    const entry = entries.findEntry(line, column);
    if (!("originalLine" in entry) || entry.generatedLine !== line) return;
    if (!read[Number(entry.originalSource)]) return;
    const start = offset - column + entry.generatedColumn;
    let result = found.get(start);
    if (!result) {
      const authored = old.offset(entry.originalLine, entry.originalColumn);
      let end: number | undefined;
      const equalEnd = () =>
        (end ??= start + equalLength(before, authored, after, start));
      result = { authored, start, equalEnd };
      found.set(start, result);
    }
    return result;
  };
}

function equalLength(
  before: string,
  from: number,
  after: string,
  start: number,
): number {
  let length = 0;
  while (
    start + length < after.length &&
    before[from + length] === after[start + length] &&
    after[start + length] !== "\n"
  )
    length++;
  return length;
}

/** The source map of `code` after edits, in source order, that each stay on one line. */
export function editedMap(
  map: Rollup.SourceMapInput,
  code: string,
  edits: readonly Edit[],
): Rollup.SourceMapInput {
  const value = mapObject(map);
  if (!value) return map;
  const lines = value.mappings.split(";");
  const text = new TextLines(code);
  const shifts = new Map<number, [column: number, length: number][]>();
  for (const { start, end, text: added } of edits) {
    const [line, column] = text.position(end);
    const moves = shifts.get(line) ?? [];
    moves.push([column, added.length - (end - start)]);
    shifts.set(line, moves);
  }
  for (const [line, moves] of shifts) {
    let generated = 0;
    let next = 0;
    const entries = lines[line]?.split(",") ?? [];
    for (const [index, entry] of entries.entries()) {
      const [delta, end] = firstNumber(entry);
      generated += delta;
      let shift = 0;
      while (next < moves.length && moves[next]![0] <= generated)
        shift += moves[next++]![1];
      if (shift)
        entries[index] = `${encoded(delta + shift)}${entry.slice(end)}`;
    }
    if (entries.length) lines[line] = entries.join(",");
  }
  return { ...value, mappings: lines.join(";") };
}

function mapObject(
  map: unknown,
): (Record<string, unknown> & { mappings: string }) | undefined {
  try {
    const value: unknown = typeof map === "string" ? JSON.parse(map) : map;
    if (!jsonObject(value)) return;
    // The map class of a plugin can hold its mappings in a getter.
    const { mappings } = value;
    return typeof mappings === "string" ? { ...value, mappings } : undefined;
  } catch {
    // A plugin can return a string that is no source map.
    return;
  }
}

/**
 * Whether a map or a compiled call names the file. Without a source root, it can
 * name the file from its folder or from another folder above it.
 */
export function namesFile(name: unknown, root: unknown, file: string): boolean {
  if (typeof name !== "string" || !name) return !root;
  const [source = ""] = name.replace(/^file:\/\//u, "").split(/[?#]/u);
  const base = typeof root === "string" ? root.replace(/^file:\/\//u, "") : "";
  return (
    path.resolve(path.dirname(file), base, source) === path.resolve(file) ||
    (!base && file.endsWith(`/${path.posix.normalize(source)}`))
  );
}

const digits =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** The first number of a source map entry, and the index of its end. */
function firstNumber(entry: string): [value: number, end: number] {
  let value = 0;
  let end = 0;
  let digit: number;
  do {
    digit = digits.indexOf(entry[end] ?? "A");
    value += (digit & 31) * 32 ** end++;
  } while (digit & 32);
  const half = Math.floor(value / 2);
  return [value % 2 ? -half : half, end];
}

function encoded(value: number): string {
  let rest = value < 0 ? -value * 2 + 1 : value * 2;
  let text = "";
  do {
    const digit = rest % 32;
    rest = Math.floor(rest / 32);
    text += digits[rest ? digit + 32 : digit];
  } while (rest);
  return text;
}
