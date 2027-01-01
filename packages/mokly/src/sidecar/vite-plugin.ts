import type { Plugin } from "vite";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";

import { cssModulePrefix } from "./css-modules.js";
import { jsxModuleSource } from "./jsx-module-source.js";
import type { ModulePaths } from "./module-paths.js";
import { transformSource, viteModuleForm } from "./source-transform.js";
import { nextFontModulePrefix } from "./storybook-vite-next-fonts.js";
import {
  authoringModuleSource,
  cssModuleSource,
  runtimeImportAllowed,
} from "./virtual-modules.js";
import {
  viteCssEnabled,
  viteCssModule,
  viteStylesheet,
  viteStylesheetValue,
} from "./vite-css-paths.js";
import type { ViteCssTransform } from "./vite-css-transform.js";
import { recordViteInput } from "./vite-inputs.js";
import type { ViteInstallState } from "./vite-install-state.js";
import type { ViteJsxSources } from "./vite-jsx-sources.js";
import {
  resolveViteLibrary,
  resolveViteModule,
} from "./vite-module-resolve.js";
import { followJsx, placeJsx, reportJsxMoves } from "./vite-moved-jsx.js";
import type { VitePluginReports } from "./vite-plugin-inputs.js";
import type { VitePeers } from "./vite-react-peers.js";
import type { ViteLookup } from "./vite-resolution.js";
import {
  delegatedViteResolve,
  viteHookResolver,
} from "./vite-resolve-dispatch.js";
import type { ViteStyles } from "./vite-styles.js";
import {
  viteDependencyJsx,
  viteEntry,
  viteFile,
  viteId,
  viteJsx,
  viteProductionJsx,
} from "./vite-urls.js";

const jsxModules = new Set([viteJsx, viteDependencyJsx, viteProductionJsx]);

export interface ViteCompileSettings {
  storyUses: boolean;
}

/** The result of one import of a module. */
export interface ViteRequest {
  /** The name after each alias. */
  name: string;
  /** The name that Vite looked up. A plugin that answered itself gives none. */
  reached: string | undefined;
  target: string;
}

export interface ViteInputs {
  params: BundleParams;
  compile: ViteCompileSettings;
  paths: ModulePaths;
  runtimeKey: string;
  entry: string;
  entryImports: Map<string, string>;
  files: Map<string, Uint8Array>;
  /** The state of each file of `files` when the last compile verified its bytes. */
  states?: Map<string, string>;
  pluginInputs: Map<string, string | null>;
  /**
   * The files that the setup of this request read or looked for so far, with the digest or the
   * absence of each. A request that keeps an earlier setup has none.
   */
  setupReads?: () => Iterable<[string, string | null | undefined]>;
  /** The files of `setupReads` that somebody wrote while the setup loaded. */
  setupWrites?: () => string[];
  install: ViteInstallState;
  diagnostic: (line: string) => void;
  cssModules: Set<string>;
  jsxSources: ViteJsxSources;
  styles: ViteStyles;
  lookup: ViteLookup;
  peers: VitePeers;
  resolutions: Map<string, Map<string, ViteRequest>>;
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
        if (
          source === viteEntry ||
          jsxModules.has(source) ||
          input.jsxSources.has(source)
        )
          return source;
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
            caller === viteJsx ||
            caller === viteProductionJsx ||
            input.jsxSources.has(caller)
              ? "mokly-jsx"
              : importer?.startsWith("\0mokly-authoring:")
                ? "mokly-authoring"
                : importer?.startsWith("\0mokly-style:") ||
                    importer?.startsWith(nextFontModulePrefix)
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

/** Follow the JSX of each repository module from its authored code to its compiler. */
export function moklyViteJsxPlugin(current: () => ViteInputs): Plugin {
  return {
    name: "mokly-jsx",
    enforce: "pre",
    configureServer: {
      order: "pre",
      handler({ environments }) {
        for (const { plugins } of Object.values(environments))
          reportJsxMoves(plugins);
      },
    },
    transform: {
      order: "pre",
      handler(code, id) {
        const form = viteModuleForm(viteId(id), current().paths);
        if (form) followJsx(this, form, code);
      },
    },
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
      const { compile, paths } = current();
      const form = viteModuleForm(viteId(id), paths);
      if (!form) return;
      const edited = transformSource(code, form, compile.storyUses);
      if (edited) placeJsx(this, edited.sites);
      return edited?.code;
    },
    async load(id) {
      const input = current();
      const inline = css.forId(id);
      const { params, paths } = input;
      if (id === viteEntry) return input.entry;
      const jsxSource = input.jsxSources.source(input, id);
      if (jsxSource) return jsxSource;
      if (jsxModules.has(id))
        return jsxModuleSource(
          paths.sourceRoot,
          params.configurationDirectory,
          id === viteDependencyJsx
            ? "package"
            : input.compile.storyUses
              ? "stories"
              : "repository",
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
      if (inline || !viteStylesheet(confined) || viteStylesheetValue(id))
        return;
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
