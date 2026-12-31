import path from "node:path";

import type { BuildEnvironmentOptions, UserConfig } from "vite";

import type { LivePartResult } from "../generated/sidecar/LivePartResult.js";

import type { Generation } from "./bundle.js";
import type { CompileSources } from "./compile-sources.js";
import type { liveModuleInputs } from "./live-modules.js";
import { previewModules } from "./storybook-folders.js";
import { browserStorybookPlugins } from "./storybook-vite-mocks.js";
import { withViteConfigResolution } from "./vite-config-resolution.js";
import { viteModulePaths } from "./vite-context.js";
import { viteEvaluationFailure, viteFailure } from "./vite-errors.js";
import { liveViteNodeImports } from "./vite-live-node.js";
import { liveVitePlugin } from "./vite-live-plugin.js";
import { liveViteEnvironment, liveViteSetups } from "./vite-live-setup.js";
import { verifyOwnerAliasManifests } from "./vite-owner-aliases.js";
import { loadVite } from "./vite-peers.js";
import { ViteLookup } from "./vite-resolution.js";
import { viteSetupEnvironment } from "./vite-setup-environment.js";

type LiveModules = ReturnType<typeof liveModuleInputs>;

export function viteLiveCompiler(
  generation: Generation,
  modules: LiveModules,
  sources: CompileSources,
) {
  const setups = liveViteSetups(generation);
  let inputs: ReturnType<typeof prepare> | undefined;
  async function prepare() {
    const paths = await viteModulePaths(generation.params);
    for (const [, file] of previewModules(
      generation.compiled.storybookPreviews,
    ))
      paths.addConfigured(file);
    return { paths, vite: (await loadVite(generation.require)).api };
  }
  return async (
    part: number,
    handles: readonly string[],
  ): Promise<LivePartResult> => {
    let prepared: Awaited<ReturnType<typeof prepare>> | undefined;
    try {
      const { paths, vite } = (prepared = await (inputs ??= prepare()));
      const setup = setups.setups[part]!;
      const { config, root } = await setups.load(vite, paths, setup);
      const lookup = new ViteLookup(paths, paths.configurationDirectory);
      await setups.useOwnerAliases(vite, lookup, setup);
      const renderer = generation.params.parts?.[part]?.renderer;
      const classes = generation.viteGraphMaps?.[setup.key];
      const maps = classes?.classMaps ?? modules.maps;
      const named = classes?.namedExports ?? generation.viteNamedExports;
      const preview =
        setup.storybook === undefined
          ? undefined
          : generation.compiled.storybookPreviews?.[setup.storybook]?.selected
              ?.file;
      const compile = async (selected: readonly string[]) => {
        const entries = new Map(
          selected.map((handle, index) => [
            `\0mokly-live-view:${index}`,
            handle,
          ]),
        );
        const node = liveViteNodeImports(vite, paths, entries);
        const plugins = [
          ...liveVitePlugin({
            entries,
            renderer,
            lookup,
            modules,
            maps,
            named,
            node,
            sources,
          }),
          node.plugin,
          ...(await browserStorybookPlugins(config.plugins ?? [], {
            paths,
            preview,
            sources,
          })),
        ];
        const settings = buildOptions(config, entries);
        const run = () =>
          withViteConfigResolution(lookup, () =>
            vite.build({
              ...config,
              configFile: false,
              root: config.root ? path.resolve(root, config.root) : root,
              mode: viteSetupEnvironment.mode,
              logLevel: "silent",
              base: "./",
              publicDir: false,
              appType: "custom",
              build: settings,
              environments: {
                client: {
                  ...config.environments?.client,
                  consumer: "client",
                  build: settings,
                },
              },
              plugins: [
                ...plugins,
                {
                  name: "mokly-live-output",
                  enforce: "post",
                  configEnvironment(name, options) {
                    if (name !== "client") return;
                    options.build = settings;
                  },
                  configResolved(config) {
                    lookup.root = config.root;
                    lookup.dedupe = config.environments.client!.resolve.dedupe;
                  },
                  renderChunk: {
                    order: "pre",
                    handler: portableJsxLocations,
                  },
                },
              ],
            }),
          );
        const browser = await liveViteEnvironment(generation, paths).run(run);
        if (!("output" in browser))
          throw new Error(
            "browser compile did not return one in-memory bundle",
          );
        return {
          output: browser.output,
          unavailable: node.unavailable,
          entries,
        };
      };
      const first = await compile(handles);
      const selected = handles.filter(
        (handle) => !first.unavailable.has(handle),
      );
      const result = !first.unavailable.size
        ? first
        : selected.length
          ? await compile(selected)
          : undefined;
      if (result?.unavailable.size && result !== first)
        throw new Error("browser compile still reaches a Node built-in");
      const files = [];
      const views = new Map<string, string>();
      const output = result?.output ?? [];
      const names = new Set(output.map((file) => file.fileName));
      const roots = [
        paths.sourceRoot,
        paths.dependencyRoot,
        ...paths.dependencyRoots,
        ...paths.repositoryRoots,
      ];
      for (const item of output) {
        if (
          item.type !== "chunk" ||
          !/^(view|chunk)-[a-f0-9]+\.js$/u.test(item.fileName)
        )
          throw new Error(
            "browser compile returned a file other than a JavaScript module",
          );
        if (
          [...item.imports, ...item.dynamicImports].some(
            (file) => !names.has(file),
          )
        )
          throw new Error("browser compile has an external module");
        if (
          /\/\/[#@]\s*sourceMappingURL=|\/\*[#@]\s*sourceMappingURL=|\/@fs\/[^\s"'`]/u.test(
            item.code,
          ) ||
          roots.some(
            (file) => file && item.code.includes(vite.normalizePath(file)),
          )
        )
          throw new Error(
            "browser compile contains a source map or absolute path",
          );
        files.push({ name: item.fileName, text: item.code });
        const handle =
          item.facadeModuleId && result?.entries.get(item.facadeModuleId);
        if (handle) views.set(handle, item.fileName);
      }
      if (views.size !== selected.length)
        throw new Error(
          "browser compile did not produce a module for each definition",
        );
      await verifyOwnerAliasManifests(lookup);
      return {
        part,
        status: "compiled",
        files,
        modules: Object.fromEntries(views),
        unavailable: Object.fromEntries(first.unavailable),
      };
    } catch (error) {
      const diagnostic = prepared
        ? viteFailure(error, prepared.paths, undefined, prepared.vite.version)
        : viteEvaluationFailure(error, generation, {
            name: (file) => path.relative(generation.params.sourceRoot, file),
          });
      return { part, status: "failed", diagnostic: diagnostic.message };
    }
  };
}

