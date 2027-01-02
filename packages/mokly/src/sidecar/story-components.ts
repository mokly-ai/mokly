import { wrapperBrand } from "../authoring/runtime.js";
import type { EntryBinding } from "../generated/sidecar/EntryBinding.js";
import type { StoryRegistration } from "../generated/sidecar/StoryRegistration.js";

import type { RegistryBridge } from "./registry-bridge.js";
import {
  componentValues,
  matchesComponentChain,
  type ComponentChain,
  type ValueKey,
} from "./registry-paths.js";
import {
  storyRegistrationInputs,
  type StoryBinding,
} from "./story-registration-inputs.js";

interface StoryComponentEntry {
  path: string;
  contentSlots: boolean;
}

interface ComponentTypes {
  byType: Map<object, ComponentRegistration[]>;
  byMember: Map<object, ComponentRegistration[]>;
}

interface ComponentRegistration extends StoryRegistration {
  path: string | undefined;
  chain: ComponentChain<object>;
  keys: ComponentChain<ValueKey> | undefined;
  /** The part of the chain that an installed module of its graph exports. */
  installed: ComponentChain<object> | undefined;
}

function identity(value: unknown): value is object {
  return (
    typeof value === "function" ||
    (typeof value === "object" && value !== null && "$$typeof" in value)
  );
}

export function storyComponentType(value: unknown): value is object {
  if (typeof value === "function") return !(wrapperBrand in value);
  if (!identity(value)) return false;
  for (const type of componentValues(value))
    if (wrapperBrand in type) return false;
  return true;
}

export class StoryComponents {
  private readonly graphs = new Map<string, ComponentTypes>();
  private readonly authored = new Map<string, WeakMap<object, StoryBinding>>();
  private readonly records = new Map<string, ComponentRegistration>();
  private registrationFinished = false;

  constructor(private readonly bridge: RegistryBridge) {}

  declare(folder: string, type: object, binding: StoryBinding): void {
    let types = this.authored.get(folder);
    if (!types) this.authored.set(folder, (types = new WeakMap()));
    if (!types.has(type)) types.set(type, binding);
  }

  declaredName(folder: string, type: object): string | undefined {
    const binding = this.authored.get(folder)?.get(type);
    if (binding)
      return binding.name === "default" ? binding.module : binding.name;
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
      types = { byType: new Map(), byMember: new Map() };
      this.graphs.set(folder, types);
    }
    const chain = { head: [type], members: [...componentValues(type)] };
    const registration: ComponentRegistration = {
      handle,
      contentSlots,
      path: undefined,
      chain,
      keys: undefined,
      installed: undefined,
      identity: "",
      modules: {},
    };
    this.records.set(handle, registration);
    append(types.byType, type, registration);
    for (const member of chain.members)
      append(types.byMember, member, registration);
  }

  registrationInputs(storiesFiles: readonly string[]): StoryRegistration[] {
    if (!this.records.size) return [];
    const components = new Set(
      [...this.records.values()].flatMap(({ chain }) => chain.members),
    );
    const input = storyRegistrationInputs(
      this.bridge.storyIndexes(),
      this.authored,
      new Set(storiesFiles),
      new Map(
        [...this.bridge.installed].map(([graph, installed]) => [
          graph,
          installed.keys(components),
        ]),
      ),
    );
    const records: StoryRegistration[] = [];
    for (const [folder, { byType }] of this.graphs) {
      for (const [type, registrations] of byType)
        for (const registration of registrations) {
          const { keys, installed, record } = input(
            folder,
            type,
            registration.handle,
            registration.contentSlots,
          );
          Object.assign(registration, record, { keys, installed });
          records.push(record);
        }
    }
    this.registrationFinished = true;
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
    const chain = componentValues(type);
    if (types) {
      const candidates = new Set(types.byType.get(type));
      for (const member of chain)
        for (const record of types.byMember.get(member) ?? [])
          candidates.add(record);
      for (const record of candidates)
        if (matchesComponentChain(type, chain, record.chain, (value) => value))
          yield record;
    }
    if (!this.registrationFinished || this.graphs.size === (types ? 1 : 0))
      return;
    const matches = this.bridge.componentMatcher(folder, type, chain);
    if (!matches) return;

    for (const [name, { byType }] of this.graphs) {
      if (name === folder) continue;
      for (const records of byType.values())
        for (const record of records)
          if (record.keys && matches(record.keys, record.installed))
            yield record;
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
