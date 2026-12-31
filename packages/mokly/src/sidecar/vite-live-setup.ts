import path from "node:path";

import type { UserConfig } from "vite";

import type { Generation } from "./bundle.js";
import type { ModulePaths } from "./module-paths.js";
import {
  recordViteConfigResolution,
  withViteConfigResolution,
} from "./vite-config-resolution.js";
import { ViteOwnerAliases } from "./vite-owner-aliases.js";
import type { ViteAliasScope } from "./vite-owner-aliases.js";
import type { loadVite } from "./vite-peers.js";
import { loadViteProjectConfig } from "./vite-project-config.js";
import { ViteLookup } from "./vite-resolution.js";
import { viteSetupEnvironment } from "./vite-setup-environment.js";
import { SetupRecord } from "./vite-setup-record.js";
import { graphSetups, partSetups } from "./vite-setups.js";
import type { ViteGraphSetup } from "./vite-setups.js";
import { ViteEnv } from "./vite-working-env.js";

interface LiveProjectConfig {
  config: UserConfig;
  root: string;
  aliases?: ViteAliasScope;
}

type Vite = Awaited<ReturnType<typeof loadVite>>["api"];

const retained = new WeakMap<
  Generation,
  ReadonlyMap<string, LiveProjectConfig>
>();

export function retainLiveViteSetups(
  generation: Generation,
  setups: ReadonlyMap<string, LiveProjectConfig>,
) {
  retained.set(generation, setups);
}

export function liveViteSetups(generation: Generation) {
  const setups = partSetups(
    generation.params,
    new Set(
      Object.entries(generation.compiled.vite?.storybookSetups ?? {})
        .filter(([, folder]) => folder !== null)
        .map(([name]) => name),
    ),
  );
  const loaded = new Map<string, Promise<LiveProjectConfig>>();
  const aliases = new Map<string, Promise<ViteAliasScope>>();
  const graphs = graphSetups(setups);
  function load(vite: Vite, paths: ModulePaths, setup: ViteGraphSetup) {
    const kept = retained.get(generation)?.get(setup.key);
    if (kept) return Promise.resolve(kept);
    let pending = loaded.get(setup.key);
    if (!pending) {
      pending = loadRestoredSetup(vite, paths, setup, generation);
      loaded.set(setup.key, pending);
    }
    return pending;
  }
  return {
    setups,
    load,
    async useOwnerAliases(
      vite: Vite,
      lookup: ViteLookup,
      current: ViteGraphSetup,
    ) {
      if (graphs.length < 2) return;
      const owners = new ViteOwnerAliases();
      const { paths } = lookup;
      for (const setup of graphs) {
        const parent = path.resolve(paths.sourceRoot, setup.folder);
        if (setup.storybook !== undefined) {
          await owners.add(
            parent,
            setup.key === current.key
              ? lookup
              : () => {
                  let pending = aliases.get(setup.key);
                  if (!pending) {
                    pending = load(vite, paths, setup).then(
                      (config) =>
                        config.aliases ??
                        restoredAliases(vite, config, generation, lookup),
                    );
                    aliases.set(setup.key, pending);
                  }
                  return pending;
                },
          );
        } else if (current.key === setup.key) {
          await owners.app(parent, lookup);
        }
      }
      lookup.ownerAliases = owners;
    },
  };
}

async function restoredAliases(
  vite: Vite,
  { config, root }: LiveProjectConfig,
  generation: Generation,
  lookup: ViteLookup,
): Promise<ViteAliasScope> {
  const { command, mode } = viteSetupEnvironment;
  const resolved = await liveViteEnvironment(generation, lookup.paths).run(() =>
    withViteConfigResolution(lookup, () =>
      vite.resolveConfig(
        {
          ...config,
          configFile: false,
          root: config.root ? path.resolve(root, config.root) : root,
          logLevel: "silent",
        },
        command,
        mode,
        mode,
      ),
    ),
  );
  const environment = new vite.BuildEnvironment("ssr", resolved);
  const resolve = vite.createIdResolver(resolved);
  return {
    aliases: environment.config.resolve.alias,
    aliased: async (source, importer) =>
      (await resolve(environment, source, importer, true)) ?? source,
  };
}

export function liveViteEnvironment(
  generation: Generation,
  paths: ModulePaths,
) {
  return new ViteEnv(
    generation.params.viteInputs?.baseEnv,
    paths,
    viteSetupEnvironment.mode,
    new SetupRecord(paths),
  );
}

function loadRestoredSetup(
  vite: Vite,
  paths: ModulePaths,
  setup: ViteGraphSetup,
  generation: Generation,
) {
  const lookup = new ViteLookup(paths, paths.configurationDirectory);
  const record = new SetupRecord(paths);
  const inputs = generation.params.viteInputs;
  const env = new ViteEnv(
    inputs?.baseEnv,
    paths,
    viteSetupEnvironment.mode,
    record,
  );
  return env.run(() =>
    recordViteConfigResolution(lookup, record, () =>
      loadViteProjectConfig(
        vite,
        paths.configurationDirectory,
        {
          root: path.resolve(paths.sourceRoot, setup.folder),
          storybook:
            setup.storybook === undefined
              ? undefined
              : path.resolve(paths.sourceRoot, setup.storybook),
        },
        inputs?.config,
        lookup,
        record,
        env,
      ),
    ),
  );
}
