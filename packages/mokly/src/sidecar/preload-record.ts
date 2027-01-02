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
import { isInternalThread, isMainThread } from "node:worker_threads";

import { recordFile, recordUnknown, records } from "./preload-records.js";

type Method = (this: unknown, ...args: unknown[]) => unknown;

if (records(isMainThread)) {
  recordReads();
  recordPrograms();
  recordLookups();
  syncBuiltinESMExports();
}

/** Call `observe` with the arguments of a method before it runs. */
function observe(
  target: object,
  name: string,
  before: (...args: unknown[]) => void,
): void {
  const native = Reflect.get(target, name) as Method;
  Reflect.set(
    target,
    name,
    new Proxy(native, {
      apply(method, self, args: unknown[]) {
        before(...args);
        return Reflect.apply(method, self, args);
      },
    }),
  );
}

function recordReads(): void {
  for (const target of [fs, promises]) {
    for (const name of ["readFile", "readFileSync", "createReadStream"])
      if (name in target) observe(target, name, recordFile);
    for (const name of ["open", "openSync"])
      if (name in target)
        observe(target, name, (file, flags) => {
          if (typeof flags !== "string" || flags.startsWith("r"))
            recordFile(file);
        });
  }
}

/** Nobody knows which files another Node process loads. */
function recordPrograms(): void {
  const node = /(?:^|[\s"'\\/])node(?:\.exe)?(?:$|["'\s])/i;
  const record = (...command: unknown[]) => {
    const parts = command.flat().filter((part) => typeof part === "string");
    if (parts.some((part) => part === process.execPath || node.test(part)))
      recordUnknown();
  };
  observe(ChildProcess.prototype, "spawn", (options) => {
    const { file, args } = options as { file?: unknown; args?: unknown };
    record(file, args);
  });
  for (const name of ["spawnSync", "execFileSync", "execSync"])
    observe(childProcess, name, record);
}

function recordLookups(): void {
  const resolve: ResolveHookSync = (specifier, context, next) => {
    const found = next(specifier, context);
    recordFile(found.url);
    // A hook of the project can load a file without a lookup.
    recordFile(context.parentURL);
    return found;
  };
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
