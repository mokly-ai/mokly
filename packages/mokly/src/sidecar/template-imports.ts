import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

import type { Metafile } from "esbuild";

import type { BaseCopies } from "./base-copies.js";
import { inside, logical } from "./path-scope.js";
import type { TemplateTables } from "./template-tables.js";

/** The native call gives the letter case of the disk. */
const nativeRealpath = promisify(fs.realpath.native);
const realpath = promisify(fs.realpath);

type Edge = Metafile["inputs"][string]["imports"][number];

/** The loaded files that each template import matches, by its edge of the metafile. */
export type MatchedFiles = ReadonlyMap<Edge, readonly string[]>;

/** The names that lead a template import to a file at another path, by the importing module. */
export type LinkedNames = Map<string, Array<[name: string, file: string]>>;

/** The rule for a path below the folder that a lookup starts from. */
export interface TemplatePattern {
  expression: string;
  /** Whether the lookup also reads the folders below. */
  nested: boolean;
}

/** One lookup of a template import, with the loaded files that it matched. */
export interface TemplateLookup extends TemplatePattern {
  /** The folder where the lookup starts, as the import writes it. */
  written: string;
  /** Its real path. */
  directory: string;
  files: string[];
  /** Each of the files that is a link, with the path that esbuild loaded for it. */
  links: Array<[name: string, at: string]>;
}

/**
 * Lead each template import, such as ``import(`./locale/${name}.js`)``, to its files.
 * esbuild gives it one external edge with the pattern, such as `./locale/**\/*.js`.
 */
export async function matchedFiles(
  metafile: Metafile,
  copies: BaseCopies,
  lookups: TemplateLookup[] = [],
  tables?: TemplateTables,
  linked: LinkedNames = new Map(),
): Promise<MatchedFiles> {
  const matched = new Map<Edge, readonly string[]>();
  const read = new Folders();
  let found: Map<string, string> | undefined;
  for (const [importer, { imports }] of Object.entries(metafile.inputs))
    for (const edge of imports) {
      if (!edge.external || !/^\.\.?[\\/].*\*/s.test(edge.path)) continue;
      found ??= foundFiles(metafile, copies);
      const { prefix, ...pattern } = templatePattern(edge.path);
      const listed = await listedFiles(
        edge.path,
        importer,
        found,
        copies,
        tables,
      );
      if (listed) {
        matched.set(edge, inOrder(listed.files));
        lookups.push(...listed.lookups);
        const others = linked.get(importer) ?? [];
        if (listed.linked.length)
          linked.set(importer, [...others, ...listed.linked]);
        continue;
      }
      const files = new Map<string, string>();
      const copied = [...copies.values()].includes(importer);
      for (const [at, file] of found) {
        if (file !== importer) continue;
        const written = path.resolve(path.dirname(at), prefix);
        const directory = await real(written);
        const names = await match(directory, pattern, found, read);
        for (const [name, at] of names) files.set(name, found.get(at)!);
        // esbuild found the importer of a copy in the other folder.
        if (!copied || at !== importer)
          lookups.push({
            written,
            directory,
            ...pattern,
            files: [...names.keys()],
            links: linksBelow(directory, names),
          });
      }
      matched.set(edge, inOrder(files));
    }
  return matched;
}

/** The files in the order of the names, without the later names of a file. */
function inOrder(files: ReadonlyMap<string, string>): string[] {
  const names = [...files.keys()].sort();
  return [...new Set(names.map((name) => files.get(name)!))];
}

/**
 * The files of the names that esbuild lists for a pattern, or none without a clear table. The disk
 * can change after esbuild read it, so that a name leads to no module. Such a name gets an empty
 * path, and the lookup records a name that no file can have. So no reuse check accepts it. A name
 * that the table leads to another module than the disk does gets the same record.
 */
async function listedFiles(
  text: string,
  importer: string,
  found: ReadonlyMap<string, string>,
  copies: BaseCopies,
  tables: TemplateTables | undefined,
) {
  const { prefix, ...pattern } = templatePattern(text);
  const matches = new RegExp(pattern.expression);
  const files = new Map<string, string>();
  const linked: Array<[name: string, file: string]> = [];
  const lookups: TemplateLookup[] = [];
  for (const [place, module] of found) {
    const table =
      module === importer ? tables?.names(place, text, found) : undefined;
    if (!table) continue;
    const below = table.names?.map((name) => name.slice(prefix.length));
    if (
      !below?.every((name) => matches.test(name)) ||
      !table.names?.every((name) => name.startsWith(prefix))
    )
      return undefined;
    const written = path.resolve(path.dirname(place), prefix);
    const directory = await real(written);
    const recorded: string[] = [];
    const reached = new Map<string, string>();
    for (const name of below) {
      const named = path.join(directory, name);
      const at = found.has(named) ? named : await real(named);
      const loaded = table.modules.get(prefix + name) ?? at;
      const file = at === loaded ? found.get(at) : undefined;
      recorded.push(file === undefined ? `${name}/` : name);
      if (file !== undefined) {
        files.set(name, file);
        reached.set(name, at);
      }
      if (file === undefined) linked.push([prefix + name, ""]);
      else if (path.join(written, name) !== at || copies.linked.has(at))
        linked.push([prefix + name, file]);
    }
    lookups.push({
      written,
      directory,
      ...pattern,
      files: recorded,
      links: linksBelow(directory, reached),
    });
  }
  return lookups.length ? { files, linked, lookups } : undefined;
}

