import path from "node:path";

import type { ConfigEnv, UserConfig } from "vite";

import type { MoklyViteLoaders } from "../vite.js";

import { confinedFile } from "./paths.js";
import { bundleViteConfig } from "./vite-config-bundle.js";
import { viteSetupFile } from "./vite-config-errors.js";
import { viteSetupFailure } from "./vite-errors.js";
import type { loadVite } from "./vite-peers.js";
import type { ViteLookup } from "./vite-resolution.js";
import { viteSetupEnvironment } from "./vite-setup-environment.js";
import type { SetupRecord } from "./vite-setup-record.js";

export const viteConfigFiles = ["js", "mjs", "ts", "cjs", "mts", "cts"].map(
  (extension) => `vite.config.${extension}`,
);

/** A loaded setup, with the place of a later failure that names no file. */
export interface LoadedSetup {
  config: UserConfig;
  /** The config file or the Storybook folder. */
  source: string;
}

/** Bundle local setup modules in memory and resolve installed packages for this side. */
export async function loadViteConfig(
  vite: Awaited<ReturnType<typeof loadVite>>["api"],
  directory: string,
  lookup: ViteLookup,
  record: SetupRecord,
  named?: string,
) {
  const file =
    named === undefined
      ? configFile(directory, record)
      : path.resolve(directory, named);
  if (!file) return null;
  return loadConfig(vite, directory, file, lookup, record, {
    ...viteSetupEnvironment,
  });
}

export async function loadOptionalViteConfig(
  vite: Awaited<ReturnType<typeof loadVite>>["api"],
  directory: string,
  file: string,
  lookup: ViteLookup,
  record: SetupRecord,
  loaders: MoklyViteLoaders,
): Promise<LoadedSetup> {
  return loadConfig(vite, directory, file, lookup, record, loaders);
}

async function loadConfig(
  vite: Awaited<ReturnType<typeof loadVite>>["api"],
  directory: string,
  file: string,
  lookup: ViteLookup,
  record: SetupRecord,
  argument: ConfigEnv | MoklyViteLoaders,
): Promise<LoadedSetup> {
  try {
    const optional = "app" in argument;
    const selected = optional
      ? await confinedFile(lookup.paths.sourceRoot, file)
      : file;
    record.candidate(file);
    record.probe(file);
    const exported = await bundleViteConfig(
      vite,
      directory,
      selected,
      lookup,
      record,
      { optional },
    );
    if (optional && typeof exported !== "function")
      throw new Error(
        "Export a function with defineMoklyVite from @mokly/mokly/vite.",
      );
    const config: unknown = await (typeof exported === "function"
      ? exported(argument)
      : exported);
    if (!isConfig(config))
      throw new Error("config must export or return an object.");
    return { config, source: file };
  } catch (error) {
    throw viteSetupFailure(
      error,
      lookup.paths,
      viteSetupFile(error, record, { file }) ?? file,
      vite.version,
    );
  }
}

function isConfig(value: unknown): value is UserConfig {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function configFile(directory: string, record: SetupRecord) {
  const files = viteConfigFiles.map((name) => path.join(directory, name));
  for (const file of files) record.candidate(file);
  return files.find((file) => record.probe(file) !== null);
}
