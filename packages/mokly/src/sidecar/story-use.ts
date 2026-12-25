import type { ReactNode } from "react";

import { withAuthoringErrors } from "../authoring/errors.js";

import type { Generation } from "./bundle.js";
import { logical } from "./path-scope.js";
import type { StorySite } from "./story-body-edits.js";
import { StoryClassRenders } from "./story-class-renders.js";
import { storyComponentType } from "./story-components.js";
import {
  BodyBindings,
  classBase,
  mirrorStatics,
  reactClass,
  readBindingStatic,
  refComponentKind,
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
import { WrapperKeys, type JsxSource } from "./wrapper-keys.js";

type Body = (...args: unknown[]) => ReactNode;
type Constructor = abstract new (...args: unknown[]) => object;

type SiteColumns = [fileName: string, columns: Map<string, number>];

export class StoryUses {
  readonly classBase = classBase;
  readonly wrapperKeys = new WrapperKeys();
  private readonly bodies = new BodyBindings();
  private readonly early = new WeakMap<object, Invocation>();
  private readonly factoryCopies = new WeakMap<object, Invocation>();
  private readonly refs = new StoryUseRefs();
  private readonly columns = new Map<string, SiteColumns>();
  private readonly classes = new StoryClassRenders();
  private factory?: CreateElement;

  constructor(
    private readonly generation: Generation,
    private readonly scope: StoryUseScope,
  ) {}

  private jsx(): CreateElement {
    return (this.factory ??= this.generation.require("react/jsx-runtime").jsx);
  }

  private readonly createSupplied: CreateSuppliedElement = (
    type,
    props,
    key,
    original,
  ) => {
    const element = this.jsx()(type, props, key);
    const use = invocation(props);
    if (
      original &&
      use?.type === type &&
      Object.hasOwn(props, "ref") &&
      refComponentKind(use.type) === "forwardRef"
    )
      this.recordRefUse(
        element,
        use,
        this.readInvocation(original.props) ?? this.early.get(original.props),
      );
    return element;
  };

  private readonly readInvocation = (props: object): Invocation | undefined =>
    invocation(props) ?? this.factoryCopies.get(props);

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

  /** Register the authored columns of the call sites that `name` gives, and their file. */
  sites(name: string, sites: StorySite[], fileName = name): void {
    const columns = new Map(
      sites.map(([line, compiled, authored]) => [
        `${line}:${compiled}`,
        authored,
      ]),
    );
    this.columns.set(name, [fileName, columns]);
  }

  source(site: JsxSource | undefined): JsxSource | undefined {
    if (!site) return;
    const module = this.columns.get(site.fileName);
    if (!module) return site;
    const [fileName, columns] = module;
    const columnNumber = columns.get(`${site.lineNumber}:${site.columnNumber}`);
    return columnNumber === undefined
      ? undefined
      : { ...site, fileName, columnNumber };
  }

  binding(
    value: unknown,
    file: string,
    name: string,
    offset?: number,
  ): unknown {
    const bound = this.bodies.binding(value, (original) => {
      if (typeof original === "function" && !reactClass(original)) {
        const proxy: Body = new Proxy(original as Body, {
          apply: (target, receiver: unknown, args: unknown[]) =>
            this.body(proxy, receiver, args, target),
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
    if (this.bodies.instrumented(type) || retained) {
      const element = create(
        type,
        known || retained ? { ...props, [storyInvocation]: use } : props,
        key,
      );
      if (element?.type !== type) {
        use.replaced = true;
        return element;
      }
      if (!known && !retained) this.early.set(element.props, use);
      else if (!invocation(element.props))
        this.factoryCopies.set(element.props, use);
      if (refKind === "forwardRef") this.recordRefUse(element, use, retained);
      return element;
    }
    const element = create(type, props, key);
    if (element?.type !== type) return element;
    const StoryUse = mirrorStatics((input) => {
      const prepared = this.prepare(input, use);
      return withAuthoringErrors(() =>
        prepared.finish(
          this.scope.runtime.react.cloneElement(element, prepared.props),
        ),
      );
    }, type);
    return this.jsx()(StoryUse, { ...element.props }, element.key ?? undefined);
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

  private recordRefUse(
    element: Element,
    use: Invocation,
    replaces?: Invocation,
  ): void {
    this.refs.record(
      element.props,
      use,
      this.scope.runtime.currentSession(),
      replaces,
    );
  }

  private forBody(
    self: object,
    props: unknown,
    ref?: unknown,
  ): Invocation | undefined {
    if (!props || typeof props !== "object") return;
    let use = this.readInvocation(props) ?? this.early.get(props);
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

  private prepare(props: unknown, use: Invocation): PreparedStoryUse {
    return withAuthoringErrors(() =>
      prepareStoryUse(
        this.generation,
        this.scope,
        props as Props,
        use,
        (type) => this.bodies.instrumented(type),
        this.createSupplied,
        this.readInvocation,
      ),
    );
  }
}
