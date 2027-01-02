import { AsyncLocalStorage } from "node:async_hooks";
import { isBuiltin } from "node:module";
import type {
  ResolveFnOutput,
  ResolveHookContext,
  ResolveHookSync,
} from "node:module";
import { fileURLToPath } from "node:url";

import { resolveBaseFile } from "./base-modules.js";
import { answerResolve, registerSideHooks } from "./base-resolve-hooks.js";
import { hookResolves } from "./hook-requests.js";
import type { ModulePaths } from "./module-paths.js";
import { mixedLoadHooksSupported } from "./postcss-loader-options.js";
import { resolvePaths } from "./resolve-paths.js";
import { bareSpecifier } from "./specifier.js";
import { withNativeFiles } from "./storybook-vite-files.js";
import { authoredImport } from "./vite-config-specifier.js";
import { configTarget } from "./vite-config-targets.js";
import { recordAnswers } from "./vite-hook-answers.js";
import { probeNodeImport } from "./vite-import-probes.js";
import { observeSelections, recordSelection } from "./vite-late-loads.js";
import {
  mappedSide,
  nativeRequire,
  required,
  sideModule,
} from "./vite-node-files.js";
import type { NodeResolve } from "./vite-node-files.js";
import { recordNodeImport, recordNodeLoad } from "./vite-node-loads.js";
import { withoutSearch } from "./vite-require-search.js";
import type { ViteLookup } from "./vite-resolution.js";
import { recordLocalModule, SetupLoad } from "./vite-setup-load.js";
import { recordReactLoad, recordSetupReact } from "./vite-setup-react.js";
import type { SetupRecord } from "./vite-setup-record.js";
import {
  compilePackages,
  selectPackage,
  withoutQuery,
} from "./vite-tsx-packages.js";
import { observeWrittenFiles } from "./vite-written-files.js";

interface Scope {
  lookup: ViteLookup;
  record?: SetupRecord;
  storybook?: boolean;
  postcss?: SetupLoad;
  /** The files that `tsx` loads for a config itself. */
  compiled?: SetupLoad;
  /** What `require.resolve` finds. */
  resolved?: SetupLoad;
  /** The record for a module that a hook of the project loads while Node answers that call. */
  nested?: SetupRecord;
}

/** Include installed preset modules in a Storybook setup's input record. */
export async function recordStorybookSetup<T>(
  lookup: ViteLookup,
  record: SetupRecord,
  run: () => Promise<T>,
): Promise<T> {
  return recordSetup({ lookup, storybook: true }, record, run);
}

const active = new AsyncLocalStorage<Scope>();
let installed = false;

export function viteConfigLookup(): ViteLookup | undefined {
  return active.getStore()?.lookup;
}

/** Use the same package lookup when Vite runs a hook after the config loads. */
export function withViteConfigResolution<T>(
  lookup: ViteLookup | undefined,
  run: () => T,
): T {
  installHooks(lookup);
  if (!lookup || viteConfigLookup() === lookup) return run();
  return active.run({ lookup }, run);
}

/** Record native setup file digests when Node resolves them. */
export async function recordViteConfigResolution<T>(
  lookup: ViteLookup,
  record: SetupRecord,
  run: () => Promise<T>,
): Promise<T> {
  return recordSetup({ lookup }, record, run);
}

async function recordSetup<T>(
  scope: Scope,
  record: SetupRecord,
  run: () => Promise<T>,
): Promise<T> {
  installHooks(scope.lookup);
  const compiled = new SetupLoad(scope.lookup.paths);
  const resolved = new SetupLoad(scope.lookup.paths);
  Object.assign(scope, { record, compiled, resolved });
  try {
    return await active.run(scope, run);
  } finally {
    compiled.join(record);
    withNativeFiles(() => resolved.joinResolved(record, scope.storybook));
    delete scope.record;
  }
}

/**
 * Give the imports of the PostCSS `configs` a record of their own until the returned function
 * joins it to the record of the setup.
 */
export function recordPostcssLoad(configs: ReadonlySet<string>): () => void {
  const scope = active.getStore();
  const { record } = scope ?? {};
  if (!scope || !record) return () => {};
  const load = new SetupLoad(scope.lookup.paths, configs);
  scope.postcss = load;
  return () => {
    if (scope.postcss === load) load.join(record);
    delete scope.postcss;
  };
}

function installHooks(lookup: ViteLookup | undefined): void {
  registerSetupHooks();
  if (!lookup) return;
  answerResolve();
  if (mappedSide(lookup.paths)) observeWrittenFiles();
}

