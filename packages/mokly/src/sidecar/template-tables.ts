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
const row = /^ +("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'): \(\) => /;

/** The names of one pattern of a module, or none when the code gives no clear answer. */
type Names = readonly string[] | undefined;

/**
 * The names that each template import can reach, from the tables in the compiled code.
 * The metafile holds only the pattern, and the disk can change after esbuild read it.
 */
export class TemplateTables {
  #tables: ReadonlyMap<string, Names> | undefined;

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
  ): { names: Names } | undefined {
    this.#tables ??= readTables(
      this.compiled.outputFiles?.[0]?.text ?? "",
      (name) => this.#file(name, loaded),
    );
    const key = tableKey(pattern, importer);
    return this.#tables.has(key) ? { names: this.#tables.get(key) } : undefined;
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
  const tables = new Map<string, Names>();
  for (const { 0: line, 1: pattern, 2: module, index } of code.matchAll(
    heading,
  )) {
    const text = quoted(pattern!);
    if (text === undefined) continue;
    table.lastIndex = index + line.length;
    const found = table.exec(code);
    const names = found ? rows(found[1]) : undefined;
    const key = tableKey(text, file(module!));
    const agrees =
      !tables.has(key) ||
      JSON.stringify(tables.get(key)) === JSON.stringify(names);
    tables.set(key, agrees ? names : undefined);
  }
  return tables;
}

function rows(body: string | undefined): Names {
  const names: string[] = [];
  for (const line of body?.split("\n") ?? []) {
    const name = quoted(row.exec(line)?.[1] ?? "");
    if (name === undefined) return undefined;
    names.push(name);
  }
  return names;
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
