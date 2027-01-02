import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";

import type { ModulePaths } from "./module-paths.js";
import { inside, logical } from "./path-scope.js";
import { filename, options } from "./postcss-read-options.js";
import { packageName } from "./specifier.js";
import type { SetupRecord } from "./vite-setup-record.js";

const active = new AsyncLocalStorage<{
  paths: ModulePaths;
  record?: SetupRecord;
}>();
let installed = false;

/** Let Storybook's addon lookup probe the same installation as native imports. */
export async function withStorybookFiles<T>(
  paths: ModulePaths,
  record: SetupRecord,
  run: () => Promise<T>,
): Promise<T> {
  installHooks();
  const scope: { paths: ModulePaths; record?: SetupRecord } = { paths, record };
  try {
    return await active.run(scope, run);
  } finally {
    delete scope.record;
  }
}

/**
 * Run a lookup or a record of Mokly itself with the files of the disk. A read in `run` is no read
 * of Storybook, so the setup can still write the file.
 */
export function withNativeFiles<T>(run: () => T): T {
  return active.exit(run);
}

function installHooks() {
  if (installed) return;
  installed = true;
  const { statSync, lstatSync, realpathSync, readFileSync, existsSync } = fs;
  const selected = (request: unknown) => {
    const scope = active.getStore();
    const file = scope?.record && filename(request);
    return file ? installedPath(scope.paths, file, existsSync) : undefined;
  };
  const forward =
    (read: (...args: never[]) => unknown) =>
    (...args: unknown[]): unknown =>
      Reflect.apply(read, fs, [selected(args[0]) ?? args[0], ...args.slice(1)]);
  Object.defineProperty(fs, "statSync", { value: forward(statSync) });
  Object.defineProperty(fs, "lstatSync", { value: forward(lstatSync) });
  Object.defineProperty(fs, "existsSync", { value: forward(existsSync) });
  Object.defineProperty(fs, "realpathSync", {
    value: Object.assign(forward(realpathSync), {
      native: realpathSync.native,
    }),
  });
  Object.defineProperty(fs, "readFileSync", {
    value: (...args: unknown[]): unknown => {
      const scope = active.getStore();
      const file = scope && filename(args[0]);
      const input = file && (selected(file) ?? file);
      const settings = options(args[1]);
      if (
        !scope?.record ||
        !input ||
        !settings ||
        /^\.env(?:\.|$)/.test(path.basename(input)) ||
        !(
          scope.paths.repositoryOwned(input) ||
          scope.paths.dependencyDirectory(input)
        )
      )
        return Reflect.apply(readFileSync, fs, [
          input || args[0],
          ...args.slice(1),
        ]);
      const bytes: unknown = Reflect.apply(readFileSync, fs, [
        input,
        settings.raw,
      ]);
      if (!Buffer.isBuffer(bytes)) return bytes;
      const canonical = realpathSync.native(input);
      if (
        scope.paths.repositoryOwned(canonical) ||
        scope.paths.dependencyDirectory(canonical)
      )
        scope.record.read(
          input,
          createHash("sha256").update(bytes).digest("hex"),
        );
      return settings.encoding ? bytes.toString(settings.encoding) : bytes;
    },
  });
  syncBuiltinESMExports();
}

function installedPath(
  paths: ModulePaths,
  file: string,
  exists: typeof fs.existsSync,
) {
  if (!inside(paths.sourceRoot, file)) return;
  const parts = logical(paths.sourceRoot, file).split("/");
  const index = parts.indexOf("node_modules");
  if (index === -1) return;
  const root = path.join(
    paths.dependencyRoot ?? paths.sourceRoot,
    ...parts.slice(0, index + 1),
  );
  const suffix = parts.slice(index + 1);
  const name = packageName(suffix.join("/"));
  const primary = path.join(root, ...suffix);
  if (index !== 0 || !name || exists(path.join(root, name))) return primary;
  const fallback = paths.dependencyRoots.find((candidate) =>
    exists(path.join(candidate, name)),
  );
  return fallback ? path.join(fallback, ...suffix) : primary;
}
