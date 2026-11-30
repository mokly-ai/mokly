import { wrapperBrand } from "../authoring/runtime.js";
import type { EntryBinding } from "../generated/sidecar/EntryBinding.js";
import type { StoryRegistration } from "../generated/sidecar/StoryRegistration.js";

import type { RegistryBridge } from "./registry-bridge.js";
import type { ValueKey } from "./registry-paths.js";
import {
  storyRegistrationInputs,
  type StoryBinding,
} from "./story-registration-inputs.js";

const memoType = Symbol.for("react.memo");
export const forwardRefType = Symbol.for("react.forward_ref");

interface StoryComponentEntry {
  path: string;
  contentSlots: boolean;
}

interface ComponentTypes {
  byType: Map<object, ComponentRegistration[]>;
  byInner: Map<object, ComponentRegistration[]>;
}

interface ComponentRegistration extends StoryRegistration {
  path: string | undefined;
  keys: ValueKey[];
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
  private readonly authored = new Map<string, WeakMap<object, StoryBinding>>();
  private readonly records = new Map<string, ComponentRegistration>();
  private readonly indexedGraphs = new Set<string>();
  private registrationFinished = false;

  constructor(private readonly bridge: RegistryBridge) {}

  declare(folder: string, type: object, binding: StoryBinding): void {
    let types = this.authored.get(folder);
    if (!types) this.authored.set(folder, (types = new WeakMap()));
    if (!types.has(type)) types.set(type, binding);
  }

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
    const registration = {
      handle,
      contentSlots,
      path: undefined,
      keys: [],
      identity: "",
      modules: {},
    };
    this.records.set(handle, registration);
    append(types.byType, type, registration);
    const inner = innerType(type);
    if (inner) append(types.byInner, inner, registration);
  }

  finishRegistration(): void {
    this.registrationFinished = true;
  }

  registrationInputs(
    storiesFiles: readonly string[],
    generation: string,
  ): StoryRegistration[] {
    if (!this.records.size) return [];
    const input = storyRegistrationInputs(
      this.bridge.storyIndexes(),
      this.authored,
      new Set(storiesFiles),
      generation,
    );
    const records: StoryRegistration[] = [];
    for (const [folder, { byType }] of this.graphs) {
      this.indexedGraphs.add(folder);
      for (const [type, registrations] of byType)
        for (const registration of registrations) {
          const { keys, record } = input(
            folder,
            type,
            registration.handle,
            registration.contentSlots,
          );
          Object.assign(registration, record, { keys });
          records.push(record);
        }
    }
    return records.sort((left, right) =>
      left.handle < right.handle ? -1 : left.handle > right.handle ? 1 : 0,
    );
  }

  bind(entries: Record<string, EntryBinding>): void {
    for (const registration of this.records.values())
      registration.path = entries[registration.handle]?.path;
  }

  has(folder: string, type: object): boolean {
    return !this.matches(folder, type).next().done;
  }

  private *matches(
    folder: string,
    type: object,
  ): Generator<ComponentRegistration> {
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

    for (const [name, { byType }] of this.graphs) {
      if (name === folder) continue;
      if (!this.indexedGraphs.has(name)) {
        const index = this.bridge.storyIndex(name);
        for (const [type, records] of byType) {
          const keys = index?.keys(type) ?? [];
          for (const record of records) record.keys = keys;
        }
        this.indexedGraphs.add(name);
      }
      for (const records of byType.values())
        for (const record of records) if (matches(record.keys)) yield record;
    }
  }

  entry(
    folder: string,
    type: object,
    ownHandle: string | undefined,
  ): StoryComponentEntry | undefined {
    let selected: StoryComponentEntry | undefined;
    for (const { handle, path, contentSlots } of this.matches(folder, type)) {
      if (handle === ownHandle) return;
      if (path !== undefined && (!selected || path < selected.path))
        selected = { path, contentSlots };
    }
    return selected;
  }
}

function append(
  map: Map<object, ComponentRegistration[]>,
  type: object,
  registration: ComponentRegistration,
): void {
  const registrations = map.get(type);
  if (registrations) registrations.push(registration);
  else map.set(type, [registration]);
}
