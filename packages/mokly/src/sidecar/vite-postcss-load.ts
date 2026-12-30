import path from "node:path";
import { fileURLToPath } from "node:url";

import type { ModulePaths } from "./module-paths.js";
import { changedSince } from "./storybook-main-reads.js";
import { reached, sameProbe, SetupRecord } from "./vite-setup-record.js";

/**
 * What the load of a PostCSS config reads. A config can write a file in each load and then
 * import it. Such a file is an output of the load, so it is no input of the setup.
 */
export class PostcssLoad {
  readonly record: SetupRecord;
  private readonly modules = new Set<string>();
  private readonly started = Date.now();

  constructor(
    private readonly configs: ReadonlySet<string>,
    paths: ModulePaths,
  ) {
    this.record = new SetupRecord(paths);
  }

  /** Whether the load imports `specifier`: it is a config, or a module of the load names it. */
  imports(specifier: string, parent: string | undefined): boolean {
    const holds = (url: string | undefined) => {
      if (!url?.startsWith("file:")) return false;
      const file = fileURLToPath(url);
      return this.configs.has(file) || this.modules.has(file);
    };
    return holds(parent) || holds(specifier);
  }

  add(url: string): void {
    if (url.startsWith("file:")) this.modules.add(fileURLToPath(url));
  }

  /** Add the reads to `setup`, apart from the files that changed during the load. */
  join(setup: SetupRecord): void {
    const { files, settings, probes, links } = this.record;
    for (const [file, digest] of files)
      if (!this.wrote(file, digest)) setup.read(file, digest);
    for (const [file, digest] of settings)
      if (!this.wrote(file, digest)) setup.settingRead(file, digest);
    for (const [file, probe] of probes)
      if (
        !setup.probes.has(file) &&
        !this.wrote(file) &&
        sameProbe(reached(file), probe)
      )
        setup.probes.set(file, probe);
    for (const [file, target] of links)
      if (!setup.links.has(file)) setup.links.set(file, target);
  }

  /** A lookup also tries names below a file, such as its `index.js`. They change with the file. */
  private wrote(file: string, digest: string | null = null): boolean {
    const parent = path.dirname(file);
    return (
      changedSince(file, this.started, new Set([digest])) ||
      (reached(parent)?.kind === "file" && this.wrote(parent))
    );
  }
}
