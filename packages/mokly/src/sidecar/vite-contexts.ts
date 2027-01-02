import { randomBytes } from "node:crypto";
import path from "node:path";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { ExpectedWrites } from "../generated/sidecar/ExpectedWrites.js";

import type { ModulePaths } from "./module-paths.js";
import type { ConsumerRequire } from "./paths.js";
import type { DirectoryEntries } from "./resolution-lookups.js";
import { ViteContext, viteModulePaths } from "./vite-context.js";
import type { GraphCompile } from "./vite-graph-compile.js";
import type { ViteInstallState } from "./vite-install-state.js";
import { recordBundleInputs, startLateLoads } from "./vite-late-inputs.js";
import { settleLayouts } from "./vite-layout-inputs.js";
import type { ChangedLayout } from "./vite-layout-inputs.js";
import { settleDirectories } from "./vite-lookup-listings.js";
import { recordBundleReports } from "./vite-nested-inputs.js";
import { ViteOwnerAliases } from "./vite-owner-aliases.js";
import type { loadVite } from "./vite-peers.js";
import type { ViteInputs } from "./vite-plugin.js";
import type { VitePeers } from "./vite-react-peers.js";
import { RequestWrites } from "./vite-request-writes.js";
import type { ViteGraphSetup } from "./vite-setups.js";
import type { ViteWatchEvent } from "./vite-watch-events.js";

interface GraphRequest {
  setup: ViteGraphSetup;
  entry?: string;
}

/** The inputs of a bundle that are known after its last graph compiled. */
export interface SettledLookups {
  directories: ReadonlyMap<string, DirectoryEntries>;
  /** The lookup directories that changed during the request, as `settleDirectories` gives them. */
  changedDirectories: Record<string, string[]>;
  changedLayouts: readonly ChangedLayout[];
  /** The other files that changed during the request, with their states at its end. */
  changedFiles: Record<string, string | null>;
}

export type OpenViteGraph = Awaited<ReturnType<ViteContext["open"]>>;

/** Keep server lifetimes and watched events together for one side. */
export class ViteContexts {
  private readonly contexts = new Map<string, ViteContext>();
  /** Whether a rebuild can follow the request that runs now. */
  private rebuilds = false;
  /** Whether the last equal request changed a file that a setup can keep. */
  private repeats = false;

  constructor(private readonly diagnostic: (line: string) => void) {}

  /**
   * Open the graph of each requested setup and of each setup that this side
   * opened before, keyed by the name of the graph. The graph named `react`
   * opens first, so that its setup selects the one React runtime of every
   * graph. With two or more setups, the graphs share the owner aliases of
   * their Storybook folders. `started` gets the inputs of each graph before
   * its setup loads.
   */
  async open(
    vite: Awaited<ReturnType<typeof loadVite>>["api"],
    require: ConsumerRequire,
    params: BundleParams,
    requests: GraphRequest[],
    react: string | undefined,
    started: ViteInputs[],
    install: ViteInstallState,
  ): Promise<Map<string, OpenViteGraph>> {
    const requested = new Map(
      requests.map((request) => [request.setup.key, request]),
    );
    const known: GraphRequest[] = [
      ...requested.values(),
      ...[...this.contexts.values()]
        .filter(({ graph }) => !requested.has(graph.key))
        .map(({ graph }) => ({ setup: graph })),
    ];
    const all = [
      ...known.filter(({ setup }) => setup.key === react),
      ...known.filter(({ setup }) => setup.key !== react),
    ];
    const changes = new Map(
      await Promise.all(
        all.map(async ({ setup }) => {
          const context = this.context(setup);
          return [setup.key, await context.changes()] as const;
        }),
      ),
    );
    const events = new Map<string, ViteWatchEvent>();
    for (const change of changes.values())
      for (const [file, event] of change.events) events.set(file, event);
    let peers: VitePeers | undefined;
    const runtimeKey = `mokly:runtime:${randomBytes(24).toString("hex")}`;
    const opened = new Map<string, OpenViteGraph>();
    const owners = all.length > 1 ? new ViteOwnerAliases() : undefined;
    for (const { setup, entry } of all) {
      const graph = await this.context(setup).open(
        vite,
        require,
        params,
        await viteModulePaths(params),
        {
          entry,
          peers,
          runtimeKey,
          changed: changes.get(setup.key)!,
          events,
          started,
          install,
        },
      );
      const { resolved } = graph.setup.state;
      resolved.watched = this.rebuilds;
      // A setup can create another new file in each load, which no earlier request names.
      if (this.repeats) resolved.settleNew();
      const { lookup } = graph.input;
      const root = lookup.paths.sourceRoot;
      if (setup.storybook === undefined)
        await owners?.app(path.resolve(root, setup.folder), lookup);
      else
        await owners?.add(
          path.dirname(path.resolve(root, setup.storybook)),
          lookup,
        );
      if (entry !== undefined) peers ??= graph.input.peers;
      if (requested.has(setup.key)) opened.set(setup.key, graph);
    }
    for (const { input } of opened.values()) input.lookup.ownerAliases = owners;
    return opened;
  }

