import {
  closingTag,
  memberTags,
  pathCharacter,
  pathEnd,
  pathJoin,
  pathPrefix,
  pathStart,
  quotedPathEnd,
  urlAuthority,
  urlStart,
} from "./diagnostic-paths.js";
import { rootPattern } from "./known-roots.js";
import type { KnownRoot, KnownRoots } from "./known-roots.js";

const absolutePath = new RegExp(`^${pathStart.source}`, "iu");
const absolutePrefix = new RegExp(`^${pathPrefix.source}`, "iu");
const rootEnd = `(?=$|[\\\\/\\s"'\x60<>[\\]«»),;:?#]|${pathJoin.source})`;
const authorityDrive = /\/(?=[a-z]:[\\/]|\\\\)/;
const leadingAuthorityDrive = new RegExp(`^${authorityDrive.source}`, "iu");
const joinedDrive = /^[a-z]:[\\/]/iu;

/**
 * The text of a thrown value, whatever it is: the message of an error, or its
 * name without a message, and the string of each other value. It reads no stack
 * and no custom inspection, it never throws, and its result is well-formed.
 */
export function thrownText(
  error: unknown,
  isError: (error: unknown) => error is Error,
): string {
  try {
    const text = isError(error)
      ? String(error.message ?? "") || String(error.name)
      : String(error);
    return text.toWellFormed();
  } catch {
    return "Unknown error";
  }
}

/** One path of a diagnostic, as its text spells it. */
export interface DiagnosticPath {
  /** The path, with its position when it is quoted. */
  file: string;
  /** The line and the column after the path, such as `:3:7`, or nothing. */
  position: string;
  root: KnownRoot | undefined;
  /** The `@fs` route or the start of the URL that holds the path, or nothing. */
  prefix: string;
}

/**
 * What one producer of diagnostics calls a path, and what it writes for one.
 * The start of a path ignores letter case. `quoted.before` and `other.start`
 * keep their own.
 */
export interface PathRules {
  /** The start of a path outside a URL. */
  start: RegExp;
  /** Where a quoted path that keeps its spaces starts, and how it goes on. */
  quoted: { before: RegExp; rest: RegExp };
  /** A URL that is not a path. */
  url: RegExp;
  /** Whether a known root of two or more folders also follows a URL host. */
  hosts: boolean;
  /** What must follow a known root for the path to go on after it. */
  afterRoot: RegExp;
  /** The text for a path, its prefix included. */
  name(path: DiagnosticPath): string;
  /** The text for a URL that is not a path. */
  nameUrl(url: string): string;
  /** Other text to replace, which `read` can refuse. It gets each start in order. */
  other?: {
    start: RegExp;
    read(
      text: string,
    ): (
      start: number,
      from: number,
    ) => { end: number; text: string } | undefined;
  };
}

