import { realpathSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { types } from "node:util";

import type { Generation } from "./bundle.js";
import {
  pathCharacter,
  pathEnd,
  pathJoin,
  pathPrefix,
  pathStart,
  printedName,
  quotedPathEnd,
  urlStart,
} from "./diagnostic-paths.js";
import { ModulePaths } from "./module-paths.js";
import { inside, logical } from "./path-scope.js";
import { resolutionOptions } from "./resolution.js";

const absolutePath = new RegExp(`^${pathStart.source}`, "iu");
const absolutePrefix = new RegExp(`^${pathPrefix.source}`, "iu");
const urlAuthority = /[^/?#\s"'`<>«»),;]*/;
const urlTail = /[^\s"'`<>«»),;]*/;
const pathBoundary = /(?<![\w./\\-])(?!(?<=<)\/[a-z][\w:-]*\s*>)/;
const vitePrefix = `(?:${urlStart.source}${urlAuthority.source}|${pathBoundary.source})\\/@fs\\/`;
const viteRoute = new RegExp(`^${vitePrefix}`, "iu");
const rootEnd = new RegExp(
  `(?=$|[\\\\/\\s"'\x60<>[\\]«»),;:?#]|${pathJoin.source})`,
);
const authorityDrive = /\/(?=[a-z]:[\\/]|\\\\)/;
const leadingAuthorityDrive = new RegExp(`^${authorityDrive.source}`, "iu");
const joinedDrive = /^[a-z]:[\\/]/iu;
const names = new WeakMap<Generation, ModulePaths>();

interface KnownRoot {
  file: string;
  real: string;
  windows: boolean;
  redact: boolean;
}

export function storyReason(generation: Generation, error: unknown): string {
  const roots = knownRoots(generation);
  const spellings = [...roots.keys()];
  const root = rootPattern(spellings);
  const leadingRoot = new RegExp(`^${root}(?=$|[\\\\/])`, "iu");
  const matcher = pathMatcher(spellings, root);
  return namePaths(thrownText(error)).toWellFormed();

  function namePaths(text: string): string {
    let output = "";
    let index = 0;
    let join = -1;
    for (;;) {
      matcher.lastIndex = index;
      const match = matcher.exec(text);
      if (!match) return output + text.slice(index);
      const [value, quote, quoted, route, viteRoot, authority, authorityRoot] =
        match;
      const [url, bareRoot] = match.slice(7);
      output += text.slice(index, match.index);
      index = match.index + value.length;
      if (quote && quoted) {
        output += quote + nameQuoted(quoted) + quote;
        continue;
      }
      // `C://` starts a URL, except where it joins the path before it.
      const drive =
        match.index === join ? joinedDrive.exec(value)?.[0] : undefined;
      if (url && !drive) {
        output += url;
        continue;
      }
      if (drive) index = match.index + drive.length;
      const known = viteRoot ?? authorityRoot ?? bareRoot;
      if (known === undefined || /[\\/]/u.test(text[index] ?? ""))
        index = pathEnd(text, index);
      join = /[:=|([]/u.test(text[index] ?? "") ? index + 1 : -1;
      const file = text.slice(
        match.index + (route ?? authority ?? "").length,
        index,
      );
      if (route) output += nameVitePath(route, file);
      else if (authority)
        output += `${authority}/${nameLocation(file.replace(leadingAuthorityDrive, ""))}`;
      else output += nameLocation(file);
    }
  }

  /** A quoted path keeps its spaces, and each path joined to it gets its own name. */
  function nameQuoted(value: string): string {
    let output = "";
    for (;;) {
      const prefix = viteRoute.exec(value)?.[0] ?? "";
      const text = value.slice(prefix.length);
      const start = leadingRoot.exec(text) ?? absolutePrefix.exec(text);
      const end = quotedPathEnd(text, start?.[0].length ?? 0);
      const file = text.slice(0, end);
      output += prefix ? nameVitePath(prefix, file) : namePath(file);
      if (end === text.length) return output;
      output += text[end];
      value = text.slice(end + 1);
      if (!absolutePath.test(value) && !viteRoute.test(value))
        return output + namePaths(value);
    }
  }

  function nameVitePath(prefix: string, value: string): string {
    if (!value) return prefix;
    const file = absolutePath.test(value) ? value : `/${value}`;
    return prefix + nameLocation(file);
  }

  function nameLocation(value: string): string {
    const position = /:\d+(?::\d+)?$/u.exec(value);
    const file = position ? value.slice(0, position.index) : value;
    return namePath(file) + (position?.[0] ?? "");
  }

  function namePath(value: string): string {
    try {
      const spelling = leadingRoot.exec(value)?.[0];
      const known =
        spelling === undefined ? undefined : lookupRoot(roots, spelling);
      if (known?.redact) return "…";
      const file = /^file:/iu.test(value)
        ? fileURLToPath(value, { windows: known?.windows ?? path.sep === "\\" })
        : value;
      const canonical = known
        ? known.real + file.slice(known.file.length)
        : file;
      return logicalPath(generation, canonical, known?.real);
    } catch {
      return "…";
    }
  }
}

function thrownText(error: unknown): string {
  try {
    if (types.isNativeError(error))
      return String(error.message ?? "") || String(error.name);
    return String(error);
  } catch {
    return "Unknown error";
  }
}

function knownRoots(generation: Generation): Map<string, KnownRoot> {
  const roots = new Map<string, KnownRoot>();
  const { sourceRoot, moduleResolution } = generation.params;
  for (const root of new Set([
    sourceRoot,
    ...generation.dependencyRoots,
    ...resolutionOptions(sourceRoot, moduleResolution).nodePaths,
    moduleResolution.dependencyRoot,
  ])) {
    if (root !== undefined) add(root, false);
  }
  add(os.homedir(), true);
  add(os.tmpdir(), true);
  return roots;

  function add(root: string, redact: boolean): void {
    const windows = path.sep === "\\" || /^(?:[a-z]:[\\/]|\\\\)/iu.test(root);
    const platform = windows ? path.win32 : path.posix;
    if (!platform.isAbsolute(root)) return;
    const plain = platform.resolve(root);
    const real = path.isAbsolute(plain) ? realPath(plain) : plain;
    for (const file of new Set([plain, real])) {
      if (file === platform.parse(file).root) continue;
      const paths = [file, pathToFileURL(file, { windows }).href];
      if (windows) paths.push(file.replaceAll("\\", "/"));
      for (const spelling of paths) {
        if (!roots.has(spelling))
          roots.set(spelling, { file, real, windows, redact });
      }
    }
  }
}

function lookupRoot(
  roots: Map<string, KnownRoot>,
  spelling: string,
): KnownRoot | undefined {
  const key = spelling.replace(/^file:/iu, "file:");
  const exact = roots.get(key);
  if (exact) return exact;
  const lower = key.toLowerCase();
  return [...roots].find(
    ([alias, root]) => root.windows && alias.toLowerCase() === lower,
  )?.[1];
}

function realPath(file: string): string {
  try {
    return realpathSync(file);
  } catch {
    return file;
  }
}

function rootPattern(roots: string[]): string {
  const spellings = roots
    .toSorted((a, b) => b.length - a.length)
    .map((root) => root.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"));
  return `(?:${spellings.join("|") || "(?!)"})`;
}

/**
 * The start of each path, up to the end of a known root when one starts it, and
 * the whole of each quoted path and each other URL.
 */
function pathMatcher(roots: string[], root: string): RegExp {
  const viteRoots = rootPattern(
    roots.flatMap((root) =>
      root.startsWith("/") ? [root, root.slice(1)] : [root],
    ),
  );
  const quoted = `(["'\x60])((?:${pathStart.source}|${vitePrefix})[^"'\x60\\r\\n]*)\\1`;
  const vite = `(${vitePrefix})(?:(${viteRoots})${rootEnd.source}|(?:${pathPrefix.source})?(?=${pathCharacter.source}))`;
  const emptyAuthority = `(${urlStart.source})(?=/)(?:${authorityDrive.source})?(${root})${rootEnd.source}`;
  const otherUrl = `(${urlStart.source}${urlTail.source})`;
  const bare = `${pathBoundary.source}(?:(${root})${rootEnd.source}|${pathPrefix.source})`;
  return new RegExp(
    [quoted, vite, emptyAuthority, otherUrl, bare].join("|"),
    "giu",
  );
}

function logicalPath(
  generation: Generation,
  file: string,
  knownRoot?: string,
): string {
  if (!path.isAbsolute(file)) return "…";
  try {
    let paths = names.get(generation);
    if (!paths) {
      paths = ModulePaths.createSync(generation.params);
      names.set(generation, paths);
    }
    return printedName(paths.name(file), file);
  } catch {
    const root = knownRoot ?? generation.params.sourceRoot;
    return inside(root, file) ? printedName(logical(root, file), file) : "…";
  }
}
