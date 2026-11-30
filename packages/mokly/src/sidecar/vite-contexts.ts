import { randomBytes } from "node:crypto";
import path from "node:path";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";

import type { ConsumerRequire } from "./paths.js";
import { ViteContext, viteModulePaths } from "./vite-context.js";
import { ViteOwnerAliases } from "./vite-owner-aliases.js";
import type { loadVite } from "./vite-peers.js";
import type { VitePeers } from "./vite-react-peers.js";
import type { ViteWatchEvent } from "./vite-watch-events.js";

interface GraphRequest {
  folder: string | undefined;
  entry?: string;
}

export type OpenViteGraph = Awaited<ReturnType<ViteContext["open"]>>;

/** Keep server lifetimes and watched events together for one side. */
export class ViteContexts {
  private readonly contexts = new Map<string | undefined, ViteContext>();

  constructor(private readonly diagnostic: (line: string) => void) {}

  async open(
    vite: Awaited<ReturnType<typeof loadVite>>["api"],
    require: ConsumerRequire,
    params: BundleParams,
    requests: GraphRequest[],
  ): Promise<Map<string | undefined, OpenViteGraph>> {
    const requested = new Map(
      requests.map((request) => [request.folder, request]),
    );
    const all: GraphRequest[] = [
      ...requested.values(),
      ...[...this.contexts.keys()]
        .filter((folder) => !requested.has(folder))
        .map((folder) => ({ folder })),
    ];
    const changes = new Map(
      await Promise.all(
        all.map(async ({ folder }) => {
          const context = this.context(folder);
          return [folder, await context.changes()] as const;
        }),
      ),
    );
    const events = new Map<string, ViteWatchEvent>();
    for (const change of changes.values())
      for (const [file, event] of change.events) events.set(file, event);
    let peers: VitePeers | undefined;
    const runtimeKey = `mokly:runtime:${randomBytes(24).toString("hex")}`;
    const opened = new Map<string | undefined, OpenViteGraph>();
    const owners =
      all.filter(({ folder }) => folder !== undefined).length > 1
        ? new ViteOwnerAliases()
        : undefined;
    for (const request of all) {
      const { folder, entry } = request;
      const graph = await this.context(folder).open(
        vite,
        require,
        params,
        await viteModulePaths(params),
        { entry, peers, runtimeKey, changed: changes.get(folder)!, events },
      );
      if (folder !== undefined)
        await owners?.add(
          path.dirname(
            path.resolve(graph.input.lookup.paths.sourceRoot, folder),
          ),
          graph.input.lookup,
        );
      if (entry !== undefined) peers ??= graph.input.peers;
      if (requested.has(folder)) opened.set(folder, graph);
    }
    for (const { input } of opened.values()) input.lookup.ownerAliases = owners;
    return opened;
  }

  context(folder: string | undefined): ViteContext {
    let context = this.contexts.get(folder);
    if (!context)
      this.contexts.set(
        folder,
        (context = new ViteContext(folder, this.diagnostic)),
      );
    return context;
  }

  async dispose(): Promise<void> {
    for (const context of this.contexts.values()) await context.dispose();
  }
}
