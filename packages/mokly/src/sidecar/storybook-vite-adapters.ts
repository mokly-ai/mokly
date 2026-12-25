import { AsyncLocalStorage } from "node:async_hooks";
import { createRequire } from "node:module";
import path from "node:path";

import type * as NextEnv from "@next/env";
import type { InlineConfig, PluginOption, UserConfig } from "vite";

import { env } from "./storybook-vite-env-preset.js";
import type { InlinePostcss } from "./storybook-vite-postcss.js";
import {
  restoreEnvironment,
  viteSetupEnvironment,
} from "./vite-setup-environment.js";

interface StorybookPresetSetup {
  /** The directory where the folder's own Storybook starts. */
  workingDirectory: string;
  env: Record<string, string>;
  /** Run Storybook's own dotenv load on the files of the working directory. */
  loadDotenv<T>(load: () => Promise<T>): Promise<T>;
  /** The process values that each copy of `@next/env` keeps for its next load. */
  nextInitialEnvs: Set<NodeJS.ProcessEnv>;
  /** Record each file that can give the config of a Next.js project. */
  probeNextConfig(directory: string): void;
  repairPostcss(config: InlineConfig): Promise<InlinePostcss | undefined>;
}

const active = new AsyncLocalStorage<StorybookPresetSetup>();

export function withStorybookPresets<T>(
  setup: StorybookPresetSetup,
  run: () => T,
): T {
  return active.run(setup, run);
}

/** Give the common preset the dotenv values of the folder's working directory. */
export async function replaceStorybookEnv(
  load: () => Promise<Record<string, unknown>>,
) {
  const setup = active.getStore();
  if (!setup) return load();
  return env(await setup.loadDotenv(load), { moklyStorybookEnv: setup.env });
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

/** Find the Next.js project where the folder's own Storybook finds it. */
export function nextDirectory(directory?: string): string | undefined {
  const setup = active.getStore();
  return setup
    ? path.resolve(setup.workingDirectory, directory ?? "")
    : directory;
}

/** Load this Next.js project's dotenv files before its config starts loading. */
export function refreshNextEnv(
  plugin: string,
  directory = process.cwd(),
): void {
  const setup = active.getStore();
  if (!setup) return;
  setup.probeNextConfig(directory);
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
      loadNextEnv(setup, nextEnv, directory, development);
    } finally {
      restoreEnvironment(previous);
    }
  }
  loadNextEnv(setup, pluginEnv, directory, development);
}

/** Load over the current process values, not over those of the first load. */
function loadNextEnv(
  setup: StorybookPresetSetup,
  nextEnv: typeof NextEnv,
  directory: string,
  development: boolean,
): void {
  if (nextEnv.initialEnv) restoreEnvironment(process.env, nextEnv.initialEnv);
  nextEnv.loadEnvConfig(directory, development, undefined, true);
  if (nextEnv.initialEnv) setup.nextInitialEnvs.add(nextEnv.initialEnv);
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
