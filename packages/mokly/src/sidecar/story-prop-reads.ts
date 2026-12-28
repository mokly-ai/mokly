import { types } from "node:util";

import { projectStoryContent } from "./story-content-values.js";
import type { IsElement } from "./story-element-props.js";
import type { Element, Props } from "./story-use-invocation.js";

/** Whether a copy of the props runs no code of the author. */
function dataProps(props: object): boolean {
  return (
    !types.isProxy(props) &&
    Reflect.ownKeys(props).every((key) => {
      const property = Object.getOwnPropertyDescriptor(props, key)!;
      return "value" in property || !property.enumerable;
    })
  );
}

interface Failure {
  error: unknown;
}

type PropsCopy =
  | { props: Props; failure?: undefined }
  | { props?: undefined; failure: Failure };

/** A copy of the props of a new element, or the author's error of a failed read. */
export function copyProps(props: Props): PropsCopy {
  try {
    return { props: { ...props } };
  } catch (error) {
    return { failure: { error } };
  }
}

/** Props that a factory takes unread: React copies props that hold a key. */
export function withoutKey(props: Props): Props {
  if (!Object.hasOwn(props, "key")) return props;
  const { key: _key, ...fields } = Object.getOwnPropertyDescriptors(props);
  const output: Props = Object.create(Object.getPrototypeOf(props), fields);
  return output;
}

/** The author's errors of failed reads, by the props of the new element. */
export class FailedReads {
  private readonly failures = new WeakMap<object, Failure>();

  keep(element: Element, failure: Failure | undefined): Element {
    if (failure) this.failures.set(element.props, failure);
    return element;
  }

  /** Throw the error of these props once, so a retry reads them again. */
  check(props: object): void {
    const failure = this.failures.get(props);
    if (!failure) return;
    this.failures.delete(props);
    throw failure.error;
  }
}

/** The same element with other props, made without a read of its own props. */
export function withProps(element: Element, props: Props): Element {
  const fields = Object.getOwnPropertyDescriptors(element);
  const copy: Element = Object.create(Object.getPrototypeOf(element), {
    ...fields,
    props: { ...fields.props, value: props },
  });
  return copy;
}

/**
 * The props of a use, whose content elements hold data props. Each getter of
 * these elements runs once here, so the record of the use holds the value that
 * renders. Its error is the author's own, so no code that marks Mokly's errors
 * may call this function. `keepUse` gives the use of one props object to its
 * copy.
 */
export function readContent(
  props: Props,
  isElement: IsElement,
  failed: FailedReads,
  keepUse: (from: object, to: object) => void,
): Props {
  const reads = new Map<Element, Element>();
  const read = (element: Element): Element => {
    failed.check(element.props);
    if (dataProps(element.props)) return element;
    let copy = reads.get(element);
    if (!copy) {
      copy = withProps(element, { ...element.props });
      keepUse(element.props, copy.props);
      reads.set(element, copy);
    }
    return copy;
  };
  const output: Props = { ...props };
  for (const [name, value] of Object.entries(props)) {
    const content = projectStoryContent(value, isElement, read);
    if (content)
      Object.defineProperty(output, name, {
        ...Object.getOwnPropertyDescriptor(output, name),
        value: content,
      });
  }
  return output;
}
