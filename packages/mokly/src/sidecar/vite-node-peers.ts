import { AsyncLocalStorage } from "node:async_hooks";
import { pathToFileURL } from "node:url";

import { answerResolve, registerBaseHooks } from "./base-resolve-hooks.js";
import type { Generation } from "./bundle.js";
import { dependencyDirectory } from "./importer-resolution.js";
import { installStateFiles } from "./install-state-files.js";
import type { ModulePaths } from "./module-paths.js";
import { inside, repositoryOwned } from "./path-scope.js";
import { mixedLoadHooksSupported } from "./postcss-loader-options.js";
import { resolvePaths } from "./resolve-paths.js";
import { FreshViteWorker } from "./vite-errors.js";
import {
  linkedFile,
  nativeRequire,
  nodeFile,
  resolveNodeFile,
  sideModule,
} from "./vite-node-files.js";
import {
  mappedPaths,
  recordNodeImport,
  recordNodeLoad,
} from "./vite-node-loads.js";

const active = new AsyncLocalStorage<Generation | undefined>();
const loadedFiles = new Map<string, string | null>();
const loadedDirectories = new Map<string, string>();
let loadedPeers: string | undefined;
let installed = false;

/** Admit a generation before it can populate the process-wide Node caches. */
export function retainViteNodeInputs(
  generation: Generation,
  sourceRoot: string,
): void {
  const { peers, inputs, inputDirectories } = generation.compiled;
  const selectedPeers = JSON.stringify(Object.entries(peers).sort());
  if (loadedPeers !== undefined && loadedPeers !== selectedPeers)
    throw new FreshViteWorker();

  const states = new Set(
    generation.dependencyRoots
      .flatMap(installStateFiles)
      .map(({ file }) => file),
  );
  const nodeInput = ([file]: [string, unknown]) =>
    states.has(file) ||
    !repositoryOwned(sourceRoot, generation.dependencyRoots, file);
  const files = Object.entries(inputs).filter(nodeInput);
  const directories = Object.entries(inputDirectories)
    .filter(nodeInput)
    .map(([directory, names]) => [directory, JSON.stringify(names)] as const);
  if (
    files.some(([file, digest]) => conflicts(loadedFiles, file, digest)) ||
    directories.some(([file, names]) =>
      conflicts(loadedDirectories, file, names),
    )
  )
    throw new FreshViteWorker();

  loadedPeers = selectedPeers;
  for (const [file, digest] of files) loadedFiles.set(file, digest);
  for (const [directory, names] of directories)
    loadedDirectories.set(directory, names);
}

/** Admit files that stand for the packages which this process loads from now on. */
export function retainNodeFiles(
  files: ReadonlyMap<string, string | null>,
): void {
  for (const [file, digest] of files)
    if (conflicts(loadedFiles, file, digest)) throw new FreshViteWorker();
  for (const [file, digest] of files) loadedFiles.set(file, digest);
}

function conflicts(
  loaded: ReadonlyMap<string, string | null>,
  file: string,
  current: string | null,
): boolean {
  const prior = loaded.get(file);
  return prior !== undefined && prior !== current;
}

/** Native dependency imports and lazy requires share this generation's peers and source files. */
export function withViteNodePeers<T>(
  generation: Generation | undefined,
  run: () => T,
): T {
  if (!generation?.compiled.vite) return active.run(undefined, run);
  if (!installed) {
    registerBaseHooks(basePaths, {
      resolve(specifier, context, nextResolve) {
        const generation = active.getStore();
        const react = /^(react|react-dom)(?:\/|$)/.test(specifier);
        const paths = generation && mappedPaths(generation);
        const parent = (react || paths) && nodeFile(context.parentURL);
        const native = () => {
          const result = nextResolve(specifier, context);
          if (generation && !paths) recordNodeImport(context, result.url);
          return result;
        };
        if (!generation || !parent) return native();
        const installed =
          dependencyParent(generation, parent) || linkedFile(parent);
        if (!installed || !react) {
          if (!paths || !(installed || paths.repositoryOwned(parent)))
            return native();
          const result =
            resolvePaths(specifier, context, nextResolve, (found) =>
              sideModule(paths, specifier, context, found),
            ) ??
            resolveNodeFile(paths, specifier, context, {
              next: nextResolve,
              native: (run) => active.exit(run),
            });
          recordNodeImport(context, result.url);
          return result;
        }
        const peer = generation.compiled.peers[specifier];
        if (typeof peer !== "string")
          throw Object.assign(
            new Error(
              `could not resolve ${specifier} under the selected dependency policy`,
            ),
            { code: "MODULE_NOT_FOUND" },
          );
        const { href } = pathToFileURL(peer);
        recordNodeImport(context, href);
        return { url: href, shortCircuit: true };
      },
      load(url, context, nextLoad) {
        const generation = active.getStore();
        if (generation) recordNodeLoad(url);
        const loaded = nextLoad(url, context);
        return generation &&
          (!mixedLoadHooksSupported || mappedPaths(generation))
          ? nativeRequire(url, context, loaded)
          : loaded;
      },
    });
    installed = true;
  }
  if (mappedPaths(generation)) answerResolve(true);
  return active.run(generation, run);
}

function basePaths(): ModulePaths | undefined {
  const generation = active.getStore();
  return generation && mappedPaths(generation);
}

function dependencyParent(generation: Generation, file: string): boolean {
  return (
    generation.dependencyRoots.some((root) => inside(root, file)) ||
    dependencyDirectory(generation.params.sourceRoot, file) !== undefined ||
    dependencyDirectory(
      generation.params.moduleResolution.dependencyRoot,
      file,
    ) !== undefined
  );
}
