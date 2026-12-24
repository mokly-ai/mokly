import fs from "node:fs/promises";
import path from "node:path";

import type { ConfigEnv, UserConfig } from "vite";

import type { MoklyViteLoaders } from "../vite.js";

import { missingFile } from "./file-digests.js";
import { confinedFile } from "./paths.js";
import { bundleViteConfig } from "./vite-config-bundle.js";
import { viteConfigError } from "./vite-config-errors.js";
import { viteFailure } from "./vite-errors.js";
import type { loadVite } from "./vite-peers.js";
import type { ViteLookup } from "./vite-resolution.js";
import { viteSetupEnvironment } from "./vite-setup-environment.js";
import type { ConfigReads } from "./vite-setup-input.js";

export const viteConfigFiles = ["js", "mjs", "ts", "cjs", "mts", "cts"].map(
  (extension) => `vite.config.${extension}`,
);

/** Bundle local setup modules in memory and resolve installed packages for this side. */
export async function loadViteConfig(
  vite: Awaited<ReturnType<typeof loadVite>>["api"],
  directory: string,
  lookup: ViteLookup,
  reads: ConfigReads,
  named?: string,
) {
  const file =
    named === undefined
      ? await configFile(directory, reads)
      : path.resolve(directory, named);
  if (!file) return null;
  return loadConfig(vite, directory, file, lookup, reads, {
    ...viteSetupEnvironment,
  });
}

export async function loadOptionalViteConfig(
  vite: Awaited<ReturnType<typeof loadVite>>["api"],
  directory: string,
  file: string,
  lookup: ViteLookup,
  reads: ConfigReads,
  loaders: MoklyViteLoaders,
): Promise<UserConfig> {
  return loadConfig(vite, directory, file, lookup, reads, loaders);
}

async function loadConfig(
  vite: Awaited<ReturnType<typeof loadVite>>["api"],
  directory: string,
  file: string,
  lookup: ViteLookup,
  reads: ConfigReads,
  argument: ConfigEnv | MoklyViteLoaders,
) {
  let locate = (error: unknown) => viteConfigError(error, file);
  try {
    const optional = "app" in argument;
    const selected = optional
      ? await confinedFile(lookup.paths.sourceRoot, file)
      : file;
    reads.record(file);
    const loaded = await bundleViteConfig(
      vite,
      directory,
      selected,
      lookup,
      (file, digest) => reads.record(file, digest),
      { optional, probe: (file) => probeConfig(file, reads) },
    );
    locate = loaded.locate;
    const exported = loaded.exported;
    if (optional && typeof exported !== "function")
      throw new Error(
        "Export a function with defineMoklyVite from @mokly/mokly/vite.",
      );
    const config: unknown = await (typeof exported === "function"
      ? exported(argument)
      : exported);
    if (!isConfig(config))
      throw new Error("config must export or return an object.");
    return config;
  } catch (error) {
    throw viteFailure(locate(error), lookup.paths, file, vite.version);
  }
}

function isConfig(value: unknown): value is UserConfig {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

async function configFile(directory: string, reads: ConfigReads) {
  for (const name of viteConfigFiles) reads.record(path.join(directory, name));
  for (const name of viteConfigFiles) {
    const file = path.join(directory, name);
    if (await probeConfig(file, reads)) return file;
  }
}

async function probeConfig(file: string, reads: ConfigReads) {
  const present = await configPresent(file);
  reads.probes.set(file, present);
  return present;
}

export async function configPresent(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch (error) {
    if (missingFile(error)) return false;
    throw error;
  }
}
