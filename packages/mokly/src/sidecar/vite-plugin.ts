import path from "node:path";

import type { Plugin } from "vite";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";

import { cssModulePrefix } from "./css-modules.js";
import type { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";
import {
  storyBodySource,
  transformStoryBodies,
} from "./story-body-transform.js";
import {
  authoringModulePath,
  authoringModuleSource,
  cssModuleSource,
  jsxModuleSource,
  runtimeImportAllowed,
} from "./virtual-modules.js";
import {
  viteCssEnabled,
  viteCssModule,
  viteStylesheet,
} from "./vite-css-paths.js";
import type { ViteCssTransform } from "./vite-css-transform.js";
import { viteExternal } from "./vite-external.js";
import { recordViteInput } from "./vite-inputs.js";
import type { VitePluginReports } from "./vite-plugin-inputs.js";
import { viteReactImport } from "./vite-react-peers.js";
import type { VitePeers } from "./vite-react-peers.js";
import type { ViteLookup } from "./vite-resolution.js";
import {
  delegatedViteResolve,
  viteHookResolver,
} from "./vite-resolve-dispatch.js";
import type { ViteStyles } from "./vite-styles.js";
import {
  viteCss,
  viteDependencyJsx,
  viteEntry,
  viteFile,
  viteId,
  viteJsx,
  viteModuleSuffix,
  viteProductionJsx,
} from "./vite-urls.js";

const jsxModules = new Set([viteJsx, viteDependencyJsx, viteProductionJsx]);

export interface ViteInputs {
  params: BundleParams;
  paths: ModulePaths;
  runtimeKey: string;
  entry: string;
  entryImports: Map<string, string>;
  files: Map<string, Uint8Array>;
  pluginInputs: Map<string, string | null>;
  diagnostic: (line: string) => void;
  cssModules: Set<string>;
  styles: ViteStyles;
  lookup: ViteLookup;
  peers: VitePeers;
  resolutions: Map<string, Map<string, string>>;
  external: (
    source: string,
    importer: string | undefined,
  ) => Promise<string | undefined>;
}

export function moklyViteFirstPlugin(
  current: () => ViteInputs,
  reports: VitePluginReports,
  css: ViteCssTransform,
): Plugin {
  return {
    name: "mokly-first",
    enforce: "pre",
    ...reports.hooks(current),
    resolveId: {
      order: "pre",
      async handler(source, importer, options) {
        if (delegatedViteResolve(source, importer, options.custom)) return;
        const input = current();
        source = viteId(source);
        const inline = css.forId(source);
        if (inline) return inline.id;
        if (source === viteEntry || jsxModules.has(source)) return source;
        if (importer === viteEntry) {
          const file = viteFile(source);
          if (file && input.paths.configuredFile(file)) {
            const resolved = await input.paths.resolve(file);
            input.entryImports.set(file, resolved);
            return resolved;
          }
        }
        if (
          source.startsWith("mokly:runtime") ||
          source.startsWith(cssModulePrefix)
        ) {
          const caller = viteId(importer ?? "");
          const namespace =
            caller === viteJsx || caller === viteProductionJsx
              ? "mokly-jsx"
              : importer?.startsWith("\0mokly-authoring:")
                ? "mokly-authoring"
                : importer?.startsWith("\0mokly-style:")
                  ? "mokly-style"
                  : importer && viteStylesheet(viteFile(importer) ?? "")
                    ? "mokly-css"
                    : "";
          if (!runtimeImportAllowed(source, namespace))
            throw new Error("Mokly's generation runtime is reserved");
          return {
            id:
              source === "mokly:runtime"
                ? input.runtimeKey
                : input.runtimeKey + source,
            external: true,
          };
        }
        const dispatch = viteHookResolver(this, options);
        const resolve: ViteLookup["resolve"] = (id, from) =>
          input.lookup.resolveFromHook(id, from, dispatch);
        return (
          input.styles.original(source, importer) ??
          (await resolveViteLibrary(input, source, importer, resolve)) ??
          resolveViteModule(input, source, importer, resolve)
        );
      },
    },
  };
}

/** Resolve protected library imports at both Vite's hook and the runner boundary. */
export async function resolveViteLibrary(
  input: ViteInputs,
  source: string,
  importer?: string,
  resolve = input.lookup.resolve.bind(input.lookup),
): Promise<string | undefined> {
  if (source === "@mokly/mokly") {
    const file = await authoringModulePath(
      input.paths.sourceRoot,
      viteFile(importer ?? "") ?? "",
      input.paths,
    );
    const suffix = viteModuleSuffix(importer ?? "");
    const args = file && suffix ? [file, file + suffix] : [file];
    return (
      "\0mokly-authoring:" +
      args
        .map((argument) =>
          JSON.stringify(argument)
            .replaceAll("?", "\\u003f")
            .replaceAll("#", "\\u0023"),
        )
        .join(",")
    );
  }
  const file = viteFile(importer ?? "");
  const react = viteReactImport(
    source,
    input.peers,
    !!file && input.paths.repositoryOwned(file),
  );
  if (react) return react;
  return input.styles.resolve(source, importer, resolve, input.external);
}

async function resolveViteModule(
  { params, paths, lookup, external: native, resolutions }: ViteInputs,
  source: string,
  importer: string | undefined,
  resolve: ViteLookup["resolve"],
) {
  const resolution = await resolve(source, importer);
  if (!resolution) return null;
  const { resolved } = resolution;
  const confined = viteFile(resolved.id);
  if (!confined) return resolved;
  const authoredBy = importer && viteFile(importer);
  if (
    authoredBy &&
    !source.includes("\0") &&
    !(path.isAbsolute(source) && inside(paths.sourceRoot, source))
  ) {
    const id = viteId(importer!);
    let imports = resolutions.get(id);
    if (!imports) resolutions.set(id, (imports = new Map()));
    imports.set(source, resolved.id);
  }
  await paths.dependencyUsage.resolved(
    resolution.source,
    importer
      ? path.dirname(importer)
      : path.resolve(params.sourceRoot, params.configurationDirectory),
    confined,
  );
  if (viteStylesheet(confined))
    return { ...resolved, external: false, id: viteCss(confined) };
  const external =
    !lookup.mockFiles.has(confined) &&
    !paths.repositoryOwned(confined) &&
    (await native(resolution.source, importer));
  return {
    ...resolved,
    external: false,
    id: external
      ? viteExternal(await paths.resolve(external))
      : resolved.external && !paths.repositoryOwned(confined)
        ? viteExternal(confined)
        : resolved.id,
  };
}

/** Provide Mokly's virtual source modules and record consumed files. */
export function moklyVitePlugin(
  current: () => ViteInputs,
  css: ViteCssTransform,
): Plugin {
  return {
    name: "mokly",
    enforce: "pre",
    transform(code, id) {
      const { params, paths } = current();
      const file = viteFile(id);
      if (
        file &&
        params.storiesFiles.length &&
        paths.repositoryOwned(file) &&
        storyBodySource(file)
      )
        return transformStoryBodies(code, file);
    },
    async load(id) {
      const input = current();
      const inline = css.forId(id);
      const { params, paths } = input;
      if (id === viteEntry) return input.entry;
      if (jsxModules.has(id))
        return jsxModuleSource(
          paths.sourceRoot,
          params.configurationDirectory,
          id !== viteDependencyJsx && params.storiesFiles.length > 0,
          id === viteProductionJsx ? "production" : "development",
        );
      if (id.startsWith("\0mokly-authoring:"))
        return (
          `import runtime from "mokly:runtime";\n` +
          authoringModuleSource(
            id.slice("\0mokly-authoring:".length),
            "runtime",
          )
        );
      const style = input.styles.source(id);
      if (style) return style;
      const file = viteFile(id);
      if (!file) return;
      const confined = await paths.resolve(file);
      await recordViteInput(input, confined);
      if (inline || !viteStylesheet(confined)) return;
      if (
        !viteCssModule(confined) ||
        !viteCssEnabled(params.moduleResolution.loaders, confined)
      )
        return "export default {};";
      const name = paths.name(confined);
      input.cssModules.add(name);
      return (
        `import runtime from "mokly:runtime";\n` +
        cssModuleSource(name, "runtime")
      );
    },
  };
}
