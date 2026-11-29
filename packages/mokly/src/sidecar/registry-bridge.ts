import { types } from "node:util";

import { definitionData } from "../authoring/runtime.js";
import type { Registration } from "../authoring/runtime.js";

export interface ValueKey {
  module: string;
  exportName: string;
  members: readonly string[];
}

export interface DeclaringExports {
  module: string;
  values: Readonly<Record<string, unknown>>;
}

export interface StyleAdapters {
  styled?: unknown;
  native?: unknown;
  emotion?: unknown;
}

const memo = Symbol.for("react.memo");
const forwardRef = Symbol.for("react.forward_ref");

function objectValue(value: unknown): value is object {
  return (
    (typeof value === "object" && value !== null) || typeof value === "function"
  );
}

function dataProperty(value: object, name: PropertyKey): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(value, name);
  return descriptor && "value" in descriptor ? descriptor.value : undefined;
}

function keyText(
  { module, exportName, members }: ValueKey,
  source: string | undefined,
): string {
  return JSON.stringify([source, module, exportName, members]);
}

/** Scope registry values to a generation, with portable keys across its graphs. */
export class RegistryBridge {
  private readonly keys = new Map<string, WeakMap<object, ValueKey[]>>();
  private readonly local = new Map<string, WeakMap<object, Registration>>();
  private readonly shared = new Map<string, Registration>();
  private readonly registrations = new Set<Registration>();
  private readonly adapters = new Map<string, StyleAdapters>();
  private readonly resolved = new Map<
    string,
    Readonly<Record<string, readonly string[]>>
  >();
  private readonly declaring = new Map<string, Set<string>>();

  /** Index the evaluated bindings declared by each module before registration. */
  index(graph: string, modules: Iterable<DeclaringExports>): void {
    const keys = new WeakMap<object, ValueKey[]>();
    for (const { module, values } of [...modules].sort((a, b) =>
      a.module < b.module ? -1 : a.module > b.module ? 1 : 0,
    )) {
      const depths = new WeakMap<object, number>();
      const visit = (value: unknown, key: ValueKey) => {
        if (!objectValue(value)) return;
        const found = keys.get(value);
        if (!found) keys.set(value, [key]);
        else if (found.at(-1)?.module !== module) found.push(key);
        const depth = key.members.length;
        if (
          depth === 3 ||
          (depths.get(value) ?? 3) <= depth ||
          types.isProxy(value)
        )
          return;
        depths.set(value, depth);
        for (const name of Object.getOwnPropertyNames(value).sort())
          visit(dataProperty(value, name), {
            ...key,
            members: [...key.members, name],
          });
      };
      for (const exportName of Object.keys(values).sort())
        visit(dataProperty(values, exportName), {
          module,
          exportName,
          members: [],
        });
    }
    this.keys.set(graph, keys);
  }

  /** Pick a declaring export for split diagnostics, preferring the definition's source. */
  key(graph: string, value: unknown): ValueKey | undefined {
    if (!objectValue(value)) return;
    const candidates = this.keys.get(graph)?.get(value);
    const source = definitionData(value)?.source;
    return candidates?.find((key) => key.module === source) ?? candidates?.[0];
  }

  /** Return the first path per declaring module for a value and its inner React types. */
  componentKeys(graph: string, value: unknown): ValueKey[] {
    const keys: ValueKey[] = [];
    const seen = new Set<object>();
    while (objectValue(value) && !seen.has(value)) {
      seen.add(value);
      keys.push(...(this.keys.get(graph)?.get(value) ?? []));
      if (types.isProxy(value)) break;
      const type = dataProperty(value, "$$typeof");
      if (type === memo) value = dataProperty(value, "type");
      else if (type === forwardRef) value = dataProperty(value, "render");
      else break;
    }
    return keys;
  }

  private sharedKeys(graph: string, value: object): string[] {
    const definition = definitionData(value);
    if (definition && definition.source === undefined) return [];
    return this.componentKeys(graph, value).map((key) =>
      keyText(key, definition?.source),
    );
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
    for (const key of this.sharedKeys(graph, value))
      this.shared.set(key, registration);
    this.registrations.add(registration);
    const module = this.key(graph, value)?.module ?? source;
    if (module) {
      let declaring = this.declaring.get(graph);
      if (!declaring) this.declaring.set(graph, (declaring = new Set()));
      declaring.add(module);
    }
  }

  /** Use object identity within the graph and any matching path across graphs. */
  get(value: unknown, graph = ""): Registration | undefined {
    if (!objectValue(value)) return;
    const local = this.local.get(graph)?.get(value);
    if (local) return local;
    for (const key of this.sharedKeys(graph, value)) {
      const registration = this.shared.get(key);
      if (registration) return registration;
    }
  }

  /** Iterate registered bindings once when the core installs their paths. */
  values(): Iterable<Registration> {
    return this.registrations;
  }

  /** Capture and read the style libraries of the graph that owns the render. */
  styleAdapters(graph = ""): StyleAdapters {
    let adapters = this.adapters.get(graph);
    if (!adapters) this.adapters.set(graph, (adapters = {}));
    return adapters;
  }

  /** Install the written specifiers observed during a graph's compile. */
  imports(
    graph: string,
    resolved: Readonly<Record<string, readonly string[]>>,
  ): void {
    this.resolved.set(graph, resolved);
  }

  /** Explain a failed lookup when another graph's import reaches a registered module. */
  split(graph: string, value: unknown, source?: string): string {
    const file = this.key(graph, value)?.module ?? source;
    if (!file) return "";
    const specifiers = this.resolved.get(graph)?.[file];
    if (!specifiers?.length) return "";
    for (const [folder, imports] of this.resolved) {
      if (folder === graph) continue;
      for (const other of this.declaring.get(folder) ?? []) {
        if (other === file) continue;
        const specifier = specifiers.find((specifier) =>
          imports[other]?.includes(specifier),
        );
        if (specifier !== undefined)
          return `; the import ${JSON.stringify(specifier)} gives ${JSON.stringify(file)} in the Storybook folder ${JSON.stringify(graph)} and ${JSON.stringify(other)} in ${JSON.stringify(folder)}`;
      }
    }
    return "";
  }
}
