import path from "node:path";

import type { build } from "esbuild";

import type { BundleCapture } from "../generated/sidecar/BundleCapture.js";
import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { TransformViteCssParams } from "../generated/sidecar/TransformViteCssParams.js";
import type { ViteCssResult } from "../generated/sidecar/ViteCssResult.js";

import type { Bundled } from "./bundle.js";
import { bundleResult, restore } from "./compiled.js";
import { withViteConfigResolution } from "./vite-config-resolution.js";
import { viteModulePaths } from "./vite-context.js";
import { ViteContexts } from "./vite-contexts.js";
import { viteEntries } from "./vite-entries.js";
import {
  FreshViteWorker,
  viteFailure,
  viteStylesheetFailure,
} from "./vite-errors.js";
import { compileViteGraph } from "./vite-graph-compile.js";
import { verifyOwnerAliasManifests } from "./vite-owner-aliases.js";
import { loadVite, withVitePeers } from "./vite-peers.js";
import {
  probeStorybookSetups,
  storybookSetupsCurrent,
  stylesheetFolder,
} from "./vite-project-config.js";
import { viteRecipe } from "./vite-recipe.js";
import type { CompiledViteGraph } from "./vite-recipe.js";
import { verifySetup } from "./vite-setup-snapshot.js";
import { viteToolchain } from "./vite-toolchain.js";

/** Each Storybook folder has its own server. Recipes outlive those servers. */
export class ViteCompiler {
  private readonly contexts: ViteContexts;
  private selectedFolders: string | undefined;

  /** Send sidecar diagnostics, such as a skipped plugin report. */
  constructor(diagnostic: (line: string) => void) {
    this.contexts = new ViteContexts(diagnostic);
  }

  private async folders(params: BundleParams) {
    const { folders, probes } = await probeStorybookSetups(params);
    const selected = JSON.stringify(
      folders.map((folder) => [folder, probes[folder]]),
    );
    if (this.selectedFolders !== undefined && selected !== this.selectedFolders)
      throw new FreshViteWorker();
    this.selectedFolders = selected;
    return { folders, probes };
  }

  async bundle(
    params: BundleParams,
    compile: typeof build,
    capture: BundleCapture,
  ): Promise<Bundled> {
    const paths = await viteModulePaths(params);
    params = { ...params, sourceRoot: paths.sourceRoot };
    let version: string | undefined;
    try {
      const peerParams = { ...params, storybook: "deferred" as const };
      return await withVitePeers(peerParams, compile, async (require) => {
        const vite = await loadVite(require);
        version = vite.api.version;
        const { folders, probes } = await this.folders(params);
        const { graphs, probe } = await viteEntries(params, folders);
        const opened = await this.contexts.open(
          vite.api,
          require,
          params,
          graphs.map(({ folder, entry }) => ({
            folder,
            entry: entry.contents,
          })),
        );
        const main = new Map(
          [...opened.values()].flatMap(({ setup }) => [...setup.main]),
        );
        await require.loadStorybook(main, params);
        const compiledGraphs: CompiledViteGraph[] = [];
        for (const plan of graphs) {
          const open = opened.get(plan.folder)!;
          const compile = await compileViteGraph(
            open,
            plan.entry,
            version,
            require.storybook()?.inputs,
          );
          compiledGraphs.push({ plan, open, compile });
        }
        const toolchain = await viteToolchain(version, vite.root);
        if (!(await storybookSetupsCurrent(params.sourceRoot, probes)))
          throw new FreshViteWorker();
        for (const { open } of compiledGraphs)
          await verifyOwnerAliasManifests(open.input.lookup);
        const { compiled, modules } = viteRecipe(
          params,
          compiledGraphs,
          probe,
          require,
          capture,
          toolchain,
          probes,
        );
        const generation = restore(params, compiled, modules);
        return { generation, result: bundleResult(generation) };
      });
    } catch (error) {
      if (error instanceof FreshViteWorker) throw error;
      await this.dispose();
      throw viteFailure(
        error,
        paths,
        path.resolve(paths.sourceRoot, params.configurationDirectory),
        version,
      );
    }
  }

  async stylesheet(
    request: TransformViteCssParams,
    compile: typeof build,
  ): Promise<ViteCssResult> {
    const paths = await viteModulePaths(request.setup);
    const params = { ...request.setup, sourceRoot: paths.sourceRoot };
    try {
      return await withVitePeers(params, compile, async (require) => {
        const vite = await loadVite(require);
        if (!vite.api.isCSSRequest(request.stylesheet))
          throw new Error("Vite reads only a lowercase stylesheet suffix");
        const { folders, probes } = await this.folders(params);
        const folder = stylesheetFolder(request, folders);
        const storybookSetups =
          request.storybookFolder === undefined &&
          Object.keys(probes).length > 1
            ? probes
            : undefined;
        const graphFolders =
          folders.length > 1 ? [...new Set([...folders, folder])] : [folder];
        const opened = await this.contexts.open(
          vite.api,
          require,
          params,
          graphFolders.map((folder) => ({ folder })),
        );
        const { setup, input } = opened.get(folder)!;
        const { css } = this.contexts.context(folder);
        const { result, snapshot } = await withViteConfigResolution(
          input.lookup,
          () => css.run(setup, input, request.stylesheet, request.file),
        );
        for (const [candidate, graph] of opened) {
          await verifySetup(graph.setup, graph.directory, graph.input.paths);
          if (candidate === folder) continue;
          for (const { name, digest } of graph.setup.state.inputs)
            if (!Object.hasOwn(result.metadataInputs, name))
              result.metadataInputs[name] = digest;
          result.envInputs = [
            ...(result.envInputs ?? []),
            ...graph.setup.state.envInputs,
          ];
        }
        if (
          storybookSetups &&
          !(await storybookSetupsCurrent(params.sourceRoot, storybookSetups))
        )
          throw new FreshViteWorker();
        setup.stylesheets.set(request.file, snapshot);
        return { ...result, ...(storybookSetups && { storybookSetups }) };
      });
    } catch (error) {
      if (error instanceof FreshViteWorker) throw error;
      await this.dispose();
      throw viteStylesheetFailure(error, paths, request.stylesheet);
    }
  }

  async dispose(): Promise<void> {
    await this.contexts.dispose();
  }
}
