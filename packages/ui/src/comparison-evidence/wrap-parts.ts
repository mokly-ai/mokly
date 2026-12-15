/**
 * The parts of a file's folder and of a selector in the comparison evidence,
 * and of a path in the source line of Inspect's Selection section.
 * A line breaks only between two parts, so a folder wraps only after a slash
 * and a selector only between its simple selectors and combinators. A run of
 * whitespace stays between two parts, as written.
 */

/** A file's name, and its folder as the parts that each end with a slash. */
export interface PathParts {
  /** The folder's parts, such as `static/` and `styles/`; none at the root. */
  folder: readonly string[];
  /** The text after the last slash. */
  name: string;
}

/** Splits a path into its name and its folder, with a part after each slash. */
export function pathParts(path: string): PathParts {
  const cut = path.lastIndexOf("/") + 1;
  return {
    folder: path.slice(0, cut).match(/[^/]*\//gu) ?? [],
    name: path.slice(cut),
  };
}

/** A run of CSS whitespace, which separates two parts of a selector. */
const WHITESPACE = /^[\t\n\f\r ]+/u;

/**
 * A backslash escape: up to six hex digits and the one whitespace that may
 * end them, or any one character.
 */
const ESCAPE = /^\\(?:[\da-f]{1,6}(?:\r\n|[\t\n\f\r ])?|[^])?/iu;

/**
 * The first characters of the tokens that start a part: a class, a
 * pseudo-class or pseudo-element, an attribute selector, and a combinator.
 */
const PART_START = new Set([".", ":", "[", ">", "~", "+"]);

/** Whether a part is a run of whitespace between two parts of a selector. */
export function isSpace(part: string): boolean {
  return WHITESPACE.exec(part)?.[0] === part;
}

/** The end of the quoted string at `start`, after its closing quote. */
function stringEnd(selector: string, start: number): number {
  const quote = selector[start];
  let at = start + 1;
  while (at < selector.length && selector[at] !== quote)
    at += selector[at] === "\\" ? 2 : 1;
  return Math.min(at + 1, selector.length);
}

/**
 * The end of the attribute selector at `start`, after its closing bracket. A
 * bracket inside a quoted value or after a backslash does not close it.
 */
function bracketEnd(selector: string, start: number): number {
  let at = start + 1;
  while (at < selector.length && selector[at] !== "]") {
    const char = selector[at];
    if (char === '"' || char === "'") at = stringEnd(selector, at);
    else at += char === "\\" ? 2 : 1;
  }
  return Math.min(at + 1, selector.length);
}

/**
 * The end of the token at `start`. An escape, a quoted string, and an
 * attribute selector with its value each stay one token, so no part breaks
 * inside them. Any other character is a token of its own.
 */
function tokenEnd(selector: string, start: number): number {
  const char = selector[start];
  if (char === "\\")
    return start + (ESCAPE.exec(selector.slice(start))?.[0].length ?? 1);
  if (char === '"' || char === "'") return stringEnd(selector, start);
  if (char === "[") return bracketEnd(selector, start);
  return start + 1;
}

/**
 * Whether a part ends before `token`: after an opening parenthesis, and
 * before a token that starts a part, apart from the second colon of `::`.
 */
function startsPart(previous: string, token: string): boolean {
  if (previous === "(") return true;
  if (previous === ":" && token === ":") return false;
  return PART_START.has(token.charAt(0));
}

/**
 * Splits a selector into its parts and the runs of whitespace between them.
 * A part starts before `.`, `:`, `[`, `>`, `~` and `+`, and after `(`. The
 * parts and the runs, joined, give the selector back unchanged.
 */
export function selectorParts(selector: string): string[] {
  const parts: string[] = [];
  let part = "";
  let previous = "";
  let at = 0;
  while (at < selector.length) {
    const space = WHITESPACE.exec(selector.slice(at))?.[0];
    if (space) {
      if (part) parts.push(part);
      parts.push(space);
      part = "";
      at += space.length;
      continue;
    }
    const end = tokenEnd(selector, at);
    const token = selector.slice(at, end);
    if (part && startsPart(previous, token)) {
      parts.push(part);
      part = "";
    }
    part += token;
    previous = token;
    at = end;
  }
  if (part) parts.push(part);
  return parts;
}
