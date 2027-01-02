import path from "node:path";

import type { build } from "esbuild";

import type { BundleCapture } from "../generated/sidecar/BundleCapture.js";
import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { ExpectedWrites } from "../generated/sidecar/ExpectedWrites.js";
import type { TransformViteCssParams } from "../generated/sidecar/TransformViteCssParams.js";
import type { ViteCssResult } from "../generated/sidecar/ViteCssResult.js";

import type { Bundled } from "./bundle.js";
import { bundleResult, restore } from "./compiled.js";
import { storybookFileLinks } from "./storybook-file-links.js";
import { storybookFolders } from "./storybook-folders.js";
import { storybookLinks } from "./storybook-links.js";
import type { StorybookLinks } from "./storybook-links.js";
import { withViteConfigResolution } from "./vite-config-resolution.js";
import { viteModulePaths } from "./vite-context.js";
import { ViteContexts } from "./vite-contexts.js";
import { viteEntries } from "./vite-entries.js";
import {
  FreshViteWorker,
  viteFailure,
  ViteSetupError,
  viteStylesheetFailure,
} from "./vite-errors.js";
import { viteLookups } from "./vite-failed-lookups.js";
import { compileViteGraph } from "./vite-graph-compile.js";
import { viteImportLinks } from "./vite-import-links.js";
import { ViteInstallState } from "./vite-install-state.js";
import { verifyOwnerAliasManifests } from "./vite-owner-aliases.js";
import { loadVite, withVitePeers } from "./vite-peers.js";
import type { ViteInputs } from "./vite-plugin.js";
import {
  probeStorybookSetups,
  storybookSetupsCurrent,
} from "./vite-project-config.js";
import type { StorybookSetupProbes } from "./vite-project-config.js";
import { viteRecipe } from "./vite-recipe.js";
import type { CompiledViteGraph } from "./vite-recipe.js";
import type { RequestWrites } from "./vite-request-writes.js";
import { verifySetup } from "./vite-setup-snapshot.js";
import {
  graphSetups,
  partSetups,
  reactSetup,
  stylesheetSetup,
} from "./vite-setups.js";
import { viteToolchain } from "./vite-toolchain.js";
import { workingInputs } from "./working-tree-evidence.js";

/** The probe of the one folder that gives the setup of a graph. */
function ownProbe(
  probes: StorybookSetupProbes,
  folder: string | undefined,
): StorybookSetupProbes {
  const probe = folder === undefined ? undefined : probes[folder];
  return probe === undefined ? {} : { [folder!]: probe };
}

/**
 * The links of the Storybook folders at the end of a request. The folders must
 * still select the directories of its start after the links are read.
 */
async function settledLinks(
  root: string,
  probes: StorybookSetupProbes,
): Promise<StorybookLinks> {
  const links = await storybookLinks(root, Object.keys(probes));
  if (!(await storybookSetupsCurrent(root, probes)))
    throw new FreshViteWorker();
  return links;
}

/** Each setup has its own server. Recipes outlive those servers. */
export class ViteCompiler {
  private readonly contexts: ViteContexts;
  private selectedSetups: string | undefined;

  /** Send sidecar diagnostics, such as a skipped plugin report. */
  constructor(diagnostic: (line: string) => void) {
    this.contexts = new ViteContexts(diagnostic);
  }

  /**
   * The setup of each part, from the Storybook folders that exist. A worker
   * keeps the setups of its first request, and another selection needs a
   * fresh worker.
   */
  private async setups(params: BundleParams) {
    const { folders, probes } = await probeStorybookSetups(params);
    const setups = partSetups(params, new Set(folders));
    const selected = JSON.stringify([
      setups.map(({ key }) => key),
      folders.map((folder) => [folder, probes[folder]]),
    ]);
    if (this.selectedSetups !== undefined && selected !== this.selectedSetups)
      throw new FreshViteWorker();
    this.selectedSetups = selected;
    return { setups, probes };
  }

