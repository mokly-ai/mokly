import type { ModulePaths } from "./module-paths.js";

/**
 * The workspace targets that each importer reached, and whether each target was
 * a configured file. A configured file keeps its exact path, so a change of the
 * configured files can change the import of an unchanged module. Every answer
 * stays until the importer is invalidated, because a stylesheet request
 * configures no entry and can repeat a lookup of a cached transform.
 */
export class ViteConfiguredTargets {
  private readonly importers = new Map<string, Map<string, Set<boolean>>>();

  record(importer: string, target: string, configured: boolean): void {
    let targets = this.importers.get(importer);
    if (!targets) this.importers.set(importer, (targets = new Map()));
    const answers = targets.get(target);
    if (answers) answers.add(configured);
    else targets.set(target, new Set([configured]));
  }

  /** Remove and return the importers with an answer that `paths` does not give. */
  takeChanged(paths: ModulePaths): string[] {
    const changed = [...this.importers]
      .filter(([, targets]) =>
        [...targets].some(([target, answers]) =>
          answers.has(!paths.configuredFile(target)),
        ),
      )
      .map(([importer]) => importer);
    for (const importer of changed) this.importers.delete(importer);
    return changed;
  }
}
