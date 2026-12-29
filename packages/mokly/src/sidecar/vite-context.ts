import path from "node:path";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";

import { ModulePaths } from "./module-paths.js";
import type { ConsumerRequire } from "./paths.js";
import { ViteCompiledExports } from "./vite-compiled-exports.js";
import { ViteCompilerOptions } from "./vite-compiler-options.js";
import { withViteConfigResolution } from "./vite-config-resolution.js";
import { ViteCssTransform } from "./vite-css-transform.js";
import type { ViteStylesheetSnapshot } from "./vite-css-transform.js";
import { FreshViteWorker } from "./vite-errors.js";
import { viteExternalResolver } from "./vite-external.js";
import type { ViteInstallState } from "./vite-install-state.js";
import {
  changedViteInputs,
  invalidateViteModules,
} from "./vite-invalidation.js";
import type { ViteSnapshot } from "./vite-invalidation.js";
import { ViteJsxSources } from "./vite-jsx-sources.js";
import {
  keepLoadedInputs,
  nestedInputsChanged,
  outdatedNestedInputs,
  settleNestedInputs,
} from "./vite-nested-inputs.js";
import type { loadVite } from "./vite-peers.js";
import type { ViteCompileSettings, ViteInputs } from "./vite-plugin.js";
import { removedPublicFile } from "./vite-public-imports.js";
import { captureReactPeers, type VitePeers } from "./vite-react-peers.js";
import { ViteLookup } from "./vite-resolution.js";
import { setupKey } from "./vite-setup-key.js";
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
    private readonly folderGraphs: boolean,
  ) {}

  /** Whether a lookup of this request found that the kept setup is out of date. */
  get staleFiles(): boolean {
    return (
      this.css.stalePublicFiles ||
      this.input?.lookup.packageFiles.stale === true
    );
  }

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
      install: ViteInstallState;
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
      install: options.install,
    };
    this.input = input;
    options.started.push(input);
    const key = setupKey(params, paths, directory, folders, require);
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
      !previous.files.record.reusable ||
      removedPublicFile(previous) ||
      (await nestedInputsChanged(previous, events)) ||
      previous.compilerOptions.changed.length > 0 ||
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
        this.folderGraphs ? new ViteCompiledExports() : undefined,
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
    input.lookup.packageFiles.kept = setup === previous;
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

  /** Keep the nested files that a failed request loaded. */
  keepLoaded(written: (file: string) => boolean): void {
    if (this.setup) keepLoadedInputs(this.setup, this.input!, written);
  }

  /** Keep the layout files that the lookups of the request read. */
  keepOptions(): void {
    this.setup?.compilerOptions.add(this.input!.paths.lookups.layouts.values());
  }

  /** The files whose earlier state Vite or a plugin can keep. */
  async outdated(): Promise<string[]> {
    if (!this.setup) return [];
    const { compilerOptions } = this.setup;
    return [
      ...compilerOptions.changed,
      ...(await outdatedNestedInputs(this.setup)),
    ];
  }

  /** Take the state now of each kept file, or of those that `expects` accepts. */
  async settle(
    expects?: (file: string) => boolean,
    nested = true,
  ): Promise<void> {
    if (!this.setup) return;
    this.setup.compilerOptions.settle(expects);
    if (nested) await settleNestedInputs(this.setup, expects);
  }

  async dispose(): Promise<void> {
    const setup = this.setup;
    this.setup = undefined;
    if (setup)
      await withViteConfigResolution(setup.lookup, () => setup.server.close());
  }
}
