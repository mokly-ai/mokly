import { types } from "node:util";

import type { Element, Props } from "./story-use-invocation.js";

/** Whether a read of each prop runs no code of the author. */
export function dataProps(props: object): boolean {
  return (
    !types.isProxy(props) &&
    Reflect.ownKeys(props).every((key) => {
      const property = Object.getOwnPropertyDescriptor(props, key)!;
      return "value" in property || !property.enumerable;
    })
  );
}

/**
 * Copy props as a spread does, with one read of each prop. An error of a read
 * is the author's own, so the copy throws it where the author's code or React
 * reads the prop. With `retry`, the copy throws it once and then reads `retry`,
 * because React renders again after a getter that suspends.
 */
export function readProps(
  props: object | null | undefined,
  retry?: object | null,
): Props {
  if (!props || dataProps(props)) return { ...props };
  const copy: Props = {};
  const set = (key: PropertyKey, property: PropertyDescriptor) =>
    Object.defineProperty(copy, key, {
      configurable: true,
      enumerable: true,
      ...property,
    });
  const attempt = (key: PropertyKey, read: () => void) => {
    try {
      read();
    } catch (error) {
      let thrown = false;
      set(key, {
        get() {
          if (thrown && retry) return Reflect.get(retry, key);
          thrown = true;
          throw error;
        },
      });
    }
  };
  // A proxy can also reject the read of its keys.
  attempt("children", () => {
    for (const key of Reflect.ownKeys(props))
      attempt(key, () => {
        if (Object.getOwnPropertyDescriptor(props, key)?.enumerable)
          set(key, { value: Reflect.get(props, key), writable: true });
      });
  });
  return copy;
}

/** The props of a copy without those whose read failed. */
export function settledProps(copy: Props): Props {
  if (dataProps(copy)) return copy;
  const settled: Props = {};
  for (const key of Reflect.ownKeys(copy)) {
    const property = Object.getOwnPropertyDescriptor(copy, key)!;
    if ("value" in property) Object.defineProperty(settled, key, property);
  }
  return settled;
}

/** The same element with other props. React's own factories and `cloneElement` read props. */
export function withProps(
  element: Element,
  props: Props,
  type: Element["type"] = element.type,
): Element {
  if (props === element.props && type === element.type) return element;
  const fields = Object.getOwnPropertyDescriptors(element);
  const copy: Element = Object.create(Object.getPrototypeOf(element), {
    ...fields,
    type: { ...fields.type, value: type },
    props: { ...fields.props, value: props },
  });
  return copy;
}

/**
 * The elements in the props of one use. A use reads the props of each element
 * once, so its record holds the values that render.
 */
export class ContentElements {
  private readonly reads = new Map<Element, Element>();

  /** `keepUse` gives the use of the first props object to the second one. */
  constructor(private readonly keepUse: (from: object, to: object) => void) {}

  readonly read = (element: Element): Element => {
    let read = this.reads.get(element);
    if (read) return read;
    read = element;
    if (!dataProps(element.props)) {
      read = withProps(element, readProps(element.props));
      this.keepUse(element.props, read.props);
    }
    this.reads.set(element, read);
    return read;
  };
}
