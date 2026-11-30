import fs from "node:fs/promises";
import path from "node:path";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { TransformViteCssParams } from "../generated/sidecar/TransformViteCssParams.js";
import type { ViteRecipe } from "../generated/sidecar/ViteRecipe.js";

import { missingFile } from "./file-digests.js";
import type { MainResult } from "./load-storybook-main.js";
import { inside, logical } from "./path-scope.js";
import { storybookFolders } from "./storybook-folders.js";
import { loadStorybookVite } from "./storybook-vite.js";
import { loadOptionalViteConfig, loadViteConfig } from "./vite-config.js";
import type { loadVite } from "./vite-peers.js";
import type { ViteLookup } from "./vite-resolution.js";
import type { ConfigReads } from "./vite-setup-input.js";
import type { ViteEnv } from "./vite-working-env.js";

type StorybookSetupProbes = NonNullable<ViteRecipe["storybookSetups"]>;

/** Select folders in configuration order and retain absent candidates. */
export async function probeStorybookSetups(params: BundleParams) {
  const names = params.viteInputs?.storybookFolders ?? storybookFolders(params);
  const candidates = new Set(
    (names.length ? names : [".storybook"]).map((name) =>
      logical(params.sourceRoot, path.resolve(params.sourceRoot, name)),
    ),
  );
  const folders: string[] = [];
  const probes = new Map<string, string | null>();
  for (const name of candidates) {
    const folder = await storybookSetupDirectory(params.sourceRoot, name);
    probes.set(name, folder);
    if (folder !== null) folders.push(name);
  }
  return { folders, probes: Object.fromEntries(probes) };
}

/** Select an imported stylesheet's graph or the setup of a standalone stylesheet. */
export function stylesheetFolder(
  request: TransformViteCssParams,
  folders: readonly string[],
): string | undefined {
  if (request.storybookFolder !== undefined) return request.storybookFolder;
  const first = folders[0];
  if (folders.length < 2) return first;
  if (
    request.rootStorybookFolder !== undefined &&
    folders.includes(request.rootStorybookFolder)
  )
    return request.rootStorybookFolder;

  let owner: string | undefined;
  let deepest = -1;
  for (const folder of folders) {
    const parent = path.posix.dirname(`/${folder}`).slice(1);
    if (parent && !request.stylesheet.startsWith(`${parent}/`)) continue;
    if (parent.length > deepest) {
      deepest = parent.length;
      owner = folder;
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

export async function loadViteProjectConfig(
  vite: Awaited<ReturnType<typeof loadVite>>["api"],
  directory: string,
  folder: string | undefined,
  optional: string | undefined,
  lookup: ViteLookup,
  reads: ConfigReads,
  env: ViteEnv,
) {
  const root = folder === undefined ? directory : path.dirname(folder);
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
            app,
            storybook,
          },
        )
      : await (folder === undefined ? app() : storybook());
  return { config, root, main };
}