  /** Settle the directories and layout files of a bundle after its last graph compiled. */
  async settle(
    graphs: readonly { open: OpenViteGraph; compile: GraphCompile }[],
    writes: RequestWrites | undefined,
  ): Promise<SettledLookups> {
    const { entries, changed } = await settleDirectories(
      graphs.map(({ compile }) => compile.metadata),
      writes,
    );
    const changedLayouts = settleLayouts(
      graphs.map(({ compile }) => compile.metadata),
    );
    for (const { open, compile } of graphs) {
      // A plugin of this graph can keep what another graph loaded, and a module of the graph
      // that a plugin loads is an input of other modules too.
      recordBundleInputs(compile);
      await recordBundleReports(open, compile, writes);
      const { snapshot } = open.setup;
      if (!snapshot) continue;
      const { directories, layouts, inputs } = compile.metadata;
      for (const directory of directories)
        snapshot.directories.set(directory, entries.get(directory)!);
      // Vite keeps the compiler options of a configuration that it read.
      for (const file of layouts.keys())
        if (Object.hasOwn(snapshot.metadata, file))
          snapshot.metadata[file] = inputs[file]!;
    }
    return {
      directories: entries,
      changedDirectories: changed,
      changedLayouts,
      changedFiles: await this.settleWrites(writes, false),
    };
  }

  /** Start the request of a bundle, as `startWrites` starts the one of a stylesheet. */
  startBundle(
    paths: ModulePaths,
    expected: ExpectedWrites | undefined,
  ): Promise<RequestWrites | undefined> {
    return this.startWrites(paths, expected, true);
  }

  /** Start a request. Without `expected` no rebuild follows it. */
  async startWrites(
    paths: ModulePaths,
    expected: ExpectedWrites | undefined,
    bundle = false,
  ): Promise<RequestWrites | undefined> {
    this.rebuilds = expected !== undefined;
    this.repeats = !!expected?.files.length;
    const writes = expected && new RequestWrites(paths, expected);
    startLateLoads(paths.sourceRoot, bundle, writes);
    if (!writes) return undefined;
    await writes.start(this.contexts.values());
    return writes;
  }

  /**
   * End a request, and give each file that changed while it ran and whose earlier state
   * a setup can keep. Without `writes` no rebuild follows, so each setup takes the state
   * now, and nothing is given. A bundle then leaves the `nested` files to the next request.
   */
  async settleWrites(
    writes: RequestWrites | undefined,
    nested = true,
    written: readonly string[] = [],
  ): Promise<Record<string, string | null>> {
    const contexts = [...this.contexts.values()];
    for (const context of contexts) context.keepOptions();
    if (writes) return writes.settle(contexts, written);
    for (const context of contexts) await context.settle(undefined, nested);
    return {};
  }

  /**
   * End a failed request, which `started` these graphs. A file that cannot be read now does
   * not hide the failure.
   */
  async settleFailure(
    writes: RequestWrites | undefined,
    started: readonly ViteInputs[],
  ): Promise<Record<string, string | null> | undefined> {
    if (writes)
      for (const context of this.contexts.values())
        context.keepLoaded((file) => writes.wrote(file));
    const written = started.flatMap(({ setupWrites }) => setupWrites?.() ?? []);
    return this.settleWrites(writes, true, written).catch(() => undefined);
  }

  /**
   * Whether a lookup found a public file that a kept setup does not list, or a
   * package file that is gone.
   */
  get staleFiles(): boolean {
    return [...this.contexts.values()].some(({ staleFiles }) => staleFiles);
  }

  context(setup: ViteGraphSetup): ViteContext {
    let context = this.contexts.get(setup.key);
    if (!context)
      this.contexts.set(
        setup.key,
        (context = new ViteContext(setup, this.diagnostic)),
      );
    return context;
  }

  async dispose(): Promise<void> {
    for (const context of this.contexts.values()) await context.dispose();
  }
}
