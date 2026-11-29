import fs from "node:fs";
import { registerHooks, syncBuiltinESMExports } from "node:module";
import type { ResolveHookSync } from "node:module";
import path from "node:path";

import { inside } from "./path-scope.js";
import { filename } from "./postcss-read-options.js";
import { resolveStorybookNextIo } from "./storybook-vite-next-io.js";

let installed = false;
const telemetryAdapters = new Map<string, string>();
const configuredCaches = new Set<string>();

/** Install the I/O policy before any request can load Storybook in this thread. */
export function withStorybookIo<T>(run: () => T): T {
  if (!installed) installHooks();
  return run();
}

function installHooks(): void {
  installed = true;
  registerHooks({ resolve: resolveStorybookIo });
  const ignoreCacheWrite =
    (write: (...args: never[]) => unknown, empty?: Promise<void>) =>
    (...args: unknown[]): unknown =>
      storybookCachePath(args[0]) ? empty : Reflect.apply(write, fs, args);
  Object.defineProperties(fs, {
    mkdirSync: { value: ignoreCacheWrite(fs.mkdirSync) },
    rmSync: { value: ignoreCacheWrite(fs.rmSync) },
    writeFileSync: { value: ignoreCacheWrite(fs.writeFileSync) },
  });
  const done = Promise.resolve();
  Object.defineProperties(fs.promises, {
    mkdir: { value: ignoreCacheWrite(fs.promises.mkdir, done) },
    rm: { value: ignoreCacheWrite(fs.promises.rm, done) },
    writeFile: { value: ignoreCacheWrite(fs.promises.writeFile, done) },
  });
  syncBuiltinESMExports();
}

const resolveStorybookIo: ResolveHookSync = (specifier, context, next) => {
  const resolved = resolveStorybookNextIo(specifier, context, next);
  if (
    !resolved.url.startsWith("file:") ||
    (specifier !== "storybook/internal/telemetry" &&
      !resolved.url.endsWith("/storybook/dist/telemetry/index.js")) ||
    Array.from(context.conditions).includes("require")
  )
    return resolved;

  let adapter = telemetryAdapters.get(resolved.url);
  if (adapter && context.parentURL === adapter) return resolved;
  if (!adapter) {
    const original = JSON.stringify(resolved.url);
    const source = `
      export * from ${original};
      import { setTelemetryEnabled as set } from ${original};
      void set(false);
      export async function telemetry() {}
      export function setTelemetryEnabled() { return set(false); }
    `;
    adapter = `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
    telemetryAdapters.set(resolved.url, adapter);
  }
  return { url: adapter, format: "module", shortCircuit: true };
};

function storybookCachePath(request: unknown): boolean {
  const file = filename(request);
  if (!file) return false;
  if (/[/\\]node_modules[/\\]\.cache[/\\]storybook(?:[/\\]|$)/.test(file))
    return true;
  const configured = process.env.CACHE_DIR;
  if (configured && !/^(?:1|0|true|false)$/.test(configured)) {
    const directory = path.resolve(configured, "storybook");
    if (inside(directory, file)) configuredCaches.add(directory);
  }
  return [...configuredCaches].some((directory) => inside(directory, file));
}
