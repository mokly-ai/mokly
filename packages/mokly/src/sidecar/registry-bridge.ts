import path from "node:path";

import { definitionData } from "../authoring/runtime.js";
import type { Registration } from "../authoring/runtime.js";
import type { ViteImportResolution } from "../generated/sidecar/ViteImportResolution.js";

import {
  absent,
  comparePaths,
  componentValues,
  DeclaringPathIndex,
  matchesComponentChain,
  objectValue,
  valueAtPath,
  walkDeclaringPaths,
} from "./registry-paths.js";
import type {
  ComponentChain,
  DeclaringExports,
  ValueKey,
} from "./registry-paths.js";
import type { InstalledExports } from "./story-installed-exports.js";
import { graphName } from "./vite-setups.js";

export interface StyleAdapters {
  styled?: unknown;
  native?: unknown;
  emotion?: unknown;
}

interface RegisteredPaths {
  registration: Registration;
  keys: ValueKey[];
}

interface Match {
  registration: Registration;
  key: ValueKey;
  component: number;
}

function firstMatch(previous: Match | undefined, next: Match): Match {
  return !previous ||
    next.component < previous.component ||
    (next.component === previous.component &&
      comparePaths(next.key, previous.key) <= 0)
    ? next
    : previous;
}

/**
 * The modules that declare a definition, in path order, and the module that
 * defines it. The defining module is first when it is also a declaring module.
 */
function definitionModules(
  keys: readonly ValueKey[],
  defining: string | undefined,
): Set<string> {
  const modules = new Set(keys.map((key) => key.module));
  if (defining === undefined) return modules;
  return modules.has(defining)
    ? new Set([defining, ...modules])
    : modules.add(defining);
}

function sameImport(a: ViteImportResolution, b: ViteImportResolution): boolean {
  return (
    a.specifier === b.specifier &&
    (!/^\.\.?(?:\/|$)/.test(a.specifier) ||
      path.posix.dirname(a.importer) === path.posix.dirname(b.importer))
  );
}

/** Scope registry values to a generation, with portable keys across its graphs. */
export class RegistryBridge {
  private readonly modules = new Map<
    string,
    ReadonlyMap<string, DeclaringExports>
  >();
  /** The installed modules of each graph, when several graphs share them. */
  readonly installed = new Map<string, InstalledExports>();
  private readonly local = new Map<string, WeakMap<object, Registration>>();
  private readonly shared = new Map<string | undefined, RegisteredPaths[]>();
  private readonly registrations = new Set<Registration>();
  private readonly adapters = new Map<string, StyleAdapters>();
  private readonly resolved = new Map<
    string,
    Map<string, ViteImportResolution[]>
  >();
  private readonly registered = new Map<string, Set<string>>();
  private registering: Map<string, WeakMap<object, ValueKey[]>> | undefined;

  /** Read the graph's evaluated bindings from the runner as modules complete. */
  useModules(
    graph: string,
    modules: ReadonlyMap<string, DeclaringExports>,
    installed?: InstalledExports,
  ): void {
    this.modules.set(graph, modules);
    if (installed) this.installed.set(graph, installed);
  }

  /** Share the path walk across definitions during the synchronous entry scan. */
  registerEntries(run: () => void): void {
    this.registering = new Map();
    try {
      run();
    } finally {
      this.registering = undefined;
    }
  }

  /** Return all declaring paths of a value and its inner React types. */
  componentKeys(graph: string, value: unknown): ValueKey[] {
    return [
      ...this.declaringKeys(graph, componentValues(value)).values(),
    ].flat();
  }

  /** Share one declaring-path walk per graph across all story registrations. */
  storyIndexes(): ReadonlyMap<string, DeclaringPathIndex> {
    return new Map(
      [...this.modules].map(([graph, modules]) => [
        graph,
        new DeclaringPathIndex(modules),
      ]),
    );
  }

  private declaringKeys(
    graph: string,
    values: ReadonlySet<object>,
  ): Map<object, ValueKey[]> {
    const modules = this.modules.get(graph);
    if (!modules || !values.size) return new Map();
    const paths = new Map(
      [...values].map((component) => [component, [] as ValueKey[]]),
    );
    walkDeclaringPaths(modules, (component, key) =>
      paths.get(component)?.push(key),
    );
    return paths;
  }

  /**
   * Test registered keys against the component's live bindings in this graph,
   * and the installed components of a registration against its installed exports.
   */
  componentMatcher(graph: string, type: object, chain: ReadonlySet<object>) {
    const modules = this.modules.get(graph);
    if (!modules) return;
    const installed = this.installed.get(graph);
    return (
      keys: ComponentChain<ValueKey>,
      components: ComponentChain<object> | undefined,
    ) =>
      matchesComponentChain(type, chain, keys, (key) =>
        valueAtPath(modules, key),
      ) ||
      (installed !== undefined &&
        components !== undefined &&
        matchesComponentChain(type, chain, components, (value) =>
          chain.has(value) && installed.has(value) ? value : absent,
        ));
  }

