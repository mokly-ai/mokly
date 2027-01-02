import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { missingFile } from "./file-digests.js";
import { layoutDigest } from "./layout-facts.js";
import type { ModulePaths } from "./module-paths.js";
import { loaderImport, nodeFile } from "./vite-node-files.js";
import { sharedModule } from "./vite-node-loads.js";
import { reached, sameProbe, SetupRecord } from "./vite-setup-record.js";

/**
 * What one load of the setup reads: the load of a PostCSS config, or the files that `tsx`
 * loads. A config can write a file in each load and then import it. Such a file is an output
 * of the load, so it is no input of the setup.
 */
export class SetupLoad {
  readonly record: SetupRecord;
  private readonly modules = new Set<string>();
  private readonly started = Date.now();

  /** Without `configs`, the load holds each file that `tsx` loads. */
  constructor(
    private readonly paths: ModulePaths,
    private readonly configs?: ReadonlySet<string>,
  ) {
    this.record = new SetupRecord(paths);
  }

  /**
   * Whether the load imports `specifier`: it is a config or a module of the load, or a module
   * of the load names it. A tool that Node loaded before, such as Vite, is no module of the load,
   * so a repository file that an installed module names by its path also counts.
   */
  imports(specifier: string, parent: string | undefined): boolean {
    const holds = (url: string | undefined) => {
      const file = nodeFile(url);
      return (
        file !== undefined &&
        (this.configs?.has(file) || this.modules.has(file))
      );
    };
    const name = path.isAbsolute(specifier)
      ? pathToFileURL(specifier).href
      : specifier;
    const caller = this.configs && nodeFile(parent);
    const named = nodeFile(name);
    return (
      holds(parent) ||
      holds(name) ||
      (!!caller &&
        !!this.paths.dependencyDirectory(caller) &&
        named !== undefined &&
        this.paths.repositoryOwned(named)) ||
      (!this.configs && loaderImport(specifier, parent))
    );
  }

  add(url: string, setup: SetupRecord): void {
    const file = nodeFile(url);
    if (file === undefined) return;
    this.modules.add(file);
    setup.loaded.add(file);
  }

  /** Add the reads to `setup`, apart from the files that changed during the load. */
  join(setup: SetupRecord): void {
    const { files, settings, probes, links, outputs } = this.record;
    setup.outputs.join(outputs);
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
      if (!setup.links.has(file) && !this.wrote(file))
        setup.links.set(file, target);
  }

  /**
   * Add what `require.resolve` found to `setup`, apart from the files that are gone now. A file
   * that the setup also opened, or that Node holds as a module, must keep its state.
   */
  joinResolved(setup: SetupRecord, storybook = false): void {
    const { files, settings, probes, links } = this.record;
    const found = new Map<string, string | null | undefined>([
      ...settings,
      ...files,
    ]);
    for (const [file, probe] of probes)
      if (!probe) found.set(file, null);
      else if (!found.has(file) && this.paths.repositoryOwned(probe.real))
        found.set(file, probe.kind === "file" ? undefined : null);
    // The core expects a write by the name of a found file, so a write of a folder link stays out.
    for (const [file, target] of links)
      if (!setup.links.has(file) && (found.has(file) || !this.wrote(file)))
        setup.links.set(file, target);
    for (const [file, digest] of found) {
      const used =
        files.get(file) &&
        (setup.opened.get(file) ??
          (storybook && sharedModule(file) ? digest : undefined));
      if (used) {
        setup.read(file, used);
        continue;
      }
      const now = layoutDigest(file);
      if (now === undefined || (now === null && digest !== null)) continue;
      const state = digest === undefined ? now : digest;
      const wrote = this.wrote(file, now);
      setup.resolved.add(file, state, wrote, probes.get(file)?.real);
    }
  }

  /** A lookup also tries names below a file, such as its `index.js`. They change with the file. */
  private wrote(file: string, digest: string | null = null): boolean {
    const parent = path.dirname(file);
    return (
      this.changed(file, digest) ||
      (reached(parent)?.kind === "file" && this.wrote(parent))
    );
  }

  /** The change time also covers a file whose modification time a program set. */
  private changed(file: string, digest: string | null): boolean {
    try {
      return [fs.lstatSync(file), fs.statSync(file)].some(
        ({ ctimeMs }) => ctimeMs >= this.started,
      );
    } catch {
      return digest !== null;
    }
  }
}

/** Record a repository file that Node selected, and for Storybook also an installed one. */
export function recordLocalModule(
  record: SetupRecord,
  paths: ModulePaths,
  url: string,
  storybook = false,
): void {
  const file = nodeFile(url);
  if (file === undefined) return;
  if (
    !paths.repositoryOwned(file) &&
    !(storybook && paths.dependencyDirectory(file))
  ) {
    record.outputs.load(file);
    return;
  }

  if (paths.repositoryOwned(file)) record.moduleScope(file);
  let digest: string | undefined;
  try {
    if (fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
      const bytes = fs.readFileSync(file, {
        flag: fs.constants.O_RDONLY | fs.constants.O_NONBLOCK,
      });
      digest = createHash("sha256").update(bytes).digest("hex");
    }
  } catch (error) {
    if (!missingFile(error)) throw error;
  }
  record.read(file, digest);
}
