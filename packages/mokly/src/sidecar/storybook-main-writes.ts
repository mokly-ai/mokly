import childProcess from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { subscribe } from "node:diagnostics_channel";
import fs from "node:fs";
import promises from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import workerThreads from "node:worker_threads";

import { filename } from "./postcss-read-options.js";

/** The calls of `fs` that change a path, with the place of each path among their arguments. */
const writers = {
  appendFile: [0],
  copyFile: [1],
  cp: [1],
  link: [1],
  lutimes: [0],
  rename: [0, 1],
  rm: [0],
  rmdir: [0],
  symlink: [1],
  truncate: [0],
  unlink: [0],
  utimes: [0],
  writeFile: [0],
} as const;

/**
 * Give each path that a later `fs` call changes to `onWrite`, before the call
 * runs. `observeDescriptors` sees the files that a call opens for writing.
 */
export function observeWrites(onWrite: (file: string) => void): void {
  for (const [name, places] of Object.entries(writers))
    for (const [target, method] of [
      [fs, name],
      [fs, `${name}Sync`],
      [promises, name],
    ] as const) {
      const original: unknown = Reflect.get(target, method);
      if (typeof original !== "function") continue;
      Reflect.set(target, method, function (...args: unknown[]): unknown {
        for (const place of places) {
          const file = filename(args[place]);
          if (file !== undefined) onWrite(file);
        }
        return Reflect.apply(original, target, args);
      });
    }
  syncBuiltinESMExports();
}

/**
 * Tell when this thread starts and ends another process or thread, whose writes
 * no observer here sees. A thread ends with this one, so only its start counts.
 */
export function observeHelpers(onHelper: (running: boolean) => void): void {
  subscribe("child_process", (message) => {
    onHelper(true);
    const { process: child } = message as { process: ChildProcess };
    child.once("exit", () => onHelper(false));
  });
  // The channel of `node:worker_threads` also names the loader thread of Node itself.
  const { Worker } = workerThreads;
  workerThreads.Worker = class extends Worker {
    constructor(...args: ConstructorParameters<typeof Worker>) {
      super(...args);
      onHelper(true);
      onHelper(false);
    }
  };
  for (const name of ["execFileSync", "execSync", "spawnSync"] as const) {
    const original: unknown = childProcess[name];
    Reflect.set(childProcess, name, (...args: unknown[]): unknown => {
      onHelper(true);
      try {
        return Reflect.apply(original as () => unknown, childProcess, args);
      } finally {
        onHelper(false);
      }
    });
  }
  syncBuiltinESMExports();
}
