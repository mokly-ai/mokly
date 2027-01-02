import { AsyncLocalStorage } from "node:async_hooks";
import type { ResolveHookContext } from "node:module";
import { pathToFileURL } from "node:url";

import type { ModulePaths } from "./module-paths.js";
import { bareSpecifier } from "./specifier.js";
import { authoredImport, resolvesAddress } from "./vite-config-specifier.js";
import { placeFirst } from "./vite-first-hooks.js";
import { lateAnswer, recordAnswer, selectedFile } from "./vite-hook-answers.js";
import type { Lookup } from "./vite-late-choices.js";
import {
  hasFile,
  keepChoices,
  keepFirst,
  keepLast,
} from "./vite-late-files.js";
import type { Target } from "./vite-late-files.js";
import { nodeFile, required } from "./vite-node-files.js";
import { installed, keepCaller, sharedModule } from "./vite-node-loads.js";

/** One lookup of Node that runs now, from before the first hook of the project to its end. */
interface Selection {
  /** The lookup during which a hook of the project started this one. */
  outer: Selection | undefined;
  /** The lookups in it that found nothing. */
  failed: Lookup[];
  /** How Mokly found each file in it. */
  ways: Map<string, Way>;
}

/**
 * The lookups that gave one file. A hook can look up a file in two ways, and it does not tell
 * which one it returns.
 */
interface Way {
  /** Whether one of them has a package name. */
  packaged: boolean;
  lookups: Lookup[];
  /** The paths of the side, where the lookups belong to one. */
  paths: ModulePaths | undefined;
}

/** One `require` that runs now. */
interface Request {
  target?: Target;
  /** Whether Node has its module, which can run from then on. */
  found?: boolean;
}

/** What the plugins use in one hook of a module. */
export interface Uses {
  paths: () => ModulePaths;
  /** The time of the last use of each target. */
  times: Map<Target, number>;
}

const active = new AsyncLocalStorage<Uses>();
/** What each `require` selected. Node runs no hook again for a folder and a name that it knows. */
const selected = new Map<string, Target>();
/** One target for all requests that select a module, or that find none, in the same way. */
const targets = new Map<string, Target>();
/**
 * What each module requests while it starts, because a module that Node keeps starts once. The
 * key is the address of a module for an `import`, and the path of its file for a `require`.
 */
const requests = new Map<string, Set<Target>>();
/** The targets that a target reaches, for the number of `requests` at that time. */
const reached = new WeakMap<Target, { edges: number; targets: Target[] }>();
let edges = 0;
let selection: Selection | undefined;
let running: Request | undefined;
/** The uses of the one transform whose plugins run without an async context. */
let shared: Uses | undefined;

/**
 * Observe each lookup of Node before the hooks of the project, which run from the newest one to the
 * oldest one. So the observer gets the module that Node loads, not one that a hook looked up.
 */
export function observeSelections(): void {
  placeFirst({
    resolve(specifier, context, nextResolve) {
      const outer = selection;
      const own: Selection = { outer, failed: [], ways: new Map() };
      // A hook can change the context for the next one.
      const authored = authoredImport(specifier, { ...context });
      selection = own;
      let url: string | undefined;
      try {
        // No hook of the project gets the name that Mokly gives Node for an import of a config. Vite
        // gives Node such a name for an `import.meta.resolve` too.
        let result =
          authored.specifier === specifier || authored.lookup
            ? nextResolve(specifier, context)
            : nextResolve(authored.specifier, { ...authored.context });
        if (!outer && !own.ways.has(selectedFile(result.url) ?? ""))
          result = lateAnswer(authored.context, result);
        ({ url } = result);
        return result;
      } finally {
        selection = outer;
        // A hook can return the file that it looked up.
        if (outer) for (const way of own.ways) keepWay(outer, ...way);
        if (!authored.lookup) endSelection(own, authored, url);
      }
    },
  });
}

/**
 * Keep what one lookup of Node selected, for its import or for the `require` that runs now. A
 * `require.resolve` counts for nothing, because only some releases run a hook for it.
 */
function endSelection(
  own: Selection,
  { specifier, context }: Lookup,
  url: string | undefined,
): void {
  const { outer, failed, ways } = own;
  // Mokly sees no lookup for an answer that a hook of the project gives itself.
  const answered = url !== undefined && !ways.has(selectedFile(url) ?? "");
  if (!required(context.conditions)) {
    if (answered && resolvesAddress()) return;
    if (answered) recordAnswer(specifier, context, url);
    use(context.parentURL, one(selectedTarget(own, url)), true);
  } else if (outer) {
    if (url === undefined) outer.failed.push(...failed);
  } else if (running && running.target?.url === undefined) {
    if (answered) recordAnswer(specifier, context, url);
    // `tsx` tries more names after a failure. A lookup after a result is one of the module.
    const target = selectedTarget(own, url);
    target.failed.unshift(...(url ? [] : (running.target?.failed ?? [])));
    running.target = target;
  }
}

