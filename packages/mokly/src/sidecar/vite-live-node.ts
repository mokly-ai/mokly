import { isBuiltin } from "node:module";

import type { Plugin, Rollup } from "vite";

import type { ModulePaths } from "./module-paths.js";
import type { loadVite } from "./vite-peers.js";
import { viteFile } from "./vite-urls.js";

const browserStub = "__vite-browser-external";
const nodeStub = "\0mokly-live-node:";

export function liveViteNodeImports(
  vite: Awaited<ReturnType<typeof loadVite>>["api"],
  paths: ModulePaths,
  entries: ReadonlyMap<string, string>,
) {
  let probe: ReturnType<typeof vite.createIdResolver> | undefined;
  const unavailable = new Map<string, string>();
  const plugin: Plugin = {
    name: "mokly-live-node-imports",
    load(id) {
      if (id.startsWith(nodeStub)) return "module.exports = {};";
    },
    buildEnd(error) {
      if (error) return;
      const blocked = new Map<string, string>();
      const sites = [...this.getModuleIds()].flatMap((id) => {
        if (!id.startsWith(nodeStub)) return [];
        const name = id.slice(nodeStub.length);
        return parents(this, id).map((importer) => ({
          importer,
          id: name,
          diagnostic: "browser compile cannot import Node built-in " + name,
        }));
      });
      sites.sort(
        (a, b) =>
          a.importer.localeCompare(b.importer) || a.id.localeCompare(b.id),
      );
      for (const { importer, diagnostic } of sites) {
        const pending = [{ id: importer, message: diagnostic }];
        while (pending.length) {
          const node = pending.pop()!;
          if (blocked.has(node.id)) continue;
          blocked.set(node.id, node.message);
          const file = viteFile(node.id);
          const message =
            node.message === diagnostic && file
              ? `${paths.name(file)}: ${diagnostic}`
              : node.message;
          const handle = entries.get(node.id);
          if (handle) unavailable.set(handle, message);
          for (const parent of parents(this, node.id))
            pending.push({ id: parent, message });
        }
      }
      if (sites.length && !unavailable.size)
        this.error("browser compile has an unowned Node import");
    },
  };
  return {
    plugin,
    unavailable,
    async resolve(
      context: Pick<Rollup.PluginContext, "environment">,
      source: string,
      importer: string | undefined,
      resolved: Rollup.ResolvedId | null,
    ): Promise<string | undefined> {
      if (resolved?.id.startsWith(`${browserStub}:`))
        return nodeStub + resolved.id.slice(browserStub.length + 1);
      if (!isBuiltin(source)) return;
      if (!resolved || resolved.external) return nodeStub + source;
      if (resolved.id !== browserStub) return;
      if (!context.environment.getTopLevelConfig().isProduction) return;
      const resolve = (probe ??= vite.createIdResolver(
        context.environment.getTopLevelConfig(),
        { isProduction: false },
      ));
      const id = await resolve(context.environment, source, importer);
      if (id?.startsWith(`${browserStub}:`)) return nodeStub + source;
    },
  };
}

function parents(context: Rollup.PluginContext, id: string): string[] {
  const info = context.getModuleInfo(id);
  return info ? [...info.importers, ...info.dynamicImporters] : [];
}
