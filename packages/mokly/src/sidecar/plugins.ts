import nodeFs from "node:fs";
import path from "node:path";

import type { Loader, OnResolveArgs, Plugin, PluginBuild } from "esbuild";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";

import { assetModule, assetType, consumerLoader } from "./asset-imports.js";
import { resolveBesideCopy } from "./base-copies.js";
import type { BaseCopies } from "./base-copies.js";
import {
  browserResolution,
  disabledBrowserModule,
} from "./browser-resolution.js";
import type { VirtualOrigin } from "./bundle-errors.js";
import { detail } from "./errors.js";
import { fileState } from "./file-states.js";
import { importPath } from "./importer-resolution.js";
import { jsxSourcesPlugin } from "./jsx-sources-plugin.js";
import type { ModulePaths } from "./module-paths.js";
import { plannedResult } from "./native-plan.js";
import { importCallbackKey, nativeResolution } from "./native-resolution.js";
import type { Resolution } from "./native-resolution.js";
import type { ConsumerRequire } from "./paths.js";
import { serverModules } from "./server-modules.js";
import { attributeLoaders, sourceLoaders } from "./source-loaders.js";
import { transformEsbuildSource } from "./source-transform.js";
import type { Edit } from "./story-body-edits.js";
import { styleAdaptersPlugin } from "./style-adapters-plugin.js";
import { stylesheetLoader } from "./stylesheet-loader.js";

export interface BundleInputs {
  files: Map<string, Uint8Array>;
  copies: BaseCopies;
  cssModules: Set<string>;
  /** The edits of each repository module that Mokly changed before the compile. */
  edits: Map<string, readonly Edit[]>;
  virtualOrigins: Map<string, VirtualOrigin>;
  /** The state of each module file before its read. The core reads the stylesheets itself. */
  states?: Map<string, string>;
}

export interface BrowserModules {
  setup(build: PluginBuild): void;
  css(file: string): string;
  asset(file: string): string;
  source(file: string, contents: Uint8Array | string): Uint8Array | string;
}

interface ConsumerPluginOptions {
  runtimeKey?: string;
  resolution?: Resolution;
  reads?: BundleInputs["files"];
  resolveFilters?: readonly RegExp[] | undefined;
  handledImports?: Set<string> | undefined;
  browser?: BrowserModules;
}

