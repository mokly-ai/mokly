import { AsyncLocalStorage } from "node:async_hooks";
import { createRequire } from "node:module";

import type * as NextEnv from "@next/env";
import type { InlineConfig, PluginOption, UserConfig } from "vite";

import { env } from "./storybook-vite-env-preset.js";
import type { InlinePostcss } from "./storybook-vite-postcss.js";
import {
  restoreEnvironment,
  viteSetupEnvironment,
} from "./vite-setup-environment.js";

interface StorybookPresetSetup {
  env: Record<string, string>;
  repairPostcss(config: InlineConfig): Promise<InlinePostcss | undefined>;
}

const active = new AsyncLocalStorage<StorybookPresetSetup>();

export function withStorybookPresets<T>(
  setup: StorybookPresetSetup,
  run: () => T,
): T {
  return active.run(setup, run);
}

/** Replace only the common preset's contribution to Storybook's dotenv values. */
export async function replaceStorybookEnv(
  result: Promise<Record<string, unknown>>,
) {
  const setup = active.getStore();
  const values = await result;
  return setup ? env(values, { moklyStorybookEnv: setup.env }) : values;
}

/** Supply the preset's PostCSS repair in memory. */
export async function withNextPostcss(
  config: InlineConfig,
  run: (config: InlineConfig) => InlineConfig | Promise<InlineConfig>,
) {
  const setup = active.getStore();
  if (!setup) return run(config);
  const repaired = await setup.repairPostcss(config);
  const { root, css, ...rest } = config;
  const { postcss, ...cssOptions } = css ?? {};
  const merged = await run({
    ...rest,
    ...(css && { css: typeof postcss === "string" ? cssOptions : css }),
  });
  return {
    ...merged,
    ...(root !== undefined && { root }),
    ...(repaired ? { css: { ...css, postcss: repaired } } : css && { css }),
  };
}

/** Load this Next.js project's dotenv files before its config starts loading. */
export function refreshNextEnv(
  plugin: string,
  directory = process.cwd(),
): void {
  if (!active.getStore()) return;
  const require = createRequire(plugin);
  const pluginEnv: typeof NextEnv = require("@next/env");
  const requireNext = createRequire(
    require.resolve("next/dist/server/config.js"),
  );
  const nextEnv: typeof NextEnv = requireNext("@next/env");
  const development = process.env.NODE_ENV === viteSetupEnvironment.mode;
  if (nextEnv !== pluginEnv) {
    const previous = { ...process.env };
    try {
      nextEnv.loadEnvConfig(directory, development, undefined, true);
    } finally {
      restoreEnvironment(previous);
    }
  }
  pluginEnv.loadEnvConfig(directory, development, undefined, true);
}

/** Read Next.js env defines before the preset scope restores process.env. */
export async function captureNextEnv(
  option: PluginOption,
  config: UserConfig,
): Promise<PluginOption> {
  const plugin = await option;
  if (Array.isArray(plugin)) {
    const plugins: PluginOption[] = [];
    for (const item of plugin) plugins.push(await captureNextEnv(item, config));
    return plugins;
  }
  if (
    !plugin ||
    plugin.name !== "vite-plugin-storybook-nextjs-env" ||
    !("config" in plugin) ||
    !plugin.config
  )
    return plugin;
  const hook = plugin.config;
  const handler = typeof hook === "function" ? hook : hook.handler;
  const result: Awaited<ReturnType<typeof handler>> = await Reflect.apply(
    handler,
    undefined,
    [config, viteSetupEnvironment],
  );
  const replay = () => result;
  return {
    ...plugin,
    config: typeof hook === "function" ? replay : { ...hook, handler: replay },
  };
}
