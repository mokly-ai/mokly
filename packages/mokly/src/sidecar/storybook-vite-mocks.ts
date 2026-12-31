import path from "node:path";
import { fileURLToPath } from "node:url";

import type { DevEnvironment, Plugin, PluginOption, Rollup } from "vite";

import type { CompileSources } from "./compile-sources.js";
import type { ModulePaths } from "./module-paths.js";
import { logical } from "./path-scope.js";
import { confinedFile } from "./paths.js";
import { bareSpecifier } from "./specifier.js";
import type { PreviewProbe } from "./storybook-folders.js";
import { storybookMockCalls } from "./storybook-vite-mock-calls.js";
import type { StorybookMockingUtils } from "./storybook-vite-mock-calls.js";
import {
  lookupStorybookMock,
  storybookMockTarget,
} from "./storybook-vite-mock-inputs.js";
import {
  storybookMockRuntime,
  storybookMockRuntimeSource,
} from "./storybook-vite-mock-runtime.js";
import { storybookResolve } from "./storybook-vite-presets.js";
import { viteExternalFile } from "./vite-external.js";
import { recordViteInput } from "./vite-inputs.js";
import type { ViteInputs } from "./vite-plugin.js";
import { viteFile, viteId, viteUrl } from "./vite-urls.js";

const loaderName = "storybook:mock-loader";
const previewName = "storybook:mock-loader-preview";

export const storybookMockPluginNames = [loaderName, previewName];

/** Replace the builder's browser lookups with server-side mock lookups. */
export async function storybookMockPlugins(manifest: string, folder: string) {
  const directory = path.dirname(fileURLToPath(manifest));
  const utilsUrl = storybookResolve(
    "storybook/internal/mocking-utils",
    directory,
  );
  const utils: StorybookMockingUtils = await import(utilsUrl);
  return new StorybookMocks(manifest, folder, utils).plugins();
}

interface MockTarget {
  spy: boolean;
  redirect: string | null;
}

interface BrowserMocks {
  paths: ModulePaths;
  preview: string | undefined;
  sources: CompileSources;
}

class StorybookMocks {
  private targets = new Map<string, MockTarget>();
  private readonly codeSources = new Map<string, string>();
  private preview: string | undefined;
  private input: ViteInputs | undefined;

  constructor(
    private readonly manifest: string,
    private readonly folder: string,
    private readonly utils: StorybookMockingUtils,
    private readonly browser?: BrowserMocks,
  ) {}

  forBrowser(input: BrowserMocks): Plugin[] {
    return new StorybookMocks(
      this.manifest,
      this.folder,
      this.utils,
      input,
    ).plugins();
  }

  private async prepareBrowser(
    context: Pick<Rollup.PluginContext, "resolve" | "environment">,
  ): Promise<void> {
    const browser = this.browser!;
    const preview = browser.preview;
    if (!preview) return;
    this.preview = await browser.paths.resolve(
      path.resolve(browser.paths.sourceRoot, preview),
    );
    const root = context.environment.config.root;
    const calls = storybookMockCalls(
      this.utils,
      this.folder,
      this.preview,
      root,
    );
    for (const { specifier, spy } of calls) {
      const resolved = await context.resolve(specifier, this.preview, {
        skipSelf: true,
      });
      const file = resolved && viteFile(resolved.id);
      if (!file || this.targets.has(file)) continue;
      const { redirect } = storybookMockTarget(
        this.utils,
        root,
        specifier,
        file,
      );
      this.targets.set(file, { spy, redirect });
    }
  }

