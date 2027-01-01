import { AsyncLocalStorage } from "node:async_hooks";
import fs from "node:fs";
import type { ResolveHookContext } from "node:module";
import path from "node:path";

import { layoutDigest } from "./layout-facts.js";
import type { ModulePaths } from "./module-paths.js";
import { bareSpecifier } from "./specifier.js";
import { viteStylesheetRequest } from "./vite-css-paths.js";
import { pathImport, probeNodeImport } from "./vite-import-probes.js";
import { nodeFile, required } from "./vite-node-files.js";
import { firstReads } from "./vite-node-loads.js";
import { SetupRecord } from "./vite-setup-record.js";

interface Lookup {
  specifier: string;
  context: ResolveHookContext;
}

/** The file that one request of a module selected, or the lookups that found no file. */
interface Target {
  file?: string;
  /** Whether a package name selected the file. The manifest of the package then decided too. */
  packaged?: boolean;
  failed: Lookup[];
}

/** One `require` that runs now. */
interface Request {
  target?: Target;
  /** Whether Node has its module, which can run from then on. */
  found?: boolean;
}

/** The time of the last use of each target in one transform. */
type Uses = Map<Target, number>;

type Digest = string | null;

const active = new AsyncLocalStorage<Uses>();
/** What each `require` selected. Node runs no hook again for a folder and a name that it knows. */
const selected = new Map<string, Target>();
/** What each module requests while it starts, because a module that Node keeps starts once. */
const imports = new Map<string, Set<Target>>();
/** The state of each late file that is an input. Node keeps the module for the process. */
const kept = new Map<string, Digest>();
/** The files that changed in a transform of this request before the transform used them. */
const written = new Set<string>();
/** Whether the core expects a write of a file in the request of a side, by its source root. */
const expected = new Map<string, (file: string) => boolean>();
/** The change time of each file when Node first selected it. */
const loaded = new Map<string, number>();
/** The start of the first transform of a stylesheet in this process. */
let firstStart = Infinity;
/** The clock of a file system can be one tick behind the clock of the process. */
const clockTick = 10;
let running: Request | undefined;
/** The uses of the one transform whose plugins run without an async context. */
let shared: Uses | undefined;

/**
 * Start a `require` of `caller`, and return the function that ends it. `starting` tells whether
 * the calling module still runs for the first time.
 */
export function startRequire(
  caller: string | null,
  specifier: string,
  starting: boolean,
): () => void {
  const outer = running;
  const request: Request = {};
  running = request;
  return () => {
    running = outer;
    if (!caller) return;
    const key = `${path.dirname(caller)}\0${specifier}`;
    if (request.target) selected.set(key, request.target);
    const target = selected.get(key);
    if (target) use(caller, target, starting);
  };
}

/** Whether a `require` runs now whose module Node did not find yet. */
export function requireStarts(): boolean {
  return running !== undefined && !running.found;
}

/**
 * Keep what Node selected for an import, or for the `require` that runs now. A
 * `require.resolve` counts for nothing, because only some releases run a hook for it.
 */
export function recordSelection(
  specifier: string,
  context: ResolveHookContext,
  url: string | undefined,
): void {
  if (!required(context.conditions)) {
    const caller = nodeFile(context.parentURL);
    const target = { failed: [] };
    select(target, { specifier, context }, url);
    if (caller) use(caller, target, true);
  } else if (running && !running.target?.file) {
    // `tsx` tries more names after a failure. A lookup after a result is one of the module.
    running.target ??= { failed: [] };
    select(running.target, { specifier, context }, url);
    running.found = url !== undefined;
  }
}

function select(target: Target, lookup: Lookup, url: string | undefined): void {
  const file = nodeFile(url);
  if (url === undefined) target.failed.push(lookup);
  else if (file !== undefined) {
    target.file = file;
    if (!loaded.has(file)) {
      const late = firstStart !== Infinity;
      loaded.set(file, late ? changeTime(file) : 0);
      if (late) firstReads(file);
    }
    target.packaged = bareSpecifier(lookup.specifier);
  }
}

