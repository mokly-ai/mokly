import { createHash } from "node:crypto";
import { builtinModules } from "node:module";
import path from "node:path";

import type { BundleCapture } from "../generated/sidecar/BundleCapture.js";
import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { CompiledGeneration } from "../generated/sidecar/CompiledGeneration.js";
import type { Module } from "../generated/sidecar/Module.js";
import type { ViteFolderGraph } from "../generated/sidecar/ViteFolderGraph.js";
import type { ViteRecipe } from "../generated/sidecar/ViteRecipe.js";

import { retainCompileSources } from "./bundle-capture.js";
import { CompileSources } from "./compile-sources.js";
import { restore } from "./compiled.js";
import type { ConsumerRequire } from "./paths.js";
import type { PreviewProbe } from "./storybook-folders.js";
import { storybookCandidates } from "./storybook-folders.js";
import { storybookInputsAgree } from "./storybook-inputs.js";
import type { StorybookLinks } from "./storybook-links.js";
import type { OpenViteGraph, SettledLookups } from "./vite-contexts.js";
import type { viteEntries } from "./vite-entries.js";
import type { GraphCompile } from "./vite-graph-compile.js";
import { endStates } from "./vite-layout-inputs.js";
import { retainLiveViteSetups } from "./vite-live-setup.js";
import { mergedPlaces, withPlaces } from "./vite-missing-places.js";

export interface CompiledViteGraph {
  plan: Awaited<ReturnType<typeof viteEntries>>["graphs"][number];
  open: OpenViteGraph;
  compile: GraphCompile;
}

export function restoreVite(
  params: BundleParams,
  { compiled, modules }: { compiled: CompiledGeneration; modules: Module[] },
  graphs: CompiledViteGraph[],
) {
  const generation = restore(params, compiled, modules);
  const sources = new CompileSources();
  for (const { compile, open } of graphs)
    for (const [file, version] of compile.versions)
      sources.remember(
        path.normalize(file),
        open.input.files.get(file)!,
        version,
      );
  retainCompileSources(generation, sources);
  retainLiveViteSetups(
    generation,
    new Map(
      graphs.map(({ plan, open }) => [
        plan.setup.key,
        { ...open.setup.liveConfig, aliases: open.input.lookup },
      ]),
    ),
  );
  return generation;
}

