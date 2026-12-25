import type { ReactNode } from "react";

import {
  componentValues,
  forwardRefType,
  innerType,
  reactType,
} from "./registry-paths.js";
import { storyComponentType } from "./story-components.js";
import type { Props } from "./story-use-invocation.js";

export type Body = (...args: unknown[]) => ReactNode;

const mirrors = new WeakMap<object, unknown>();

export function mirroredType(type: object): unknown {
  return mirrors.get(type);
}

function object(value: unknown): value is object {
  return (
    typeof value === "function" || (typeof value === "object" && value !== null)
  );
}

export function classBase(value: unknown): unknown {
  return object(value) ? (mirroredType(value) ?? value) : value;
}

function classPrototype(type: object): object | undefined {
  const prototype: unknown = "prototype" in type ? type.prototype : undefined;
  if (object(prototype) && "isReactComponent" in prototype) return prototype;
}

export function reactClass(type: object): boolean {
  return classPrototype(type) !== undefined;
}

export function refComponentKind(
  type: object,
): "forwardRef" | "class" | undefined {
  for (const component of componentValues(type)) {
    if (reactType(component) === forwardRefType) return "forwardRef";
    if (reactClass(component)) return "class";
  }
}

export class BodyBindings {
  private readonly marked = new WeakSet<object>();
  private readonly made = new WeakSet<object>();
  private readonly wrappers = new WeakMap<object, object>();

  mark(type: object, restoreName?: "default"): void {
    if (restoreName)
      Object.defineProperty(type, "name", { value: restoreName });
    this.marked.add(type);
  }

  /** Mark a function that a module creates. A prototype can still turn it into a class. */
  created(type: object): void {
    this.made.add(type);
  }

  /** A module gives the type a name, so Mokly knows it before it evaluates JSX. */
  named(type: object): boolean {
    for (const candidate of componentValues(type))
      if (this.marked.has(candidate)) return true;
    return false;
  }

  instrumented(type: object): boolean {
    if (this.named(type)) return true;
    let forwardRef = false;
    for (const candidate of componentValues(type)) {
      // React drops the use of a forwardRef element with a ref. A stand-in keeps it.
      forwardRef ||= reactType(candidate) === forwardRefType;
      if (this.made.has(candidate) && !forwardRef && !reactClass(candidate))
        return true;
    }
    return false;
  }

  matches(type: object, body: object): boolean {
    return componentValues(type).has(body);
  }

  binding(value: unknown, make: (original: object) => object): unknown {
    if (!storyComponentType(value)) return value;
    // A circular import can bind a function before its module marks it.
    const previous = this.wrappers.get(value);
    if (previous) return previous;
    if (this.instrumented(value)) {
      this.marked.add(value);
      return value;
    }
    if (typeof value === "function") {
      const prototype: unknown = value.prototype;
      const hasPrototypeMembers =
        object(prototype) &&
        Reflect.ownKeys(prototype).some((key) => key !== "constructor");
      if (
        (hasPrototypeMembers ||
          /^class\s/u.test(Function.prototype.toString.call(value))) &&
        !reactClass(value)
      )
        return value;
    } else if (!innerType(value)) return value;
    const wrapper = make(value);
    this.wrappers.set(value, wrapper);
    mirrors.set(wrapper, value);
    this.mark(wrapper);
    return wrapper;
  }
}

function readBindingStatic(original: object, key: PropertyKey): unknown {
  const value: unknown = Reflect.get(original, key);
  if (key !== Symbol.hasInstance || typeof value !== "function") return value;
  const descriptor = Reflect.getOwnPropertyDescriptor(original, key);
  // A proxy must return the exact value of a frozen data property.
  if (descriptor?.configurable === false && descriptor.writable === false)
    return value;
  return (...args: unknown[]): unknown => Reflect.apply(value, original, args);
}

/** Send each call of a function through `body`, and each other operation to the function. */
export function bindingProxy(
  original: Body,
  body: (
    proxy: Body,
    receiver: unknown,
    args: unknown[],
    original: Body,
  ) => ReactNode,
): Body {
  const proxy: Body = new Proxy(original, {
    apply: (target, receiver: unknown, args: unknown[]) =>
      body(proxy, receiver, args, target),
    get: (target, key, receiver: unknown): unknown =>
      receiver === proxy
        ? readBindingStatic(target, key)
        : Reflect.get(target, key, receiver),
    construct: (target, args: unknown[], constructor) =>
      Reflect.construct(
        target,
        args,
        constructor === proxy ? target : constructor,
      ),
  });
  return proxy;
}

/** Binding results and slot mirrors forward reads of component statics. */
export function mirrorStatics(
  render: (props: Props, ...extra: unknown[]) => ReactNode,
  original: unknown,
  options?: { forwardInstanceOf: boolean },
): typeof render {
  if (!object(original)) {
    mirrors.set(render, original);
    return render;
  }
  const hasInstance =
    options?.forwardInstanceOf && typeof original === "function"
      ? (instance: unknown) => instance instanceof original
      : undefined;
  const mirror: typeof render = new Proxy(render, {
    get(target, key, receiver: unknown) {
      if (key === Symbol.hasInstance && receiver === mirror && hasInstance)
        return hasInstance;
      if (
        [
          "prototype",
          "caller",
          "arguments",
          "defaultProps",
          "$$typeof",
        ].includes(String(key))
      )
        return Reflect.get(target, key);
      return Reflect.has(original, key)
        ? Reflect.get(original, key, original)
        : Reflect.get(target, key);
    },
    has(target, key) {
      return Reflect.has(original, key) || Reflect.has(target, key);
    },
    set(_target, key, value) {
      return Reflect.set(original, key, value, original);
    },
  });
  mirrors.set(mirror, original);
  return mirror;
}
