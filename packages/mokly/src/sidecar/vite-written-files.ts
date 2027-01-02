import fs from "node:fs";
import promises from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";

import { readOnly } from "./postcss-read-descriptors.js";
import { filename } from "./postcss-read-options.js";

/** The calls of `fs` that give a path new content, with the place of the path. */
const writers = {
  appendFile: 0,
  copyFile: 1,
  cp: 1,
  link: 1,
  open: 0,
  rename: 1,
  writeFile: 0,
} as const;

/** The real path of each file that a call of this process wrote. */
const written = new Set<string>();
const realPath = fs.realpathSync.native;
let observed = false;

/**
 * Whether the code of this process wrote `file`, a real path. No time tells this, because a
 * build in another process can write the file at any moment. Writes of a child process or of
 * native code stay unseen.
 */
export function wroteFile(file: string): boolean {
  return written.has(file);
}

/** Whether the code of this process wrote a file. */
export function wroteFiles(): boolean {
  return written.size > 0;
}

/** Keep the name of each file that a later `fs` call of this process writes. */
export function observeWrittenFiles(): void {
  if (observed) return;
  observed = true;
  for (const [name, place] of Object.entries(writers)) {
    observe(fs, `${name}Sync`, place);
    observe(fs, name, place);
    observe(promises, name, place);
  }
  syncBuiltinESMExports();
}

function observe(target: object, name: string, place: number): void {
  const original = Reflect.get(target, name) as (...args: unknown[]) => unknown;
  const observed = function (this: unknown, ...args: unknown[]): unknown {
    const file = filename(args[place]);
    const source = name.startsWith("cp") ? filename(args[0]) : undefined;
    const done = args.at(-1);
    const flags = typeof args[1] === "function" ? undefined : args[1];
    if (file === undefined || (name.startsWith("open") && readOnly(flags)))
      return Reflect.apply(original, this, args);
    if (typeof done === "function")
      return Reflect.apply(original, this, [
        ...args.slice(0, -1),
        function (this: unknown, ...values: unknown[]): unknown {
          if (!values[0]) keep(file, source);
          return Reflect.apply(done, this, values);
        },
      ]);
    const result = Reflect.apply(original, this, args);
    if (!(result instanceof Promise)) {
      keep(file, source);
      return result;
    }
    return result.then((value: unknown) => {
      keep(file, source);
      return value;
    });
  };
  Object.defineProperty(observed, "name", { value: original.name });
  Reflect.set(target, name, observed);
}

/** Keep `file`, or each file below this folder that the call took from `source`. */
function keep(file: string, source = file): void {
  try {
    const real = realPath(file);
    if (!fs.statSync(source).isDirectory()) written.add(real);
    else
      for (const name of fs.readdirSync(source, { recursive: true }))
        written.add(path.join(real, String(name)));
  } catch {
    // The file is gone again.
  }
}
