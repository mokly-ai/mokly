import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { createRequire, isBuiltin } from "node:module";
import type { ResolveFnOutput, ResolveHookSync } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

import { answerBaseResolve, registerBaseHooks } from "./base-resolve-hooks.js";
import { missingFile } from "./file-digests.js";
import type { ModulePaths } from "./module-paths.js";
import { mixedLoadHooksSupported } from "./postcss-loader-options.js";
import { bareSpecifier } from "./specifier.js";
import { withNativePackagePaths } from "./storybook-vite-files.js";
import { probeNodeImport } from "./vite-import-probes.js";
import {
  mappedSide,
  nativeRequire,
  resolveNodeFile,
  sideModule,
} from "./vite-node-files.js";
import type { NodeResolve } from "./vite-node-files.js";
import { recordNodeImport, recordNodeLoad } from "./vite-node-loads.js";
import { PostcssLoad } from "./vite-postcss-load.js";
import type { ViteLookup } from "./vite-resolution.js";
import type { SetupRecord } from "./vite-setup-record.js";

interface Scope {
  lookup: ViteLookup;
  record?: SetupRecord;
  storybook?: boolean;
  postcss?: PostcssLoad;
}

/** Include installed preset modules in a Storybook setup's input record. */
export async function recordStorybookSetup<T>(
  lookup: ViteLookup,
  record: SetupRecord,
  run: () => Promise<T>,
): Promise<T> {
  installHooks(lookup);
  const scope: Scope = { lookup, record, storybook: true };
  try {
    return await active.run(scope, run);
  } finally {
    delete scope.record;
  }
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
  installHooks(lookup);
  const scope: Scope = { lookup, record };
  try {
    return await active.run(scope, run);
  } finally {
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
  const load = new PostcssLoad(configs, scope.lookup.paths);
  scope.postcss = load;
  return () => {
    if (scope.postcss === load) load.join(record);
    delete scope.postcss;
  };
}

function installHooks(lookup: ViteLookup | undefined): void {
  registerSetupHooks();
  if (lookup && mappedSide(lookup.paths)) answerBaseResolve();
}

function registerSetupHooks(): void {
  if (installed) return;
  registerBaseHooks(basePaths, {
    resolve(specifier, context, nextResolve) {
      const scope = active.getStore();
      const imported =
        scope?.record && scope.postcss?.imports(specifier, context.parentURL);
      const setup = scope?.record;
      if (scope && imported) scope.record = scope.postcss!.record;
      try {
        const next: NodeResolve["next"] = (specifier, context) =>
          resolveConfigModule(specifier, context, nextResolve);
        const paths = viteConfigLookup()?.paths;
        let result: ResolveFnOutput;
        if (paths && mappedSide(paths)) {
          // Node keeps these modules, so a page gets the instance that the setup loaded.
          result = specifier.startsWith("#")
            ? resolveNodeFile(paths, specifier, context, {
                next,
                native: (run) => active.exit(run),
              })
            : sideModule(paths, specifier, context, next(specifier, context));
        } else result = next(specifier, context);
        if (scope) recordNodeImport(context, result.url);
        recordLocalModule(result.url);
        if (imported) scope?.postcss?.add(result.url);
        return result;
      } finally {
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

function basePaths(): ModulePaths | undefined {
  const paths = viteConfigLookup()?.paths;
  return paths && mappedSide(paths) ? paths : undefined;
}

const resolveConfigModule: ResolveHookSync = (
  specifier,
  context,
  nextResolve,
) => {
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
  const url = withNativePackagePaths(() =>
    scope.lookup.sync(specifier, importer, (source, parentURL) =>
      active.exit(() =>
        Array.from(context.conditions).includes("require")
          ? pathToFileURL(createRequire(parentURL).resolve(source)).href
          : nextResolve(source, { ...context, parentURL }).url,
      ),
    ),
  );
  return { url, shortCircuit: true };
};

function recordLocalModule(url: string): void {
  const scope = active.getStore();
  if (!scope?.record || !url.startsWith("file:")) return;
  const file = fileURLToPath(url);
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