  private registrationKeys(graph: string, value: object): ValueKey[] {
    const modules = this.modules.get(graph);
    if (!modules) return [];
    if (!this.registering || !definitionData(value))
      return this.componentKeys(graph, value);
    let paths = this.registering.get(graph);
    if (!paths) {
      const index = new WeakMap<object, ValueKey[]>();
      walkDeclaringPaths(modules, (candidate, key) => {
        if (!definitionData(candidate)) return;
        const keys = index.get(candidate);
        if (keys) keys.push(key);
        else index.set(candidate, [key]);
      });
      this.registering.set(graph, (paths = index));
    }
    return paths.get(value) ?? [];
  }

  /** Register the binding the core will update with a resolved catalogue path. */
  register(
    value: object,
    registration: Registration,
    graph = "",
    source?: string,
  ): void {
    let local = this.local.get(graph);
    if (!local) this.local.set(graph, (local = new WeakMap()));
    local.set(value, registration);
    const definition = definitionData(value);
    const defining = definition?.definingModule ?? definition?.source;
    const keys = this.registrationKeys(graph, value);
    if (keys.length && (!definition || defining !== undefined)) {
      let shared = this.shared.get(defining);
      if (!shared) this.shared.set(defining, (shared = []));
      shared.push({ registration, keys });
    }
    this.registrations.add(registration);
    let registered = this.registered.get(graph);
    if (!registered) this.registered.set(graph, (registered = new Set()));
    for (const module of definitionModules(keys, defining ?? source))
      registered.add(module);
  }

  /** Use object identity locally and read registered paths in the live graph. */
  get(value: unknown, graph = ""): Registration | undefined {
    if (!objectValue(value)) return;
    const local = this.local.get(graph)?.get(value);
    if (local) return local;
    const values = [...componentValues(value)];
    const definition = definitionData(value);
    const defining = definition?.definingModule ?? definition?.source;
    const modules = this.modules.get(graph);
    const candidates = this.shared.get(defining);
    if (!modules || !candidates || (definition && defining === undefined))
      return;
    let first: Match | undefined;
    let preferred: Match | undefined;
    let consistent = 0;
    for (const { registration, keys } of candidates) {
      let match: Match | undefined;
      let otherValue = false;
      for (const key of keys) {
        const target = valueAtPath(modules, key);
        if (target === absent) continue;
        const component = values.findIndex((value) => value === target);
        if (component >= 0)
          match = firstMatch(match, { registration, key, component });
        else otherValue = true;
      }
      if (!match) continue;
      first = firstMatch(first, match);
      if (!otherValue) {
        preferred = match;
        consistent++;
      }
    }
    return (consistent === 1 ? preferred : first)?.registration;
  }

  /** Iterate registered bindings once when the core installs their paths. */
  values(): Iterable<Registration> {
    return this.registrations;
  }

  /** Capture and read the style libraries of the graph that owns the render. */
  styleAdapters(graph: string): StyleAdapters {
    let adapters = this.adapters.get(graph);
    if (!adapters) this.adapters.set(graph, (adapters = {}));
    return adapters;
  }

  /** Install the written specifiers observed during a graph's compile. */
  imports(graph: string, resolved: readonly ViteImportResolution[]): void {
    const targets = new Map<string, ViteImportResolution[]>();
    for (const record of resolved) {
      const imports = targets.get(record.target);
      if (imports) imports.push(record);
      else targets.set(record.target, [record]);
    }
    this.resolved.set(graph, targets);
  }

  /** Explain a failed lookup when another graph's import reaches a registered module. */
  split(graph: string, value: unknown, source?: string): string {
    const definition = definitionData(value);
    const targets = definitionModules(
      this.componentKeys(graph, value),
      definition?.definingModule ?? source,
    );
    for (const target of targets) {
      const failed = this.resolved.get(graph)?.get(target);
      if (!failed) continue;
      for (const [folder, imports] of this.resolved) {
        if (folder === graph) continue;
        for (const other of this.registered.get(folder) ?? []) {
          for (const request of failed) {
            const match = imports
              .get(other)
              ?.find(
                (record) =>
                  record.file !== request.file && sameImport(request, record),
              );
            if (match)
              return `; the import ${JSON.stringify(request.specifier)} gives ${JSON.stringify(request.file)} in ${graphName(graph, "the Storybook folder ")} and ${JSON.stringify(match.file)} in ${graphName(folder, "")}`;
          }
        }
      }
    }
    return "";
  }
}
