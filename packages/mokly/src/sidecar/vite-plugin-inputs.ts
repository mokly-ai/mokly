import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import type { DevEnvironment, Environment, Plugin, Rollup } from "vite";

import { fileDigest, missingFile } from "./file-digests.js";
import type { ModulePaths } from "./module-paths.js";
import { LookupRecord, recordLookups } from "./resolution-lookups.js";
import { recordLateLoads } from "./vite-late-inputs.js";
import { ViteNestedTransforms } from "./vite-nested-transforms.js";
import type { ViteInputs } from "./vite-plugin.js";
import { candidateLocation } from "./vite-setup-input.js";
import { viteFile } from "./vite-urls.js";

type Reports = Map<string, string | null>;

interface HookReports {
  files: Reports;
  loads: Set<string>;
  lookups: LookupRecord;
}

interface ModuleReports {
  pendingLoad?: HookReports;
  load: HookReports;
  transform: HookReports;
}

function hookReports(): HookReports {
  return { files: new Map(), loads: new Set(), lookups: new LookupRecord() };
}

/** Retain the reports and lookups of each module while Vite can reuse its transform. */
export class VitePluginReports {
  readonly nested = new ViteNestedTransforms();
  private readonly skipped = new Set<string>();
  private readonly environments = new WeakMap<
    Environment,
    Map<string, ModuleReports>
  >();

  resolvePlugin(current: () => ViteInputs): Plugin {
    const track = this.trackResolve.bind(this);
    return {
      name: "mokly-resolve-reports",
      enforce: "pre",
      configureServer: {
        order: "pre",
        handler: ({ environments }) => {
          for (const environment of Object.values(environments)) {
            this.keepLookups(environment, () => current().paths);
            this.nested.capture(environment);
          }
        },
      },
      resolveId: {
        order: "pre",
        handler(_source, importer, options) {
          const original: unknown = options.custom?.mokly?.importer;
          const owner = typeof original === "string" ? original : importer;
          if (owner) track(this, current(), owner);
        },
      },
    };
  }

  hooks(current: () => ViteInputs): Pick<Plugin, "load" | "transform"> {
    const reportsFor = this.module.bind(this);
    const track = this.track.bind(this);
    return {
      load: {
        order: "pre",
        handler(id) {
          const reports = reportsFor(this.environment, id);
          track(this, current(), id, reports.pendingLoad ?? reports.load);
        },
      },
      transform: {
        order: "pre",
        handler(_code, id) {
          const reports = reportsFor(this.environment, id);
          track(this, current(), id, reports.transform, reports.load.files);
        },
      },
    };
  }

  /**
   * Give the lookups of every load and transform hook of a module to the
   * record of that module, whatever method starts the lookup.
   */
  private keepLookups(
    environment: DevEnvironment,
    paths: () => ModulePaths,
  ): void {
    const container = environment.pluginContainer;
    const load = container.load.bind(container);
    const transform = container.transform.bind(container);
    container.load = (id, ...rest) => {
      const pending = hookReports();
      this.module(environment, id).pendingLoad = pending;
      return recordLookups(pending.lookups, () =>
        recordLateLoads(id, paths, () => load(id, ...rest)),
      );
    };
    container.transform = (code, id, ...rest) => {
      const reports = this.module(environment, id);
      reports.load = reports.pendingLoad ?? hookReports();
      delete reports.pendingLoad;
      reports.transform = hookReports();
      return recordLookups(reports.transform.lookups, () =>
        recordLateLoads(id, paths, () => transform(code, id, ...rest)),
      );
    };
  }

  forModule(environment: Environment, id: string): Reports {
    const collected: Reports = new Map();
    for (const { files } of this.reachable(environment, id))
      for (const [file, digest] of files)
        if (!collected.has(file)) collected.set(file, digest);
    return collected;
  }

  /** The lookups behind the transform of a module, which later requests reuse. */
  lookups(environment: Environment, id: string): LookupRecord[] {
    return [...this.reachable(environment, id)].map(({ lookups }) => lookups);
  }

  /** The record of the running transform, for lookups that have no hook context. */
  transformLookups(environment: Environment, id: string): LookupRecord {
    return this.module(environment, id).transform.lookups;
  }

