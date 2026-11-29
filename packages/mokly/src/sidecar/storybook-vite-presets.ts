import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import type * as ViteBuilder from "@storybook/builder-vite";
import type * as Channels from "storybook/internal/channels";
import type * as Common from "storybook/internal/common";
import type { Options, PresetConfig } from "storybook/internal/types";
import type { InlineConfig } from "vite";

import { isRecord } from "./load-storybook-main.js";
import type { InlinePostcss } from "./storybook-vite-postcss.js";
import { viteConfigSpecifier } from "./vite-config-resolution.js";

const builderName = "@storybook/builder-vite";

export type StorybookCommon = typeof Common;

export function storybookResolve(name: string, configDir: string): string {
  if (name.startsWith("file:")) return name;
  if (path.isAbsolute(name)) return pathToFileURL(name).href;
  const parent = pathToFileURL(path.join(configDir, "package.json"));
  return import.meta.resolve(viteConfigSpecifier(name, parent.href));
}

export function storybookFramework(config: unknown): string | undefined {
  const framework = isRecord(config) ? config.framework : undefined;
  const name = isRecord(framework) ? framework.name : framework;
  return typeof name === "string" ? name : undefined;
}

export async function storybookPresets(
  loader: StorybookCommon,
  manifest: string,
  configDir: string,
  framework: string | undefined,
  moklyStorybookEnv: Record<string, string>,
  repairPostcss: (config: InlineConfig) => Promise<InlinePostcss | undefined>,
) {
  const directory = path.dirname(fileURLToPath(manifest));
  const channels: typeof Channels = await import(
    storybookResolve("storybook/internal/channels", directory)
  );
  const override = fileURLToPath(
    storybookResolve(
      "storybook/internal/core-server/presets/common-override-preset",
      directory,
    ),
  );
  const options = {
    configDir,
    configType: "DEVELOPMENT",
    channel: new channels.Channel({}),
    disableTelemetry: true,
  } satisfies Omit<Options, "presets">;
  const frameworkPresets = framework
    ? [
        await frameworkPreset(
          loader,
          fileURLToPath(storybookResolve(`${framework}/preset`, configDir)),
          repairPostcss,
        ),
      ]
    : [];
  const bootstrap = await loader.loadAllPresets({
    ...options,
    corePresets: frameworkPresets,
    overridePresets: [override],
    isCritical: true,
  });
  const core = await bootstrap.apply("core", {});
  const builder =
    typeof core.builder === "string" ? core.builder : core.builder?.name;
  if (
    !builder ||
    !(builder === builderName || builder.includes(`${builderName}/`))
  )
    throw new Error("The framework must use Storybook's Vite builder.");
  const viteBuilder: typeof ViteBuilder = await import(
    storybookResolve(builder, configDir)
  );
  const renderer =
    core.renderer && loader.resolveAddonName(configDir, core.renderer, options);
  const corePresets: PresetConfig[] = [
    path.join(directory, "dist/core-server/presets/common-preset.js"),
    ...viteBuilder.corePresets.map((file) =>
      file.startsWith("file:") ? fileURLToPath(file) : file,
    ),
    ...(renderer ? [renderer] : core.renderer ? [core.renderer] : []),
    ...frameworkPresets,
    {
      name: fileURLToPath(
        new URL(
          `./storybook-vite-env-preset${path.extname(fileURLToPath(import.meta.url))}`,
          import.meta.url,
        ),
      ),
      options: { moklyStorybookEnv },
    },
  ];
  const presets = await loader.loadAllPresets({
    ...options,
    corePresets,
    overridePresets: [override],
    isCritical: true,
  });
  return {
    options: {
      ...options,
      presets,
      features: await presets.apply("features", {}),
    },
    viteBuilder,
  };
}

async function frameworkPreset(
  loader: StorybookCommon,
  file: string,
  repairPostcss: (config: InlineConfig) => Promise<InlinePostcss | undefined>,
): Promise<PresetConfig> {
  const next = path.join("node_modules", "@storybook", "nextjs-vite");
  if (!file.includes(`${path.sep}${next}${path.sep}`)) return file;
  const preset: unknown = await loader.importModule(file);
  if (!hasViteFinal(preset)) return file;
  const adapted = {
    ...preset,
    name: file,
    type: "virtual",
    async viteFinal(config: InlineConfig, options: Options) {
      // Hide the search path from the preset after checking for an in-memory repair.
      const repaired = await repairPostcss(config);
      const { root, css, ...rest } = config;
      const { postcss, ...cssOptions } = css ?? {};
      const merged = await preset.viteFinal(
        {
          ...rest,
          ...(css && { css: typeof postcss === "string" ? cssOptions : css }),
        },
        options,
      );
      return {
        ...merged,
        ...(root !== undefined && { root }),
        ...(repaired ? { css: { ...css, postcss: repaired } } : css && { css }),
      };
    },
  };
  return adapted;
}

function hasViteFinal(
  preset: unknown,
): preset is Record<string, unknown> & { viteFinal: ViteBuilder.ViteFinal } {
  return isRecord(preset) && typeof preset.viteFinal === "function";
}
