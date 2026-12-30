import path from "node:path";

import { parseExpression } from "@babel/parser";
import type { BuildResult } from "esbuild";

import { moduleFile } from "./module-files.js";

/** The comment of esbuild above the table of a template import. */
const heading = /^\/\/ (?:import|require)\((".*")\) in (.+)\n/gm;
/**
 * The table below it. A module that loads later has it in a function. esbuild adds a number to the
 * name of a helper that the code of the author also uses.
 */
const table =
  /(?:var \S+ = __glob\d*|var \S+;\nvar \S+ = __esm\d*\(\{\n {2}.+\(\) \{\n {4}\S+ = __glob\d*)\(\{(?:\n([^]*?)\n *)?\}\);\n/y;
const row = /^ +("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'): \(\) => (.*)/;
/**
 * The function that runs a module, and the name of that module. A row of a table calls it. A name
 * that is an identifier has no quotes.
 */
const runner =
  /^var (\S+) = __(?:esm|commonJS)\d*\(\{\n {2}(?:async )?([\w$]+|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\(/gm;
const call = /[\w$]+(?=\(\))/g;

/** The names of one pattern of a module, or none when the code gives no clear answer. */
type Names = readonly string[] | undefined;

/** What the tables of one pattern of a module say. */
interface Table {
  names: Names;
  /** The path at which esbuild found the module of each name, as far as the code gives it. */
  modules: ReadonlyMap<string, string>;
}

/**
 * The names that each template import can reach, from the tables in the compiled code.
 * The metafile holds only the pattern, and the disk can change after esbuild read it.
 */
export class TemplateTables {
  #tables: ReadonlyMap<string, Table> | undefined;

  /** The code names each module by its path from `directory`. */
  constructor(
    private readonly compiled: Pick<BuildResult, "outputFiles">,
    private readonly directory: string,
  ) {}

  /**
   * The names for a pattern of the module that esbuild found at `importer`, for each table.
   * `loaded` has each path at which esbuild found a file.
   */
  names(
    importer: string,
    pattern: string,
    loaded: Pick<ReadonlySet<string>, "has">,
  ): Table | undefined {
    this.#tables ??= readTables(
      this.compiled.outputFiles?.[0]?.text ?? "",
      (name) => this.#file(name, loaded),
    );
    return this.#tables.get(tableKey(pattern, importer));
  }

  /** The suffix of an import can hold a path, so only the name before it becomes a path. */
  #file(name: string, loaded: Pick<ReadonlySet<string>, "has">): string {
    const file = (text: string) => path.resolve(this.directory, text);
    return file(moduleFile(name, { has: (text) => loaded.has(file(text)) }));
  }
}

function tableKey(pattern: string, file: string): string {
  return JSON.stringify([pattern, file]);
}

/**
 * An `import()` and a `require()` of one pattern have a table each, as have two modules of one
 * file, and a text of the author can look like a table. All tables of a pattern must agree.
 */
function readTables(code: string, file: (module: string) => string) {
  const tables = new Map<string, Table>();
  let runs: ReadonlyMap<string, string> | undefined;
  for (const { 0: line, 1: pattern, 2: module, index } of code.matchAll(
    heading,
  )) {
    const text = quoted(pattern!);
    if (text === undefined) continue;
    table.lastIndex = index + line.length;
    const found = table.exec(code);
    runs ??= runners(code, file);
    const next = found ? rows(found[1], runs) : unclear;
    const key = tableKey(text, file(module!));
    const known = tables.get(key);
    tables.set(key, !known || sameTable(known, next) ? next : unclear);
  }
  return tables;
}

const unclear: Table = { names: undefined, modules: new Map() };

function sameTable(one: Table, other: Table): boolean {
  const text = ({ names, modules }: Table) =>
    JSON.stringify([names, [...modules]]);
  return text(one) === text(other);
}

/** The path of the module that each function runs. A text of the author can name one again. */
function runners(code: string, file: (module: string) => string) {
  const runs = new Map<string, string>();
  const twice = new Set<string>();
  for (const [, name, module] of code.matchAll(runner)) {
    if (runs.has(name!)) twice.add(name!);
    const text = /^["']/.test(module!) ? quoted(module!) : module;
    if (text !== undefined) runs.set(name!, file(text));
  }
  for (const name of twice) runs.delete(name);
  return runs;
}

function rows(
  body: string | undefined,
  runs: ReadonlyMap<string, string>,
): Table {
  const names: string[] = [];
  const modules = new Map<string, string>();
  for (const line of body?.split("\n") ?? []) {
    const [, text = "", loads = ""] = row.exec(line) ?? [];
    const name = quoted(text);
    if (name === undefined) return unclear;
    names.push(name);
    const [module, ...others] = (loads.match(call) ?? []).flatMap(
      (called) => runs.get(called) ?? [],
    );
    if (module !== undefined && !others.length) modules.set(name, module);
  }
  return { names, modules };
}

/** The value of a string literal. */
function quoted(text: string): string | undefined {
  try {
    const literal = parseExpression(text);
    return literal.type === "StringLiteral" ? literal.value : undefined;
  } catch {
    return undefined;
  }
}
