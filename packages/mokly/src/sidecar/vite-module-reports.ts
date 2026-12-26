import { LookupRecord } from "./resolution-lookups.js";

export type Reports = Map<string, string | null>;

export interface HookReports {
  files: Reports;
  /** The modules that the hook loaded or transformed. Vite knows no import of them. */
  loads: Set<ModuleReports>;
  lookups: LookupRecord;
}

export interface ModuleReports {
  id: string;
  /** The file whose bytes the last load recorded. */
  source?: string | undefined;
  /** Every module that a hook of this one loaded or transformed since the setup loaded. */
  nested: Set<ModuleReports>;
  pendingLoad?: HookReports;
  load: HookReports;
  transform: HookReports;
}

export function hookReports(): HookReports {
  return { files: new Map(), loads: new Set(), lookups: new LookupRecord() };
}

export function moduleReports(id: string): ModuleReports {
  return {
    id,
    nested: new Set(),
    load: hookReports(),
    transform: hookReports(),
  };
}

export interface Caller {
  module: ModuleReports;
  hook: HookReports;
}