function buildOptions(
  source: UserConfig,
  entries: ReadonlyMap<string, string>,
): BuildEnvironmentOptions {
  return {
    target:
      source.environments?.client?.build?.target ??
      source.build?.target ??
      "es2022",
    write: false,
    copyPublicDir: false,
    watch: null,
    minify: "oxc",
    sourcemap: false,
    modulePreload: false,
    rolldownOptions: {
      input: [...entries.keys()],
      preserveEntrySignatures: "strict",
      output: {
        format: "es",
        entryFileNames: "view-[hash:16].js",
        chunkFileNames: "chunk-[hash:16].js",
        hashCharacters: "hex",
      },
    },
  };
}

function portableJsxLocations(code: string): string {
  const shorten = (_: string, key: string, _quote: string, file: string) =>
    key + JSON.stringify(path.win32.basename(file));
  return code
    .replace(
      /(\b(?:var|let|const)\s+_jsxFileName\w*(?:\$\d+)?\s*=\s*)(["'`])((?:\/|[A-Za-z]:[\\/])[^"'`\n]+)\2/gu,
      shorten,
    )
    .replace(
      /(\bfileName\s*:\s*)(["'`])((?:\/|[A-Za-z]:[\\/])[^"'`\n]+)\2(?=\s*,\s*lineNumber\s*:\s*\d+\s*,\s*columnNumber\s*:\s*\d+)/gu,
      shorten,
    );
}
