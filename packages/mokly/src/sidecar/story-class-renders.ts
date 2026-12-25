import type { ReactNode } from "react";

import { withAuthoringErrors } from "../authoring/errors.js";

import { reactClass } from "./story-use-bindings.js";
import type { PreparedStoryUse } from "./story-use-instance.js";
import type { Props } from "./story-use-invocation.js";

type Render = (...args: unknown[]) => ReactNode;
type Instance = { props: Props; render: Render };
type Prepare = (props: Props) => PreparedStoryUse | undefined;

export class StoryClassRenders {
  private readonly wrapped = new WeakSet<object>();
  private readonly prepared = new WeakMap<Instance, PreparedStoryUse>();
  private readonly running = new WeakSet<Instance>();

  attach(
    instance: Instance,
    prepare: (type: object, props: Props) => PreparedStoryUse | undefined,
  ): void {
    const ownRender = Object.getOwnPropertyDescriptor(instance, "render");
    if (
      ownRender &&
      (!Object.hasOwn(ownRender, "value") ||
        (!ownRender.configurable && !ownRender.writable))
    )
      return;
    const prototype: object | null = Object.getPrototypeOf(instance);
    const type: unknown =
      prototype &&
      Object.getOwnPropertyDescriptor(prototype, "constructor")?.value;
    if (typeof type !== "function" || !reactClass(type)) return;
    const track = (value: unknown) =>
      typeof value !== "function" || this.wrapped.has(value)
        ? value
        : this.track(instance, value as Render, (props) =>
            prepare(type, props),
          );
    const inherited = ownRender ? undefined : inheritedRender(prototype);
    const assignable = ownRender
      ? ownRender.configurable && ownRender.writable
      : !inherited || Object.hasOwn(inherited, "value");
    if (assignable) {
      let current = track((ownRender ?? inherited)?.value);
      Object.defineProperty(instance, "render", {
        configurable: true,
        enumerable: ownRender?.enumerable ?? false,
        get: () => current,
        set: (value: unknown) => {
          current = track(value);
        },
      });
      return;
    }
    const render: unknown = instance.render;
    const tracked = track(render);
    if (tracked === render) return;
    Object.defineProperty(instance, "render", {
      configurable: true,
      writable: true,
      ...ownRender,
      value: tracked,
    });
  }

  private track(instance: Instance, render: Render, prepare: Prepare): Render {
    const { prepared, running } = this;
    const tracked = function renderWithUsage(
      this: Instance | undefined,
      ...args: unknown[]
    ) {
      const original = () => Reflect.apply(render, this, args);
      if (!this || running.has(this)) return original();
      const saved = this.props;
      const use = prepared.get(this) ?? prepare(saved);
      if (!use) return original();
      prepared.set(this, use);
      const output = use.run(() => {
        this.props = use.props;
        running.add(instance).add(this);
        try {
          return original();
        } finally {
          running.delete(instance);
          running.delete(this);
          this.props = saved;
        }
      });
      return withAuthoringErrors(() => use.finish(output));
    };
    this.wrapped.add(tracked);
    return tracked;
  }
}

function inheritedRender(
  prototype: object | null,
): PropertyDescriptor | undefined {
  for (
    let owner = prototype;
    owner;
    owner = Object.getPrototypeOf(owner) as object | null
  ) {
    const descriptor = Object.getOwnPropertyDescriptor(owner, "render");
    if (descriptor) return descriptor;
  }
}