/** Keep per-graph render edges and the combined inventory that drives watching. */
export function viteRecipe(
  params: BundleParams,
  graphs: CompiledViteGraph[],
  { directories, changedLayouts, changedFiles }: SettledLookups,
  probe: PreviewProbe,
  require: ConsumerRequire,
  capture: BundleCapture,
  toolchain: string | undefined,
  storybookSetups: NonNullable<ViteRecipe["storybookSetups"]>,
  links: StorybookLinks,
) {
  const first = graphs[0]!;
  const { input } = first.open;
  const { paths, runtimeKey } = input;
  const previews = {
    ...probe.selections,
    ...Object.assign({}, ...graphs.map(({ compile }) => compile.previews)),
  };
  const storybook = require.storybook();
  const mergeMetadata = (field: "inputs" | "metadataInputs") =>
    Object.assign({}, ...graphs.map(({ compile }) => compile.metadata[field]));
  const lists = [...directories].map(
    ([directory, { files }]) => [directory, [...files]] as [string, string[]],
  );
  const inputs = mergeMetadata("inputs");
  const metadataInputs = mergeMetadata("metadataInputs");
  // Another graph can have read the state at the end.
  for (const { file, name, read } of changedLayouts)
    metadataInputs[name] = inputs[file] = read;
  for (const [folder, target] of Object.entries(storybookSetups)) {
    if (target !== null) continue;
    for (const name of storybookCandidates(folder, "main"))
      metadataInputs[name] = inputs[path.resolve(paths.sourceRoot, name)] =
        null;
  }
  const places = mergedPlaces(
    graphs.map(({ compile }) => compile.missingPlaces),
  );
  const evidence = withPlaces(
    Object.assign(
      {},
      ...graphs.map(({ open }) => open.setup.files.record.selections()),
      probe.links,
    ),
    places,
  );
  const marked =
    !!toolchain &&
    evidence !== undefined &&
    capture === "serveEdit" &&
    storybookInputsAgree(storybook?.inputs) &&
    !graphs.some(({ compile }) => compile.metadata.paths.lookups.loops.size);
  const modules = graphInventory(graphs);
  const pluginSources = [
    ...new Set(graphs.flatMap(({ compile }) => compile.pluginSources)),
  ].sort();
  const folderGraphs: ViteFolderGraph[] | undefined =
    graphs.length > 1
      ? graphs.map(({ plan, compile }) => ({
          folder: plan.setup.key,
          roots: plan.roots,
          renderers: compile.renderers,
          rootModules: compile.rootModules,
          fetches: compile.recipe.modules,
          declaredExports: compile.declaredExports,
          importResolutions: compile.importResolutions,
          moduleGraph: compile.modules,
          setupDigest: compile.setupDigest,
          metadataInputs: compile.metadata.metadataInputs,
          changedLayouts: changedLayouts
            .filter(({ requests }) => requests.has(compile.metadata))
            .map(({ name }) => name),
        }))
      : undefined;
  const compiled: CompiledGeneration = {
    code: "",
    vite: {
      entry: first.compile.recipe.entry,
      version: first.compile.recipe.version,
      modules: folderGraphs ? [] : first.compile.recipe.modules,
      ...(folderGraphs
        ? { folderGraphs }
        : {
            declaredExports: first.compile.declaredExports,
            setupDigest: first.compile.setupDigest,
          }),
      envInputs: graphs.flatMap(({ compile }) => compile.setup.envInputs),
      storybookSetups,
      ...((changedLayouts.length || Object.keys(changedFiles).length) && {
        changedLayouts: { ...endStates(changedLayouts), ...changedFiles },
      }),
      storybookLinks: links,
      ...(pluginSources.length && { pluginSources }),
      ...(places.size && {
        missingPlaces: Object.fromEntries(
          [...places].map(([file, state]) => [paths.name(file), state]),
        ),
      }),
      builtins: [
        ...new Set(
          builtinModules.flatMap((name) => [
            name,
            name.startsWith("node:") ? name : `node:${name}`,
          ]),
        ),
      ],
    },
    identity: createHash("sha256")
      .update(
        JSON.stringify([
          params,
          modules,
          metadataInputs,
          storybookSetups,
          links,
          ...Object.entries(previews),
          graphs.map(({ compile }) => compile.rootModules),
          ...places,
          storybook?.peers,
          toolchain,
          runtimeKey,
        ]),
      )
      .digest("hex"),
    runtimeKey,
    toolchain: toolchain ?? "",
    reuseEvidence: {
      complete: false,
      durable: false,
      inputs: marked ? evidence : probe.links,
      ...(marked && { uncaptured: "serveEdit" as const }),
    },
    dependencyRoots: paths.dependencyRoots,
    cssModules: [
      ...new Set(graphs.flatMap(({ open }) => [...open.input.cssModules])),
    ],
    sources: Object.assign({}, ...graphs.map(({ compile }) => compile.sources)),
    peers: { ...require.snapshot(), ...input.peers },
    ...(storybook && { storybookReact: storybook.peers }),
    ...(Object.keys(previews).length && { storybookPreviews: previews }),
    ...(!folderGraphs &&
      Object.keys(first.compile.rootModules).length && {
        rootModules: first.compile.rootModules,
      }),
    unmappedDependencyDirectories: [
      ...new Set([
        ...graphs.flatMap(({ compile }) => [...compile.unmapped]),
        ...(storybook?.dependencyDirectories ?? []),
      ]),
    ].sort(),
    inputDirectories: Object.fromEntries(lists),
    metadataDirectories: Object.fromEntries(
      lists.map(([directory, names]) => [paths.metadataName(directory), names]),
    ),
    inputs,
    metadataInputs,
  };
  return { compiled, modules };
}

function graphInventory(graphs: CompiledViteGraph[]): Module[] {
  if (graphs.length === 1) return graphs[0]!.compile.modules;
  const modules = new Map<string, Module>();
  for (const { compile } of graphs) {
    for (const module of compile.modules) {
      const previous = modules.get(module.path);
      if (previous && previous.digest !== module.digest)
        throw new Error(`${module.path} changed during Vite compilation`);
      const values = new Set([
        ...(previous?.valueImports ?? []),
        ...(module.valueImports ?? []),
      ]);
      modules.set(
        module.path,
        previous
          ? {
              ...previous,
              imports: [...new Set([...previous.imports, ...module.imports])],
              ...(values.size > 0 && { valueImports: [...values] }),
              ...((previous.importedAsset || module.importedAsset) && {
                importedAsset: true,
              }),
            }
          : module,
      );
    }
  }
  return [...modules.values()].sort((a, b) =>
    a.path < b.path ? -1 : a.path > b.path ? 1 : 0,
  );
}