  async bundle(
    params: BundleParams,
    compile: typeof build,
    capture: BundleCapture,
    expectedWrites?: ExpectedWrites,
  ): Promise<Bundled> {
    const paths = await viteModulePaths(params);
    params = { ...params, sourceRoot: paths.sourceRoot };
    const install = new ViteInstallState(paths);
    const writes = await this.contexts.startBundle(paths, expectedWrites);
    let version: string | undefined;
    const started: ViteInputs[] = [];
    try {
      const peerParams = { ...params, storybook: "deferred" as const };
      return await withVitePeers(peerParams, compile, async (require) => {
        const vite = await loadVite(require);
        version = vite.api.version;
        const { setups, probes } = await this.setups(params);
        const { graphs, probe } = await viteEntries(params, setups);
        const opened = await this.contexts.open(
          vite.api,
          require,
          params,
          graphs.map(({ setup, entry }) => ({ setup, entry: entry.contents })),
          reactSetup(params, setups),
          started,
          install,
        );
        const main = new Map(
          [...opened.values()].flatMap(({ setup }) => [...setup.main]),
        );
        await require.loadStorybook(main, params, paths);
        const compiledGraphs: CompiledViteGraph[] = [];
        for (const plan of graphs) {
          const open = opened.get(plan.setup.key)!;
          const compile = await compileViteGraph(
            open,
            plan.entry,
            version,
            require.storybook()?.inputs,
          );
          compiledGraphs.push({ plan, open, compile });
        }
        const importLinks = viteImportLinks(compiledGraphs);
        const toolchain = await viteToolchain(version, vite.root);
        const links = await settledLinks(params.sourceRoot, probes);
        if (this.contexts.staleFiles) throw new FreshViteWorker();
        for (const { open } of compiledGraphs)
          await verifyOwnerAliasManifests(open.input.lookup);
        const { compiled, modules } = viteRecipe(
          params,
          compiledGraphs,
          await this.contexts.settle(compiledGraphs, writes),
          probe,
          require,
          capture,
          toolchain,
          probes,
          links,
        );
        const mains = [...main].map(([file, read]) => [
          path.dirname(file),
          read,
        ]);
        importLinks.push(
          ...storybookFileLinks(
            paths,
            compiled.storybookPreviews,
            Object.fromEntries(mains),
            storybookFolders(params),
          ),
        );
        if (importLinks.length) compiled.importLinks = importLinks;
        const generation = restore(params, compiled, modules);
        const readStates: Record<string, string> = {};
        for (const { open } of compiledGraphs)
          for (const [file, state] of open.input.states ?? [])
            readStates[open.input.paths.name(file)] = state;
        return {
          generation,
          result: bundleResult(generation, { readStates, reused: false }),
        };
      });
    } catch (error) {
      if (error instanceof FreshViteWorker) throw error;
      if (this.contexts.staleFiles) throw new FreshViteWorker();
      const evidence = await this.failed(started, params, install, writes);
      throw Object.assign(
        viteFailure(error, paths, undefined, version),
        evidence,
      );
    } finally {
      await install.settle();
    }
  }

  async stylesheet(
    request: TransformViteCssParams,
    compile: typeof build,
  ): Promise<ViteCssResult> {
    const paths = await viteModulePaths(request.setup);
    const params = { ...request.setup, sourceRoot: paths.sourceRoot };
    const install = new ViteInstallState(paths);
    const writes = await this.contexts.startWrites(
      paths,
      request.expectedWrites,
    );
    const started: ViteInputs[] = [];
    try {
      return await withVitePeers(params, compile, async (require) => {
        const vite = await loadVite(require);
        if (!vite.api.isCSSRequest(request.stylesheet))
          throw new Error("Vite reads only a lowercase stylesheet suffix");
        const { setups, probes } = await this.setups(params);
        const distinct = graphSetups(setups);
        const graphSetup = stylesheetSetup(request, setups);
        const requested =
          distinct.length > 1 ? [...distinct, graphSetup] : [graphSetup];
        const opened = await this.contexts.open(
          vite.api,
          require,
          params,
          requested.map((setup) => ({ setup })),
          undefined,
          started,
          install,
        );
        const { setup, input } = opened.get(graphSetup.key)!;
        const { css } = this.contexts.context(graphSetup);
        const { result, snapshot } = await withViteConfigResolution(
          input.lookup,
          () => css.run(setup, input, request.stylesheet, request.file, writes),
        );
        if (this.contexts.staleFiles) throw new FreshViteWorker();
        const envInputs = [...result.envInputs!, ...workingInputs(paths)];
        for (const [candidate, graph] of opened) {
          await verifySetup(graph.setup, graph.input.paths);
          if (candidate === graphSetup.key) continue;
          for (const { name, digest } of graph.setup.state.inputs)
            if (!Object.hasOwn(result.metadataInputs, name))
              result.metadataInputs[name] = digest;
          envInputs.push(...graph.setup.state.envInputs);
        }
        const storybookSetups =
          request.owner?.kind === "graph"
            ? ownProbe(probes, graphSetup.storybook)
            : probes;
        const links = await settledLinks(params.sourceRoot, storybookSetups);
        setup.stylesheets.set(request.file, snapshot);
        const changed = {
          ...result.changedLayouts,
          ...(await this.contexts.settleWrites(writes)),
        };
        return {
          ...result,
          ...(Object.keys(changed).length && { changedLayouts: changed }),
          envInputs,
          storybookSetups,
          storybookLinks: links,
        };
      });
    } catch (error) {
      if (error instanceof FreshViteWorker) throw error;
      if (this.contexts.staleFiles) throw new FreshViteWorker();
      const evidence = await this.failed(started, params, install, writes);
      throw Object.assign(
        error instanceof ViteSetupError
          ? error
          : viteStylesheetFailure(error, paths, request.stylesheet),
        evidence,
      );
    } finally {
      await install.settle();
    }
  }

  /** End a failed request, and give what the core needs to repair it. */
  private async failed(
    started: readonly ViteInputs[],
    params: BundleParams,
    install: ViteInstallState,
    writes: RequestWrites | undefined,
  ) {
    const lookups = await viteLookups(
      started,
      params,
      install.paths,
      install.files,
    );
    const changedLayouts = await this.contexts.settleFailure(writes, started);
    await this.dispose();
    return { lookups, changedLayouts };
  }

  async dispose(): Promise<void> {
    await this.contexts.dispose();
  }
}
