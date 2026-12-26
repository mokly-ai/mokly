import fs from "node:fs/promises";
import path from "node:path";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { ViteRecipe } from "../generated/sidecar/ViteRecipe.js";

import { missingFile } from "./file-digests.js";
import type { MainResults } from "./load-storybook-main.js";
import { inside, logical } from "./path-scope.js";
import { loadStorybookVite } from "./storybook-vite.js";
import { loadOptionalViteConfig, loadViteConfig } from "./vite-config.js";
import type { loadVite } from "./vite-peers.js";
import type { ViteLookup } from "./vite-resolution.js";
import type { SetupRecord } from "./vite-setup-record.js";
import { partStorybookFolders } from "./vite-setups.js";
import type { ViteEnv } from "./vite-working-env.js";

/** Each candidate Storybook folder with the directory that it selects, or `null`. */
export type StorybookSetupProbes = NonNullable<ViteRecipe["storybookSetups"]>;

/**
 * Select the Storybook folders of the parts that exist, in configuration
 * order, and retain the absent ones.
 */
export async function probeStorybookSetups(params: BundleParams) {
  const folders: string[] = [];
  const probes = new Map<string, string | null>();
  for (const name of partStorybookFolders(params)) {
    const folder = await storybookSetupDirectory(params.sourceRoot, name);
    probes.set(name, folder);
    if (folder !== null) folders.push(name);
  }
  return { folders, probes: Object.fromEntries(probes) };
}

export async function storybookSetupsCurrent(
  root: string,
  probes: StorybookSetupProbes,
) {
  for (const [name, folder] of Object.entries(probes))
    if ((await storybookSetupDirectory(root, name)) !== folder) return false;
  return true;
}

async function storybookSetupDirectory(
  root: string,
  name: string,
): Promise<string | null> {
  const folder = path.resolve(root, name);
  try {
    if (!(await fs.stat(folder)).isDirectory()) return null;
    const real = await fs.realpath(folder);
    if (!inside(root, real))
      throw new Error(`Storybook folder ${name} is outside sourceRoot`);
    return logical(root, real);
  } catch (error) {
    if (missingFile(error)) return null;
    throw error;
  }
}

/** The absolute folders of a setup: its Storybook folder and its setup folder. */
export interface SetupFolders {
  storybook: string | undefined;
  root: string;
}

/**
 * Load the setup of `folders`: the optional file, called with the folders of
 * the setup, or else Storybook's merged setup of a Storybook folder, or the
 * app setup of the setup folder. `directory` is the configuration directory.
 */
export async function loadViteProjectConfig(
  vite: Awaited<ReturnType<typeof loadVite>>["api"],
  directory: string,
  { storybook: folder, root }: SetupFolders,
  optional: string | undefined,
  lookup: ViteLookup,
  record: SetupRecord,
  env: ViteEnv,
) {
  const main = new Map<string, Promise<MainResults["framework"]>>();
  const app = async () =>
    (await loadViteConfig(vite, root, lookup, record)) ?? {};
  const storybook = async () => {
    if (folder === undefined)
      throw new Error("storybook() needs a Storybook folder.");
    const loaded = await loadStorybookVite(vite, folder, lookup, record, env);
    main.set(loaded.main, Promise.resolve(loaded.mainResult));
    return loaded.config;
  };
  const config =
    optional !== undefined
      ? await loadOptionalViteConfig(
          vite,
          directory,
          path.resolve(lookup.paths.sourceRoot, optional),
          lookup,
          record,
          {
            storybookFolder: folder,
            setupFolder: root,
            app,
            storybook,
          },
        )
      : await (folder === undefined ? app() : storybook());
  return { config, root, main };
}