export function consumerPlugins(
  params: BundleParams,
  inputs: BundleInputs,
  require: ConsumerRequire | undefined,
  paths: ModulePaths,
  {
    runtimeKey = "mokly:runtime",
    resolution = { mode: "full" },
    reads = inputs.files,
    resolveFilters = [/.*/],
    handledImports,
    browser,
  }: ConsumerPluginOptions = {},
): Plugin[] {
  const storyUses = !browser && params.storiesFiles.length > 0;
  return [
    ...(require ? [require.peerPlugin] : []),
    ...(browser
      ? []
      : [
          jsxSourcesPlugin(params, paths, inputs.virtualOrigins),
          styleAdaptersPlugin(params, inputs.virtualOrigins),
        ]),
    {
      name: "mokly-consumer",
      setup(build) {
        const stylesheet = stylesheetLoader(
          params,
          inputs,
          paths,
          reads,
          browser?.css,
        );
        build.onLoad({ filter: /.*/, namespace: "file" }, async (args) => {
          // A native compile keeps each path. Its plan then finds the copies.
          let file = args.path;
          try {
            if (resolution.mode !== "native")
              file = inputs.copies.load(paths, file);
          } catch (error) {
            return { errors: [{ text: detail(error) }] };
          }
          // An alias, a package export, or an extensionless name can reach a
          // stylesheet in every resolution mode, so the file decides here.
          if (file.endsWith(".css")) return stylesheet(file);
          const type = args.with.type ?? "";
          const attribute = Object.hasOwn(attributeLoaders, type)
            ? attributeLoaders[type]
            : undefined;
          const extension = path.extname(file);
          const loader =
            attribute ??
            consumerLoader(file, params.moduleResolution.loaders) ??
            sourceLoaders[extension] ??
            (assetType(file)
              ? "asset"
              : extension === ".txt"
                ? "text"
                : undefined);
          if (!loader) return undefined;
          if (loader === "file" && !assetType(file, loader))
            return {
              errors: [
                {
                  text: `file loader cannot deliver ${paths.name(file)}; use a binary or text loader for this type`,
                },
              ],
            };
          let contents = reads.get(file);
          if (contents === undefined) {
            const state = inputs.states && fileState(file);
            if (state) inputs.states?.set(file, state);
            try {
              contents = nodeFs.readFileSync(file);
            } catch {
              try {
                contents = await new Promise<Buffer>((resolve, reject) => {
                  nodeFs.readFile(file, (error, bytes) => {
                    if (error) reject(error);
                    else resolve(bytes);
                  });
                });
              } catch (error) {
                if (error && typeof error === "object")
                  Error.captureStackTrace(error);
                throw error;
              }
            }
            reads.set(file, contents);
          }
          inputs.files.set(file, contents);
          if (loader === "asset" || loader === "file") {
            const name = paths.name(file);
            const token = assetModule(name, inputs.files);
            return browser
              ? { contents: browser.asset(name), loader: "js" }
              : { contents: token, loader: "text" };
          }
          const edited = transformEsbuildSource(
            contents,
            file,
            loader,
            paths,
            storyUses,
          );
          if (edited) inputs.edits.set(file, edited.edits);
          const source = edited?.code ?? contents;
          return {
            contents: args.suffix
              ? source
              : (browser?.source(file, source) ?? source),
            loader: loader as Loader,
          };
        });
        if (browser) {
          browser.setup(build);
          browserResolution(
            build,
            paths,
            inputs.copies,
            resolution.mode === "native",
          );
        } else serverModules(build, params, paths, runtimeKey);
        if (require)
          build.onResolve(
            { filter: /^(react|react-dom)(\/.*)?$/ },
            async (args) => {
              if (args.pluginData === "consumer-peer") return;
              try {
                return {
                  path: await require.resolvePeer(args.path),
                  external: true,
                };
              } catch (error) {
                return { errors: [{ text: detail(error) }] };
              }
            },
          );
        build.onResolve({ filter: /\.css$/ }, async (args) => {
          if (args.pluginData === "css-resolved") return;
          const { resolved, directory } = await resolveBesideCopy(
            paths,
            build,
            args,
            "css-resolved",
            inputs.copies,
          );
          if (resolved.errors.length) return { errors: resolved.errors };
          if (browser && disabledBrowserModule(resolved)) return;
          try {
            const file = await importPath(
              paths,
              args.path,
              resolved,
              directory,
            );
            return {
              path: inputs.copies.resolved(file),
              suffix: resolved.suffix,
            };
          } catch (error) {
            return { errors: [{ text: detail(error) }] };
          }
        });
        const resolve = async (args: OnResolveArgs) => {
          if (
            ["repository-resolved", "css-resolved", "consumer-peer"].includes(
              args.pluginData,
            ) ||
            !["file", ""].includes(args.namespace)
          )
            return;
          // esbuild resolves this import itself; the bundle classifies the
          // module after the compile and can plan a second compile.
          if (resolution.mode === "native" && nativeResolution(paths, args))
            return;
          if (args.pluginData === undefined)
            handledImports?.add(
              importCallbackKey(args.importer, args.path, args.kind),
            );
          const planned =
            resolution.mode === "planned" && args.pluginData === undefined
              ? resolution.plan.get(args.importer, args.path, args.kind)
              : undefined;
          if (planned && resolution.mode === "planned") {
            const { plan } = resolution.plan;
            const result = await plannedResult(paths, args, plan, planned);
            if (result.path) inputs.copies.resolved(result.path);
            return result;
          }
          const { resolved, directory } = await resolveBesideCopy(
            paths,
            build,
            args,
            "repository-resolved",
            inputs.copies,
          );
          if (browser && resolved.external)
            return {
              errors: [
                { text: `browser compile cannot import ${resolved.path}` },
              ],
            };
          if (browser && disabledBrowserModule(resolved)) return;
          if (
            resolved.errors.length ||
            resolved.external ||
            resolved.namespace !== "file"
          )
            return resolved;
          try {
            const file = await importPath(
              paths,
              args.path,
              resolved,
              directory,
            );
            const {
              workspaceSource: _workspaceSource,
              workspaceTarget: _workspaceTarget,
              ...result
            } = resolved;
            return { ...result, path: inputs.copies.resolved(file) };
          } catch (error) {
            return { errors: [{ text: detail(error) }] };
          }
        };
        for (const filter of resolveFilters)
          build.onResolve({ filter }, resolve);
      },
    },
  ];
}