  /**
   * The hooks of a module and of each module that its hooks loaded. A module whose
   * last load failed has no hooks of its earlier transform.
   */
  private *reachable(
    environment: Environment,
    id: string,
  ): Generator<HookReports> {
    const modules = this.environments.get(environment);
    const reachable = new Set([id]);
    for (const module of reachable) {
      const reports = modules?.get(module);
      if (!reports) continue;
      const { pendingLoad, load, transform } = reports;
      const hooks =
        module === id && pendingLoad
          ? [pendingLoad]
          : [load, transform, pendingLoad];
      for (const hook of hooks) {
        if (!hook) continue;
        yield hook;
        for (const loaded of hook.loads) reachable.add(loaded);
      }
    }
  }

  private trackResolve(
    context: Rollup.PluginContext,
    input: ViteInputs,
    importer: string,
  ): void {
    const reports = this.module(context.environment, importer);
    this.track(
      context,
      input,
      importer,
      reports.pendingLoad ?? reports.transform,
      reports.pendingLoad ? undefined : reports.load.files,
    );
  }

  private module(environment: Environment, id: string): ModuleReports {
    let modules = this.environments.get(environment);
    if (!modules) {
      modules = new Map();
      this.environments.set(environment, modules);
    }
    let reports = modules.get(id);
    if (!reports) {
      reports = { load: hookReports(), transform: hookReports() };
      modules.set(id, reports);
    }
    return reports;
  }

  private track(
    context: Rollup.PluginContext,
    input: ViteInputs,
    id: string,
    { files, loads }: Pick<HookReports, "files" | "loads">,
    earlier?: Reports,
  ): void {
    const load = context.load.bind(context);
    const watch = context.addWatchFile.bind(context);
    const source = viteFile(id);
    const report = (id: string): boolean => {
      const file = viteFile(id);
      if (!file || file === source) return true;
      const confined = reportFile(input, file);
      if (!confined) return false;
      if (confined === source || files.has(confined) || earlier?.has(confined))
        return true;
      const digest = reportDigest(confined, input.files.get(confined));
      if (digest === undefined) {
        if (!this.skipped.has(confined)) {
          this.skipped.add(confined);
          input.diagnostic(
            `Skipped plugin input ${input.paths.name(confined)} because it is not a regular file. Serve does not watch this path. Add a watch.rules entry with the rebuild action to rebuild after edits below it.`,
          );
        }
        return false;
      }
      files.set(confined, digest);
      return true;
    };
    context.addWatchFile = (id, ...rest) => {
      if (report(id)) watch(id, ...rest);
    };
    context.load = async (options, ...rest) => {
      const keep = report(options.id);
      loads.add(options.id);
      const loaded = await load(options, ...rest);
      if (keep) watch(options.id);
      return loaded;
    };
  }
}

/** Give the request each reported file of a module, except the files that it read itself. */
export function keepViteReports(
  reports: VitePluginReports,
  { pluginInputs }: ViteInputs,
  environment: Environment,
  id: string,
  reads: readonly string[] = [],
): void {
  for (const [file, digest] of reports.forModule(environment, id))
    if (!reads.includes(file) && !pluginInputs.has(file))
      pluginInputs.set(file, digest);
}

function reportFile(input: ViteInputs, file: string): string | undefined {
  try {
    try {
      return input.paths.resolveSync(file);
    } catch (error) {
      if (!missingFile(error)) throw error;
      return input.paths.location(candidateLocation(file)).file;
    }
  } catch {
    input.diagnostic(
      `Skipped plugin input ${path.basename(file)} outside sourceRoot and selected dependency roots`,
    );
  }
}

function reportDigest(file: string, bytes?: Uint8Array) {
  const kind = fileKind(file);
  if (kind === "other") return undefined;
  if (bytes !== undefined)
    return createHash("sha256").update(bytes).digest("hex");
  if (kind === "absent") return null;
  try {
    const content = fs.readFileSync(file, {
      flag: fs.constants.O_RDONLY | fs.constants.O_NONBLOCK,
    });
    return createHash("sha256").update(content).digest("hex");
  } catch (error) {
    if (missingFile(error)) return null;
    throw error;
  }
}

/** Read a reported file and distinguish an absent path from a non-file path. */
export async function currentViteReportDigest(
  file: string,
): Promise<string | null | undefined> {
  const kind = fileKind(file);
  if (kind === "other") return undefined;
  return kind === "absent" ? null : fileDigest(file);
}

function fileKind(file: string): "file" | "absent" | "other" {
  try {
    const stat = fs.statSync(file, { throwIfNoEntry: false });
    if (!stat) return "absent";
    return stat.isFile() ? "file" : "other";
  } catch (error) {
    if (missingFile(error)) return "absent";
    throw error;
  }
}
