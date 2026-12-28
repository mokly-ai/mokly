import {
  maxDataDepth,
  maxDataNodes,
  reservedDataKey,
} from "../authoring/data.js";

import {
  dataPropEntries,
  elementDescription,
  storyElement,
  type DeclaredTypeName,
  type IsElement,
  type StoryElementReader,
} from "./story-element-props.js";
import {
  arrayIndex,
  dateText,
  enumerableFields,
  propDigest,
  scalar,
  type Field,
  type Scalar,
} from "./story-prop-values.js";
import type { Element } from "./story-use-invocation.js";

type Data = Scalar | Data[] | { [name: string]: Data };

interface CopyState extends StoryElementReader {
  remaining: number;
  ancestors: Set<object>;
}

class PropCycle extends Error {
  constructor(readonly value: object) {
    super("cyclic story prop");
  }
}

export function storyUseDataProps(
  props: Record<string, unknown>,
  isElement: IsElement,
  declaredName?: DeclaredTypeName,
  read?: StoryElementReader["read"],
): Record<string, unknown> {
  return (
    copyProps(props, 1, {
      remaining: maxDataNodes - 1,
      ancestors: new Set(),
      isElement,
      declaredName,
      read,
    }) ?? {}
  );
}

function copyProps(
  props: Record<string, unknown>,
  depth: number,
  state: CopyState,
): Record<string, Data> | undefined {
  const entries = dataPropEntries(props).sort(([left], [right]) =>
    left < right ? -1 : left > right ? 1 : 0,
  );
  if (!entries.length) return {};
  if (depth > maxDataDepth || state.remaining < 1) return;
  if (
    entries.length > state.remaining ||
    entries.some(([name]) => !dataKey(name))
  ) {
    state.remaining--;
    return {
      "mokly:props": propDigest(Object.fromEntries(entries), state),
    };
  }

  return Object.fromEntries(
    entries.map(([name, value], index) => {
      // Leave room for at least one value per remaining prop.
      const reserved = entries.length - index - 1;
      const remaining = state.remaining;
      state.remaining -= reserved;
      let copied: Data | undefined;
      try {
        copied = copyValue(value, depth, state);
      } catch (error) {
        if (error instanceof PropCycle) throw error;
        // Reflection on a proxy can fail. Record the digest form in that case.
      }
      state.remaining =
        copied === undefined ? remaining - 1 : state.remaining + reserved;
      return [name, copied === undefined ? propDigest(value, state) : copied];
    }),
  );
}

function copyValue(
  value: unknown,
  depth: number,
  state: CopyState,
): Data | undefined {
  if (depth > maxDataDepth || --state.remaining < 0) return;
  const atom = scalar(value);
  if (atom !== undefined) return atom;
  if (value === null || typeof value !== "object")
    return propDigest(value, state);
  const text = dateText(value);
  if (text !== undefined) return text;
  const element = storyElement(value, state.isElement);
  if (state.ancestors.has(value)) throw new PropCycle(value);

  state.ancestors.add(value);
  const remaining = state.remaining;
  try {
    return element
      ? copyElement(element, depth + 1, state)
      : copyContainer(value, depth + 1, state);
  } catch (error) {
    if (!(error instanceof PropCycle) || error.value !== value) throw error;
    state.remaining = remaining;
    return propDigest(value, state);
  } finally {
    state.ancestors.delete(value);
  }
}

function copyElement(
  element: Element,
  depth: number,
  state: CopyState,
): Data | undefined {
  if (depth > maxDataDepth || state.remaining < 3) return;
  const { type, key, props } = elementDescription(element, state);
  state.remaining -= 3;
  const copied = copyProps(props, depth + 1, state);
  if (copied) return { type: scalar(type)!, key: scalar(key)!, props: copied };
}

function copyContainer(
  value: object,
  depth: number,
  state: CopyState,
): Data | undefined {
  const array = Array.isArray(value);
  const prototype: object | null = Object.getPrototypeOf(value);
  if (!array && prototype !== Object.prototype && prototype !== null)
    return propDigest(value, state);
  if (Object.getOwnPropertyNames(value).some(reservedDataKey))
    return propDigest(value, state);

  const fields = enumerableFields(value);
  const length = array ? value.length : 0;
  if (
    fields.some(
      ([name]) => !dataKey(name) || (array && !arrayIndex(name, length)),
    )
  )
    return propDigest(value, state);

  return array
    ? copyArray(fields, length, depth, state)
    : copyObject(fields, depth, state);
}

function copyArray(
  fields: Field[],
  length: number,
  depth: number,
  state: CopyState,
) {
  if (length > state.remaining) return;
  const values = new Map(fields);
  const result: Data[] = [];
  for (let index = 0; index < length; index++) {
    const child = copyValue(values.get(String(index)), depth, state);
    if (child === undefined) return;
    result.push(child);
  }
  return result;
}

function copyObject(fields: Field[], depth: number, state: CopyState) {
  const result: [string, Data][] = [];
  for (const [name, value] of fields) {
    if (value === undefined || typeof name !== "string") continue;
    const child = copyValue(value, depth, state);
    if (child === undefined) return;
    result.push([name, child]);
  }
  return Object.fromEntries(result);
}

function dataKey(key: string | symbol): key is string {
  return typeof key === "string" && key.isWellFormed() && !reservedDataKey(key);
}
