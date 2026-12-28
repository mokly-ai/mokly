import type { ReactNode } from "react";

import { withAuthoringErrors } from "../authoring/errors.js";

import type { Generation } from "./bundle.js";
import { JsxSites } from "./jsx-sites.js";
import { logical } from "./path-scope.js";
import { StoryClassRenders } from "./story-class-renders.js";
import { storyComponentType } from "./story-components.js";
import {
  ContentElements,
  dataProps,
  readProps,
  settledProps,
  withProps,
} from "./story-prop-reads.js";
import {
  bindingProxy,
  BodyBindings,
  classBase,
  mirrorStatics,
  reactClass,
  refComponentKind,
  type Body,
} from "./story-use-bindings.js";
import {
  prepareStoryUse,
  type PreparedStoryUse,
  type StoryUseScope,
} from "./story-use-instance.js";
import {
  invocation,
  storyInvocation,
  type CreateElement,
  type CreateSuppliedElement,
  type Element,
  type Invocation,
  type Props,
} from "./story-use-invocation.js";
import { StoryUseRefs } from "./story-use-refs.js";
import { viteFile } from "./vite-urls.js";
import { WrapperKeys } from "./wrapper-keys.js";

type Constructor = abstract new (...args: unknown[]) => object;

export class StoryUses {
  readonly classBase = classBase;
  readonly jsxSites: JsxSites;
  readonly wrapperKeys = new WrapperKeys();
  private readonly bodies = new BodyBindings();
  private readonly early = new WeakMap<object, Invocation>();
  private readonly factoryCopies = new WeakMap<object, Invocation>();
  private readonly refs = new StoryUseRefs();
  private readonly classes = new StoryClassRenders();
  private factory?: CreateElement;

  constructor(
    private readonly generation: Generation,
    private readonly scope: StoryUseScope,
  ) {
    this.jsxSites = new JsxSites(generation.params.vite ? viteFile : undefined);
  }

  private jsx(): CreateElement {
    return (this.factory ??= this.generation.require("react/jsx-runtime").jsx);
  }

  private readonly createSupplied: CreateSuppliedElement = (
    type,
    props,
    key,
    original,
  ) => {
    // React's factory reads the `ref`, and its read can give the author's error.
    const element =
      original && !dataProps(props)
        ? withProps(original, props, type)
        : this.jsx()(type, props, key);
    const use = invocation(props);
    if (
      original &&
      use?.type === type &&
      Object.hasOwn(props, "ref") &&
      refComponentKind(use.type) === "forwardRef"
    )
      this.refs.record(
        element.props,
        use,
        this.scope.runtime.currentSession(),
        this.readInvocation(original.props) ?? this.early.get(original.props),
      );
    return element;
  };

  private readonly readInvocation = (props: object): Invocation | undefined =>
    invocation(props) ?? this.factoryCopies.get(props);

  private readonly keepUse = (from: object, to: object): void => {
    for (const uses of [this.early, this.factoryCopies]) {
      const use = uses.get(from);
      if (use) uses.set(to, use);
    }
  };

  mark(
    type: object,
    file: string,
    binding: string,
    restoreName?: "default",
    offset?: number,
  ): void {
    this.bodies.mark(type, restoreName);
    this.declare(type, file, binding, offset);
  }

  /** Mark a function that `make` creates, and give its hook the function. */
  created<T extends object>(make: (self: { type?: T }) => T): T {
    const self: { type?: T } = {};
    self.type = make(self);
    this.bodies.created(self.type);
    return self.type;
  }

  private declare(
    type: object,
    file: string,
    name: string,
    offset?: number,
  ): void {
    this.generation.storyComponents.declare(this.scope.folder, type, {
      module: logical(this.generation.params.sourceRoot, file),
      name,
      ...(offset === undefined ? {} : { offset }),
    });
  }

  binding(
    value: unknown,
    file: string,
    name: string,
    offset?: number,
  ): unknown {
    const bound = this.bodies.binding(value, (original) => {
      if (typeof original === "function" && !reactClass(original))
        return bindingProxy(original as Body, (proxy, receiver, args, target) =>
          this.body(proxy, receiver, args, target),
        );
      const type = original as Element["type"];
      const run = this.body.bind(this);
      const render: Body = (input) => this.jsx()(type, input as Props);
      const wrapper = mirrorStatics(
        function (this: unknown, props, ...rest) {
          return run(wrapper, this, [props, ...rest], render);
        },
        original,
        { forwardInstanceOf: true },
      );
      return wrapper;
    });
    if (storyComponentType(bound)) this.declare(bound, file, name, offset);
    return bound;
  }

