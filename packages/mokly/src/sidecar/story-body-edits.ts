/** A replacement in the authored source. Its text holds no line break. */
export interface Edit {
  start: number;
  end: number;
  text: string;
}

/** An edit that opens or closes a wrap. `other` is the position of its other end. */
interface PlacedEdit extends Edit {
  wrap?: { side: "open" | "close"; other: number };
}

interface Token {
  start: number;
  end: number;
  type: { label: string };
  loc: { start: { line: number; column: number } };
}

/**
 * One JSX tag: its line and column in the code that a JSX compiler reads, then
 * its authored column, and its authored line when that differs.
 */
export type StorySite = [
  line: number,
  compiled: number,
  authored: number,
  authoredLine?: number,
];

/** The edits of one module, in source order, and the code and JSX tags that they give. */
export interface EditedModule {
  code: string;
  edits: readonly Edit[];
  sites: readonly StorySite[];
}

/** The authored form of a 0-based column in UTF-8 bytes, on a 1-based compiled line. */
export function authoredColumn(
  source: string,
  edits: readonly Edit[],
  line: number,
  column: number,
): number {
  const ends = source.matchAll(/\r\n|[\n\r\u2028\u2029]/gu);
  let from = 0;
  for (let index = 1; index < line; index++) {
    const end = ends.next().value;
    if (end) from = end.index + end[0].length;
  }
  const bytes = (start: number, end: number) =>
    Buffer.byteLength(source.slice(start, end));
  let shift = 0;
  for (const { start, end, text } of edits) {
    if (start < from) continue;
    const authored = bytes(from, start);
    if (authored + shift > column) break;
    const length = Buffer.byteLength(text);
    if (authored + shift + length > column) return authored;
    shift += length - bytes(start, end);
  }
  return column - shift;
}

/** At one position, inner wraps close first, then come other edits, then outer wraps open. */
function inOrder(left: PlacedEdit, right: PlacedEdit): number {
  const rank = ({ wrap }: PlacedEdit) =>
    wrap ? (wrap.side === "close" ? 0 : 2) : 1;
  return (
    left.start - right.start ||
    left.end - right.end ||
    rank(left) - rank(right) ||
    (right.wrap?.other ?? 0) - (left.wrap?.other ?? 0)
  );
}

export class StoryBodyEdits {
  private edits: PlacedEdit[] = [];

  constructor(
    private readonly source: string,
    private readonly tokens: readonly Token[],
  ) {}

  get changed(): boolean {
    return this.edits.length > 0;
  }

  token(label: string, from: number, before: number): Token {
    let low = 0;
    let high = this.tokens.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (this.tokens[middle]!.start < from) low = middle + 1;
      else high = middle;
    }
    for (let index = low; index < this.tokens.length; index++) {
      const token = this.tokens[index]!;
      if (token.start >= before) break;
      if (token.type.label === label) return token;
    }
    throw new Error(`missing ${label} in component declaration`);
  }

  insert(start: number, text: string): void {
    this.replace(start, start, text);
  }

  replace(start: number, end: number, text: string): void {
    this.edits.push({ start, end, text });
  }

  /** Put text around a node, outside the wraps of the nodes in it. */
  wrap(
    { start, end }: { start?: number | null; end?: number | null },
    open: string,
    close: string,
  ): void {
    const [from, to] = [start!, end!];
    this.edits.push(
      { start: from, end: from, text: open, wrap: { side: "open", other: to } },
      { start: to, end: to, text: close, wrap: { side: "close", other: from } },
    );
  }

  finish(): EditedModule {
    const edits = this.edits.sort(inOrder);
    const code: string[] = [];
    let from = 0;
    for (const edit of edits) {
      code.push(this.source.slice(from, edit.start), edit.text);
      from = edit.end;
    }
    code.push(this.source.slice(from));

    const sites: StorySite[] = [];
    let index = 0;
    let line = 0;
    let shift = 0;
    for (const token of this.tokens) {
      if (
        token.type.label !== "jsxTagStart" ||
        this.source[token.start + 1] === "/"
      )
        continue;
      const site = token.loc.start;
      if (site.line !== line) {
        line = site.line;
        shift = 0;
      }
      const lineStart = token.start - site.column;
      for (
        ;
        index < edits.length && edits[index]!.end <= token.start;
        index++
      ) {
        const edit = edits[index]!;
        if (edit.start >= lineStart)
          shift += edit.text.length - (edit.end - edit.start);
      }
      sites.push([line, site.column + shift + 1, site.column + 1]);
    }
    return { code: code.join(""), edits, sites };
  }
}