function use(caller: string, target: Target, starting: boolean): void {
  if (starting) {
    const targets = imports.get(caller);
    if (targets) targets.add(target);
    else imports.set(caller, new Set([target]));
  }
  (active.getStore() ?? shared)?.set(target, Date.now());
}

/**
 * Run a hook of the module `id`. For a stylesheet, give the lookups of the hook each repository
 * file that its plugins load through Node. A file that a plugin wrote before its use is an
 * output and no input. Where no rebuild follows, a module starts once, so its first load
 * decides. Another stylesheet can write the file again at any time.
 */
export async function recordLateLoads<T>(
  id: string,
  paths: () => ModulePaths,
  run: () => Promise<T>,
): Promise<T> {
  if (!viteStylesheetRequest(id)) return run();
  const uses: Uses = new Map();
  const started = Date.now() - clockTick;
  firstStart = Math.min(firstStart, started);
  try {
    return await active.run(uses, run);
  } finally {
    for (const [target, used] of uses) {
      for (const [file, digest] of targetFiles(paths(), target)) {
        const changed = changeTime(file);
        const output = expected.has(paths().sourceRoot)
          ? changed >= started && changed <= used
          : (loaded.get(file) ?? 0) >= firstStart;
        if (output) written.add(file);
        else paths().lookups.load(file, digest);
      }
      for (const next of (target.file && imports.get(target.file)) || [])
        if (!uses.has(next)) uses.set(next, used);
    }
  }
}

/** Give the transform that calls this the uses that carry no async context while `run` runs. */
export function shareLateLoads<T>(run: () => Promise<T>): () => Promise<T> {
  const uses = active.getStore();
  return async () => {
    shared = uses;
    try {
      return await run();
    } finally {
      shared = undefined;
    }
  };
}

function targetFiles(
  paths: ModulePaths,
  { file, packaged, failed }: Target,
): [string, Digest][] {
  if (file !== undefined)
    return firstReads(file)
      .slice(0, packaged ? 2 : 1)
      .filter(({ real }) => paths.repositoryOwned(real))
      .map(({ real, digest }) => [
        real,
        digest || (layoutDigest(real) ?? null),
      ]);
  const record = new SetupRecord(paths);
  for (const { specifier, context } of failed)
    if (pathImport(specifier))
      probeNodeImport(
        record,
        paths,
        specifier,
        context.parentURL,
        new Set(context.conditions),
      );
  return [...record.probes].flatMap(([file, probe]) =>
    probe ? [] : [[file, null]],
  );
}

/** The change time also covers a file whose modification time a program set. */
function changeTime(file: string): number {
  try {
    return Math.max(fs.lstatSync(file).ctimeMs, fs.statSync(file).ctimeMs);
  } catch {
    return 0;
  }
}

/** Start a request of a side. `expects` tells which files a plugin can write again. */
export function startLateLoads(
  sourceRoot: string,
  expects: (file: string) => boolean,
): void {
  expected.set(sourceRoot, expects);
  written.clear();
}

/** The late files that are inputs of the request, with the state that its modules hold. */
export function lateInputs({
  sourceRoot,
  lookups,
}: ModulePaths): ReadonlyMap<string, Digest> {
  const inputs = new Map<string, Digest>();
  const expects = expected.get(sourceRoot);
  // Without a rebuild, no later request needs the state that the modules hold.
  if (!expects) return lookups.loads;
  for (const [file, digest] of lookups.loads) {
    if (expects(file)) continue;
    if (!kept.has(file)) kept.set(file, digest);
    inputs.set(file, kept.get(file)!);
  }
  return inputs;
}

/** The inputs whose state is not the state now. */
export function outdatedLateInputs(): string[] {
  return [...kept].flatMap(([file, digest]) =>
    layoutDigest(file) === digest ? [] : [file],
  );
}

/** The late files that changed since the process loaded them, or that this request wrote. */
export function changedLateFiles(): string[] {
  return [...written, ...outdatedLateInputs()];
}

/** Take the state now of each input, or of those that `expects` gives. */
export function settleLateInputs(expects?: (file: string) => boolean): void {
  for (const file of outdatedLateInputs())
    if (!expects || expects(file)) kept.set(file, layoutDigest(file) ?? null);
}
