import type { PluginBuild } from "esbuild";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";

import { jsxModuleSource } from "./jsx-module-source.js";
import type { ModulePaths } from "./module-paths.js";
import { generatedNamespace } from "./stylesheet-loader.js";
import {
  authoringModulePath,
  authoringModuleSource,
  runtimeImportAllowed,
} from "./virtual-modules.js";

export function serverModules(
  build: PluginBuild,
  params: BundleParams,
  paths: ModulePaths,
  runtimeKey: string,
) {
  const root = params.sourceRoot;
  const storyUses = params.storiesFiles.length > 0;
  build.onResolve({ filter: /^@mokly\/mokly$/ }, async (args) => ({
    path: JSON.stringify(await authoringModulePath(root, args.importer, paths)),
    namespace: "mokly-authoring",
  }));
  build.onLoad({ filter: /.*/, namespace: "mokly-authoring" }, (args) => ({
    contents: authoringModuleSource(args.path),
    loader: "js",
  }));
  build.onResolve({ filter: /^mokly:runtime$/ }, (args) => {
    if (!runtimeImportAllowed(args.path, generatedNamespace(args)))
      return {
        errors: [{ text: "Mokly's generation runtime is reserved" }],
      };
    return { path: runtimeKey, external: true };
  });
  build.onResolve({ filter: /^mokly:css-map:/ }, (args) => {
    if (!runtimeImportAllowed(args.path, generatedNamespace(args)))
      return {
        errors: [{ text: "Mokly's generation runtime is reserved" }],
      };
    return { path: runtimeKey + args.path, external: true };
  });
  build.onResolve({ filter: /^react\/jsx-dev-runtime$/ }, (args) => ({
    path:
      !storyUses || paths.repositoryOwned(args.importer) ? "jsx" : "dependency",
    namespace: "mokly-jsx",
  }));
  build.onLoad({ filter: /.*/, namespace: "mokly-jsx" }, (args) => ({
    contents: jsxModuleSource(
      root,
      params.configurationDirectory,
      args.path === "dependency"
        ? "package"
        : storyUses
          ? "stories"
          : "repository",
      "development",
    ),
    resolveDir: root,
    loader: "js",
  }));
}
