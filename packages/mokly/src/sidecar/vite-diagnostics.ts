import path from "node:path";

import {
  pathCharacter,
  pathEnd,
  pathStart as absoluteStart,
  printedName,
  urlStart,
} from "./diagnostic-paths.js";
import { pathPosition, replacePaths } from "./diagnostic-text.js";
import type { PathRules } from "./diagnostic-text.js";
import { KnownRoots } from "./known-roots.js";
import type { ModulePaths } from "./module-paths.js";
import {
  viteEntry,
  viteFile,
  viteId,
  viteName,
  viteVirtualLabel,
} from "./vite-urls.js";

const virtualId =
  /\0[^\s"'`<>),;]+|\b(?:virtual:|mokly:)[^\s"'`<>),;]+|\/@id\/[^\s"'`<>),;]+/g;
/** The start of an absolute path, with a drive whose colon joins no other path. */
const pathStart = new RegExp(
  `(?:(?<![\\w@./-])(?:file://)?(?:(?:/@fs/|/)?[A-Za-z]:[\\\\/]|/)|(?<!\\\\)\\\\\\\\(?=[^\\s"'\x60<>\\\\/]+\\\\[^\\\\/]))(?=${pathCharacter.source})`,
  "g",
);
/** More characters than the start of a path needs, the name of a host included. */
const startLength = 256;
/**
 * A NUL character that a message spells as an escape, as Node does, before an
 * id. No path holds it.
 */
const escapedNul = /(?<![\w.:\\/)\]}-])\\(?:x00|u0000|0(?!\d))(?=[\w@/])/;

/**
 * What Node writes before a quoted path that is alone in its quotes, such as
 * `ENOENT: no such file or directory, open`. Other quotes can hold a sentence
 * or a command, so a space ends an unknown path there.
 */
const nodePath =
  /(?<=\bE[A-Z\d]{2,20}: [^'"`\r\n]{1,80}, [a-z]+ (?:'[^'\r\n]*' -> )?|\bCannot find (?:module|package) )(?=')/;

const viteRules = {
  start: pathStart,
  quoted: {
    before: nodePath,
    // A second path after a space or a delimiter ends the first one.
    rest: new RegExp(
      `(?:(?!(?<=[\\s"\x60<>«»,;)\\]])${pathStart.source})[^'\\r\\n\\u2028\\u2029?#])*`,
    ),
  },
  url: new RegExp(
    `\\bhttps?://(?:[^\\s/?#"'\x60<>«»@]*@)?(?=[^\\s/?#"'\x60<>«»,;])(?:(?![:=|([](?:${absoluteStart.source}|${urlStart.source}))[^\\s"'\x60<>«»,;])*`,
  ),
  hosts: true,
  // Punctuation can follow the name of a folder in a sentence.
  afterRoot: /(?![:?#](?:\s|$))/,
} satisfies Partial<PathRules>;

/** The names of the files of a side, and the folders that its messages can hold. */
export type VitePaths = Pick<ModulePaths, "name"> &
  Partial<
    Pick<
      ModulePaths,
      "sourceRoot" | "dependencyRoot" | "dependencyRoots" | "repositoryRoots"
    >
  >;

/**
 * The text of a Vite message with a name for each path, and a label for each
 * virtual module: its own, or `stylesheet`.
 */
export function viteDetail(
  paths: VitePaths,
  message: string,
  stylesheet?: string,
): string {
  const label = (id: string) => stylesheet ?? virtualName(id);
  const roots = new KnownRoots([
    paths.sourceRoot,
    ...(paths.dependencyRoots ?? []),
    paths.dependencyRoot,
    ...(paths.repositoryRoots ?? []),
  ]);
  const name = (value: string) => {
    const [file, position] = pathPosition(value);
    return printedName(pathName(paths, file), file) + position;
  };
  return replacePaths(message.replace(virtualId, label), roots, {
    ...viteRules,
    // An `@fs` route outside a URL is Vite's own spelling of the path.
    name: ({ prefix, file, position }) =>
      (prefix.startsWith("/") ? "" : withoutUser(prefix)) +
      name(file + position),
    nameUrl(value) {
      const url = withoutUser(value);
      if (!/%(?:2f|5c)|\/(?:@|%40)fs\//iu.test(url)) return url;
      // An encoded path, or a file route behind a base, stays hidden with the
      // folders of its URL.
      const start = url.indexOf("//");
      const end = pathEnd(url, start + 2);
      return url.slice(0, start) + name(url.slice(start, end)) + url.slice(end);
    },
    other: { start: escapedNul, read: (text) => escapedIds(text, label) },
  });
}

/** A URL without its user name and its password. */
function withoutUser(url: string): string {
  return url.replace(/^([^:/]*:\/\/)[^/?#]*@/u, "$1");
}

/** Read the ids after the escaped NUL characters of `text`, in order. */
function escapedIds(text: string, label: (id: string) => string) {
  const separator = nextMatch(text, /[:/.]/g);
  const delimiter = nextMatch(text, /[\s"'`<>()[\],;]/g);
  return (start: number, from: number) => {
    // In a regular expression class, or as `\0`, which CSS escapes such as
    // `\0a0` also start with, the id must have a separator.
    if (
      (text[from - 2] === "\\" || "[^".includes(text[start - 1] ?? " ")) &&
      !text.startsWith("mokly-", from) &&
      separator(from + 1) >= delimiter(from + 1)
    )
      return;
    // A path can start in the last character of the id, such as a drive.
    const last = pathEnd(text, from);
    pathStart.lastIndex = 1;
    const next = pathStart.exec(text.slice(from - 1, last + startLength));
    const end = Math.min(last, next ? from - 1 + next.index : last);
    return { end, text: label(`\0${text.slice(from, end)}`) };
  };
}

/** The offset of the next match, for offsets that only grow. */
function nextMatch(text: string, pattern: RegExp): (from: number) => number {
  let next = -1;
  return (from) => {
    if (next < from) {
      pattern.lastIndex = from;
      next = pattern.exec(text)?.index ?? text.length;
    }
    return next;
  };
}

/** The label of a virtual id in a message, which punctuation can follow. */
function virtualName(id: string): string {
  const name = viteId(id);
  const entry =
    name.startsWith(viteEntry) && !/[\w-]/.test(name[viteEntry.length] ?? "");
  return viteVirtualLabel(entry ? viteEntry : id);
}

/** The name of an absolute path in a message, which can be a path of another platform. */
function pathName(paths: VitePaths, value: string): string {
  const file = value.replace(/^file:/iu, "file:");
  try {
    if (viteFile(file)) return viteName(paths, file);
  } catch {
    // A URL can name a file of another host, or hold a malformed escape.
  }
  return path.win32.basename(file);
}
