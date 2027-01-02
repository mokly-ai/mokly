import { createHash } from "node:crypto";
import path from "node:path";

import type {
  EnvironmentModuleGraph,
  EnvironmentModuleNode,
  ViteDevServer,
} from "vite";

import type { ReadStates } from "./failed-lookups.js";
import { fileDigest, skippedMetadata } from "./file-digests.js";
import { pathState } from "./file-states.js";
import { layoutFactCurrent } from "./layout-facts.js";
import type { LayoutFact } from "./layout-facts.js";
import { directoryEntries } from "./lookup-places.js";
import { inside } from "./path-scope.js";
import type { DirectoryEntries } from "./resolution-lookups.js";
import { real } from "./template-evidence.js";
import type { ViteStylesheetSnapshot } from "./vite-css-transform.js";
import { sameEntries } from "./vite-lookup-listings.js";
import type { viteMetadata } from "./vite-metadata.js";
import { currentViteReportDigest } from "./vite-plugin-inputs.js";
import type { ViteInputs } from "./vite-plugin.js";
import type { SetupSnapshot } from "./vite-setup-snapshot.js";
import { viteFile } from "./vite-urls.js";
import type { ViteWatchEvent } from "./vite-watch-events.js";

export interface ViteSnapshot {
  files: ReadonlyMap<string, Uint8Array>;
  metadata: Record<string, string | null>;
  reports: ReadonlySet<string>;
  /** The entries that the settled bundle reported. */
  directories: Map<string, DirectoryEntries>;
  ownerAliasManifests: ReadonlyMap<string, string | null>;
  /** The facts of the workspace layouts that the kept transforms used. */
  layouts: ReadonlyMap<string, LayoutFact>;
  layoutFiles: ReadonlySet<string>;
  /** The places that a failed renderer missed. Vite keeps the failure in its module graph. */
  missingPlaces: ReadStates;
  /** The linked folders of the package copies that a lookup passed. */
  folders: ReadonlyMap<string, string>;
}

export function snapshotViteInputs(
  input: ViteInputs,
  metadata: Awaited<ReturnType<typeof viteMetadata>>,
  setup: SetupSnapshot,
  missingPlaces: ReadStates,
): ViteSnapshot {
  const { paths } = input;
  const ownerAliasManifests = new Map(paths.lookups.manifests);
  const setupFiles = new Set([
    ...setup.inputs.map(({ file }) => file),
    ...setup.settings.keys(),
    ...setup.probes.keys(),
  ]);
  return {
    files: new Map(input.files),
    reports: new Set(input.pluginInputs.keys()),
    ownerAliasManifests,
    layouts: paths.lookups.layouts,
    layoutFiles: new Set(metadata.layouts.keys()),
    metadata: Object.fromEntries(
      Object.entries(metadata.inputs).filter(
        ([file]) =>
          ownerAliasManifests.has(file) ||
          (!setupFiles.has(file) &&
            ((!inside(paths.sourceRoot, file) &&
              !paths.dependencyDirectory(file)) ||
              Object.hasOwn(
                metadata.metadataInputs,
                paths.metadataName(file),
              ))),
      ),
    ),
    directories: new Map(),
    missingPlaces,
    folders: paths.lookups.folders,
  };
}