  element(
    create: CreateElement,
    type: Element["type"],
    props: Props,
    key: unknown,
    source: unknown,
  ): Element {
    if (!storyComponentType(type)) return create(type, props, key);
    const carried = this.readInvocation(props);
    const retained =
      carried?.type === type && carried.slots.length ? carried : undefined;
    const known = this.hasStory(type);
    if (this.generation.definitions && !known && !retained)
      return create(type, props, key);
    const explicitRef = props && Object.hasOwn(props, "ref");
    const refKind =
      explicitRef || retained ? refComponentKind(type) : undefined;
    if (explicitRef && refKind === "class") return create(type, props, key);
    const use: Invocation = retained
      ? { ...retained, key: key === undefined ? retained.key : key }
      : { type, key, source, slots: [] };
    // A copy of the props loses a use that they do not carry. Only a named or a
    // retained type can take that risk, because it must keep its type.
    const named = retained !== undefined || this.bodies.named(type);
    const direct = named || this.bodies.instrumented(type);
    const element = create(
      type,
      direct && (known || retained)
        ? Object.assign(readProps(props, props), { [storyInvocation]: use })
        : props,
      key,
    );
    if (element?.type !== type) {
      use.replaced = true;
      return element;
    }
    const carries = direct && invocation(element.props);
    if (carries || named) {
      if (!known && !retained) this.early.set(element.props, use);
      else if (!carries) this.factoryCopies.set(element.props, use);
      if (refKind === "forwardRef")
        this.refs.record(
          element.props,
          use,
          this.scope.runtime.currentSession(),
          retained,
        );
      return element;
    }
    const supplied = readProps(element.props, element.props);
    const original = withProps(element, settledProps(supplied));
    const StoryUse = mirrorStatics((input) => {
      const prepared = this.prepare(input, use);
      const output = this.scope.runtime.react.cloneElement(
        original,
        prepared.props,
      );
      return withAuthoringErrors(() => prepared.finish(output));
    }, type);
    return this.jsx()(StoryUse, supplied, element.key ?? undefined);
  }

  body(
    self: object,
    receiver: unknown,
    args: ArrayLike<unknown>,
    original: Body,
    constructor?: Constructor,
  ): ReactNode {
    const input = Array.from(args);
    if (constructor) return Reflect.construct(original, input, constructor);
    const use = this.forBody(self, input[0], input[1]);
    if (!use) return Reflect.apply(original, receiver, input);
    const React = this.scope.runtime.react;
    const state = React.useRef<PreparedStoryUse | null>(null);
    const prepared = (state.current ??= this.prepare(input[0], use));
    input[0] = prepared.props;
    const output = prepared.run(() => Reflect.apply(original, receiver, input));
    return withAuthoringErrors(() => prepared.finish(output));
  }

  classRender(instance: { props: Props; render: Body }): void {
    this.classes.attach(instance, (type, props) => {
      const use = this.forBody(type, props);
      return use && this.prepare(props, use);
    });
  }

  private forBody(
    self: object,
    props: unknown,
    ref?: unknown,
  ): Invocation | undefined {
    if (!props || typeof props !== "object") return;
    let use: Invocation | undefined;
    try {
      use = this.readInvocation(props);
    } catch {
      // A proxy that is no props object can reject the read.
    }
    use ??= this.early.get(props);
    if (!use && ref != null)
      use = this.refs.match(
        props,
        ref,
        this.scope.runtime.currentSession(),
        (type) => this.hasStory(type),
      );
    if (
      use &&
      this.bodies.matches(use.type, self) &&
      (use.slots.length || this.hasStory(use.type))
    )
      return use;
  }

  private hasStory(type: object): boolean {
    return this.generation.storyComponents.has(this.scope.folder, type);
  }

  /** The read of the props can run the author's code, so it comes before the marked code. */
  private prepare(props: unknown, use: Invocation): PreparedStoryUse {
    const { [storyInvocation]: _invocation, ...clean } = props as Props;
    return withAuthoringErrors(() =>
      prepareStoryUse(
        this.generation,
        this.scope,
        clean,
        use,
        (type) => this.bodies.instrumented(type),
        this.createSupplied,
        this.readInvocation,
        new ContentElements(this.keepUse),
      ),
    );
  }
}
