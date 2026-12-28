import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { InlineConfig, PluginOption, UserConfig } from "vite";

import { detail } from "./errors.js";
import { isRecord, testedStorybookRange } from "./load-storybook-main.js";
import type { MainResults } from "./load-storybook-main.js";
import { confinedFile } from "./paths.js";
import { storybookCandidates } from "./storybook-folders.js";
import { withStorybookIo } from "./storybook-load.js";
import { evaluatedMain } from "./storybook-main-candidate.js";
import {
  captureNextEnv,
  withStorybookPresets,
} from "./storybook-vite-adapters.js";
import { withStorybookFiles } from "./storybook-vite-files.js";
import {
  storybookMockPluginNames,
  storybookMockPlugins,
} from "./storybook-vite-mocks.js";
import {
  storybookBrowserPlugins,
  storybookEnvPlugin,
  storybookServerConditions,
} from "./storybook-vite-plugins.js";
import { repairNextPostcss } from "./storybook-vite-postcss.js";
import {
  storybookFramework,
  storybookPresets,
  storybookResolve,
} from "./storybook-vite-presets.js";
import type { StorybookCommon } from "./storybook-vite-presets.js";
import { recordStorybookSetup } from "./vite-config-resolution.js";
import { loadViteConfig } from "./vite-config.js";
import type { LoadedSetup } from "./vite-config.js";
import { viteSetupFailure } from "./vite-errors.js";
import { probeNextConfig } from "./vite-import-probes.js";
import type { loadVite } from "./vite-peers.js";
import type { ViteLookup } from "./vite-resolution.js";
import {
  restoreEnvironment,
  viteSetupEnvironment,
} from "./vite-setup-environment.js";
import type { SetupRecord } from "./vite-setup-record.js";
import type { ViteEnv } from "./vite-working-env.js";

interface StorybookSetup extends LoadedSetup {
  main: string;
  mainResult: MainResults["framework"];
}

/** Build the Vite setup with the installed Storybook preset chain. */
export async function loadStorybookVite(
  vite: Awaited<ReturnType<typeof loadVite>>["api"],
  folder: string,
  lookup: ViteLookup,
  record: SetupRecord,
  env: ViteEnv,
): Promise<StorybookSetup> {
  const workingDirectory = path.dirname(folder);
  const previousEnv = { ...process.env };
  const setup = {
    workingDirectory,
    env: {},
    loadDotenv: <T>(load: () => Promise<T>) =>
      env.storybookDotenv(workingDirectory, load),
    nextInitialEnvs: new Set<NodeJS.ProcessEnv>(),
    probeNextConfig: (directory: string) =>
      probeNextConfig(record, lookup.paths, directory),
    repairPostcss: (config: InlineConfig) =>
      repairNextPostcss(vite, config, lookup, record),
  };
  let version = "unknown";
  const failure = (error: unknown, file?: string) => {
    const reason =
      file === undefined
        ? error
        : viteSetupFailure(error, lookup.paths, file, vite.version);
    return viteSetupFailure(
      new Error(
        `Storybook ${version} (tested ${testedStorybookRange}): ${detail(reason)}. Return app() from the optional Vite setup file.`,
      ),
      lookup.paths,
      folder,
      vite.version,
    );
  };
  try {
    return await withStorybookIo(() =>
      withStorybookPresets(setup, () =>
        env.storybook(workingDirectory, viteSetupEnvironment.mode, () =>
          withStorybookFiles(lookup.paths, record, () =>
            recordStorybookSetup(lookup, record, async () => {
              const manifest = storybookResolve(
                "storybook/package.json",
                folder,
              );
              const json: unknown = JSON.parse(
                await fs.readFile(fileURLToPath(manifest), "utf8"),
              );
              if (isRecord(json) && typeof json.version === "string")
                version = json.version;
              const loader: StorybookCommon = await import(
                storybookResolve(
                  "storybook/internal/common",
                  path.dirname(fileURLToPath(manifest)),
                )
              );
              for (const candidate of storybookCandidates("", "main")) {
                const file = path.join(folder, candidate);
                record.candidate(file);
                record.probe(file);
              }
              const base = path.join(folder, "main");
              const main = loader.getInterpretedFile(base);
              if (!main) throw new Error("Mokly could not find main.*");
              const { file } = await evaluatedMain(main);
              await confinedFile(lookup.paths.sourceRoot, file);
              const mainConfig: unknown = await loader.importModule(main);
              const framework = storybookFramework(mainConfig);
              setup.env = vite.loadEnv(
                viteSetupEnvironment.mode,
                workingDirectory,
                "STORYBOOK_",
              );
              const { options, viteBuilder } = await storybookPresets(
                loader,
                manifest,
                folder,
                framework,
              );
              const { viteConfigPath } = await loader.getBuilderOptions<{
                viteConfigPath?: string;
              }>(options);
              const project = await loadViteConfig(
                vite,
                workingDirectory,
                lookup,
                record,
                viteConfigPath || undefined,
              );
              const { build, ...app } = project?.config ?? {};
              const core = await options.presets.apply("core", {}, options);
              const corePlugins = await options.presets.apply<PluginOption[]>(
                "viteCorePlugins",
                [],
                options,
              );
              const config: UserConfig = vite.mergeConfig(app, {
                configFile: false,
                root: workingDirectory,
                base: "./",
                appType: "custom",
                server: {
                  allowedHosts: core.allowedHosts,
                  middlewareMode: true,
                  fs: { strict: true },
                },
                build: { target: build?.target },
                plugins: [
                  ...(await viteBuilder.withoutVitePlugins(
                    corePlugins,
                    storybookMockPluginNames,
                  )),
                  ...(await storybookMockPlugins(manifest, folder)),
                ],
              });
              const merged = await options.presets.apply(
                "viteFinal",
                config,
                options,
              );
              const plugins = await viteBuilder.withoutVitePlugins(
                merged.plugins,
                storybookBrowserPlugins,
              );
              const adapted: PluginOption[] = [];
              for (const plugin of plugins)
                adapted.push(
                  storybookEnvPlugin(await captureNextEnv(plugin, merged)),
                );
              return {
                config: {
                  ...merged,
                  plugins: [...adapted, storybookServerConditions(vite)],
                },
                locate: (error) => project?.locate(error),
                failure,
                main,
                mainResult: {
                  ...(framework !== undefined && { framework }),
                  inputs: record.storybookInputs(),
                },
              };
            }),
          ),
        ),
      ),
    );
  } catch (error) {
    throw failure(error);
  } finally {
    restoreEnvironment(previousEnv);
    for (const initial of setup.nextInitialEnvs)
      restoreEnvironment(previousEnv, initial);
  }
}
