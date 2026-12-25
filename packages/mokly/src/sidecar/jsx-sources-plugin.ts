import { createHash } from "node:crypto";

import type { OnResolveResult, Plugin } from "esbuild";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";

import type { VirtualOrigin } from "./bundle-errors.js";
import { jsxModuleSource, jsxRuntimeMode } from "./jsx-module-source.js";
import type { ModulePaths } from "./module-paths.js";

const namespace = "mokly-jsx-source";
const original = "mokly:jsx-source";

/**
 * Route the JSX of a repository module through the selected installed runtime and style
 * adapter, when the module can record story uses or is in `edited`.
 */
export function jsxSourcesPlugin(
  params: BundleParams,
  paths: ModulePaths,
  origins: Map<string, VirtualOrigin>,
  edited: ReadonlyMap<string, unknown>,
): Plugin {
  const storyUses = params.storiesFiles.length > 0;
  const wrappers = new Map<
    string,
    {
      resolved: OnResolveResult;
      mode: NonNullable<ReturnType<typeof jsxRuntimeMode>>;
    }
  >();
  return {
    name: namespace,
    setup(build) {
      build.onResolve(
        { filter: /^mokly:jsx-source$/, namespace },
        (args) => wrappers.get(args.importer)?.resolved,
      );
      build.onResolve({ filter: /\/jsx(-dev)?-runtime$/ }, async (args) => {
        if (
          args.pluginData !== undefined ||
          args.namespace !== "file" ||
          args.path.startsWith("react/") ||
          !(storyUses || edited.has(args.importer)) ||
          !paths.repositoryOwned(args.importer)
        )
          return;
        const resolved = await build.resolve(args.path, {
          importer: args.importer,
          resolveDir: args.resolveDir,
          kind: args.kind,
          pluginData: original,
        });
        if (resolved.errors.length) return resolved;
        const wrapped =
          resolved.namespace === "mokly-style"
            ? origins.get(`mokly-style:${resolved.path}`)?.wrapped
            : resolved.path;
        if (!wrapped || paths.repositoryOwned(wrapped)) return resolved;
        const mode = jsxRuntimeMode(args.path)!;
        const id = createHash("sha256")
          .update(JSON.stringify([args.importer, args.path, mode]))
          .digest("hex");
        wrappers.set(id, { resolved, mode });
        origins.set(`${namespace}:${id}`, { importer: args.importer, wrapped });
        return { path: id, namespace };
      });
      build.onLoad({ filter: /.*/, namespace }, (args) => ({
        contents: jsxModuleSource(
          params.sourceRoot,
          params.configurationDirectory,
          storyUses ? "stories" : "repository",
          wrappers.get(args.path)!.mode,
          original,
        ),
        loader: "js",
      }));
    },
  };
}
