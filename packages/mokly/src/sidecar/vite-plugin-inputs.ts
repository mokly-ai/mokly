import { AsyncLocalStorage } from "node:async_hooks";
import fs from "node:fs";

import type { DevEnvironment, Environment, Plugin, Rollup } from "vite";

import { recordLookups } from "./resolution-lookups.js";
import type { LookupRecord } from "./resolution-lookups.js";
import {
  beginLoad,
  endLoad,
  hookReports,
  moduleReports,
  reachable,
} from "./vite-module-reports.js";
import type {
  HookReports,
  ModuleReports,
  Reachable,
  Reports,
} from "./vite-module-reports.js";
import type { ViteInputs } from "./vite-plugin.js";
import { consumedFile, reportDigest, reportFile } from "./vite-report-files.js";
import type { ConsumedFile } from "./vite-report-files.js";
import type { ViteStylesheetValues } from "./vite-stylesheet-values.js";
import { viteFile } from "./vite-urls.js";

/** Retain the reports and lookups of each module while Vite can reuse its transform. */
export class VitePluginReports {
  private readonly skipped = new Set<string>();
  private readonly environments = new WeakMap<
    Environment,
    Map<string, ModuleReports>
  >();
  private readonly running = new AsyncLocalStorage<HookReports | undefined>();
  /**
   * The nested files that have no certain caller. Each request takes them, so an
   * edit asks for a fresh worker.
   */
  readonly shared = new Set<string>();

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
      const reports = this.module(environment, id);
      const pending = hookReports();
      // Two loads at the same time cannot say which one gave the result.
      if (beginLoad(reports, pending))
        for (const hook of reports.running) this.share(hook);
      reports.pendingLoad = pending;
      let transforms = false;
      try {
        const loaded = await this.running.run(pending, () =>
          recordLookups(pending.lookups, () => load(id)),
        );
        transforms = loaded != null || fs.existsSync(viteFile(id) ?? id);
        return loaded;
      } finally {
        if (!transforms) endLoad(reports);
        reports.source = await consumedFile(current(), id);
        if (caller) this.nest(caller, reports);
      }
    };
    container.resolveId = (source, importer, options) => {
      const resolve = () => resolveId(source, importer, options);
      // Vite keeps the module of a URL for each later caller.
      if (!importer)
        return this.running.run({ ...hookReports(), shared: true }, resolve);
      if (this.running.getStore()) return resolve();
      const { pendingLoad, transform } = this.module(environment, importer);
      return this.running.run(pendingLoad ?? transform, resolve);
    };
    environment.transformRequest = async (url) => {
      const caller = this.running.getStore();
      const result = await request(url);
      const module =
        caller && (await environment.moduleGraph.getModuleByUrl(url));
      if (caller && module?.id)
        this.nest(caller, this.module(environment, module.id));
      return result;
    };
    container.transform = async (code, id, options) => {
      const reports = this.module(environment, id);
      reports.load = reports.pendingLoad ?? hookReports();
      delete reports.pendingLoad;
      const hook = (reports.transform = hookReports());
      if (reports.active > 1) this.share(hook);
      reports.running.add(hook);
      try {
        return await this.running.run(hook, () =>
          recordLookups(hook.lookups, () => transform(code, id, options)),
        );
      } finally {
        endLoad(reports);
      }
    };
  }

  private nest(caller: HookReports, module: ModuleReports): void {
    caller.nested.set(module, module.source);
    if (caller.shared) this.share(caller);
  }

  private share(hook: HookReports): void {
    hook.shared = true;
    for (const file of this.files(reachable([], [hook]))) this.shared.add(file);
  }

  forModule(environment: Environment, id: string): Reports {
    const collected: Reports = new Map();
    for (const { files } of this.reachable(environment, id).hooks)
      for (const [file, digest] of files)
        if (!collected.has(file)) collected.set(file, digest);
    return collected;
  }

  /** The files that the nested transforms of a module consumed. */
  nestedSources(environment: Environment, id: string): ConsumedFile[] {
    const { hooks } = this.reachable(environment, id);
    return hooks
      .flatMap(({ nested }) => [...nested.values()])
      .filter((source) => source !== undefined);
  }

  /**
   * The files behind the modules that the hooks of a module loaded or
   * transformed. Vite knows no import between them.
   */
  nestedFiles(environment: Environment, id: string): Set<string> {
    return this.files(this.reachable(environment, id));
  }

  private files({ modules, hooks }: Reachable): Set<string> {
    const files = new Set<string>();
    for (const module of modules)
      for (const file of this.values.files(module.id)) files.add(file);
    for (const { nested } of hooks)
      for (const source of nested.values()) if (source) files.add(source.file);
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

  private reachable(environment: Environment, id: string): Reachable {
    const reports = this.environments.get(environment)?.get(id);
    if (!reports) return { modules: [], hooks: [] };
    const { load, transform, pendingLoad } = reports;
    return reachable(
      [reports],
      [load, transform, ...(pendingLoad ? [pendingLoad] : [])],
    );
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
      const loaded = await this.running.run(undefined, () => load(options));
      if (keep) watch(options.id);
      return loaded;
    };
  }
}
