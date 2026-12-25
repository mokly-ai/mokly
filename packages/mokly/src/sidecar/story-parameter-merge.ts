import type * as Csf from "storybook/internal/csf";
import type * as Preview from "storybook/preview-api";

import {
  isPlainObject,
  parameterFields,
  viewNames,
} from "./story-parameters.js";

interface Level {
  parameters?: object;
}

/**
 * Compose a story whose `mokly` parameter can hold authored getters of ignored
 * names. Storybook's merge reads each value of a parameter that two levels
 * set. When a level has such a getter, the merge gets the parameter of the
 * story only. The levels then merge with `null` in place of the getters.
 * The lower levels are the project and the meta, which belong to Mokly.
 */
export function composeMoklyParameter<T extends { parameters: Csf.Parameters }>(
  combine: typeof Preview.combineParameters,
  lower: readonly Level[],
  story: unknown,
  compose: () => T,
): T {
  const levels = [...lower, story, ownData(story, "story")];
  if (!levels.some(holdsIgnoredGetter)) return compose();
  const authored = lower.map(({ parameters }) => parameters);
  const values = lower.map((level): unknown => {
    const { mokly, ...parameters } = {
      ...level.parameters,
    } as Csf.Parameters;
    level.parameters = parameters;
    return mokly;
  });
  let composed: T;
  try {
    composed = compose();
  } finally {
    lower.forEach((level, index) =>
      Object.assign(level, { parameters: authored[index] }),
    );
  }
  values.push(composed.parameters.mokly);
  const set = values.filter((value) => value !== undefined);
  composed.parameters.mokly =
    set.length < 2
      ? set[0]
      : combine(...set.map((mokly) => ({ mokly: maskParameter(mokly) }))).mokly;
  return composed;
}

/** Read property descriptors only, so that no authored getter runs. */
function holdsIgnoredGetter(level: unknown): boolean {
  const mokly = ownData(ownData(level, "parameters"), "mokly");
  return (
    ignoresGetter(mokly, parameterFields) ||
    Object.entries(viewNames).some(([field, names]) =>
      ignoresGetter(ownData(mokly, field), names),
    )
  );
}

function ignoresGetter(map: unknown, names: readonly string[]): boolean {
  return (
    isPlainObject(map) &&
    Object.entries(Object.getOwnPropertyDescriptors(map)).some(
      ([name, { get }]) => get && !names.includes(name),
    )
  );
}

function ownData(value: unknown, name: string): unknown {
  if ((typeof value !== "object" && typeof value !== "function") || !value)
    return;
  return Object.getOwnPropertyDescriptor(value, name)?.value;
}

function maskParameter(mokly: unknown): unknown {
  return maskGetters(mokly, parameterFields, (field, map) =>
    field === "viewports" || field === "colorSchemes"
      ? maskGetters(map, viewNames[field])
      : map,
  );
}

/** A copy of a map with `null`, which the merge keeps, for each ignored getter. */
function maskGetters(
  map: unknown,
  names: readonly string[],
  read = (_name: string, value: unknown) => value,
): unknown {
  if (!isPlainObject(map)) return map;
  const descriptors = Object.getOwnPropertyDescriptors(map);
  for (const [name, descriptor] of Object.entries(descriptors))
    if (Object.hasOwn(descriptor, "value"))
      descriptor.value = read(name, descriptor.value);
    else if (names.includes(name))
      descriptor.get = () => read(name, Reflect.get(map, name));
    else
      Object.defineProperty(descriptors, name, {
        value: { value: null, enumerable: descriptor.enumerable },
      });
  return Object.create(
    Object.getPrototypeOf(map) as object | null,
    descriptors,
  );
}
