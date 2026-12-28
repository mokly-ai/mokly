import type { BundleParams } from "../generated/sidecar/BundleParams.js";

import type { ModulePaths } from "./module-paths.js";
import type { ConsumerRequire } from "./paths.js";
import type { viteSetup } from "./vite-setup.js";

const setupFields = {
  vite: true,
  viteInputs: true,
  evaluation: false,
  entryFiles: false,
  parts: true,
  storiesFiles: false,
  fileParts: false,
  instanceNameProps: false,
  moduleResolution: true,
  sourceRoot: true,
  configurationDirectory: true,
  repositoryRoots: true,
} satisfies Record<keyof BundleParams, boolean>;

/** The values of a request that select the Vite setup. A setup serves one key only. */
export function setupKey(
  params: BundleParams,
  paths: ModulePaths,
  directory: string,
  folders: Parameters<typeof viteSetup>[2],
  require: ConsumerRequire,
): string {
  const { rebuildFiles: _rebuildFiles, ...setupInputs } =
    params.viteInputs ?? {};
  const values: Record<string, unknown> = {
    ...params,
    sourceRoot: paths.sourceRoot,
    configurationDirectory: directory,
    repositoryRoots: paths.repositoryRoots,
    viteInputs: setupInputs,
  };
  return JSON.stringify([
    Object.fromEntries(
      Object.entries(setupFields).flatMap(([name, included]) =>
        included ? [[name, values[name]]] : [],
      ),
    ),
    paths.dependencyRoots,
    paths.dependencyRoot,
    folders,
    Object.entries(require.snapshot()).sort(([left], [right]) =>
      left < right ? -1 : left > right ? 1 : 0,
    ),
  ]);
}
