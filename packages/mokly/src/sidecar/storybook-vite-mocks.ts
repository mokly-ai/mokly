import path from "node:path";
import { fileURLToPath } from "node:url";

import type * as StorybookTelemetry from "storybook/internal/telemetry";
import type { DevEnvironment, Plugin } from "vite";

import { logical } from "./path-scope.js";
import { confinedFile } from "./paths.js";
import { bareSpecifier } from "./specifier.js";
import type { PreviewProbe } from "./storybook-folders.js";
import { storybookMockCalls } from "./storybook-vite-mock-calls.js";
import type { StorybookMockingUtils } from "./storybook-vite-mock-calls.js";
import { recordMockLookup } from "./storybook-vite-mock-inputs.js";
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
  const telemetry: typeof StorybookTelemetry = await import(
    storybookResolve("storybook/internal/telemetry", directory)
  );
  await telemetry.setTelemetryEnabled(false);
  return new StorybookMocks(manifest, folder, utils).plugins();
}

interface MockTarget {
  spy: boolean;
  redirect: string | null;
}

class StorybookMocks {
  private targets = new Map<string, MockTarget>();
  private preview: string | undefined;
  private input: ViteInputs | undefined;

  constructor(
    private readonly manifest: string,
    private readonly folder: string,
    private readonly utils: StorybookMockingUtils,
  ) {}

  async prepare(
    environment: DevEnvironment,
    input: ViteInputs,
    probe: PreviewProbe,
  ): Promise<ReadonlyMap<string, MockTarget>> {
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
        const installed = bareSpecifier(specifier);
        const resolution = await input.lookup
          .resolve(
            specifier,
            path.resolve(sourceRoot, selected.path),
            installed,
          )
          .catch(() => null);
        const file = resolution && viteFile(resolution.resolved.id);
        if (!file || targets.has(file)) continue;
        const redirect = this.utils.findMockRedirect(
          root,
          file,
          installed ? specifier : null,
        );
        await recordMockLookup(
          input,
          root,
          file,
          installed ? specifier : null,
          redirect,
        );
        targets.set(file, { spy, redirect });
        if (installed) packages.add(specifier);
      }
    }
    if (
      this.preview !== preview ||
      JSON.stringify([...this.targets]) !== JSON.stringify([...targets])
    )
      environment.moduleGraph.invalidateAll();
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
    return targets;
  }

  plugins(): Plugin[] {
    const load = this.load.bind(this);
    return [
      {
        name: loaderName,
        api: this,
        resolveId(source, importer) {
          const id = viteId(source);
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
      return storybookMockRuntimeSource(this.manifest);
    const file = viteFile(id);
    const redirect = file && this.targets.get(file)?.redirect;
    const input = this.input;
    if (!input || !file || !redirect) return;
    const replacement = await input.paths.resolve(redirect);
    await recordViteInput(input, file);
    await recordViteInput(input, replacement);
    watch(replacement);
    return Buffer.from(input.files.get(replacement)!).toString("utf8");
  }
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
