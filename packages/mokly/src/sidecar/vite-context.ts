import fs from "node:fs";
import path from "node:path";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";

import { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";
import type { ConsumerRequire } from "./paths.js";
import { ViteCompilerOptions } from "./vite-compiler-options.js";
import { withViteConfigResolution } from "./vite-config-resolution.js";
import { ViteCssTransform } from "./vite-css-transform.js";
import type { ViteStylesheetSnapshot } from "./vite-css-transform.js";
import { FreshViteWorker } from "./vite-errors.js";
import { viteExternalResolver } from "./vite-external.js";
import {
  changedViteInputs,
  invalidateViteModules,
} from "./vite-invalidation.js";
import type { ViteSnapshot } from "./vite-invalidation.js";
import { ViteJsxSources } from "./vite-jsx-sources.js";
import type { loadVite } from "./vite-peers.js";
import type { ViteCompileSettings, ViteInputs } from "./vite-plugin.js";
import { captureReactPeers, type VitePeers } from "./vite-react-peers.js";
import { ViteLookup } from "./vite-resolution.js";
import { candidateLocation } from "./vite-setup-input.js";
import { setupSnapshot } from "./vite-setup-snapshot.js";
import { viteSetup } from "./vite-setup.js";
import type { ViteGraphSetup } from "./vite-setups.js";
import { ViteStyles } from "./vite-styles.js";
import { viteFile } from "./vite-urls.js";
import type { ViteWatchEvent } from "./vite-watch-events.js";

interface Setup extends Awaited<ReturnType<typeof viteSetup>> {
  key: string;
  compile: ViteCompileSettings;
  jsxSources: ViteJsxSources;
  snapshot?: ViteSnapshot;
  styles: ViteStyles;
  lookup: ViteLookup;
  stylesheets: Map<string, ViteStylesheetSnapshot>;
  observed: Map<string, string | null>;
  compilerOptions: ViteCompilerOptions;
  resolutions: ViteInputs["resolutions"];
  /** Each public file that a request read since the setup loaded. */
  publicFiles: Set<string>;
}

export type ViteChanges = Awaited<ReturnType<typeof changedViteInputs>>;

export function viteModulePaths(params: BundleParams): Promise<ModulePaths> {
  return ModulePaths.create({
    ...params,
    moduleResolution: {
      ...params.moduleResolution,
      aliases: {},
      resolveExtensions: [],
    },
  });
}

/** Keep one side's setup alive between JavaScript and stylesheet requests. */
export class ViteContext {
  readonly css = new ViteCssTransform();
  private setup: Setup | undefined;
  private input: ViteInputs | undefined;
  private setupStarted = false;

  constructor(
    readonly graph: ViteGraphSetup,
    private readonly diagnostic: (line: string) => void,
  ) {}

  changes(): Promise<ViteChanges> {
    return changedViteInputs(
      this.setup?.snapshot,
      this.setup?.stylesheets.values() ?? [],
      this.setup?.observed ?? new Map(),
      this.setup?.lookup.setupLookups.layouts ?? new Map(),
    );
  }

  async open(
    vite: Awaited<ReturnType<typeof loadVite>>["api"],
    require: ConsumerRequire,
    params: BundleParams,
    paths: ModulePaths,
    options: {
      entry: string | undefined;
      peers: VitePeers | undefined;
      runtimeKey: string;
      changed: ViteChanges;
      events: ReadonlyMap<string, ViteWatchEvent>;
      started: ViteInputs[];
    },
  ) {
    const { entry, changed, events } = options;
    const directory = path.resolve(
      paths.sourceRoot,
      params.configurationDirectory,
    );
    const folders = {
      storybook:
        this.graph.storybook === undefined
          ? undefined
          : path.resolve(paths.sourceRoot, this.graph.storybook),
      root: path.resolve(paths.sourceRoot, this.graph.folder),
    };
    const input: ViteInputs = {
      params,
      compile: this.setup?.compile ?? { storyUses: false },
      paths,
      runtimeKey: options.runtimeKey,
      entry: entry ?? "",
      entryImports: new Map(),
      files: new Map(),
      pluginInputs: new Map(),
      diagnostic: this.diagnostic,
      cssModules: new Set(),
      jsxSources: new ViteJsxSources(),
      styles: new ViteStyles(),
      external: async () => undefined,
      lookup: new ViteLookup(paths, directory),
      peers: {},
      resolutions: new Map(),
    };
    this.input = input;
    options.started.push(input);
    const setupFields = {
      vite: true,
      viteInputs: true,
      evaluation: false,
      entryFiles: false,
      parts: true,
      storiesFiles: false,
      fileParts: false,
      instanceNameProps: false,
      moduleResolution: true,
      sourceRoot: true,
      configurationDirectory: true,
      repositoryRoots: true,
    } satisfies Record<keyof BundleParams, boolean>;
    const { rebuildFiles: _rebuildFiles, ...setupInputs } =
      params.viteInputs ?? {};
    const values: Record<string, unknown> = {
      ...params,
      sourceRoot: paths.sourceRoot,
      configurationDirectory: directory,
      repositoryRoots: paths.repositoryRoots,
      viteInputs: setupInputs,
    };
    const key = JSON.stringify([
      Object.fromEntries(
        Object.entries(setupFields).flatMap(([name, included]) =>
          included ? [[name, values[name]]] : [],
        ),
      ),
      paths.dependencyRoots,
      paths.dependencyRoot,
      folders,
      Object.entries(require.snapshot()).sort(([left], [right]) =>
        left < right ? -1 : left > right ? 1 : 0,
      ),
    ]);
    const previous = this.setup?.key === key ? this.setup : undefined;
    if (entry !== undefined)
      input.compile = { storyUses: params.storiesFiles.length > 0 };
    const compileChanged =
      previous?.compile.storyUses !== input.compile.storyUses;
    if (entry !== undefined) previous?.ownedRebuildFiles.clear();
    const requested = params.viteInputs?.rebuildFiles ?? [];
    const requestedNames = new Set(requested);
    const ownedRebuildFiles = previous?.ownedRebuildFiles ?? new Set<string>();
    for (const name of ownedRebuildFiles)
      if (!requestedNames.has(name)) ownedRebuildFiles.delete(name);
    const rebuild = requested.filter((name) => !ownedRebuildFiles.has(name));
    const reloadSetup =
      !previous ||
      changed.metadata ||
      previous.compilerOptions.changed ||
      removedPublicFile(previous) ||
      [...previous.pluginReports.nested.files(previous.stylesheetValues)].some(
        (file) => events.has(file),
      ) ||
      previous.state.stamp !==
        (await setupSnapshot({ ...previous.files, rebuild }, paths)).stamp;
    if (this.setupStarted && reloadSetup) throw new FreshViteWorker();
    if (previous) {
      await withViteConfigResolution(previous.lookup, () =>
        previous.watchEvents.dispatch(previous.server, events),
      );
      if (changed.stylesheetDependenciesChanged) await this.dispose();
    }
    if (!this.setup) {
      this.setupStarted = true;
      if (previous) input.lookup.setupLookups = previous.lookup.setupLookups;
      const setup = await viteSetup(
        vite,
        directory,
        folders,
        () => this.input!,
        input.lookup,
        this.css,
        { ...params.viteInputs, rebuildFiles: rebuild },
        this.diagnostic,
        previous?.files.record,
      );
      for (const [key, fact] of paths.lookups.layouts)
        input.lookup.setupLookups.layouts.set(key, fact);
      this.setup = {
        ...setup,
        key,
        compile: input.compile,
        jsxSources: input.jsxSources,
        ownedRebuildFiles,
        styles: input.styles,
        lookup: input.lookup,
        stylesheets: new Map(),
        observed: new Map(),
        compilerOptions: new ViteCompilerOptions(),
        resolutions: input.resolutions,
        publicFiles: new Set(),
      };
    }
    const setup = this.setup;
    setup.compile = input.compile;
    input.jsxSources = setup.jsxSources;
    input.styles = setup.styles;
    input.resolutions = setup.resolutions;
    input.lookup = setup.lookup;
    input.lookup.paths = paths;
    input.lookup.bind(vite, setup.server.environments.ssr!);
    if (entry !== undefined) {
      input.external = viteExternalResolver(vite, setup.server, input.lookup);
      input.peers = options.peers ?? (await captureReactPeers(input.lookup));
    }
    if (setup === previous) {
      for (const [file, digest] of changed.files)
        setup.observed.set(file, digest);
      const lookups = changed.directories.size > 0 || changed.layouts;
      if (entry !== undefined || events.size || lookups) {
        if (compileChanged || lookups) input.resolutions.clear();
        for (const id of input.resolutions.keys()) {
          const file = viteFile(id);
          if (file && events.has(file)) input.resolutions.delete(id);
        }
        invalidateViteModules(
          setup.server,
          compileChanged ? undefined : setup.snapshot,
          changed,
          events,
        );
      }
      for (const [directory, names] of changed.directories)
        setup.snapshot?.directories.set(directory, names);
      // No transform that used these facts is left.
      if (changed.layouts)
        for (const kept of [setup.snapshot, ...setup.stylesheets.values()])
          if (kept) kept.layouts = new Map();
    } else if (entry !== undefined) {
      invalidateViteModules(setup.server, undefined, changed, events);
    }
    if (entry !== undefined) {
      const nested = setup.pluginReports.nested.files(setup.stylesheetValues);
      for (const [file, bytes] of setup.snapshot?.files ?? [])
        if (
          nested.has(file) ||
          (setup.snapshot?.metadata[file] !== undefined &&
            !setup.snapshot.reports.has(file))
        )
          input.files.set(file, bytes);
    }
    return { setup, input };
  }

  settleOptions(): void {
    this.setup?.compilerOptions.settle();
  }

  async dispose(): Promise<void> {
    const setup = this.setup;
    this.setup = undefined;
    if (setup)
      await withViteConfigResolution(setup.lookup, () => setup.server.close());
  }
}

/** Vite lists the public files once, so its next lookup still selects the file. */
function removedPublicFile(setup: Setup): boolean {
  const { publicFiles, snapshot, stylesheets } = setup;
  const { publicDir } = setup.server.config;
  if (!publicDir) return false;
  const directory = candidateLocation(publicDir);
  for (const files of [
    snapshot?.files ?? [],
    ...[...stylesheets.values()].map(({ dependencies }) => dependencies),
  ])
    for (const [file, read] of files)
      if (read !== null && inside(directory, file)) publicFiles.add(file);
  return [...publicFiles].some((file) => !fs.existsSync(file));
}
