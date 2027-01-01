import { AsyncLocalStorage } from "node:async_hooks";
import fs from "node:fs";
import type { ResolveHookContext } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { layoutDigest } from "./layout-facts.js";
import type { ModulePaths } from "./module-paths.js";
import { bareSpecifier } from "./specifier.js";
import { authoredImport } from "./vite-config-specifier.js";
import { pathImport, probeNodeImport } from "./vite-import-probes.js";
import { nodeFile, required } from "./vite-node-files.js";
import { firstReadTime, firstReads, installed } from "./vite-node-loads.js";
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
  /** Whether the address had a query. An `import` then loads the file again for a new query. */
  queried?: boolean;
  failed: Lookup[];
}

/** One `require` that runs now. */
interface Request {
  caller: string | null;
  specifier: string;
  target?: Target;
  /** Whether Node has its module, which can run from then on. */
  found?: boolean;
}

/** The time of the last use of each target in one hook of a module. */
export type Uses = Map<Target, number>;

export type Digest = string | null;

const active = new AsyncLocalStorage<Uses>();
/** What each `require` selected. Node runs no hook again for a folder and a name that it knows. */
const selected = new Map<string, Target>();
/** One target for all requests that select a file, or that find none, in the same way. */
const targets = new Map<string, Target>();
/** What each module requests while it starts, because a module that Node keeps starts once. */
const imports = new Map<string, Set<Target>>();
/** The targets that a target reaches, for the number of `imports` at that time. */
const reached = new WeakMap<Target, { edges: number; targets: Target[] }>();
let edges = 0;
/** The change time of each repository file, by its real path, when Node first selected it. */
const loaded = new Map<string, number>();
/** The change time of each file, by its real path, at its last use. A plugin can remove it then. */
const lastUsed = new Map<string, number>();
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
  const request: Request = { caller, specifier };
  running = request;
  return () => {
    running = outer;
    if (!caller) return;
    const key = `${path.dirname(caller)}\0${specifier}`;
    if (request.target) selected.set(key, one(request.target));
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
  const authored = authoredImport(specifier, context);
  if (authored.lookup) return;
  ({ specifier, context } = authored);
  if (!required(context.conditions)) {
    const caller = nodeFile(context.parentURL);
    const target = { failed: [] };
    select(target, { specifier, context }, url);
    if (caller) use(caller, one(target), true);
  } else if (
    running &&
    (!running.target?.file ||
      (specifier === running.specifier &&
        nodeFile(context.parentURL) === running.caller))
  ) {
    // `tsx` tries more names after a failure. A lookup after a result is one of the module,
    // or the request itself, whose hook looked in other folders before it ended.
    if (!running.target || running.target.file) running.target = { failed: [] };
    select(running.target, { specifier, context }, url);
    running.found = url !== undefined;
  }
}

function select(target: Target, lookup: Lookup, url: string | undefined): void {
  const file = nodeFile(url);
  if (url === undefined) target.failed.push(lookup);
  else if (file !== undefined) {
    target.file = file;
    target.packaged = bareSpecifier(lookup.specifier);
    target.queried = /[?#]/.test(url);
    if (!installed(file)) keepFirst(file);
  }
}

/** Keep the change time and the bytes of a file when Node first selects it. */
function keepFirst(file: string): void {
  for (const { real } of firstReads(file))
    if (!loaded.has(real)) loaded.set(real, changeTime(real));
}

function one(target: Target): Target {
  const { file, packaged, queried, failed } = target;
  const key = JSON.stringify(
    file === undefined
      ? failed.map(({ specifier, context }) => [
          specifier,
          context.parentURL,
          [...context.conditions],
        ])
      : [file, packaged, queried],
  );
  const known = targets.get(key);
  if (known) return known;
  targets.set(key, target);
  return target;
}

function use(caller: string, target: Target, starting: boolean): void {
  if (starting) {
    let requested = imports.get(caller);
    if (!requested) imports.set(caller, (requested = new Set()));
    if (!requested.has(target)) edges += 1;
    requested.add(target);
  }
  if (target.file !== undefined && !installed(target.file)) {
    const [source] = firstReads(target.file);
    if (source) lastUsed.set(source.real, changeTime(source.real));
  }
  const uses = active.getStore() ?? shared;
  if (!uses) return;
  if (target.file !== undefined) keepFirst(target.file);
  uses.set(target, Date.now());
}

/** The path that a request without a file names. Nothing for a package and for a bad address. */
function requestedPath({ specifier, context }: Lookup): string | undefined {
  const named = pathImport(specifier);
  if (required(context.conditions)) return named ? specifier : undefined;
  if (!named && !specifier.startsWith("file:")) return;
  try {
    const file = fileURLToPath(new URL(specifier, context.parentURL));
    return named && !path.isAbsolute(specifier) ? specifier : file;
  } catch {
    return undefined;
  }
}

/** Run a hook of a module, and add the targets that its plugins use. */
export function recordUses<T>(uses: Uses, run: () => T): T {
  return active.run(uses, run);
}

/** The targets that Node used for `target` and that can hold a file of the repository. */
export function reachedTargets(target: Target): readonly Target[] {
  const known = reached.get(target);
  if (known?.edges === edges) return known.targets;
  const all = new Set([target]);
  for (const { file } of all)
    for (const next of (file && imports.get(file)) || []) all.add(next);
  const targets = [...all].filter(({ file, failed }) =>
    file === undefined
      ? failed.some((lookup) => requestedPath(lookup) !== undefined)
      : firstReads(file).length > 0,
  );
  reached.set(target, { edges, targets });
  return targets;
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

/**
 * The repository files of a target with their first states and the time of that read, or the
 * places that gave no file.
 */
export function targetFiles(
  paths: ModulePaths,
  { file, packaged, failed }: Target,
): { file: string; digest: Digest; read: number }[] {
  if (file !== undefined) {
    const read = firstReadTime(file);
    return firstReads(file)
      .slice(0, packaged ? 2 : 1)
      .filter(({ real }) => paths.repositoryOwned(real))
      .map(({ real, digest }) => ({
        file: real,
        digest: digest || (layoutDigest(real) ?? null),
        read,
      }));
  }
  const record = new SetupRecord(paths);
  for (const lookup of failed) {
    const requested = requestedPath(lookup);
    const { parentURL, conditions } = lookup.context;
    if (requested !== undefined)
      probeNodeImport(record, paths, requested, parentURL, new Set(conditions));
  }
  return [...record.probes].flatMap(([file, probe]) =>
    probe ? [] : [{ file, digest: null, read: Date.now() }],
  );
}

/** The change time of a file when Node first selected it. */
export function firstChange(file: string): number {
  return loaded.get(file) ?? 0;
}

/** The change time of a file now, or at its last use when a plugin removed it since then. */
export function lastChange(file: string): number {
  return changeTime(file) || (lastUsed.get(file) ?? 0);
}

/**
 * The change time also covers a file whose modification time a program set. It has whole
 * milliseconds, as `Date.now` has, because a use can follow a write in the same one.
 */
export function changeTime(file: string): number {
  try {
    const states = [fs.lstatSync(file), fs.statSync(file)];
    return Math.floor(Math.max(...states.map(({ ctimeMs }) => ctimeMs)));
  } catch {
    return 0;
  }
}