/** Replace each path of a diagnostic once. It takes linear time. */
export function replacePaths(
  text: string,
  roots: KnownRoots,
  rules: PathRules,
): string {
  const root = rootPattern(roots.spellings);
  const leadingRoot = new RegExp(`^${root}(?=$|[\\\\/])`, "iu");
  const route = `(?:${urlStart.source}${urlAuthority.source}|(?=${rules.start.source}))\\/@fs\\/`;
  const leadingRoute = new RegExp(`^${route}`, "iu");
  const matcher = pathMatcher(roots.spellings, route, rules);
  const isMemberTag = memberTags(text);
  const isQuoted = matchAt(rules.quoted.before);
  const isOther = matchAt(rules.other?.start ?? /(?!)/);
  const goesOn = matchAt(rules.afterRoot);
  return replace(text);

  function replace(text: string): string {
    const other = rules.other?.read(text);
    let output = "";
    let index = 0;
    let join = -1;
    for (;;) {
      matcher.lastIndex = index;
      const match = matcher.exec(text);
      if (!match) return output + text.slice(index);
      const [value] = match;
      const { quote, quoted, prefix, authority, url } = match.groups!;
      output += text.slice(index, match.index);
      index = match.index + value.length;
      if (other && match.groups!.other !== undefined) {
        const found = isOther(text, match.index)
          ? other(match.index, index)
          : undefined;
        output += found ? found.text : value;
        index = found?.end ?? index;
        continue;
      }
      if (quote && quoted) {
        if (!isQuoted(text, match.index)) {
          output += quote;
          index = match.index + 1;
          continue;
        }
        output += quote + replaceQuoted(quoted) + quote;
        continue;
      }
      // `C://` starts a URL, except where it joins the path before it.
      const drive =
        match.index === join ? joinedDrive.exec(value)?.[0] : undefined;
      if (url && !drive) {
        output += rules.nameUrl(url);
        continue;
      }
      if (drive) index = match.index + drive.length;
      const { routeRoot, authorityRoot, bareRoot } = match.groups!;
      const known = routeRoot ?? authorityRoot ?? bareRoot;
      if (known === undefined && isMemberTag(text, match.index)) {
        output += value;
        continue;
      }
      if (known === undefined || goesOn(text, index))
        index = pathEnd(text, index);
      join = /[:=|([]/u.test(text[index] ?? "") ? index + 1 : -1;
      const start = match.index + (prefix ?? authority ?? "").length;
      const file = text.slice(start, index);
      if (prefix) output += nameRoute(prefix, file);
      else if (authority)
        output += name(file.replace(leadingAuthorityDrive, ""), {
          prefix: `${authority}/`,
        });
      else output += name(file);
    }
  }

  /** A quoted path keeps its spaces, and each path joined to it gets its own name. */
  function replaceQuoted(value: string): string {
    let output = "";
    for (;;) {
      const prefix = leadingRoute.exec(value)?.[0] ?? "";
      const text = value.slice(prefix.length);
      const start = leadingRoot.exec(text) ?? absolutePrefix.exec(text);
      const end = quotedPathEnd(text, start?.[0].length ?? 0);
      const file = text.slice(0, end);
      output += prefix ? nameRoute(prefix, file) : name(file, { quoted: true });
      if (end === text.length) return output;
      output += text[end];
      value = text.slice(end + 1);
      if (!absolutePath.test(value) && !leadingRoute.test(value))
        return output + replace(value);
    }
  }

  function nameRoute(prefix: string, value: string): string {
    if (!value) return prefix;
    return name(absolutePath.test(value) ? value : `/${value}`, { prefix });
  }

  function name(
    value: string,
    { prefix = "", quoted = false }: { prefix?: string; quoted?: boolean } = {},
  ): string {
    const [file, position] = quoted ? [value, ""] : pathPosition(value);
    const spelling = leadingRoot.exec(file)?.[0];
    const root = spelling === undefined ? undefined : roots.find(spelling);
    return rules.name({ file, position, root, prefix });
  }
}

/** A path without its line and its column, and these apart. */
export function pathPosition(value: string): [file: string, position: string] {
  const position = /:\d+(?::\d+)?$/u.exec(value)?.[0] ?? "";
  return [value.slice(0, value.length - position.length), position];
}

/** Whether a pattern matches at an offset, with its own letter case. */
function matchAt(pattern: RegExp): (text: string, index: number) => boolean {
  const sticky = new RegExp(pattern.source, "uy");
  return (text, index) => {
    sticky.lastIndex = index;
    return sticky.test(text);
  };
}

/**
 * The start of each path, up to the end of a known root when one starts it, and
 * the whole of each quoted path and each other URL.
 */
function pathMatcher(roots: string[], route: string, rules: PathRules): RegExp {
  const start = `(?!${closingTag.source})${rules.start.source}`;
  const root = rootPattern(roots);
  const routeRoot = rootPattern(
    roots.flatMap((root) =>
      root.startsWith("/") ? [root, root.slice(1)] : [root],
    ),
  );
  const host = rules.hosts ? urlAuthority.source : "";
  const hostRoot = rules.hosts
    ? rootPattern(roots.filter((root) => /[^\\/:][\\/]+[^\\/]/u.test(root)))
    : root;
  return new RegExp(
    [
      `(?<other>${rules.other?.start.source ?? "(?!)"})`,
      `${rules.quoted.before.source}(?<quote>["'\x60])(?<quoted>(?:${route}|${start})${rules.quoted.rest.source})\\k<quote>`,
      `(?<prefix>${route})(?:(?<routeRoot>${routeRoot})${rootEnd}|(?:${pathPrefix.source})?(?=${pathCharacter.source}))`,
      `(?<authority>${urlStart.source}${host})(?=/)(?:${authorityDrive.source})?(?<authorityRoot>${hostRoot})${rootEnd}`,
      `(?<url>${rules.url.source})`,
      `(?=${start})(?<bareRoot>${root})${rootEnd}|${start}`,
    ].join("|"),
    "giu",
  );
}