function registerSetupHooks(): void {
  if (installed) return;
  compilePackages(() => viteConfigLookup() !== undefined);
  registerSideHooks(() => active.getStore() && { base: basePaths() }, {
    resolve(specifier, given, nextResolve, resolving = false) {
      // Node puts each context of a next lookup into `given`. So `given` has the importer that
      // found a package at the end.
      const context = { ...given };
      const scope = active.getStore();
      const outer = scope?.record;
      const nested = scope?.nested;
      // Only a newer release of Node runs this hook for the call itself.
      const found =
        !!outer && !resolving && required(context.conditions) && hookResolves();
      const finds = resolving || found;
      const setup = finds ? outer : (nested ?? outer);
      const own =
        outer &&
        [scope.postcss, scope.compiled].find((load) =>
          load?.imports(specifier, context.parentURL),
        );
      const load = outer && (finds ? scope.resolved : own);
      if (outer) scope.record = load?.record ?? nested ?? outer;
      if (found) scope.nested = nested ?? own?.record ?? outer;
      let selected: string | undefined;
      try {
        const select = () => selectModule(specifier, context, nextResolve);
        const result = withoutSearch(
          () =>
            (scope &&
              resolvePaths(specifier, context, nextResolve, (found) =>
                callerResult(specifier, context, found, select),
              )) ||
            select(),
        );
        selected = result.url;
        recordSetupReact(specifier, given, result.url);
        withNativeFiles(() => {
          if (scope) recordNodeImport(given, result.url);
          if (scope?.record)
            recordLocalModule(
              scope.record,
              scope.lookup.paths,
              result.url,
              scope.storybook,
            );
        });
        if (setup && !finds) load?.add(result.url, setup);
        return result;
      } finally {
        if (!resolving)
          recordSelection(specifier, context, selected, scope?.lookup.paths);
        if (outer) Object.assign(scope, { record: outer, nested });
      }
    },
    load(url, context, nextLoad) {
      if (active.getStore()) recordNodeLoad(url);
      recordReactLoad(url);
      const paths = viteConfigLookup()?.paths;
      const loaded = nextLoad(url, context);
      return paths && (!mixedLoadHooksSupported || mappedSide(paths))
        ? nativeRequire(url, context, loaded)
        : loaded;
    },
  });
  recordAnswers(recordHookAnswer);
  observeSelections();
  installed = true;
}

/** Record a module of the setup that a hook of the project gives without the hook of Mokly. */
function recordHookAnswer(
  specifier: string,
  context: ResolveHookContext,
  url: string,
): void {
  const scope = active.getStore();
  const setup = scope?.record;
  if (!setup) return;
  const load = [scope.postcss, scope.compiled].find((load) =>
    load?.imports(specifier, context.parentURL),
  );
  const record = load?.record ?? scope.nested ?? setup;
  withNativeFiles(() =>
    recordLocalModule(record, scope.lookup.paths, url, scope.storybook),
  );
  load?.add(url, setup);
}

/** Select the module for an import of the setup, or for a request without `paths`. */
function selectModule(
  specifier: string,
  context: ResolveHookContext,
  nextResolve: Parameters<ResolveHookSync>[2],
): ResolveFnOutput {
  const paths = basePaths();
  return selectPackage(specifier, context.parentURL, (query) => {
    const next: NodeResolve["next"] = (specifier, context) =>
      resolveConfigModule(specifier, context, nextResolve, query);
    if (!paths) return next(specifier, context);
    // Node keeps these modules, so a page gets the instance that the setup loaded.
    const native: NodeResolve["native"] = (run) => active.exit(run);
    return resolveBaseFile(
      { paths, ...authoredImport(specifier, context), next, native },
      specifier.startsWith("#") ? undefined : () => next(specifier, context),
    );
  });
}

/** The module of this side that Node `found` in the `paths` of the caller. */
function callerResult(
  specifier: string,
  context: ResolveHookContext,
  found: ResolveFnOutput,
  select: () => unknown,
): ResolveFnOutput {
  try {
    // The lookups from the folder of the caller stay inputs.
    select();
  } catch {
    // The folders in `paths` decide.
  }
  const paths = basePaths();
  const result = paths ? sideModule(paths, specifier, context, found) : found;
  return bareSpecifier(specifier) ? withoutQuery(result) : result;
}

function basePaths(): ModulePaths | undefined {
  const paths = viteConfigLookup()?.paths;
  return paths && mappedSide(paths) ? paths : undefined;
}

/** Resolve a module of a config. `query` is the one of `tsx` that the importer keeps. */
function resolveConfigModule(
  specifier: string,
  context: ResolveHookContext,
  nextResolve: Parameters<ResolveHookSync>[2],
  query: string,
): ResolveFnOutput {
  ({ specifier, context } = authoredImport(specifier, context));
  const scope = active.getStore();
  if (scope?.record)
    probeNodeImport(
      scope.record,
      scope.lookup.paths,
      specifier,
      context.parentURL,
      new Set(context.conditions),
    );
  if (
    !scope ||
    !bareSpecifier(specifier) ||
    isBuiltin(specifier) ||
    !context.parentURL?.startsWith("file:")
  )
    return nextResolve(specifier, context);
  const importer = fileURLToPath(context.parentURL);
  if (
    (!scope.record || scope.storybook) &&
    !scope.lookup.paths.repositoryOwned(importer)
  )
    return nextResolve(specifier, context);
  const request = { specifier, context, next: nextResolve, query };
  return withNativeFiles(() =>
    active.exit(() => configTarget(scope.lookup, request)),
  );
}
