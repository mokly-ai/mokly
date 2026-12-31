import path from "node:path";

import type { build, Loader } from "esbuild";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";

import { virtualEntry } from "./bundle-entry.js";
import { configuredFiles } from "./configured-files.js";
import { moduleFiles } from "./module-files.js";
import type { ModulePaths } from "./module-paths.js";
import { nativeLogOverride } from "./native-resolution.js";
import type { Resolution } from "./native-resolution.js";
import type { ConsumerRequire } from "./paths.js";
import { consumerPlugins } from "./plugins.js";
import type { BundleInputs } from "./plugins.js";
import type { ResolutionEvidence } from "./resolution-evidence.js";
import { nativeLoaders, resolutionOptions } from "./resolution.js";
import type { ServeEditImports } from "./serve-edit-imports.js";

/** Warnings that can leave the require target unknown until evaluation. */
export const runtimeRequireWarnings = {
  "unsupported-require-call": "warning",
  "indirect-require": "warning",
  "direct-eval": "warning",
} as const;

interface BundleBuild {
  params: BundleParams;
  paths: ModulePaths;
  inputs: BundleInputs;
  require: ConsumerRequire;
  runtimeKey: string;
  resolution: Resolution;
  reads: Map<string, Uint8Array>;
  contents: string;
  previews: ReadonlyMap<string, string>;
  evidence: ResolutionEvidence | undefined;
  editImports: ServeEditImports | undefined;
  resolveFilters: readonly RegExp[] | undefined;
  handledImports: Set<string> | undefined;
}

/** The esbuild options and plugin order shared by each compile attempt. */
export function bundleOptions({
  params,
  paths,
  inputs,
  require,
  runtimeKey,
  resolution,
  reads,
  contents,
  previews,
  evidence,
  editImports,
  resolveFilters,
  handledImports,
}: BundleBuild) {
  for (const file of previews.values()) paths.addConfigured(file);
  if (evidence) paths.workspaceLookups.recordInto(evidence.physical);
  return {
    ...consumerOptions(params),
    stdin: {
      contents,
      resolveDir: params.sourceRoot,
      sourcefile: path.resolve(params.sourceRoot, virtualEntry),
    },
    outdir: path.resolve(params.sourceRoot, ".context/sidecar-output"),
    format: "cjs",
    target: "node22",
    jsxDev: true,
    // Keep function names and stack frames independent of other modules.
    keepNames: true,
    logOverride: {
      ...(resolution.mode === "native" && nativeLogOverride),
      ...(editImports && runtimeRequireWarnings),
    },
    plugins: [
      configuredFiles(paths, resolution),
      ...(evidence ? [evidence.plugin] : []),
      moduleFiles(inputs, evidence, params.moduleResolution.aliases),
      ...(editImports ? [editImports.plugin] : []),
      ...consumerPlugins(params, inputs, require, paths, {
        runtimeKey,
        resolution,
        reads,
        resolveFilters,
        handledImports,
      }),
    ],
  } satisfies Parameters<typeof build>[0];
}

/** Keep the server's package conditions and loaders for both output targets. */
export function consumerOptions(params: BundleParams) {
  const settings = params.moduleResolution;
  return {
    absWorkingDir: path.resolve(
      params.sourceRoot,
      params.configurationDirectory,
    ),
    absPaths: ["metafile", "log"],
    bundle: true,
    write: false,
    platform: "node",
    jsx: "automatic",
    metafile: true,
    logLevel: "silent",
    ...resolutionOptions(params.sourceRoot, settings),
    loader: nativeLoaders(settings) as Record<string, Loader>,
  } as const satisfies Parameters<typeof build>[0];
}
