import { readCssUrl } from "./presentation_css.js";
import {
  commentEnd,
  isName,
  isQuote,
  readName,
  readString,
  skipWhitespace,
} from "./presentation_css_tokens.js";

export interface StylesheetImport {
  href: string;
  media: string;
  supports: string;
}

/** Read imports before a qualified or block rule. Charset and layer statements can precede them. */
export function stylesheetImports(css: string): StylesheetImport[] {
  const imports: StylesheetImport[] = [];
  let start = skipTrivia(css, 0);
  while (css[start] === "@") {
    const name = readName(css, start + 1);
    const keyword = name.value.toLowerCase();
    if (!["charset", "layer", "import"].includes(keyword)) break;
    const end = preludeEnd(css, name.end, ";");
    if (css[end] === "{") break;
    if (keyword === "import") {
      const imported = readImport(css.slice(name.end, end));
      if (imported) imports.push(imported);
    }
    start = skipTrivia(css, end + 1);
  }
  return imports;
}

function readImport(prelude: string): StylesheetImport | undefined {
  const start = skipTrivia(prelude, 0);
  const name = readName(prelude, start);
  const url = isQuote(prelude.charAt(start))
    ? readString(prelude, start)
    : name.value.toLowerCase() === "url" && prelude[name.end] === "("
      ? readCssUrl(prelude, name.end + 1)
      : undefined;
  if (url?.value === undefined) return;

  let next = skipTrivia(prelude, url.end);
  const layer = readName(prelude, next);
  if (layer.value.toLowerCase() === "layer") {
    const end =
      prelude[layer.end] === "("
        ? preludeEnd(prelude, layer.end + 1, ")") + 1
        : layer.end;
    next = skipTrivia(prelude, end);
  }
  let supports = "";
  const condition = readName(prelude, next);
  if (
    condition.value.toLowerCase() === "supports" &&
    prelude[condition.end] === "("
  ) {
    const end = preludeEnd(prelude, condition.end + 1, ")");
    if (prelude[end] !== ")") return;
    // The function accepts a bare declaration as well as a supports condition.
    supports = `(${prelude.slice(condition.end + 1, end)})`;
    next = skipTrivia(prelude, end + 1);
  }
  return { href: url.value, media: prelude.slice(next).trim(), supports };
}

/** Find a delimiter outside the strings, comments and nested component values. */
function preludeEnd(
  source: string,
  start: number,
  delimiter: ";" | ")",
): number {
  const closedBy: string[] = [];
  let position = start;
  while (position < source.length) {
    const character = source.charAt(position);
    if (!closedBy.length && (character === delimiter || character === "{"))
      break;
    if (isQuote(character)) {
      position = readString(source, position).end;
      continue;
    }
    if (source.startsWith("/*", position)) {
      position = commentEnd(source, position);
      continue;
    }
    if (isName(source, position)) {
      position = readName(source, position).end;
      continue;
    }
    if (character === "(") closedBy.push(")");
    else if (character === "[") closedBy.push("]");
    else if (character === closedBy.at(-1)) closedBy.pop();
    position += 1;
  }
  return position;
}

function skipTrivia(source: string, position: number): number {
  let start = skipWhitespace(source, position);
  while (true) {
    if (source.startsWith("/*", start)) start = commentEnd(source, start);
    else if (source.startsWith("<!--", start)) start += 4;
    else if (source.startsWith("-->", start)) start += 3;
    else return start;
    start = skipWhitespace(source, start);
  }
}
