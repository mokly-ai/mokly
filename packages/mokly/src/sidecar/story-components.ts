import { wrapperBrand } from "../authoring/runtime.js";
import type { EntryBinding } from "../generated/sidecar/EntryBinding.js";

import type { RegistryBridge } from "./registry-bridge.js";
import type { ValueKey } from "./registry-paths.js";

const memoType = Symbol.for("react.memo");
export const forwardRefType = Symbol.for("react.forward_ref");

interface StoryComponentEntry {
  path: string;
  contentSlots: boolean;
}

interface ComponentTypes {
  byType: Map<object, string[]>;
  byInner: Map<object, string[]>;
  keys?: ReadonlyMap<object, ValueKey[]>;
}

function identity(value: unknown): value is object {
  return (
    typeof value === "function" ||
    (typeof value === "object" && value !== null && "$$typeof" in value)
  );
}

export function innerType(type: object): object | undefined {
  if (!("$$typeof" in type)) return;
  if (type.$$typeof === memoType && "type" in type && identity(type.type))
    return type.type;
  if (
    type.$$typeof === forwardRefType &&
    "render" in type &&
    identity(type.render)
  )
    return type.render;
}

export function storyComponentType(value: unknown): value is object {
  if (typeof value === "function") return !(wrapperBrand in value);
  if (!identity(value)) return false;
  const seen = new Set<object>();
  for (
    let type: object | undefined = value;
    type && !seen.has(type);
    type = innerType(type)
  ) {
    if (wrapperBrand in type) return false;
    seen.add(type);
  }
  return true;
}

export class StoryComponents {
  private readonly graphs = new Map<string, ComponentTypes>();
  private readonly withoutSlots = new Set<string>();
  private registrationFinished = false;

  constructor(private readonly bridge: RegistryBridge) {}

  register(
    folder: string,
    type: unknown,
    handle: string,
    contentSlots: boolean,
  ): void {
    if (!storyComponentType(type)) return;
    let types = this.graphs.get(folder);
    if (!types) {
      types = { byType: new Map(), byInner: new Map() };
      this.graphs.set(folder, types);
    }
    append(types.byType, type, handle);
    const inner = innerType(type);
    if (inner) append(types.byInner, inner, handle);
    if (!contentSlots) this.withoutSlots.add(handle);
  }

  finishRegistration(): void {
    this.registrationFinished = true;
  }

  has(folder: string, type: object): boolean {
    return !this.handles(folder, type).next().done;
  }

  private *handles(folder: string, type: object): Generator<string> {
    const types = this.graphs.get(folder);
    if (types) {
      yield* types.byType.get(type) ?? [];
      yield* types.byInner.get(type) ?? [];
      const inner = innerType(type);
      if (inner) yield* types.byType.get(inner) ?? [];
    }
    if (!this.registrationFinished || this.graphs.size === (types ? 1 : 0))
      return;
    const matches = this.bridge.componentMatcher(folder, type);
    if (!matches) return;

    for (const [name, source] of this.graphs) {
      if (name !== folder)
        source.keys ??= this.bridge.componentKeyIndex(
          name,
          source.byType.keys(),
        );
    }
    for (const [name, { byType, keys }] of this.graphs) {
      if (name === folder || !keys) continue;
      for (const [sourceType, sourceKeys] of keys)
        if (matches(sourceKeys)) yield* byType.get(sourceType) ?? [];
    }
  }

  entry(
    folder: string,
    type: object,
    entries: Record<string, EntryBinding>,
    ownHandle: string | undefined,
  ): StoryComponentEntry | undefined {
    let selected: StoryComponentEntry | undefined;
    for (const handle of this.handles(folder, type)) {
      if (handle === ownHandle) return;
      const path = entries[handle]?.path;
      if (path !== undefined && (!selected || path < selected.path))
        selected = { path, contentSlots: !this.withoutSlots.has(handle) };
    }
    return selected;
  }
}

function append(
  map: Map<object, string[]>,
  type: object,
  handle: string,
): void {
  const registrations = map.get(type);
  if (registrations) registrations.push(handle);
  else map.set(type, [handle]);
}
