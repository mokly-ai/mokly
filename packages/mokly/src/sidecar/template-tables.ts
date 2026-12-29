import path from "node:path";

import { parseExpression } from "@babel/parser";
import type { BuildResult } from "esbuild";

/** A table that esbuild writes for a template import, below a comment with its pattern. */
const written =
  /^\/\/ (?:import|require)\((".*")\) in (.+)\nvar \S+ = __glob\(\{(?:\n([^]*?)\n)?\}\);$/gm;
const row = /^ {2}("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'): \(\) => /;

/**
 * The names that each template import can reach, from the tables in the compiled code.
 * The metafile holds only the pattern, and the disk can change after esbuild read it.
 */
export class TemplateTables {
  #tables: Map<string, readonly string[] | undefined> | undefined;

  /** The code names each module by its path from `directory`. */
  constructor(
    private readonly compiled: Pick<BuildResult, "outputFiles">,
    private readonly directory: string,
  ) {}

  /** The names for a pattern of the module at `importer`, or none without one clear table. */
  names(importer: string, pattern: string): readonly string[] | undefined {
    this.#tables ??= readTables(this.compiled.outputFiles?.[0]?.text ?? "");
    const module = path
      .relative(this.directory, importer)
      .replaceAll(path.sep, "/");
    return this.#tables.get(JSON.stringify([pattern, module]));
  }
}

/**
 * An `import()` and a `require()` of one pattern have a table each, and a text of the author
 * can look like a table. All tables of a pattern must agree.
 */
function readTables(code: string) {
  const tables = new Map<string, readonly string[] | undefined>();
  for (const [, pattern, module, body] of code.matchAll(written)) {
    const text = quoted(pattern!);
    if (text === undefined) continue;
    const key = JSON.stringify([text, module!]);
    const names = body === undefined ? [] : rows(body);
    const agrees =
      !tables.has(key) ||
      JSON.stringify(tables.get(key)) === JSON.stringify(names);
    tables.set(key, agrees ? names : undefined);
  }
  return tables;
}

function rows(body: string): string[] | undefined {
  const names: string[] = [];
  for (const line of body.split("\n")) {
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
