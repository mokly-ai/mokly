import { AsyncLocalStorage } from "node:async_hooks";

import type { DevEnvironment, Environment, Plugin, Rollup } from "vite";

import { LookupRecord, recordLookups } from "./resolution-lookups.js";
import type { ViteInputs } from "./vite-plugin.js";
import { recordedFile, reportDigest, reportFile } from "./vite-report-files.js";
import type { ViteStylesheetValues } from "./vite-stylesheet-values.js";
import { viteFile } from "./vite-urls.js";

type Reports = Map<string, string | null>;

interface HookReports {
  files: Reports;
  loads: Set<ModuleReports>;
  /** The modules whose transform the hook requested, with no import between them. */
  nested: Set<ModuleReports>;
  lookups: LookupRecord;
}

interface ModuleReports {
  id: string;
  /** The file whose bytes the last load recorded. */
  source?: string | undefined;
  pendingLoad?: HookReports;
  load: HookReports;
  transform: HookReports;
}

function hookReports(): HookReports {
  return {
    files: new Map(),
    loads: new Set(),
    nested: new Set(),
    lookups: new LookupRecord(),
  };
}

/** Retain the reports and lookups of each module while Vite can reuse its transform. */
export class VitePluginReports {
  private readonly skipped = new Set<string>();
  private readonly environments = new WeakMap<
    Environment,
    Map<string, ModuleReports>
  >();
  private readonly running = new AsyncLocalStorage<HookReports>();

  constructor(private readonly values: ViteStylesheetValues) {}

  resolvePlugin(current: () => ViteInputs): Plugin {
    const track = this.trackResolve.bind(this);
    return {
      name: "mokly-resolve-reports",
      enforce: "pre",
      configureServer: {
        order: "pre",
        handler: ({ environments }) => {
          for (const environment of Object.values(environments))
            this.keepHooks(environment, current);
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
   * Give the lookups and the nested transforms of every load and transform hook
   * of a module to the record of that module, whatever method starts them. A
   * nested transform belongs to its caller also when Vite has its result.
   */
  private keepHooks(
    environment: DevEnvironment,
    current: () => ViteInputs,
  ): void {
    const container = environment.pluginContainer;
    const load = container.load.bind(container);
    const transform = container.transform.bind(container);
    const resolveId = container.resolveId.bind(container);
    const request = environment.transformRequest.bind(environment);
    container.load = async (id) => {
      const pending = hookReports();
      const reports = this.module(environment, id);
      reports.pendingLoad = pending;
      const loaded = await this.running.run(pending, () =>
        recordLookups(pending.lookups, () => load(id)),
      );
      reports.source = await recordedFile(current(), id);
      return loaded;
    };
    container.resolveId = (source, importer, options) => {
      if (!importer || this.running.getStore())
        return resolveId(source, importer, options);
      const { pendingLoad, transform } = this.module(environment, importer);
      return this.running.run(pendingLoad ?? transform, () =>
        resolveId(source, importer, options),
      );
    };
    environment.transformRequest = async (url) => {
      const caller = this.running.getStore();
      try {
        return await request(url);
      } finally {
        const module =
          caller &&
          (await environment.moduleGraph
            .getModuleByUrl(url)
            .catch(() => undefined));
        if (module?.id) caller?.nested.add(this.module(environment, module.id));
      }
    };
    container.transform = (code, id, options) => {
      const reports = this.module(environment, id);
      reports.load = reports.pendingLoad ?? hookReports();
      delete reports.pendingLoad;
      reports.transform = hookReports();
      return this.running.run(reports.transform, () =>
        recordLookups(reports.transform.lookups, () =>
          transform(code, id, options),
        ),
      );
    };
  }

  forModule(environment: Environment, id: string): Reports {
    const collected: Reports = new Map();
    for (const { files } of this.reachable(environment, id).hooks)
      for (const [file, digest] of files)
        if (!collected.has(file)) collected.set(file, digest);
    return collected;
  }

  /**
   * The files behind the modules that the hooks of a module loaded or
   * transformed. Vite knows no import between them.
   */
  nestedFiles(environment: Environment, id: string): Set<string> {
    const { modules, hooks } = this.reachable(environment, id);
    const files = new Set<string>();
    for (const module of modules)
      if (module.id !== id)
        for (const file of this.values.files(module.id)) files.add(file);
    for (const { nested } of hooks)
      for (const { source } of nested) if (source) files.add(source);
    return files;
  }

  /** The lookups behind the transform of a module, which later requests reuse. */
  lookups(environment: Environment, id: string): LookupRecord[] {
    return this.reachable(environment, id).hooks.map(({ lookups }) => lookups);
  }

  /** The record of the running transform, for lookups that have no hook context. */
  transformLookups(environment: Environment, id: string): LookupRecord {
    return this.module(environment, id).transform.lookups;
  }

  /** A module and each module that its hooks loaded or transformed, with their hooks. */
  private reachable(environment: Environment, id: string) {
    const modules = new Set<ModuleReports>();
    const hooks: HookReports[] = [];
    const first = this.environments.get(environment)?.get(id);
    if (first) modules.add(first);
    for (const { load, transform, pendingLoad } of modules)
      for (const hook of [load, transform, pendingLoad]) {
        if (!hook) continue;
        hooks.push(hook);
        for (const module of [...hook.loads, ...hook.nested])
          modules.add(module);
      }
    return { modules, hooks };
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
      reports = { id, load: hookReports(), transform: hookReports() };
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
    context.addWatchFile = (id) => {
      if (report(id)) watch(id);
    };
    context.load = async (options) => {
      const keep = report(options.id);
      loads.add(this.module(context.environment, options.id));
      const loaded = await load(options);
      if (keep) watch(options.id);
      return loaded;
    };
  }
}
