import fs from "node:fs/promises";
import path from "node:path";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";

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

/** Find setup folders in root configuration order, including the default. */
export async function viteStorybookFolders(params: BundleParams) {
  const names = params.viteInputs?.storybookFolders ?? storybookFolders(params);
  const candidates = new Set(names.length ? names : [".storybook"]);
  const found: string[] = [];
  for (const name of candidates) {
    const folder = path.resolve(params.sourceRoot, name);
    try {
      if (!(await fs.stat(folder)).isDirectory()) continue;
      if (!inside(params.sourceRoot, await fs.realpath(folder)))
        throw new Error(`Storybook folder ${name} is outside sourceRoot`);
      found.push(logical(params.sourceRoot, folder));
    } catch (error) {
      if (!missingFile(error)) throw error;
    }
  }
  return found;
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
