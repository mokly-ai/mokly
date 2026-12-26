import fs from "node:fs";
import path from "node:path";

import { jsonObject, parseJson } from "./config-json.js";
import type { LayoutFact } from "./layout-facts.js";
import { regularFile } from "./pnp-files.js";

/** What a configuration file gives to the compiler options of a module. */
interface CompilerSettings {
  text: string;
  /** Whether the file itself holds an option. */
  options: boolean;
}

/** The fields that select a configuration, and those of a package that an `extends` names. */
const selectors = [
  "extends",
  "references",
  "files",
  "include",
  "exclude",
  "exports",
  "tsconfig",
];
/** Only the workspace source rule reads these options, and it sees their edits itself. */
const layoutOptions = new Set(["outDir", "rootDir"]);

/**
 * The compiler options that Vite can keep for the life of its server. Vite reads
 * the files that a `tsconfig.json` extends once, and it has no method to read
 * them again. So an edit that changes an option needs a fresh worker.
 */
export class ViteCompilerOptions {
  private settings = new Map<string, CompilerSettings | undefined>();

  /** Add the files that the layout lookups of a request read. */
  add(layouts: Iterable<LayoutFact>): void {
    for (const fact of layouts)
      if (fact.kind === "content" && !this.settings.has(fact.file))
        this.settings.set(fact.file, undefined);
  }

  /**
   * Take the state at the end of a request. A plugin can write such a file in each
   * request, and each write would otherwise start a fresh worker.
   */
  settle(): void {
    this.settings = this.current();
  }

  /** Whether an edit since the last request changed an option. */
  get changed(): boolean {
    return described(this.settings) !== described(this.current());
  }

  /** A file that cannot be read keeps its last state, so it fails no request. */
  private current(): Map<string, CompilerSettings | undefined> {
    return new Map(
      [...this.settings].map(([file, last]) => {
        try {
          return [file, regularFile(file) ? compilerSettings(file) : undefined];
        } catch {
          return [file, last];
        }
      }),
    );
  }
}

/** Without any option, a new file that gives none changes nothing. */
function described(
  settings: ReadonlyMap<string, CompilerSettings | undefined>,
): string {
  const values = [...settings.values()];
  const absent = values.some((value) => value?.options) ? null : "{}";
  return JSON.stringify(values.map((value) => value?.text ?? absent));
}

function compilerSettings(file: string): CompilerSettings {
  const text = fs.readFileSync(file, "utf8");
  let json: unknown;
  try {
    json = parseJson(text);
  } catch {
    return { text, options: true };
  }
  if (!jsonObject(json)) return { text, options: true };
  const compilerOptions = Object.entries(
    jsonObject(json.compilerOptions) ? json.compilerOptions : {},
  )
    .filter(([name]) => !layoutOptions.has(name))
    .sort(([left], [right]) => (left < right ? -1 : 1));
  const options = compilerOptions.length > 0;
  const selected = selectors.flatMap((name) =>
    json[name] === undefined ? [] : [[name, json[name]]],
  );
  return {
    text: JSON.stringify({
      ...Object.fromEntries(selected),
      // Vite resolves these paths from the real folder of the file.
      ...(selected.length && {
        folder: path.dirname(fs.realpathSync.native(file)),
      }),
      ...(options && { compilerOptions: Object.fromEntries(compilerOptions) }),
    }),
    options,
  };
}
