import type { ReactNode } from "react";

import { withAuthoringErrors } from "../authoring/errors.js";

import { reactClass } from "./story-use-bindings.js";
import type { PreparedStoryUse } from "./story-use-instance.js";
import type { Props } from "./story-use-invocation.js";

type Render = (...args: unknown[]) => ReactNode;
type Instance = { props: Props; render: Render };

export class StoryClassRenders {
  private readonly wrapped = new WeakSet<Render>();
  private readonly prepared = new WeakMap<Instance, PreparedStoryUse>();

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
    const render = instance.render;
    if (typeof render !== "function" || this.wrapped.has(render)) return;
    const states = this.prepared;
    const wrapped = function renderWithUsage(
      this: Instance | undefined,
      ...args: unknown[]
    ) {
      const original = () => Reflect.apply(render, this, args);
      if (!this) return original();
      const saved = this.props;
      const use = states.get(this) ?? prepare(type, saved);
      if (!use) return original();
      states.set(this, use);
      const output = use.run(() => {
        this.props = use.props;
        try {
          return original();
        } finally {
          this.props = saved;
        }
      });
      return withAuthoringErrors(() => use.finish(output));
    };
    this.wrapped.add(wrapped);
    Object.defineProperty(instance, "render", {
      configurable: true,
      writable: true,
      ...ownRender,
      value: wrapped,
    });
  }
}
