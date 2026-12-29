import { digest } from "../authoring/data.js";
import type { StoryRegistration } from "../generated/sidecar/StoryRegistration.js";

import {
  comparePaths,
  componentValues,
  type ComponentChain,
  type DeclaringPathIndex,
  type ValueKey,
} from "./registry-paths.js";
import type { StoryIndexes } from "./story-indexes.js";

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
  indexes: ReadonlyMap<string, StoryIndexes>,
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
    const { compiled, installed } = indexes.get(folder) ?? {};
    const exported = declaredExports(
      declaringKeys(compiled, type).sort(comparePaths),
    );
    const supplied = declaringKeys(installed, type).sort(comparePaths);
    const keys = {
      head: [compiled, installed].flatMap((index) => index?.keys(type) ?? []),
      members: [...declaringKeys(compiled, type), ...supplied],
    };
    const identity =
      local.length || exported.length
        ? digest([local, exported, ...(supplied.length ? [supplied] : [])])
        : "opaque";
    const modules = new Map<string, string[]>();
    const declaring = new Set(local.map((binding) => binding.module));
    if (declaring.size) modules.set(folder, [...declaring].sort());
    for (const [graph, { compiled: index, installed, loaders }] of indexes) {
      const values =
        graph === folder
          ? new Set([type])
          : new Set(
              keys.members.flatMap((key) =>
                [index, installed].flatMap((paths) => [
                  ...componentValues(paths.value(key)),
                ]),
              ),
            );
      const paths = new Set(modules.get(graph));
      for (const component of values) {
        if (graph !== folder)
          for (const module of loaders(component)) paths.add(module);
        for (const binding of authored(graph, component))
          paths.add(binding.module);
        for (const key of declaredExports(declaringKeys(index, component)))
          paths.add(physical(key));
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
