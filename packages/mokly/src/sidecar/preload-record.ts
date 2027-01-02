/**
 * The `--require` module that the core puts in front of the modules of `NODE_OPTIONS` in the trial of
 * one side. It writes each file that Node finds, and each file that code opens to read it, in this
 * process and in its threads. No process that renders gets it.
 */
import childProcess, { ChildProcess } from "node:child_process";
import fs from "node:fs";
import promises from "node:fs/promises";
import nodeModule, { registerHooks, syncBuiltinESMExports } from "node:module";
import type { ResolveHookSync } from "node:module";
import path from "node:path";
import { isInternalThread } from "node:worker_threads";

import { startsNode } from "./node-programs.js";
import { recordFile, recordUnknown, startRecords } from "./preload-records.js";

type Method = (this: unknown, ...args: unknown[]) => unknown;

const { existsSync } = fs;

if (startRecords()) {
  recordReads();
  recordPrograms();
  recordLookups();
  syncBuiltinESMExports();
}

/** Call `before` with the arguments of a method, and `after` with its result. */
function observe(
  target: object,
  name: string,
  before?: (...args: unknown[]) => void,
  after?: (result: unknown) => void,
): void {
  const native: unknown = Reflect.get(target, name);
  if (typeof native !== "function") return;
  Reflect.set(
    target,
    name,
    new Proxy(native as Method, {
      apply(method, self, args: unknown[]) {
        before?.(...args);
        const result = Reflect.apply(method, self, args);
        after?.(result);
        return result;
      },
    }),
  );
}

function recordReads(): void {
  for (const target of [fs, promises]) {
    for (const name of ["readFile", "readFileSync", "createReadStream"])
      observe(target, name, recordFile);
    for (const name of ["open", "openSync"])
      observe(target, name, (file, flags) => {
        if (typeof flags !== "string" || flags.startsWith("r"))
          recordFile(file);
        keepFree(file, flags);
      });
    for (const name of ["writeFile", "writeFileSync"])
      observe(target, name, (file, _, options) =>
        keepFree(file, (options as { flag?: unknown } | undefined)?.flag),
      );
  }
  observe(process, "loadEnvFile", (file) => recordFile(file ?? ".env"));
}

/**
 * End the trial before it creates a file that must not exist yet, such as a lock. The process that
 * renders creates it.
 */
function keepFree(file: unknown, flags: unknown): void {
  const exclusive =
    typeof flags === "number"
      ? (flags & fs.constants.O_EXCL) !== 0
      : typeof flags === "string" && flags.includes("x");
  if (!exclusive || existsSync(file as string)) return;
  recordUnknown();
  process.exit();
}

/** Nobody knows which files another Node process loads. */
function recordPrograms(): void {
  const record = (parts: unknown[], folder: unknown) => {
    if (startsNode({ parts, folder })) recordUnknown();
  };
  observe(ChildProcess.prototype, "spawn", (options) => {
    const { file, args, cwd } = options as Record<string, unknown>;
    record([file, args], cwd);
  });
  for (const name of ["spawnSync", "execFileSync", "execSync"])
    observe(childProcess, name, (...args) => {
      const options = args.find(
        (arg): arg is { cwd?: unknown } =>
          arg !== null && typeof arg === "object" && !Array.isArray(arg),
      );
      record(args, options?.cwd);
    });
}

function recordLookups(): void {
  const resolve: ResolveHookSync = (specifier, context, next) => {
    const found = next(specifier, context);
    recordFile(found.url);
    // The name can lead through a link, which the address does not show.
    if (/^\.{0,2}\//.test(specifier))
      recordFile(URL.parse(specifier, context.parentURL));
    // A hook of the project can load a file without a lookup.
    recordFile(context.parentURL);
    return found;
  };
  // Before Node 24.15, `require.resolve` runs no hook.
  observe(nodeModule, "_resolveFilename", undefined, (file) => {
    if (path.isAbsolute(String(file))) recordFile(file);
  });
  if (!isInternalThread) registerHooks({ resolve });
  const { registerHooks: native, register } = nodeModule;
  // The last hook runs first, so this one sees the answers of the project.
  nodeModule.registerHooks = (options) => {
    const hooks = native(options);
    if (!isInternalThread) native({ resolve });
    return hooks;
  };
  if (typeof register !== "function" || isInternalThread) return;
  const loader = new URL("./preload-record-loader.js", import.meta.url);
  nodeModule.register = ((...args: Parameters<typeof register>) => {
    register(loader);
    return register(...args);
  }) as typeof register;
}
