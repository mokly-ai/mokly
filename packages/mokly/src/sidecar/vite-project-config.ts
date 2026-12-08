import fs from "node:fs/promises";
import path from "node:path";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { TransformViteCssParams } from "../generated/sidecar/TransformViteCssParams.js";
import type { ViteRecipe } from "../generated/sidecar/ViteRecipe.js";

import { missingFile } from "./file-digests.js";
import type { MainResult } from "./load-storybook-main.js";
import { inside, logical } from "./path-scope.js";
import { loadStorybookVite } from "./storybook-vite.js";
import { loadOptionalViteConfig, loadViteConfig } from "./vite-config.js";
import type { loadVite } from "./vite-peers.js";
import type { ViteLookup } from "./vite-resolution.js";
import type { ConfigReads } from "./vite-setup-input.js";
import { namedSetup, partStorybookFolders } from "./vite-setups.js";
import type { ViteGraphSetup } from "./vite-setups.js";
import type { ViteEnv } from "./vite-working-env.js";

type StorybookSetupProbes = NonNullable<ViteRecipe["storybookSetups"]>;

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

/**
 * Select an imported stylesheet's graph, or the setup of a stylesheet that no
 * graph imports among `setups`, the setups of the graphs: the Storybook folder
 * of the deepest root that holds it, then the deepest Storybook folder whose
 * parent holds it, then the first setup.
 */
export function stylesheetSetup(
  request: TransformViteCssParams,
  setups: readonly ViteGraphSetup[],
): ViteGraphSetup {
  if (request.storybookFolder !== undefined)
    return namedSetup(request.storybookFolder);
  const first = setups[0]!;
  if (setups.length < 2) return first;
  const folders = setups.filter(({ storybook }) => storybook !== undefined);
  const root = folders.find(({ key }) => key === request.rootStorybookFolder);
  if (root) return root;

  let owner: ViteGraphSetup | undefined;
  let deepest = -1;
  for (const setup of folders) {
    const parent = setup.folder;
    if (parent && !request.stylesheet.startsWith(`${parent}/`)) continue;
    if (parent.length > deepest) {
      deepest = parent.length;
      owner = setup;
    } else if (parent.length === deepest) {
      owner = undefined;
    }
  }
  return owner ?? first;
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
  reads: ConfigReads,
  env: ViteEnv,
) {
  const main = new Map<string, Promise<MainResult>>();
  const app = async () =>
    (await loadViteConfig(vite, root, lookup, reads)) ?? {};
  const storybook = async () => {
    if (folder === undefined)
      throw new Error("storybook() needs a Storybook folder.");
    const loaded = await loadStorybookVite(vite, folder, lookup, reads, env);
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
          reads,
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
