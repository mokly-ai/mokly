import fs from "node:fs/promises";
import path from "node:path";

import type { Metafile } from "esbuild";

import type { BaseCopies } from "./base-copies.js";
import { inside, logical } from "./path-scope.js";

type Edge = Metafile["inputs"][string]["imports"][number];

/** The loaded files that each template import matches, by its edge of the metafile. */
export type MatchedFiles = ReadonlyMap<Edge, readonly string[]>;

interface Pattern {
  /** The leading folders, which the lookup starts from. */
  prefix: string;
  expression: RegExp;
  folders: boolean;
}

/**
 * Lead each template import, such as ``import(`./locale/${name}.js`)``, to its files.
 * esbuild gives it one external edge with the pattern, such as `./locale/**\/*.js`.
 */
export async function matchedFiles(
  metafile: Metafile,
  copies: BaseCopies,
): Promise<MatchedFiles> {
  const matched = new Map<Edge, readonly string[]>();
  let found: Map<string, string> | undefined;
  for (const [importer, { imports }] of Object.entries(metafile.inputs))
    for (const edge of imports) {
      if (!edge.external || !/^\.\.?[\\/].*\*/s.test(edge.path)) continue;
      found ??= foundFiles(metafile, copies);
      const pattern = templatePattern(edge.path);
      const files = new Map<string, string>();
      for (const [at, file] of found)
        if (file === importer)
          await match(path.dirname(at), pattern, found, files);
      const names = [...files.keys()].sort();
      matched.set(edge, [...new Set(names.map((name) => files.get(name)!))]);
    }
  return matched;
}

/** The module of each path at which esbuild found a file. */
function foundFiles(metafile: Metafile, copies: BaseCopies) {
  const found = new Map<string, string>();
  for (const file of Object.keys(metafile.inputs))
    if (path.isAbsolute(file)) found.set(file, file);
  for (const [at, file] of copies) if (found.has(file)) found.set(at, file);
  return found;
}

/** The rules of `ResolveGlob` in the resolver of esbuild. */
function templatePattern(text: string): Pattern {
  let expression = "";
  let folders = false;
  let globstar = false;
  let last = 0;
  for (const star of text.matchAll(/\*+/g)) {
    const end = star.index + star[0].length;
    expression += literal(text.slice(last, star.index), globstar);
    globstar =
      star[0].length > 1 &&
      /^$|[\\/]/.test(text.charAt(star.index - 1)) &&
      /^$|[\\/]/.test(text.charAt(end));
    expression += globstar ? "(?:[^/]*(?:/|$))*" : "[^/]*";
    folders ||= globstar;
    last = end;
  }
  expression += literal(text.slice(last), globstar);
  return {
    prefix: /^[^*]*[\\/]/.exec(text)![0],
    expression: new RegExp(`^${expression}$`),
    folders,
  };
}

function literal(text: string, globstar: boolean): string {
  return (globstar ? text.replace(/^[\\/]/, "") : text).replace(
    /[\\^$.*+?()[\]{}|]/g,
    "\\$&",
  );
}

/** A file below the folder has its own path. A linked file has the path of its target. */
async function match(
  directory: string,
  { prefix, expression, folders }: Pattern,
  found: ReadonlyMap<string, string>,
  files: Map<string, string>,
): Promise<void> {
  const start = await real(path.join(directory, prefix));
  const add = (name: string, at: string) => {
    const file = found.get(at);
    if (file !== undefined && expression.test(prefix + name))
      files.set(prefix + name, file);
  };
  for (const at of found.keys()) {
    if (!inside(start, at)) continue;
    const name = logical(start, at);
    if (folders || !name.includes("/")) add(name, at);
  }
  const visit = async (folder: string): Promise<void> => {
    const entries = await fs
      .readdir(path.join(start, folder), { withFileTypes: true })
      .catch(() => []);
    for (const entry of entries) {
      const name = folder + entry.name;
      if (entry.isSymbolicLink()) add(name, await real(path.join(start, name)));
      else if (folders && entry.isDirectory()) await visit(`${name}/`);
    }
  };
  await visit("");
}

function real(file: string): Promise<string> {
  return fs.realpath(file).catch(() => file);
}
