import { LookupRecord } from "./resolution-lookups.js";
import type { ConsumedFile } from "./vite-report-files.js";

export type Reports = Map<string, string | null>;

export interface HookReports {
  files: Reports;
  loads: Set<ModuleReports>;
  /**
   * The modules whose transform the hook requested, with no import between
   * them, and the file that each of them held then.
   */
  nested: Map<ModuleReports, ConsumedFile | undefined>;
  /** Later requests can use the result of the hook and not call it. */
  shared?: boolean;
  lookups: LookupRecord;
}

export interface ModuleReports {
  id: string;
  /** The file that the last load recorded. */
  source?: ConsumedFile | undefined;
  /** The loads that did not end with a transform yet, and their hooks. */
  active: number;
  running: Set<HookReports>;
  pendingLoad?: HookReports;
  load: HookReports;
  transform: HookReports;
}

export function hookReports(): HookReports {
  return {
    files: new Map(),
    loads: new Set(),
    nested: new Map(),
    lookups: new LookupRecord(),
  };
}

export interface Reachable {
  modules: Iterable<ModuleReports>;
  hooks: HookReports[];
}

export function moduleReports(id: string): ModuleReports {
  return {
    id,
    active: 0,
    running: new Set(),
    load: hookReports(),
    transform: hookReports(),
  };
}

/** Add each module that the hooks loaded or transformed, with its hooks. */
export function reachable(
  first: ModuleReports[],
  hooks: HookReports[],
): Reachable {
  const modules = new Set<ModuleReports>();
  for (const hook of hooks)
    for (const module of [...hook.loads, ...hook.nested.keys()]) {
      if (first.includes(module) || modules.has(module)) continue;
      modules.add(module);
      const { load, transform, pendingLoad } = module;
      hooks.push(load, transform, ...(pendingLoad ? [pendingLoad] : []));
    }
  return { modules, hooks };
}

/** Record a load. The result says whether another load of the module still runs. */
export function beginLoad(reports: ModuleReports, hook: HookReports): boolean {
  reports.active += 1;
  reports.running.add(hook);
  return reports.active > 1;
}

export function endLoad(reports: ModuleReports): void {
  reports.active = Math.max(0, reports.active - 1);
  if (reports.active === 0) reports.running.clear();
}
