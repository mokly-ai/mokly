import { digest } from "../authoring/data.js";
import type { StoryRegistration } from "../generated/sidecar/StoryRegistration.js";

import {
  comparePaths,
  componentValues,
  type ComponentChain,
  type DeclaringPathIndex,
  type ValueKey,
} from "./registry-paths.js";

export interface StoryBinding {
  module: string;
  name: string;
  /** Distinguishes values retained from different assignments to one binding. */
  offset?: number;
}

type Bindings = ReadonlyMap<string, WeakMap<object, StoryBinding>>;

function declaringKeys(index: DeclaringPathIndex | undefined, type: object) {
  return index
    ? [...componentValues(type)].flatMap((member) => index.keys(member))
    : [];
}

export function storyRegistrationInputs(
  indexes: ReadonlyMap<string, DeclaringPathIndex>,
  bindings: Bindings,
  storiesFiles: ReadonlySet<string>,
) {
  const physical = (key: ValueKey) => key.module.split(/[?#]/u, 1)[0]!;
  const declaredExports = (keys: ValueKey[]) =>
    keys.filter((key) => !storiesFiles.has(physical(key)));

  function authored(folder: string, value: unknown) {
    const marked = bindings.get(folder);
    return [...componentValues(value)].flatMap((member) => {
      const binding = marked?.get(member);
      return binding ? [binding] : [];
    });
  }

  return (
    folder: string,
    type: object,
    handle: string,
    contentSlots: boolean,
  ): { keys: ComponentChain<ValueKey>; record: StoryRegistration } => {
    const local = authored(folder, type);
    const index = indexes.get(folder);
    const keys = {
      head: index?.keys(type) ?? [],
      members: declaringKeys(index, type).sort(comparePaths),
    };
    const exported = declaredExports(keys.members);
    const identity =
      local.length || exported.length ? digest([local, exported]) : "opaque";
    const modules = new Map<string, string[]>();
    const declaring = new Set(local.map((binding) => binding.module));
    if (declaring.size) modules.set(folder, [...declaring].sort());
    for (const [graph, index] of indexes) {
      const values =
        graph === folder
          ? new Set([type])
          : new Set(
              keys.members.flatMap((key) => [
                ...componentValues(index.value(key)),
              ]),
            );
      const paths = new Set(modules.get(graph));
      for (const component of values) {
        for (const binding of authored(graph, component))
          paths.add(binding.module);
        for (const key of declaredExports(declaringKeys(index, component)))
          for (const file of index.files(key)) paths.add(file);
      }
      if (paths.size || values.size) modules.set(graph, [...paths].sort());
    }
    return {
      keys,
      record: {
        handle,
        identity,
        contentSlots,
        modules: Object.fromEntries(modules),
      },
    };
  };
}
