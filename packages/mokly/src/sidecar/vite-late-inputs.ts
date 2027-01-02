import { createHash } from "node:crypto";

import { layoutDigest } from "./layout-facts.js";
import type { ModulePaths } from "./module-paths.js";
import { viteStylesheetRequest } from "./vite-css-paths.js";
import { FreshViteWorker } from "./vite-errors.js";
import {
  changeTime,
  firstChange,
  lastChange,
  targetFiles,
} from "./vite-late-files.js";
import type { Digest } from "./vite-late-files.js";
import { reachedTargets, recordUses } from "./vite-late-loads.js";
import type { Uses } from "./vite-late-loads.js";
import { firstReads, sharedModule } from "./vite-node-loads.js";
import type { RequestWrites } from "./vite-request-writes.js";
import { viteFile } from "./vite-urls.js";

type LateWrites = Pick<RequestWrites, "expects" | "rewrote">;

/** The running request of a side. */
interface SideRequest {
  /** The writes that the core expects. Without them, no rebuild follows the request. */
  writes: LateWrites | undefined;
  /** The first time after the start. The change time of an earlier file is never later. */
  started: number;
  /** The start of the first request of the side in this process. */
  first: number;
  /** Whether each late file is an input, as its first use in this request decided. */
  inputs: Map<string, boolean>;
  /**
   * What the plugins loaded for the modules of each bundle of this process, because a plugin can
   * keep it in a variable. Nothing for a request of a stylesheet, which has its own late files.
   */
  bundled: Map<string, Digest> | undefined;
  /** The inputs that the process loaded before the request and that changed since then. */
  stale: Set<string>;
}

/** The state of each late file that is an input. Node keeps the module for the process. */
const kept = new Map<string, Digest>();
/** The files that changed in a transform of this request before the transform used them. */
const written = new Set<string>();
/** The late files that were an output at their use. A module that made one names it from then on. */
const outputs = new Set<string>();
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
  const uses: Uses = { paths, times: new Map() };
  const started = Date.now() - clockTick;
  try {
    return await recordUses(uses, run);
  } finally {
    if (uses.times.size) keepUses(uses, started, id);
  }
}

function keepUses(
  { paths: side, times }: Uses,
  started: number,
  id: string,
): void {
  const paths = side();
  const source = viteFile(id);
  const stylesheet = viteStylesheetRequest(id);
  const request = requests.get(paths.sourceRoot);
  const start = Math.min(started, request?.started ?? started);
  for (const [used, time] of times)
    for (const target of reachedTargets(used)) {
      if (target !== used && times.has(target)) continue;
      if (
        source &&
        target.file === source &&
        /[?#]/.test(target.url ?? "") &&
        loadsAgain(source)
      )
        continue;
      for (const { file, digest, read, lost } of targetFiles(paths, target)) {
        // A later use reaches a module that a plugin removed through the tool that made it.
        if (outputs.has(file) && changeTime(file) === 0) continue;
        // A plugin can write a file after it found none.
        if (
          digest !== null &&
          request &&
          !isInput(request, file, start, time)
        ) {
          written.add(file);
          outputs.add(file);
          continue;
        }
        if (
          request &&
          read < request.started &&
          outdated(request, file, lost ? undefined : digest)
        )
          request.stale.add(file);
        paths.lookups.load(file, digest);
        if (!stylesheet && request?.bundled && !request.bundled.get(file))
          request.bundled.set(file, digest);
      }
    }
}

/**
 * Whether the next import of a module with a new query loads the bytes of that time. They are an
 * input of the module already.
 */
function loadsAgain(file: string): boolean {
  return (
    !sharedModule(file) && firstReads(file)[0]?.digest === layoutDigest(file)
  );
}

function isInput(
  { writes, first, inputs }: SideRequest,
  file: string,
  started: number,
  used: number,
): boolean {
  let input = inputs.get(file);
  if (input === undefined) {
    const changed = writes ? lastChange(file, started) : firstChange(file);
    input = writes ? changed < started || changed > used : changed < first;
    inputs.set(file, input);
  }
  return input;
}

/**
 * Whether Node keeps an earlier state of a file that no request used before. A render can load
 * a module that a plugin then uses.
 */
function outdated(
  { writes, started }: SideRequest,
  file: string,
  digest: Digest | undefined,
): boolean {
  return (
    writes !== undefined &&
    !kept.has(file) &&
    changeTime(file) < started &&
    layoutDigest(file) !== digest
  );
}

/**
 * Start a request of a side. `writes` tells which files a plugin can write again. It is nothing
 * where no rebuild follows.
 */
export function startLateLoads(
  sourceRoot: string,
  bundle: boolean,
  writes: LateWrites | undefined,
): void {
  const started = Date.now() + 1;
  const first = requests.get(sourceRoot)?.first ?? started;
  let bundled = bundles.get(sourceRoot);
  if (!bundled) bundles.set(sourceRoot, (bundled = new Map()));
  requests.set(sourceRoot, {
    writes,
    started,
    first,
    inputs: new Map(),
    bundled: bundle ? bundled : undefined,
    stale: new Set(),
  });
  written.clear();
}

/** The late files that are inputs of the request, with the state that its modules hold. */
export function lateInputs({
  sourceRoot,
  lookups,
}: ModulePaths): ReadonlyMap<string, Digest> {
  const { writes, bundled, stale = [] } = requests.get(sourceRoot) ?? {};
  // A plugin writes an output in each request, so the next request would start a rebuild. The
  // request of another stylesheet can write a file of a stylesheet.
  const output = (file: string) =>
    !!(bundled?.has(file) ? writes?.rewrote(file) : writes?.expects(file));
  if ([...stale].some((file) => !output(file))) throw new FreshViteWorker();
  const loads = bundled
    ? new Map([...bundled, ...lookups.loads])
    : lookups.loads;
  // Without a rebuild, no later request needs the state that the modules hold.
  if (!writes) return loads;
  const inputs = new Map<string, Digest>();
  for (const [file, digest] of loads) {
    if (output(file)) continue;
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

/**
 * Add the late files of a bundle to one of its graphs. The core shares an input between all
 * documents unless a lookup of a module tried the same file, such as a `package.json`. So the
 * digest of the setup, which each document has, holds the late files too.
 */
export function recordBundleInputs(graph: {
  metadata: Parameters<typeof recordLateInputs>[0];
  setupDigest: string;
}): void {
  const { paths } = graph.metadata;
  const inputs = [...lateInputs(paths)].map(
    ([file, digest]) => [paths.metadataName(file), digest] as const,
  );
  recordLateInputs(graph.metadata, {});
  if (inputs.length)
    graph.setupDigest = createHash("sha256")
      .update(JSON.stringify([graph.setupDigest, inputs.sort()]))
      .digest("hex");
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
