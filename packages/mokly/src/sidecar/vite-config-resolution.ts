import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { createRequire, isBuiltin } from "node:module";
import type {
  ResolveFnOutput,
  ResolveHookContext,
  ResolveHookSync,
} from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

import { answerResolve, registerBaseHooks } from "./base-resolve-hooks.js";
import { missingFile } from "./file-digests.js";
import type { ModulePaths } from "./module-paths.js";
import { mixedLoadHooksSupported } from "./postcss-loader-options.js";
import { resolvePaths } from "./resolve-paths.js";
import { bareSpecifier, withoutSuffix } from "./specifier.js";
import { withNativePackagePaths } from "./storybook-vite-files.js";
import { probeNodeImport } from "./vite-import-probes.js";
import { recordSelection } from "./vite-late-loads.js";
import {
  mappedSide,
  nameQuery,
  nativeRequire,
  nodeFile,
  resolveNodeFile,
  sideModule,
} from "./vite-node-files.js";
import type { NodeResolve } from "./vite-node-files.js";
import { recordNodeImport, recordNodeLoad } from "./vite-node-loads.js";
import type { ViteLookup } from "./vite-resolution.js";
import { SetupLoad } from "./vite-setup-load.js";
import type { SetupRecord } from "./vite-setup-record.js";
import {
  compilePackages,
  selectPackage,
  withoutQuery,
} from "./vite-tsx-packages.js";

interface Scope {
  lookup: ViteLookup;
  record?: SetupRecord;
  storybook?: boolean;
  postcss?: SetupLoad;
  /** The files that `tsx` loads for a config itself. */
  compiled?: SetupLoad;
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
const parentNamespace = "vite-module-runner:import-meta-resolve/v1/";
let installed = false;

/** Pass the author's parent URL to Node with the original import conditions. */
export function viteConfigSpecifier(specifier: string, parent: string): string {
  return parentNamespace + JSON.stringify([specifier, parent]);
}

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
  Object.assign(scope, { record, compiled });
  try {
    return await active.run(scope, run);
  } finally {
    compiled.join(record);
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
  if (lookup) answerResolve(mappedSide(lookup.paths));
}

function registerSetupHooks(): void {
  if (installed) return;
  compilePackages(() => viteConfigLookup() !== undefined);
  registerBaseHooks(basePaths, {
    resolve(specifier, context, nextResolve) {
      const scope = active.getStore();
      const setup = scope?.record;
      const load =
        setup &&
        [scope.postcss, scope.compiled].find((load) =>
          load?.imports(specifier, context.parentURL),
        );
      if (load) scope.record = load.record;
      let selected: string | undefined;
      try {
        const select = () => selectModule(specifier, context, nextResolve);
        const result =
          (scope &&
            resolvePaths(specifier, context, nextResolve, (found) =>
              callerResult(specifier, context, found, select),
            )) ||
          select();
        selected = result.url;
        if (scope) recordNodeImport(context, result.url);
        recordLocalModule(result.url);
        if (setup) load?.add(result.url, setup);
        return result;
      } finally {
        recordSelection(specifier, context, selected);
        if (scope && setup) scope.record = setup;
      }
    },
    load(url, context, nextLoad) {
      if (active.getStore()) recordNodeLoad(url);
      const paths = viteConfigLookup()?.paths;
      const loaded = nextLoad(url, context);
      return paths && (!mixedLoadHooksSupported || mappedSide(paths))
        ? nativeRequire(url, context, loaded)
        : loaded;
    },
  });
  installed = true;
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
    return specifier.startsWith("#")
      ? resolveNodeFile(paths, specifier, context, {
          next,
          native: (run) => active.exit(run),
        })
      : sideModule(paths, specifier, context, next(specifier, context));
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
  if (specifier.startsWith(parentNamespace)) {
    const request: unknown = JSON.parse(
      specifier.slice(parentNamespace.length),
    );
    if (
      Array.isArray(request) &&
      typeof request[0] === "string" &&
      typeof request[1] === "string"
    ) {
      specifier = request[0];
      context = { ...context, parentURL: request[1] };
    }
  }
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
  // The query of `tsx` is no part of a package name.
  const source = withoutSuffix(specifier, nameQuery(specifier));
  const url = withNativePackagePaths(() =>
    scope.lookup.sync(source, importer, (_, parentURL) =>
      active.exit(() =>
        Array.from(context.conditions).includes("require")
          ? pathToFileURL(
              createRequire(fileURLToPath(parentURL) + query).resolve(
                specifier,
              ),
            ).href
          : nextResolve(specifier, { ...context, parentURL }).url,
      ),
    ),
  );
  return { url, shortCircuit: true };
}

function recordLocalModule(url: string): void {
  const scope = active.getStore();
  const file = nodeFile(url);
  if (!scope?.record || file === undefined) return;
  const { paths } = scope.lookup;
  if (
    !paths.repositoryOwned(file) &&
    !(scope.storybook && paths.dependencyDirectory(file))
  )
    return;

  if (paths.repositoryOwned(file)) scope.record.moduleScope(file);
  let digest: string | undefined;
  try {
    if (fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
      const bytes = fs.readFileSync(file, {
        flag: fs.constants.O_RDONLY | fs.constants.O_NONBLOCK,
      });
      digest = createHash("sha256").update(bytes).digest("hex");
    }
  } catch (error) {
    if (!missingFile(error)) throw error;
  }
  scope.record.read(file, digest);
}
