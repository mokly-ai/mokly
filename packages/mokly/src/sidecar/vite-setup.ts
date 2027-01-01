import path from "node:path";

import type { InlineConfig, Plugin, UserConfig } from "vite";

import type { ViteSetupInputs } from "../generated/sidecar/ViteSetupInputs.js";

import { recordLookups } from "./resolution-lookups.js";
import { moklyViteAssetPlugin } from "./vite-assets.js";
import type { ViteCompiledExports } from "./vite-compiled-exports.js";
import { recordViteConfigResolution } from "./vite-config-resolution.js";
import { configureViteCss, hookViteCss } from "./vite-css-hooks.js";
import type { ViteCssTransform } from "./vite-css-transform.js";
import { viteSetupFailure } from "./vite-errors.js";
import { hookViteFileUrls } from "./vite-file-urls.js";
import { recordLookupFolder } from "./vite-import-probes.js";
import type { loadVite } from "./vite-peers.js";
import { VitePluginReports } from "./vite-plugin-inputs.js";
import {
  moklyViteFirstPlugin,
  moklyViteJsxPlugin,
  moklyVitePlugin,
} from "./vite-plugin.js";
import type { ViteInputs } from "./vite-plugin.js";
import { VitePostcssLookup } from "./vite-postcss-lookup.js";
import { loadViteProjectConfig } from "./vite-project-config.js";
import type { SetupFolders } from "./vite-project-config.js";
import type { ViteLookup } from "./vite-resolution.js";
import { viteReachedNames } from "./vite-resolve-dispatch.js";
import { viteSetupEnvironment } from "./vite-setup-environment.js";
import { SetupRecord } from "./vite-setup-record.js";
import {
  rebuildInputs,
  recordedSetup,
  setupEvidence,
} from "./vite-setup-snapshot.js";
import type { SetupFiles, SetupSnapshot } from "./vite-setup-snapshot.js";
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
  compiledExports: ViteCompiledExports | undefined,
  previous?: SetupRecord,
) {
  const paths = lookup.paths;
  const rebuild = inputs?.rebuildFiles ?? [];
  const watched = await rebuildInputs(rebuild, paths);
  const postcss = new VitePostcssLookup(paths, diagnostic);
  // Cached config and preset modules can omit reads when only CSS changes.
  const record = previous ?? new SetupRecord(paths);
  current().setupReads = () => [
    ...[...postcss.candidates].map((file): [string, undefined] => [
      file,
      undefined,
    ]),
    ...record.failedReads(),
  ];
  for (const folder of [directory, folders.root])
    recordLookupFolder(record, folder);
  const env = new ViteEnv(inputs?.baseEnv, paths, mode, record);
  const pluginReports = new VitePluginReports();
  const watchEvents = new ViteWatchEvents(vite.normalizePath);
  const first = {
    ...moklyViteFirstPlugin(current, pluginReports, css),
    configureServer: watchEvents.capture,
  };
  const setup = await env
    .run(() =>
      recordViteConfigResolution(lookup, record, () =>
        recordLookups(lookup.setupLookups, () =>
          loadSetup(
            vite,
            directory,
            folders,
            inputs?.config,
            [
              pluginReports.resolvePlugin(current),
              first,
              moklyViteJsxPlugin(current),
              moklyViteAssetPlugin(current),
              moklyVitePlugin(current, css),
            ],
            lookup,
            css,
            pluginReports,
            compiledExports?.plugin(current),
            current,
            postcss,
            env,
            rebuild,
            record,
          ),
        ),
      ),
    )
    // Only a failure of the start reads the source maps, and Serve keeps the record.
    .finally(() => record.bundles.clear());
  try {
    watchEvents.configured(setup.server.watcher);
    const state = await recordedSetup(setup.files, watched, paths);
    for (const name of unseenReads(setup, state))
      diagnostic(
        `Mokly did not see the read of ${name} by the Vite setup, so it can miss an edit of this file while the setup loads. Restart Mokly after such an edit.`,
      );
    for (const note of record.notes) diagnostic(note);
    record.notes.clear();
    return {
      ...setup,
      state,
      pluginReports,
      compiledExports,
      stylesheetValues: css.values,
      watchEvents,
      ownedRebuildFiles: new Set<string>(),
    };
  } catch (error) {
    await setup.server.close();
    throw viteSetupFailure(error, paths, undefined, vite.version);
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
  pluginReports: VitePluginReports,
  compiledExports: Plugin | undefined,
  current: () => ViteInputs,
  postcss: VitePostcssLookup,
  env: ViteEnv,
  rebuild: string[],
  record: SetupRecord,
) {
  const { config, root, main, failure } = await loadViteProjectConfig(
    vite,
    directory,
    folders,
    optional,
    lookup,
    record,
    env,
  );
  const start = async () => {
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
        viteReachedNames(),
        noOptimizer(),
        css.capture(),
        compiledExports,
      ],
    };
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
      (plugins) => {
        hookViteCss(plugins, css, pluginReports, current);
        hookViteFileUrls(plugins, current);
      },
    );
    return vite.createServer(resolved);
  };
  const server = await postcss.run(start).catch((error: unknown) => {
    throw failure(error);
  });
  lookup.bind(vite, server.environments.ssr!);
  const { paths, setupLookups } = lookup;
  for (const file of setupLookups.files) record.candidate(file);
  for (const [file, digest] of paths.workspaceLookups.fileObservations())
    record.read(file, digest);
  const files: SetupFiles = {
    record,
    lookupDirectories: new Set(setupLookups.directories),
    envFiles: [
      ...envFiles(server.config.mode, server.config.envDir),
      ...record.storybookEnv,
    ],
    env,
    rebuild,
    postcss,
  };
  return { server, files, main };
}

/** The present files that the setup must read, without a read in its record. */
function unseenReads(
  { files, main }: Awaited<ReturnType<typeof loadSetup>>,
  state: SetupSnapshot,
): string[] {
  return [
    ...files.envFiles.flatMap((candidate) => {
      const input = state.env.get(candidate);
      return input?.digest && !files.record.env.has(candidate)
        ? [input.name]
        : [];
    }),
    ...[...main.keys()].flatMap((file) =>
      files.record.wasRead(file)
        ? []
        : [state.configuration.get(file)?.name ?? path.basename(file)],
    ),
  ];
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
  setup.state = setupEvidence({
    ...state,
    rebuild: state.rebuild.filter(({ name }) => !sources.has(name)),
  });
}
