import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { PluginOption, UserConfig } from "vite";

import { detail } from "./errors.js";
import { isRecord, testedStorybookRange } from "./load-storybook-main.js";
import type { MainResult } from "./load-storybook-main.js";
import { confinedFile } from "./paths.js";
import { storybookCandidates } from "./storybook-folders.js";
import { withStorybookIo } from "./storybook-load.js";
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
import { configPresent, loadViteConfig } from "./vite-config.js";
import { viteFailure } from "./vite-errors.js";
import type { loadVite } from "./vite-peers.js";
import type { ViteLookup } from "./vite-resolution.js";
import type { ConfigReads } from "./vite-setup-input.js";
import type { ViteEnv } from "./vite-working-env.js";

interface StorybookSetup {
  config: UserConfig;
  main: string;
  mainResult: MainResult;
}

/** Build the Vite setup with the installed Storybook preset chain. */
export async function loadStorybookVite(
  vite: Awaited<ReturnType<typeof loadVite>>["api"],
  folder: string,
  lookup: ViteLookup,
  reads: ConfigReads,
  env: ViteEnv,
): Promise<StorybookSetup> {
  const directory = path.dirname(folder);
  const previousEnv = { ...process.env };
  let version = "unknown";
  try {
    return await env.storybook(directory, "development", () =>
      withStorybookFiles(lookup.paths, reads, () =>
        recordStorybookSetup(lookup, reads, async () => {
          const manifest = storybookResolve("storybook/package.json", folder);
          const json: unknown = JSON.parse(
            await fs.readFile(fileURLToPath(manifest), "utf8"),
          );
          if (isRecord(json) && typeof json.version === "string")
            version = json.version;
          const loader: StorybookCommon = await withStorybookIo(
            () =>
              import(
                storybookResolve(
                  "storybook/internal/common",
                  path.dirname(fileURLToPath(manifest)),
                )
              ),
          );
          for (const candidate of storybookCandidates("", "main")) {
            const file = path.join(folder, candidate);
            reads.record(file);
            reads.probes.set(file, await configPresent(file));
          }
          const base = path.join(folder, "main");
          const main = loader.getInterpretedFile(base);
          if (!main) throw new Error("Mokly could not find main.*");
          await confinedFile(lookup.paths.sourceRoot, main);
          const mainConfig: unknown = await loader.importModule(main);
          const framework = storybookFramework(mainConfig);
          const local = vite.loadEnv("development", directory, "STORYBOOK_");
          const { options, viteBuilder } = await storybookPresets(
            loader,
            manifest,
            folder,
            framework,
            local,
            (config) => repairNextPostcss(vite, config, lookup, reads),
          );
          const { viteConfigPath } = await loader.getBuilderOptions<{
            viteConfigPath?: string;
          }>(options);
          const { build, ...app } =
            (await loadViteConfig(
              vite,
              directory,
              lookup,
              reads,
              viteConfigPath && path.resolve(viteConfigPath),
            )) ?? {};
          const core = await options.presets.apply("core", {}, options);
          const corePlugins = await options.presets.apply<PluginOption[]>(
            "viteCorePlugins",
            [],
            options,
          );
          const config: UserConfig = vite.mergeConfig(app, {
            configFile: false,
            root: directory,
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
          return {
            config: {
              ...merged,
              plugins: [
                ...plugins.map(storybookEnvPlugin),
                storybookServerConditions(vite),
              ],
            },
            main,
            mainResult: {
              ...(framework !== undefined && { framework }),
              inputs: new Map(reads.files),
            },
          };
        }),
      ),
    );
  } catch (error) {
    throw viteFailure(
      new Error(
        `Storybook ${version} (tested ${testedStorybookRange}): ${detail(error)}. Return app() from the optional Vite setup file.`,
      ),
      lookup.paths,
      folder,
      vite.version,
    );
  } finally {
    for (const name of Object.keys(process.env))
      if (!Object.hasOwn(previousEnv, name)) delete process.env[name];
    Object.assign(process.env, previousEnv);
  }
}
