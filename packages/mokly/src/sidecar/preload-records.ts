/** What a trial of the modules of `NODE_OPTIONS` tells the core about the files that they load. */
import { writeSync } from "node:fs";
import path from "node:path";

import { addressFile } from "./preload-packages.js";

/** The core gives this variable to the trial alone. */
const variable = "MOKLY_PRELOAD_RECORDS";
const known = new Set<string>();

/** Whether this thread belongs to the trial. Its child processes inherit the variable too. */
export function records(first = false): boolean {
  const id = String(process.pid);
  if (first && process.env[variable] === "trial") process.env[variable] = id;
  return process.env[variable] === id;
}

/** Tell a file by its path or its address. The core keeps only the ones that exist. */
export function recordFile(name: unknown): void {
  const text = name instanceof URL ? name.href : String(name);
  const file = addressFile(text) ?? text;
  if (typeof name === "number" || !name || known.has(file)) return;
  if (/^[a-z][a-z\d+.-]+:/i.test(file)) return;
  known.add(file);
  write(path.resolve(file));
}

/** Tell that the modules can load other files too. */
export function recordUnknown(): void {
  write(null);
}

/** Write one line at once, because another thread can write too. */
function write(file: string | null): void {
  const line = `\n\x1e${JSON.stringify(file)}\n`;
  for (;;)
    try {
      writeSync(1, line);
      return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EAGAIN") throw error;
    }
}
