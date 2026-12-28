import fs from "node:fs/promises";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";

import type { UserConfig } from "vite";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { ViteRecipe } from "../generated/sidecar/ViteRecipe.js";

import { missingFile } from "./file-digests.js";
import { isRecord } from "./load-storybook-main.js";
import type { MainResults } from "./load-storybook-main.js";
import { inside, logical } from "./path-scope.js";
import { loadStorybookVite } from "./storybook-vite.js";
import { viteErrorFile } from "./vite-config-errors.js";
import { loadOptionalViteConfig, loadViteConfig } from "./vite-config.js";
import type { LoadedSetup } from "./vite-config.js";
import { viteSetupFailure } from "./vite-errors.js";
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

/** A copy of the settings of a config, and of the objects and lists in them. */
function settings(config: UserConfig): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(config).map(([name, value]: [string, unknown]) => [
      name,
      Array.isArray(value)
        ? [...value]
        : isRecord(value)
          ? { ...value }
          : value,
    ]),
  );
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
 * `failure` gives an error of a later step the place that the author can
 * correct: the file that it names, else what gave the setup.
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
  // A setup that the optional file loads and returns comes before that file.
  // That file can change the setup in place, and then gives it.
  const loaded: (LoadedSetup & { settings: unknown })[] = [];
  const keep = (setup: LoadedSetup) => {
    loaded.push({ ...setup, settings: settings(setup.config) });
    return setup.config;
  };
  const app = async () => {
    const setup = await loadViteConfig(vite, root, lookup, record);
    return setup ? keep(setup) : {};
  };
  const storybook = async () => {
    if (folder === undefined)
      throw new Error("storybook() needs a Storybook folder.");
    const setup = await loadStorybookVite(vite, folder, lookup, record, env);
    main.set(setup.main, Promise.resolve(setup.mainResult));
    return keep(setup);
  };
  const config =
    optional !== undefined
      ? keep(
          await loadOptionalViteConfig(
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
          ),
        )
      : await (folder === undefined ? app() : storybook());
  // Vite can change the config while it starts, so this comes before.
  const source = loaded.find(
    (setup) =>
      setup.config === config &&
      isDeepStrictEqual(settings(config), setup.settings),
  )?.source;
  const failure = (error: unknown) => {
    let file = viteErrorFile(error, lookup.paths.sourceRoot);
    for (const setup of loaded) file ??= setup.locate(error);
    return viteSetupFailure(error, lookup.paths, file ?? source, vite.version);
  };
  return { config, root, main, failure };
}
