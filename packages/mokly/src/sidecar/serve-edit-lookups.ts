import type { ReuseEvidence } from "../generated/sidecar/ReuseEvidence.js";

import type { FolderOrder } from "./folder-order.js";
import { MetafileEdges } from "./metafile-edges.js";
import type { MetafileCursor } from "./metafile-edges.js";
import type { FileMetafile } from "./module-files.js";
import type { ModulePaths } from "./module-paths.js";
import { PackageFolderLookups } from "./package-folder-lookups.js";
import type { ServeEditConfigs } from "./serve-edit-configs.js";
import { ServeEditPaths } from "./serve-edit-paths.js";

/**
 * Share request work while each recorder owns its observations and final commit.
 * No recorder observes the whole name of an import with a dropped suffix.
 */
export function serveEditLookups(
  metafile: FileMetafile,
  paths: ModulePaths,
  configuration: string,
  order: FolderOrder,
  configs: ServeEditConfigs,
): ReuseEvidence | undefined {
  for (const { imports } of Object.values(metafile.inputs))
    if (imports.some((edge) => edge.written !== undefined)) return undefined;
  const edges = new MetafileEdges(metafile, paths.sourceRoot);
  const aliases = Object.entries(paths.settings.aliases).sort(
    ([a], [b]) => b.length - a.length,
  );
  const mapped = new ServeEditPaths(paths, configs);
  let folders: PackageFolderLookups | undefined;
  const folder = () =>
    (folders ??= new PackageFolderLookups(
      paths,
      configuration,
      (directory) => configs.scope(directory),
      order,
    ));
  let folderValid = true;
  let deferred: MetafileCursor | undefined;
  try {
    for (const event of edges.requests(aliases, configuration)) {
      const folderActive =
        folderValid && deferred === undefined && event.folder;
      if (!event.paths && !folderActive) continue;
      const selection = edges.selection(event.selected);
      if (selection.kind === "own") continue;
      if (event.paths && !mapped.accept(event.request, selection))
        return undefined;
      if (!folderActive) continue;
      if (event.deferred) {
        deferred = { input: event.input, edge: event.edge };
        continue;
      }
      folderValid = folder().accept(event.request, selection, event.kind);
    }
    if (!mapped.finish()) return undefined;
    if (!folderValid) return undefined;
    if (deferred)
      for (const event of edges.requests(aliases, configuration, deferred)) {
        if (!event.folder) continue;
        const selection = edges.selection(event.selected);
        if (selection.kind === "own") continue;
        if (!folder().accept(event.request, selection, event.kind))
          return undefined;
      }
    return folders
      ? folders.finish()
      : {
          complete: false,
          durable: false,
          uncaptured: "serveEdit",
          inputs: {},
        };
  } catch {
    return undefined;
  }
}