/** The names that lead to a file at another path. */
function linksBelow(
  directory: string,
  names: ReadonlyMap<string, string>,
): Array<[name: string, at: string]> {
  return [...names].filter(([name, at]) => path.join(directory, name) !== at);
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
function templatePattern(text: string): TemplatePattern & { prefix: string } {
  const prefix = /^[^*]*[\\/]/.exec(text)![0];
  const rest = text.slice(prefix.length);
  let expression = "";
  let nested = false;
  let globstar = false;
  let last = 0;
  for (const star of rest.matchAll(/\*+/g)) {
    const end = star.index + star[0].length;
    expression += literal(rest.slice(last, star.index), globstar);
    globstar =
      star[0].length > 1 &&
      /^$|[\\/]/.test(rest.charAt(star.index - 1)) &&
      /^$|[\\/]/.test(rest.charAt(end));
    expression += globstar ? "(?:[^/]*(?:/|$))*" : "[^/]*";
    nested ||= globstar;
    last = end;
  }
  expression += literal(rest.slice(last), globstar);
  return { prefix, expression: `^${expression}$`, nested };
}

function literal(text: string, globstar: boolean): string {
  return (globstar ? text.replace(/^[\\/]/, "") : text).replace(
    /[\\^$.*+?()[\]{}|]/g,
    "\\$&",
  );
}

/** The entries of each folder that a pattern reads. */
class Folders {
  readonly #entries = new Map<string, Promise<fs.Dirent[]>>();

  entries(folder: string): Promise<fs.Dirent[]> {
    let entries = this.#entries.get(folder);
    if (!entries) {
      entries = fs.promises
        .readdir(folder, { withFileTypes: true })
        .catch(() => []);
      this.#entries.set(folder, entries);
    }
    return entries;
  }
}

/** Each entry that a pattern matches, by its path below the folder. A folder is no match. */
export async function matchedEntries(
  directory: string,
  { expression, nested }: TemplatePattern,
  read = new Folders(),
  skipped: (folder: string) => boolean = () => false,
): Promise<Array<[string, fs.Dirent]>> {
  const matches = new RegExp(expression);
  const matched: Array<[string, fs.Dirent]> = [];
  const visit = async (folder: string): Promise<void> => {
    // One read at a time leaves the file threads to the other requests.
    for (const entry of await read.entries(path.resolve(directory, folder))) {
      const name = folder + entry.name;
      if (!entry.isDirectory()) {
        if (matches.test(name)) matched.push([name, entry]);
      } else if (nested && !skipped(entry.name)) await visit(`${name}/`);
    }
  };
  await visit("");
  return matched;
}

/**
 * The path of each file that a pattern matches. A file below the folder has its own path. A linked
 * file has the path of its target.
 */
async function match(
  directory: string,
  pattern: TemplatePattern,
  found: ReadonlyMap<string, string>,
  read: Folders,
): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  const matches = new RegExp(pattern.expression);
  const add = (name: string, at: string) => {
    if (found.has(at)) files.set(name, at);
  };
  for (const at of found.keys()) {
    if (!inside(directory, at)) continue;
    const name = logical(directory, at);
    if ((pattern.nested || !name.includes("/")) && matches.test(name))
      add(name, at);
  }
  for (const [name, entry] of await matchedEntries(directory, pattern, read))
    if (entry.isSymbolicLink())
      add(name, await real(path.join(directory, name)));
  return files;
}

/**
 * esbuild also follows the links and keeps the letter case of the import. Only the native call
 * applies a `..` in a link to the folder that the names before it lead to.
 */
async function real(file: string): Promise<string> {
  const native = await nativeRealpath(file).catch(() => file);
  const written = await realpath(file).catch(() => native);
  if (written === native) return written;
  const same = (await nativeRealpath(written).catch(() => written)) === native;
  return same ? written : native;
}
