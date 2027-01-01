import { layoutDigest } from "./layout-facts.js";
import type { ModulePaths } from "./module-paths.js";
import { FreshViteWorker } from "./vite-errors.js";
import {
  changeTime,
  firstChange,
  reachedTargets,
  recordUses,
  targetFiles,
} from "./vite-late-loads.js";
import type { Digest, Uses } from "./vite-late-loads.js";
import { viteFile } from "./vite-urls.js";

/** The running request of a side. */
interface SideRequest {
  /** Whether the core expects a write of a file. Without it, no rebuild follows the request. */
  expects: ((file: string) => boolean) | undefined;
  /** The first time after the start. The change time of an earlier file is never later. */
  started: number;
  /** The start of the first request of the side in this process. */
  first: number;
  /** Whether each late file is an input, as its first use in this request decided. */
  inputs: Map<string, boolean>;
  /**
   * What the plugins loaded in each bundle of this process, because a plugin can keep it in a
   * variable. Nothing for a request of a stylesheet, which has its own late files.
   */
  bundled: Map<string, Digest> | undefined;
  /** Whether the process loaded an input before the request, and the file changed since then. */
  stale: boolean;
}

/** The state of each late file that is an input. Node keeps the module for the process. */
const kept = new Map<string, Digest>();
/** The files that changed in a transform of this request before the transform used them. */
const written = new Set<string>();
/** The last request of each side, by its source root. */
const requests = new Map<string, SideRequest>();
/** What the bundles of each side loaded, by its source root. */
const bundles = new Map<string, Map<string, Digest>>();
/** The clock of a file system can be one tick behind the clock of the process. */
const clockTick = 10;

/**
 * Run a hook of the module `id`, and give its lookups each repository file that its plugins load
 * through Node. A file that a plugin wrote in the request before its use is an output and no
 * input. Where no rebuild follows, a module starts once, so its first load decides. Another
 * module can write the file again at any time.
 */
export async function recordLateLoads<T>(
  id: string,
  paths: () => ModulePaths,
  run: () => Promise<T>,
): Promise<T> {
  const uses: Uses = new Map();
  const started = Date.now() - clockTick;
  try {
    return await recordUses(uses, run);
  } finally {
    if (uses.size) keepUses(uses, started, paths(), viteFile(id));
  }
}

function keepUses(
  uses: Uses,
  started: number,
  paths: ModulePaths,
  source: string | undefined,
): void {
  const request = requests.get(paths.sourceRoot);
  const start = Math.min(started, request?.started ?? started);
  for (const [used, time] of uses)
    for (const target of reachedTargets(used)) {
      if (target !== used && uses.has(target)) continue;
      // The bytes of the module are an input already, and a new query loads them again.
      if (target.queried && target.file === source) continue;
      for (const { file, digest, read } of targetFiles(paths, target)) {
        // A plugin can write a file after it found none.
        if (
          digest !== null &&
          request &&
          !isInput(request, file, start, time)
        ) {
          written.add(file);
          continue;
        }
        if (request && read < request.started)
          request.stale ||= staleInput(request, file, digest);
        paths.lookups.load(file, digest);
        if (request?.bundled && !request.bundled.get(file))
          request.bundled.set(file, digest);
      }
    }
}

function isInput(
  { expects, first, inputs }: SideRequest,
  file: string,
  started: number,
  used: number,
): boolean {
  let input = inputs.get(file);
  if (input === undefined) {
    const changed = expects ? changeTime(file) : firstChange(file);
    input = expects ? changed < started || changed > used : changed < first;
    inputs.set(file, input);
  }
  return input;
}

/**
 * Whether Node keeps an earlier state of a file that no request used before. A render can load
 * a module that a plugin then uses.
 */
function staleInput(
  { expects, started }: SideRequest,
  file: string,
  digest: Digest,
): boolean {
  return (
    expects !== undefined &&
    !expects(file) &&
    !kept.has(file) &&
    changeTime(file) < started &&
    layoutDigest(file) !== digest
  );
}

/**
 * Start a request of a side. `expects` tells which files a plugin can write again, and nothing
 * where no rebuild follows.
 */
export function startLateLoads(
  sourceRoot: string,
  bundle: boolean,
  expects: ((file: string) => boolean) | undefined,
): void {
  const started = Date.now() + 1;
  const first = requests.get(sourceRoot)?.first ?? started;
  let bundled = bundles.get(sourceRoot);
  if (!bundled) bundles.set(sourceRoot, (bundled = new Map()));
  requests.set(sourceRoot, {
    expects,
    started,
    first,
    inputs: new Map(),
    bundled: bundle ? bundled : undefined,
    stale: false,
  });
  written.clear();
}

/** The late files that are inputs of the request, with the state that its modules hold. */
export function lateInputs({
  sourceRoot,
  lookups,
}: ModulePaths): ReadonlyMap<string, Digest> {
  const { expects, bundled, stale } = requests.get(sourceRoot) ?? {};
  if (stale) throw new FreshViteWorker();
  const loads = bundled
    ? new Map([...bundled, ...lookups.loads])
    : lookups.loads;
  // Without a rebuild, no later request needs the state that the modules hold.
  if (!expects) return loads;
  const inputs = new Map<string, Digest>();
  for (const [file, digest] of loads) {
    if (expects(file)) continue;
    if (!kept.has(file)) kept.set(file, digest);
    inputs.set(file, kept.get(file)!);
  }
  return inputs;
}

/** Add each late file to the inputs of the request unless `known` has it, and name those files. */
export function recordLateInputs(
  {
    paths,
    inputs,
    metadataInputs,
  }: {
    paths: ModulePaths;
    inputs: Record<string, Digest>;
    metadataInputs: Record<string, Digest>;
  },
  known: Record<string, Digest>,
): { lateInputs?: string[] } {
  const names: string[] = [];
  for (const [file, digest] of lateInputs(paths)) {
    const name = paths.metadataName(file);
    if (Object.hasOwn(known, file) || Object.hasOwn(metadataInputs, name))
      continue;
    if (!Object.hasOwn(inputs, file)) inputs[file] = digest;
    metadataInputs[name] = inputs[file]!;
    names.push(name);
  }
  return names.length ? { lateInputs: names } : {};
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
