import { AsyncLocalStorage } from "node:async_hooks";

import type { DevEnvironment, Environment, Plugin, Rollup } from "vite";

import { recordLookups } from "./resolution-lookups.js";
import type { LookupRecord } from "./resolution-lookups.js";
import { hookReports, moduleReports } from "./vite-module-reports.js";
import type {
  Caller,
  HookReports,
  ModuleReports,
  Reports,
} from "./vite-module-reports.js";
import type { ViteInputs } from "./vite-plugin.js";
import { recordedFile, reportDigest, reportFile } from "./vite-report-files.js";
import type { ViteStylesheetValues } from "./vite-stylesheet-values.js";
import { viteFile } from "./vite-urls.js";

/** Retain the reports and lookups of each module while Vite can reuse its transform. */
export class VitePluginReports {
  private readonly skipped = new Set<string>();
  private readonly environments = new WeakMap<
    Environment,
    Map<string, ModuleReports>
  >();
  private readonly running = new AsyncLocalStorage<Caller>();
  /** Vite keeps the module of a URL for each later caller, so these have no certain one. */
  private readonly shared = moduleReports("");
  /** The files behind the modules that have a caller. */
  private readonly owned = new Set<string>();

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
      const caller = this.running.getStore();
      const module = this.module(environment, id);
      const hook = (module.pendingLoad = hookReports());
      try {
        return await this.running.run({ module, hook }, () =>
          recordLookups(hook.lookups, () => load(id)),
        );
      } finally {
        module.source = await recordedFile(current(), id);
        if (caller) this.nest(caller, module);
      }
    };
    container.resolveId = (source, importer, options) => {
      const module = importer
        ? this.module(environment, importer)
        : this.shared;
      const hook = module.pendingLoad ?? module.transform;
      const caller = importer && this.running.getStore();
      return this.running.run(caller || { module, hook }, () =>
        resolveId(source, importer, options),
      );
    };
    environment.transformRequest = async (url) => {
      const caller = this.running.getStore();
      const result = await request(url);
      const id =
        caller && (await environment.moduleGraph.getModuleByUrl(url))?.id;
      if (caller && id) this.nest(caller, this.module(environment, id));
      return result;
    };
    container.transform = (code, id, options) => {
      const reports = this.module(environment, id);
      reports.load = reports.pendingLoad ?? hookReports();
      delete reports.pendingLoad;
      const hook = (reports.transform = hookReports());
      return this.running.run({ module: reports, hook }, () =>
        recordLookups(hook.lookups, () => transform(code, id, options)),
      );
    };
  }

  private nest(caller: Caller, module: ModuleReports): void {
    caller.hook.loads.add(module);
    caller.module.nested.add(module);
    for (const file of this.files(module)) this.owned.add(file);
  }

  /** The file of a module, and the files that its stylesheet value holds. */
  private files({ id, source }: ModuleReports): string[] {
    return [...(source ? [source] : []), ...this.values.files(id)];
  }

  /**
   * The files that the hooks of a module transformed, also in an earlier
   * request. Vite knows no import between them.
   */
  nestedFiles(environment: Environment, id: string): Set<string> {
    const module = this.environments.get(environment)?.get(id);
    return this.behind(module ? [...module.nested] : []);
  }

  /** Vite dropped the transforms of these modules, so only their next hooks count. */
  forget(environment: Environment, ids: Iterable<string>): void {
    for (const id of ids)
      this.environments.get(environment)?.get(id)?.nested.clear();
  }

  private behind(modules: Iterable<ModuleReports>): Set<string> {
    const reached = new Set(modules);
    const files = new Set<string>();
    for (const module of reached) {
      for (const file of this.files(module)) files.add(file);
      for (const nested of module.nested) reached.add(nested);
    }
    return files;
  }

  /**
   * The files of `kept` that only modules outside the request transformed. A
   * file whose caller is not certain is not one of them.
   */
  unused(kept: ReadonlySet<string>): string[] {
    const shared = this.behind(this.shared.nested);
    return [...kept].filter(
      (file) => this.owned.has(file) && !shared.has(file),
    );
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

  /** The hooks of a module and of each module that its hooks loaded or transformed. */
  private *reachable(
    environment: Environment,
    id: string,
  ): Generator<HookReports> {
    const module = this.environments.get(environment)?.get(id);
    const reachable = new Set(module ? [module] : []);
    for (const reports of reachable)
      for (const hook of [
        reports.load,
        reports.transform,
        reports.pendingLoad,
      ]) {
        if (!hook) continue;
        yield hook;
        for (const loaded of hook.loads) reachable.add(loaded);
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
      reports = moduleReports(id);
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
