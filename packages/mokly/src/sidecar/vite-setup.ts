import path from "node:path";

import type { InlineConfig, Plugin, UserConfig } from "vite";

import type { ViteSetupInputs } from "../generated/sidecar/ViteSetupInputs.js";

import { moklyViteAssetPlugin } from "./vite-assets.js";
import { recordViteConfigResolution } from "./vite-config-resolution.js";
import { configureViteCss, hookViteCss } from "./vite-css-hooks.js";
import type { ViteCssTransform } from "./vite-css-transform.js";
import type { loadVite } from "./vite-peers.js";
import { VitePluginReports } from "./vite-plugin-inputs.js";
import { moklyViteFirstPlugin, moklyVitePlugin } from "./vite-plugin.js";
import type { ViteInputs } from "./vite-plugin.js";
import { VitePostcssLookup } from "./vite-postcss-lookup.js";
import { loadViteProjectConfig } from "./vite-project-config.js";
import type { SetupFolders } from "./vite-project-config.js";
import type { ViteLookup } from "./vite-resolution.js";
import { viteSetupEnvironment } from "./vite-setup-environment.js";
import { ConfigReads } from "./vite-setup-input.js";
import {
  rebuildInputs,
  setupEvidence,
  setupSnapshot,
  verifyConfigReads,
  verifyInputs,
} from "./vite-setup-snapshot.js";
import type { SetupFiles } from "./vite-setup-snapshot.js";
import { ViteWatchEvents } from "./vite-watch-events.js";
import { envFiles, ViteEnv } from "./vite-working-env.js";

const { mode, command } = viteSetupEnvironment;

/**
 * Load the setup of `folders` without writing a config bundle or starting a
 * watcher. `directory` is the configuration directory.
 */
export async function viteSetup(
  vite: Awaited<ReturnType<typeof loadVite>>["api"],
  directory: string,
  folders: SetupFolders,
  current: () => ViteInputs,
  lookup: ViteLookup,
  css: ViteCssTransform,
  inputs: ViteSetupInputs | undefined,
  diagnostic: (line: string) => void,
  previous?: Pick<SetupFiles, "configuration" | "env">,
) {
  const paths = lookup.paths;
  const rebuild = inputs?.rebuildFiles ?? [];
  const watched = await rebuildInputs(rebuild, paths);
  const postcss = new VitePostcssLookup(paths, diagnostic);
  const env = new ViteEnv(inputs?.baseEnv, paths, mode);
  // Cached config and preset modules can omit reads when only CSS changes.
  const configuration = previous?.configuration ?? new ConfigReads();
  for (const file of previous?.env.storybookInputs ?? [])
    env.storybookInputs.add(file);
  const pluginReports = new VitePluginReports();
  const watchEvents = new ViteWatchEvents(vite.normalizePath);
  const first = {
    ...moklyViteFirstPlugin(current, pluginReports, css),
    configureServer: watchEvents.capture,
  };
  const setup = await env.run(() =>
    recordViteConfigResolution(lookup, configuration, () =>
      loadSetup(
        vite,
        directory,
        folders,
        inputs?.config,
        [
          pluginReports.resolvePlugin(current),
          first,
          moklyViteAssetPlugin(current),
          moklyVitePlugin(current, css),
        ],
        lookup,
        css,
        current,
        postcss,
        env,
        rebuild,
        configuration,
      ),
    ),
  );
  try {
    watchEvents.configured(setup.server.watcher);
    const state = await setupSnapshot(setup.files, directory, paths);
    verifyConfigReads(setup.files.configuration, state, paths);
    verifyInputs(watched, state.rebuild);
    verifyInputs(await postcss.initial, state.postcss);
    env.verify(state.env);
    return {
      ...setup,
      state,
      pluginReports,
      stylesheetValues: css.values,
      watchEvents,
      ownedRebuildFiles: new Set<string>(),
    };
  } catch (error) {
    await setup.server.close();
    throw error;
  }
}

async function loadSetup(
  vite: Awaited<ReturnType<typeof loadVite>>["api"],
  directory: string,
  folders: SetupFolders,
  optional: string | undefined,
  plugins: Plugin[],
  lookup: ViteLookup,
  css: ViteCssTransform,
  current: () => ViteInputs,
  postcss: VitePostcssLookup,
  env: ViteEnv,
  rebuild: string[],
  configuration: ConfigReads,
) {
  const { config, root, main } = await loadViteProjectConfig(
    vite,
    directory,
    folders,
    optional,
    lookup,
    configuration,
    env,
  );
  const inline: InlineConfig = {
    ...config,
    configFile: false,
    root: config.root ? path.resolve(root, config.root) : root,
    mode,
    logLevel: "silent",
    appType: "custom",
    server: {
      ...config.server,
      middlewareMode: true,
      watch: null,
      hmr: false,
      ws: false,
      preTransformRequests: false,
    },
    plugins: [
      ...plugins,
      ...(config.plugins ?? []),
      noOptimizer(),
      css.capture(),
    ],
  };
  const server = await postcss.run(async () => {
    const resolved = await vite.resolveConfig(
      inline,
      command,
      mode,
      mode,
      false,
      (config) => {
        if (config.oxc && typeof config.oxc.jsx === "object")
          config.oxc.jsx.development = true;
        postcss.configure(vite, config);
        configureViteCss(config, lookup, css);
      },
      (plugins) => hookViteCss(plugins, css, current),
    );
    return vite.createServer(resolved);
  });
  lookup.bind(vite, server.environments.ssr!);
  const paths = lookup.paths;
  for (const file of paths.lookupFiles) configuration.record(file);
  for (const [file, digest] of paths.workspaceLookups.fileObservations())
    configuration.record(file, digest);
  const files: SetupFiles = {
    configuration,
    lookupDirectories: new Set(paths.lookupDirectories),
    envFiles: [
      ...envFiles(server.config.mode, server.config.envDir),
      ...env.storybookInputs,
    ],
    env,
    root: folders.root,
    rebuild,
    postcss,
  };
  return { server, files, main };
}

/** Config and environment hooks run after app plugins can add optimizer entries. */
function noOptimizer(): Plugin {
  const clear = (config: Pick<UserConfig, "optimizeDeps">) => {
    config.optimizeDeps = {
      ...config.optimizeDeps,
      include: [],
      entries: [],
      noDiscovery: true,
    };
  };
  return {
    name: "mokly-no-optimizer",
    enforce: "post",
    config(config) {
      clear(config);
      config.server = {
        ...config.server,
        middlewareMode: true,
        watch: null,
        hmr: false,
        ws: false,
        preTransformRequests: false,
      };
      config.appType = "custom";
    },
    configEnvironment(_name, config) {
      clear(config);
      config.dev = { ...config.dev, preTransformRequests: false };
    },
  };
}

export type ViteSetup = Awaited<ReturnType<typeof viteSetup>>;

/** Keep graph-owned files out of the additional setup inputs once found. */
export function excludeRebuildFiles(
  setup: ViteSetup,
  sources: ReadonlySet<string>,
): void {
  const { files, ownedRebuildFiles, state } = setup;
  const rebuild = files.rebuild.filter((name) => {
    if (!sources.has(name)) return true;
    ownedRebuildFiles.add(name);
    return false;
  });
  if (rebuild.length === files.rebuild.length) return;
  files.rebuild = rebuild;
  setup.state = setupEvidence(
    state.configuration,
    state.probes,
    state.env,
    state.postcss,
    state.rebuild.filter(({ name }) => !sources.has(name)),
    state.entries,
    state.lookupDirectories,
  );
}