export async function changedViteInputs(
  snapshot: ViteSnapshot | undefined,
  stylesheets: Iterable<ViteStylesheetSnapshot>,
  observed: Map<string, string | null>,
  setupLayouts: ReadonlyMap<string, LayoutFact>,
) {
  const files = new Map<string, string | null>();
  const directories = new Map<string, DirectoryEntries>();
  const events = new Map<string, ViteWatchEvent>();
  const sources = new Map<string, string>();
  const stylesheetDependencies = new Map<string, string | null>();
  const stylesheetManifests = new Set<string>();
  const facts = new Map(snapshot?.layouts);
  for (const [file, bytes] of snapshot?.files ?? [])
    sources.set(file, createHash("sha256").update(bytes).digest("hex"));
  for (const {
    file,
    digest,
    dependencies,
    ownerAliasManifests,
    layouts,
  } of stylesheets) {
    for (const [key, fact] of layouts) facts.set(key, fact);
    sources.set(file, digest);
    for (const [dependency, digest] of dependencies)
      stylesheetDependencies.set(dependency, digest);
    for (const [manifest, digest] of ownerAliasManifests) {
      stylesheetDependencies.set(manifest, digest);
      stylesheetManifests.add(manifest);
    }
  }
  for (const file of observed.keys())
    if (!sources.has(file)) observed.delete(file);
  let stylesheetDependenciesChanged = false;
  for (const file of new Set([
    ...sources.keys(),
    ...stylesheetDependencies.keys(),
  ])) {
    const prior = observed.get(file);
    const before = prior === undefined ? sources.get(file) : prior;
    const dependencyBefore = stylesheetDependencies.get(file);
    const after =
      dependencyBefore === undefined || stylesheetManifests.has(file)
        ? await fileDigest(file).catch((error: unknown) => {
            if (stylesheetManifests.has(file) && skippedMetadata(error))
              return null;
            throw error;
          })
        : await currentViteReportDigest(file);
    if (before !== undefined && after !== before) {
      files.set(file, after ?? null);
      events.set(file, fileEvent(before, after));
    }
    if (dependencyBefore !== undefined && after !== dependencyBefore) {
      stylesheetDependenciesChanged = true;
      if (!events.has(file))
        events.set(file, fileEvent(dependencyBefore, after));
    }
  }
  let metadata = !layoutsCurrent(setupLayouts);
  if (snapshot) {
    for (const [file, state] of snapshot.missingPlaces)
      if (pathState(file) !== state) metadata = true;
    for (const [link, target] of snapshot.folders)
      if (real(link) !== target) metadata = true;
    for (const [file, digest] of Object.entries(snapshot.metadata)) {
      const current =
        !snapshot.ownerAliasManifests.has(file) &&
        (snapshot.reports.has(file) || stylesheetDependencies.has(file))
          ? await currentViteReportDigest(file)
          : await fileDigest(file).catch((error: unknown) => {
              // Only a chosen file must be readable, not a candidate or a layout file. A link
              // that leads back to itself now takes the place of the chosen file.
              if (digest === null || skippedMetadata(error)) return null;
              if (snapshot.layoutFiles.has(file)) return undefined;
              throw error;
            });
      if (current !== digest) metadata = true;
    }
    for (const [directory, before] of snapshot.directories) {
      const after = directoryEntries(directory);
      if (sameEntries(after, before)) continue;
      directories.set(directory, after);
      for (const kind of ["files", "folders"] as const) {
        const gone = new Set(before[kind]);
        for (const name of after[kind]) {
          if (gone.delete(name)) continue;
          const file = path.join(directory, name);
          if (!events.has(file)) events.set(file, "create");
        }
        for (const name of gone) {
          const file = path.join(directory, name);
          if (!events.has(file)) events.set(file, "delete");
        }
      }
    }
  }
  return {
    files,
    directories,
    events,
    metadata,
    layouts: !layoutsCurrent(facts),
    stylesheetDependenciesChanged,
  };
}

function layoutsCurrent(facts: ReadonlyMap<string, LayoutFact>): boolean {
  return [...facts.values()].every(layoutFactCurrent);
}

function fileEvent(
  before: string | null,
  after: string | null | undefined,
): ViteWatchEvent {
  if (before === null) return "create";
  return after == null ? "delete" : "update";
}

/** Recipes evaluate a fresh graph, so unchanged importers need no new transform. */
export function invalidateViteModule(
  graph: EnvironmentModuleGraph,
  module: EnvironmentModuleNode,
) {
  const importers = module.importers;
  module.importers = new Set();
  try {
    graph.invalidateModule(module);
  } finally {
    module.importers = importers;
  }
}

export function invalidateViteModules(
  server: ViteDevServer,
  snapshot: ViteSnapshot | undefined,
  changed: Awaited<ReturnType<typeof changedViteInputs>>,
  events: ReadonlyMap<string, ViteWatchEvent>,
) {
  for (const environment of Object.values(server.environments)) {
    const graph = environment.moduleGraph;
    if (!snapshot || changed.directories.size || changed.layouts) {
      graph.invalidateAll();
      continue;
    }
    for (const [id, module] of graph.idToModuleMap) {
      const file = viteFile(id);
      if (
        id.startsWith("\0") ||
        (file && (events.has(file) || !snapshot.files.has(file)))
      )
        invalidateViteModule(graph, module);
    }
  }
}

/** Transform the given modules again, and keep every other cached transform. */
export function invalidateViteImporters(
  server: ViteDevServer,
  importers: readonly string[],
): void {
  for (const { moduleGraph } of Object.values(server.environments))
    for (const id of importers) {
      const module = moduleGraph.getModuleById(id);
      if (module) invalidateViteModule(moduleGraph, module);
    }
}