  async prepare(
    environment: DevEnvironment,
    input: ViteInputs,
    probe: PreviewProbe,
  ) {
    const sourceRoot = input.paths.sourceRoot;
    const selected =
      probe.selections[logical(sourceRoot, this.folder)]?.selected;
    const targets = new Map<string, MockTarget>();
    const packages = new Set<string>();
    const preview = selected
      ? await confinedFile(sourceRoot, selected.file)
      : undefined;
    if (selected && preview) {
      await recordViteInput(input, preview);
      const root = environment.config.root;
      const calls = storybookMockCalls(this.utils, this.folder, preview, root);
      for (const { specifier, spy } of calls) {
        const resolution = await input.lookup
          .resolve(
            specifier,
            path.resolve(sourceRoot, selected.path),
            bareSpecifier(specifier),
          )
          .catch(() => null);
        const file = resolution && viteFile(resolution.resolved.id);
        if (!file || targets.has(file)) continue;
        const { redirect, installed } = await lookupStorybookMock(
          this.utils,
          input,
          root,
          specifier,
          file,
        );
        targets.set(file, { spy, redirect });
        if (installed) packages.add(specifier);
      }
    }
    if (
      this.preview !== preview ||
      JSON.stringify([...this.targets]) !== JSON.stringify([...targets])
    ) {
      environment.moduleGraph.invalidateAll();
      this.codeSources.clear();
    }
    this.preview = preview;
    this.targets = targets;
    this.input = input;
    input.lookup.mockPackages = packages;
    input.lookup.mockFiles = new Set(targets.keys());
    const external = input.external;
    input.external = async (source, importer) => {
      if (packages.has(source) || targets.has(viteFile(source) ?? "")) return;
      const file = await external(source, importer);
      if (file && !targets.has(file)) return file;
    };
    return { targets, codeSources: this.codeSources };
  }

  plugins(): Plugin[] {
    const load = this.load.bind(this);
    const prepare = this.prepareBrowser.bind(this);
    const browser = this.browser;
    const manifest = this.manifest;
    return [
      {
        name: loaderName,
        api: this,
        ...(browser && {
          async buildStart(this: Rollup.PluginContext) {
            await prepare(this);
          },
        }),
        resolveId(source, importer, options) {
          const id = viteId(source);
          if (browser && importer === storybookMockRuntime)
            return this.resolve(source, fileURLToPath(manifest), options);
          if (
            id === storybookMockRuntime ||
            (importer === storybookMockRuntime && viteExternalFile(id))
          )
            return id;
        },
        load: {
          order: "pre",
          handler(id) {
            return load(id, this.addWatchFile.bind(this));
          },
        },
        transform: {
          order: "pre",
          handler: (code, id) => {
            const mock = this.targets.get(viteFile(id) ?? "");
            if (!mock || mock.redirect) return;
            try {
              const transformed = this.utils.getAutomockCode(
                code,
                mock.spy,
                this.utils.babelParser,
              );
              transformed.prepend(
                `import ${JSON.stringify(viteUrl(storybookMockRuntime))};\n`,
              );
              return {
                code: transformed.toString(),
                map: transformed.generateMap(),
              };
            } catch {
              // Storybook leaves modules it cannot automock, such as export *, intact.
              return;
            }
          },
        },
      },
      {
        name: previewName,
        api: this,
        transform: (code, id) => {
          if (id !== this.preview || !this.targets.size) return;
          try {
            return this.utils.rewriteSbMockImportCalls(code);
          } catch {
            return;
          }
        },
      },
    ];
  }

  private async load(id: string, watch: (file: string) => void) {
    if (id === storybookMockRuntime)
      return storybookMockRuntimeSource(this.manifest, !!this.browser);
    const file = viteFile(id);
    const redirect = file && this.targets.get(file)?.redirect;
    if (redirect && this.browser) {
      const replacement = await this.browser.paths.resolve(redirect);
      return Buffer.from(await this.browser.sources.read(replacement)).toString(
        "utf8",
      );
    }
    const input = this.input;
    if (!input || !file || !redirect) return;
    const replacement = await input.paths.resolve(redirect);
    await recordViteInput(input, file);
    await recordViteInput(input, replacement);
    this.codeSources.set(file, replacement);
    watch(replacement);
    return Buffer.from(input.files.get(replacement)!).toString("utf8");
  }
}

export async function browserStorybookPlugins(
  options: readonly PluginOption[],
  input: BrowserMocks,
): Promise<PluginOption[]> {
  return Promise.all(
    options.map(async (option) => {
      const plugin = await option;
      if (Array.isArray(plugin)) return browserStorybookPlugins(plugin, input);
      if (!plugin) return plugin;
      const api: unknown = "api" in plugin ? plugin.api : undefined;
      if (!(api instanceof StorybookMocks)) return plugin;
      return plugin.name === loaderName ? api.forBrowser(input) : false;
    }),
  );
}

export async function prepareStorybookMocks(
  environment: DevEnvironment,
  input: ViteInputs,
  probe: PreviewProbe,
) {
  const api: unknown = environment.plugins.find(
    ({ name }) => name === loaderName,
  )?.api;
  if (api instanceof StorybookMocks)
    return api.prepare(environment, input, probe);
}
