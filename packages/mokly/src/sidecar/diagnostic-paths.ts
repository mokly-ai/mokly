import path from "node:path";

/** The start of an absolute path or of a `file:` URL. */
export const pathStart = /(?:file:(?=\/|[a-z]:[\\/])|[a-z]:[\\/]|\\\\|\/)/;
/** The start of a path with its drive, whose colon joins no other path. */
export const pathPrefix = new RegExp(
  `${pathStart.source}(?:[\\\\/]*[a-z]:(?=[\\\\/]))?`,
);
export const urlStart = /\b(?!file:)[a-z][a-z\d+.-]*:\/\//;
/** A character that can start the rest of a path. */
export const pathCharacter = /[^\s"'`<>[\]«»),;]/;

const terminator = /[\s"'`<>«»,;]/u;
const joinedStart = `(?=${pathStart.source}|${urlStart.source})`;
/** A separator that joins an absolute path or a URL to the path before it. */
export const pathJoin = new RegExp(`[:=|]${joinedStart}`);
const joined = new RegExp(pathJoin.source, "iuy");
const quotedJoin = new RegExp(`[:=|,;]${joinedStart}`, "giu");
const partners: Record<string, string> = { ")": "(", "]": "[" };

/**
 * Where the unquoted path of a diagnostic ends, from an offset after its start.
 * A bracket or parenthesis pair that opens inside the path belongs to it.
 */
export function pathEnd(text: string, from: number): number {
  const open: string[] = [];
  for (let index = from; index < text.length; index++) {
    const character = text[index]!;
    if (terminator.test(character)) return index;
    if (":=|".includes(character)) {
      joined.lastIndex = index;
      if (joined.test(text)) return index;
    } else if ("([".includes(character)) open.push(character);
    else if (character in partners) {
      const partner = open.lastIndexOf(partners[character]!);
      if (partner < 0) return index;
      open.length = partner;
    }
  }
  return text.length;
}

/** Where a quoted path ends: its quote, or a join with another path. */
export function quotedPathEnd(text: string, from: number): number {
  quotedJoin.lastIndex = from;
  return quotedJoin.exec(text)?.index ?? text.length;
}

/** Keep the trailing separator of `file` on its logical name. */
export function withTrailingSeparator(name: string, file: string): string {
  const separated = file.endsWith("/") || file.endsWith(path.sep);
  return separated && name && !name.endsWith("/") ? `${name}/` : name;
}
