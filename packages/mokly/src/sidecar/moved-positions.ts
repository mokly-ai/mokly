import { SourceMap } from "node:module";
import path from "node:path";

/** A 0-based line and a 0-based column. */
export type Position = [line: number, column: number];

/** One change of a module's code, and the source map that came with it. */
export interface CodeChange {
  before: string;
  after: string;
  map?: unknown;
}

/** The lines of a text, for positions and offsets. */
export class TextLines {
  private readonly starts = [0];

  constructor(private readonly text: string) {
    for (const { 0: end, index } of text.matchAll(/\r\n|[\n\r\u2028\u2029]/gu))
      this.starts.push(index + end.length);
  }

  offset(line: number, column: number): number {
    return (this.starts[line] ?? this.text.length) + column;
  }

  position(offset: number): Position {
    let low = 0;
    let high = this.starts.length;
    while (high - low > 1) {
      const middle = (low + high) >>> 1;
      if (this.starts[middle]! <= offset) low = middle;
      else high = middle;
    }
    return [low, offset - this.starts[low]!];
  }
}

/** The start and the length of a JSX tag, up to the end of its name. */
export interface Tag {
  offset: number;
  length: number;
}

/**
 * Lead tags of the new code of a change to the same tags in the old code. A
 * tag without a known place gives undefined.
 */
export function originalTags(
  change: CodeChange,
  file: string,
  tags: readonly (Tag | undefined)[],
): (Tag | undefined)[] {
  const sources = sourceMap(change.map);
  const place = sources ? mapped(change, sources, file) : unchanged(change);
  const places = tags.map((tag) => tag && place(tag));
  const known = tags.filter((tag) => tag).length;
  const found = places.filter((offset) => offset !== undefined).length;
  // A map of other code finds only the few tags that have an equal neighbour.
  if (sources && found * 2 <= known) return tags.map(() => undefined);
  return places.map((offset, index) =>
    offset === undefined ? undefined : { ...tags[index]!, offset },
  );
}

/** Without a source map, only the text before the first change and after the last change has a known place. */
function unchanged({ before, after }: CodeChange) {
  const start = equalStart(before, after);
  const end = equalEnd(before, after);
  return ({ offset, length }: Tag): number | undefined => {
    if (offset + length <= start) return offset;
    if (offset >= after.length - end)
      return offset - after.length + before.length;
  };
}

/** A source map can lead to other text, or have no entry for a tag, so the text must be equal at both ends. */
function mapped(
  { before, after }: CodeChange,
  sources: SourceMap,
  file: string,
) {
  const authored = new TextLines(before);
  const generated = new TextLines(after);
  const several = sources.payload.sources.length > 1;
  return ({ offset, length }: Tag): number | undefined => {
    const [line, column] = generated.position(offset);
    const entry = sources.findEntry(line, column);
    if (!("originalLine" in entry) || entry.generatedLine !== line) return;
    if (
      several &&
      path.basename(entry.originalSource ?? "") !== path.basename(file)
    )
      return;
    const from = authored.offset(entry.originalLine, entry.originalColumn);
    const gap = after.slice(offset - column + entry.generatedColumn, offset);
    const tag = after.slice(offset, offset + length);
    if (before.startsWith(gap + tag, from)) return from + gap.length;
    // A printer adds no second entry for one place, such as for the tag in `t1 = <Card />`.
    if (!gap.includes("<") && before.startsWith(tag, from)) return from;
  };
}

function sourceMap(map: unknown): SourceMap | undefined {
  try {
    const value: unknown = typeof map === "string" ? JSON.parse(map) : map;
    if (!value || typeof value !== "object" || !("mappings" in value)) return;
    const { mappings } = value;
    if (typeof mappings !== "string" || !mappings) return;
    const sources: unknown = "sources" in value ? value.sources : undefined;
    return new SourceMap({
      file: "",
      version: 3,
      sources: Array.isArray(sources)
        ? sources.map((source) => String(source ?? ""))
        : [],
      sourcesContent: [],
      names: [],
      mappings,
      sourceRoot: "",
    });
  } catch {
    // A plugin can return a value that is no source map.
    return;
  }
}

function equalStart(left: string, right: string): number {
  const length = Math.min(left.length, right.length);
  let index = 0;
  while (index < length && left[index] === right[index]) index++;
  return index;
}

function equalEnd(left: string, right: string): number {
  const length = Math.min(left.length, right.length);
  let index = 0;
  while (index < length && left.at(-1 - index) === right.at(-1 - index))
    index++;
  return index;
}