/** The target of a lookup, with the first states of its files before its module runs. */
function selectedTarget(
  { failed, ways }: Selection,
  url: string | undefined,
): Target {
  if (url === undefined) return { failed };
  const file = selectedFile(url);
  if (file === undefined) return { url, failed: [] };
  // The module can write its own file.
  if (!installed(file)) keepFirst(file);
  const { packaged = false, lookups = [], paths } = ways.get(file) ?? {};
  const { named, files: choices } = keepChoices(paths, lookups, file);
  return { url, file, packaged: packaged || named, choices, failed: [] };
}

function keepWay({ ways }: Selection, file: string, way: Way): void {
  const known = ways.get(file);
  ways.set(file, {
    packaged: way.packaged || !!known?.packaged,
    lookups: [...(known?.lookups ?? []), ...way.lookups],
    paths: known?.paths ?? way.paths,
  });
}

/**
 * Keep the result of the lookup that Mokly made for the one that runs now. Native code calls a
 * plugin without the paths of its config.
 */
export function recordSelection(
  specifier: string,
  context: ResolveHookContext,
  url: string | undefined,
  paths = (active.getStore() ?? shared)?.paths(),
): void {
  const authored = authoredImport(specifier, context);
  if (running && required(context.conditions)) running.found ||= !!url;
  if (!selection) return;
  const file = nodeFile(url);
  const lookup = {
    specifier: authored.specifier,
    context: { ...authored.context },
  };
  if (url === undefined) selection.failed.push(lookup);
  else if (file !== undefined)
    keepWay(selection, file, {
      packaged: bareSpecifier(authored.specifier),
      lookups: [lookup],
      paths,
    });
}

/** Start a `require` of `caller`, and return the function that ends it. */
export function startRequire(
  caller: NodeJS.Module,
  specifier: string,
): () => void {
  const { filename, path: folder, loaded } = caller;
  keepCaller(caller);
  const outer = { running, selection };
  const request: Request = {};
  running = request;
  selection = undefined;
  observeSelections();
  return () => {
    ({ running, selection } = outer);
    const key = `${folder}\0${specifier}`;
    if (request.target) selected.set(key, one(request.target));
    const target = selected.get(key);
    if (target) use(callerFile(filename), target, !loaded, !request.target);
  };
}

/** The path of a caller without the query of `tsx`. Generated code can have none. */
function callerFile(filename: string | null): string | undefined {
  return filename?.includes("?")
    ? nodeFile(pathToFileURL(filename).href)
    : (filename ?? undefined);
}

/** Whether a `require` runs now whose module Node did not find yet. */
export function requireStarts(): boolean {
  return running !== undefined && !running.found;
}

function one(target: Target): Target {
  const { url, packaged, choices, failed } = target;
  const key = JSON.stringify(
    url === undefined
      ? failed.map(({ specifier, context }) => [
          specifier,
          context.parentURL,
          [...context.conditions],
        ])
      : [url, packaged, choices],
  );
  const known = targets.get(key);
  if (known) return known;
  targets.set(key, target);
  return target;
}

/** Keep what a module requests. Code without an address can only run for the hook that runs now. */
function use(
  caller: string | undefined,
  target: Target,
  starting: boolean,
  cached = false,
): void {
  if (target.url?.startsWith("node:")) return;
  if (starting && caller !== undefined) {
    let requested = requests.get(caller);
    if (!requested) requests.set(caller, (requested = new Set()));
    if (!requested.has(target)) edges += 1;
    requested.add(target);
  }
  keepLast(target, cached);
  const uses = active.getStore() ?? shared;
  if (!uses) return;
  if (target.file !== undefined) keepFirst(target.file);
  uses.times.set(target, Date.now());
}

/** Run a hook of a module, and add the targets that its plugins use. */
export function recordUses<T>(uses: Uses, run: () => T): T {
  observeSelections();
  return active.run(uses, run);
}

/** The targets that Node used for `target` and that can hold a file of the repository. */
export function reachedTargets(target: Target): readonly Target[] {
  const known = reached.get(target);
  if (known?.edges === edges) return known.targets;
  const all = new Set([target]);
  for (const { url, file } of all)
    for (const caller of callers(url, file))
      for (const next of requests.get(caller) ?? []) all.add(next);
  const targets = [...all].filter(hasFile);
  reached.set(target, { edges, targets });
  return targets;
}

/**
 * The keys of `requests` for a module. A `require` names only the file of its caller, so it counts
 * for each query of the file. All queries of a CommonJS module share its imports too.
 */
function callers(url: string | undefined, file: string | undefined): string[] {
  if (url === undefined) return [];
  if (file === undefined) return [url];
  const address = sharedModule(file) ? [pathToFileURL(file).href] : [];
  return [url, file, ...address];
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
