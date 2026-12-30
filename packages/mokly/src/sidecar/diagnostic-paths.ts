import path from "node:path";

/** The start of an absolute path or of a `file:` URL. */
export const pathStart = /(?:file:(?=\/|[a-z]:[\\/])|[a-z]:[\\/]|\\\\|\/)/;
/** The start of a path with its drive, whose colon joins no other path. */
export const pathPrefix = new RegExp(
  `${pathStart.source}(?:[\\\\/]*[a-z]:(?=[\\\\/]))?`,
);
/**
 * The scheme of a URL. It starts at the first letter that can start it, so a
 * search reads each run of scheme characters once.
 */
export const urlStart =
  /\b(?<!\b[a-z][a-z\d+.-]*?)(?!file:)[a-z][a-z\d+.-]*:\/\//;
export const urlAuthority = /[^/?#\s"'`<>«»),;]*/;
/** A closing tag of quoted markup, from its slash. */
export const closingTag = /(?<=<\\?)\/[\p{L}_$][\p{L}\p{N}_$:-]*\s*>/u;
const memberTag =
  /(?<=<\\?)\/([\p{L}_$][\p{L}\p{N}_$:-]*(?:\.[\p{L}\p{N}_$:-]+)+)\s*>/uy;
const openingTag =
  /(?:<(?:\p{Cc}\[[\d;]*m)*|\btag (?:for )?["'`])([\p{L}_$][\p{L}\p{N}_$:.-]*)/gu;
/** A character that can start the rest of a path. */
export const pathCharacter = /[^\s"'`<>\]«»),;]/;

const terminator = /[\s"'`<>«»,;]/u;
const joinedStart = `(?=${pathStart.source}|${urlStart.source})`;
/** A character that joins an absolute path or a URL to the path before it. */
export const pathJoin = new RegExp(`[:=|([]${joinedStart}`);
const joined = new RegExp(pathJoin.source, "iuy");
const quotedJoin = new RegExp(pathJoin.source, "giu");
const partners: Record<string, string> = { ")": "(", "]": "[" };

/**
 * Gives a check for a closing tag such as `</motion.div>` from its slash. The
 * same text can be a file, such as `</key.pem>`, so `text` must name the
 * opening tag.
 */
export function memberTags(text: string) {
  let opened: Set<string> | undefined;
  return (part: string, index: number): boolean => {
    memberTag.lastIndex = index;
    const name = memberTag.exec(part)?.[1];
    if (name === undefined) return false;
    opened ??= new Set(
      Array.from(text.matchAll(openingTag), ([, name]) => name!),
    );
    return opened.has(name);
  };
}

/**
 * Where the unquoted path of a diagnostic ends, from an offset after its start.
 * A bracket or parenthesis pair that opens inside the path belongs to it.
 */
export function pathEnd(text: string, from: number): number {
  const open: string[] = [];
  for (let index = from; index < text.length; index++) {
    const character = text[index]!;
    if (terminator.test(character)) return index;
    joined.lastIndex = index;
    if (joined.test(text)) return index;
    if ("([".includes(character)) open.push(character);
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

/** The logical name of `file` in a text: `.` for a root, with its trailing separator. */
export function printedName(name: string, file: string): string {
  const separated = file.endsWith("/") || file.endsWith(path.sep);
  const printed = name || ".";
  return separated && !printed.endsWith("/") ? `${printed}/` : printed;
}
