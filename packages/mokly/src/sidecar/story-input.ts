import type * as Storybook from "@storybook/react";
import type * as Csf from "storybook/internal/csf";

import {
  isPlainObject,
  parameterFields,
  viewNames,
} from "./story-parameters.js";

export type ProjectAnnotations = ReturnType<
  typeof Storybook.setProjectAnnotations
>;
type BeforeEach = NonNullable<ProjectAnnotations["beforeEach"]>;

/** The meta or the story for one composition. A render collects its cleanups. */
export function storyInput(
  value: unknown,
  cleanups?: Csf.CleanupCallback[],
): unknown {
  if (!isRecord(value)) return value;
  const changes = annotationChanges(value, cleanups);
  const story = cleanups ? value.story : ownData(value, "story");
  if (isRecord(story)) {
    const nested = withProperties(story, annotationChanges(story, cleanups));
    Object.assign(changes, changed("story", story, nested));
  }
  return withProperties(value, changes);
}

function annotationChanges(
  value: Record<string, unknown>,
  cleanups?: Csf.CleanupCallback[],
): Record<string, unknown> {
  const beforeEach = cleanups && (value.beforeEach as BeforeEach | undefined);
  const parameters = ownData(value, "parameters");
  return {
    ...(beforeEach && { beforeEach: wrapBeforeEach(beforeEach, cleanups) }),
    ...changed("parameters", parameters, mergeableParameters(parameters)),
  };
}

/**
 * The parameters of one level for Storybook's merge. The merge reads each value
 * of the `mokly` parameter when two levels set it, so no authored getter of an
 * ignored name stays in the result. The check reads descriptors only.
 */
export function mergeableParameters<T>(parameters: T): T {
  if (!isRecord(parameters)) return parameters;
  const mokly = ownData(parameters, "mokly");
  const mergeable = maskGetters(mokly, parameterFields, (field, value) =>
    field === "viewports" || field === "colorSchemes"
      ? maskGetters(value, viewNames[field])
      : value,
  );
  return withProperties(parameters, changed("mokly", mokly, mergeable));
}

/** Put `null` in place of each getter under, or inside, an unsupported name. */
function maskGetters(
  value: unknown,
  names: readonly string[],
  supported = (_name: string, data: unknown) => data,
  parents: readonly unknown[] = [],
): unknown {
  if (!isPlainObject(value) || parents.includes(value)) return value;
  const changes = Object.keys(value).flatMap((name): [string, unknown][] => {
    const descriptor = Object.getOwnPropertyDescriptor(value, name)!;
    const known = names.includes(name);
    // Storybook's merge can drop a name whose value is undefined.
    if (!Object.hasOwn(descriptor, "value")) return known ? [] : [[name, null]];
    const data: unknown = descriptor.value;
    const mergeable = known
      ? supported(name, data)
      : maskGetters(data, [], undefined, [...parents, value]);
    return mergeable === data ? [] : [[name, mergeable]];
  });
  return withProperties(value, Object.fromEntries(changes));
}

function changed(
  name: string,
  before: unknown,
  after: unknown,
): Record<string, unknown> {
  return before === after ? {} : { [name]: after };
}

function ownData(value: object, name: string): unknown {
  return Object.getOwnPropertyDescriptor(value, name)?.value;
}

/** A copy with other values for some properties. Its getters read the original. */
function withProperties<T extends Record<string, unknown>>(
  value: T,
  properties: Record<string, unknown>,
): T {
  if (!Object.keys(properties).length) return value;
  const descriptors: PropertyDescriptorMap = {
    ...Object.getOwnPropertyDescriptors(value),
    ...Object.getOwnPropertyDescriptors(properties),
  };
  for (const key of Reflect.ownKeys(descriptors) as string[])
    if (descriptors[key]!.get)
      descriptors[key]!.get = () => Reflect.get(value, key);
  const prototype: object | null = Object.getPrototypeOf(value);
  if (typeof value !== "function") return Object.create(prototype, descriptors);

  // A CSF 2 story must stay callable and keep its arity for argType inference.
  const render: (...args: unknown[]) => unknown = value;
  function copied(this: unknown, ...args: unknown[]): unknown {
    return Reflect.apply(render, this, args);
  }
  return Object.defineProperties(
    Object.setPrototypeOf(copied, prototype),
    descriptors,
  );
}

export function wrapBeforeEach(
  beforeEach: BeforeEach,
  cleanups: Csf.CleanupCallback[],
): BeforeEach {
  const hooks = Array.isArray(beforeEach) ? beforeEach : [beforeEach];
  return hooks.map((hook) => async (context) => {
    const cleanup = await hook(context);
    if (cleanup) cleanups.push(cleanup);
  });
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    value !== null && (typeof value === "object" || typeof value === "function")
  );
}
