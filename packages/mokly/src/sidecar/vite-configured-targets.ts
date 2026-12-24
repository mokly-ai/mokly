import type { ModulePaths } from "./module-paths.js";

/**
 * The workspace targets that each importer reached, and whether each target was
 * a configured file. A configured file keeps its exact path, so a change of the
 * configured files can change the import of an unchanged module.
 */
export class ViteConfiguredTargets {
  private readonly importers = new Map<string, Map<string, boolean>>();

  record(importer: string, target: string, configured: boolean): void {
    let targets = this.importers.get(importer);
    if (!targets) this.importers.set(importer, (targets = new Map()));
    targets.set(target, configured);
  }

  /** Remove and return the importers whose decision differs under `paths`. */
  takeChanged(paths: ModulePaths): string[] {
    const changed = [...this.importers]
      .filter(([, targets]) =>
        [...targets].some(
          ([target, configured]) => paths.configuredFile(target) !== configured,
        ),
      )
      .map(([importer]) => importer);
    for (const importer of changed) this.importers.delete(importer);
    return changed;
  }
}
