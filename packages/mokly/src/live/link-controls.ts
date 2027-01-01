import {
  Fragment,
  createContext,
  createElement,
  forwardRef,
  isValidElement,
  lazy,
  memo,
  useContext,
} from "react";
import type { ReactElement, ReactNode } from "react";

import { nativeControl, renderControl } from "./native-controls.js";

/** Anchors that hold a control whose root Mokly cannot adapt. */
export const linkControls = new WeakSet<Element>();

type Props = Record<string, unknown> & { children?: ReactNode };
type Render = (props: Props, second?: unknown) => ReactNode;
type Type = {
  name?: string;
  prototype?: { isReactComponent?: unknown; render?: () => ReactNode };
  displayName?: string;
  defaultProps?: unknown;
  $$typeof?: symbol;
  render?: (props: Props, ref: unknown) => ReactNode;
  type?: Type;
  compare?: (before: Props, after: Props) => boolean;
  _payload?: unknown;
  _init?: (payload: unknown) => Type;
};

const FORWARD_REF = Symbol.for("react.forward_ref");
const MEMO = Symbol.for("react.memo");
const LAZY = Symbol.for("react.lazy");
const CONSUMER = Symbol.for("react.consumer");
const PROVIDERS = [Symbol.for("react.context"), Symbol.for("react.provider")];
const SINGLE_CHILD = [
  Symbol.for("react.suspense"),
  Symbol.for("react.strict_mode"),
  Symbol.for("react.profiler"),
];

const ControlHref = createContext("");
const adapted = new WeakMap<object, Type | null>();

/**
 * Render a `MockLink asChild` child as the static build adapts it: the one
 * native root that the child's output produces becomes the control. Each
 * component type on the way to that root renders through an adapted type,
 * which calls the original and adapts its output.
 */
export function controlRoot(child: ReactElement, href: string): ReactNode {
  if (typeof child.type === "string") return root(child, href);
  return createElement(
    ControlHref.Provider,
    { value: href },
    root(child, href),
  );
}

function root(node: ReactNode, href: string): ReactNode {
  const element = single(node);
  if (!element) return holder(node, href);
  const type = element.type as unknown;
  const props = element.props as Props;
  const keyed = (next: Props) =>
    element.key === null ? next : { ...next, key: element.key };
  if (typeof type === "string")
    return nativeControl(element)
      ? renderControl(element, href)
      : holder(node, href);
  if (typeof type === "symbol" && SINGLE_CHILD.includes(type))
    return createElement(
      type as never,
      keyed({
        ...props,
        children: root(props.children, href),
        ...(isValidElement(props["fallback"])
          ? { fallback: root(props["fallback"], href) }
          : {}),
      }),
    );
  const kind = (type as Type | null)?.$$typeof;
  if (kind && PROVIDERS.includes(kind))
    return createElement(
      type as never,
      keyed({ ...props, children: root(props.children, href) }),
    );
  if (kind === CONSUMER && typeof props.children === "function") {
    const read = props.children as (value: unknown) => ReactNode;
    return createElement(
      type as never,
      keyed({
        ...props,
        children: ((value: unknown) =>
          root(read(value), href)) as unknown as ReactNode,
      }),
    );
  }
  const next = typeof type === "object" || typeof type === "function";
  const adaptedType = next ? adapt(type as Type) : null;
  return adaptedType
    ? createElement(adaptedType as never, keyed(props))
    : holder(node, href);
}

/** The one element of an output, through fragments and arrays. */
function single(node: ReactNode): ReactElement | undefined {
  const found: ReactElement[] = [];
  const pending: unknown[] = [node];
  while (pending.length) {
    const next = pending.pop();
    if (next === null || next === undefined || typeof next === "boolean")
      continue;
    if (typeof next === "string" && !next.trim()) continue;
    if (Array.isArray(next)) pending.push(...next);
    else if (isValidElement(next) && next.type === Fragment)
      pending.push((next.props as Props).children);
    else if (isValidElement(next)) found.push(next);
    else return undefined;
  }
  return found.length === 1 ? found[0] : undefined;
}

function adapt(type: Type): Type | null {
  const known = adapted.get(type);
  if (known !== undefined) return known;
  const made = build(type);
  if (made && made !== type) {
    const name = type.displayName ?? type.name;
    if (name) made.displayName = name;
    if (type.defaultProps !== undefined) made.defaultProps = type.defaultProps;
  }
  adapted.set(type, made);
  return made;
}

function build(type: Type): Type | null {
  const value: unknown = type;
  if (typeof value === "function" && type.prototype?.isReactComponent) {
    const Original = type as unknown as new (props: Props) => {
      render(): ReactNode;
    };
    return class extends Original {
      override render(): ReactNode {
        return createElement(AdaptedOutput, { output: super.render() });
      }
    } as unknown as Type;
  }
  if (typeof value === "function")
    return function Adapted(props: Props, second?: unknown) {
      const href = useContext(ControlHref);
      return root((value as Render)(props, second), href);
    } as unknown as Type;
  if (type.$$typeof === FORWARD_REF && type.render) {
    const render = type.render;
    return forwardRef(function Adapted(props: Props, ref) {
      const href = useContext(ControlHref);
      return root(render(props, ref), href);
    }) as unknown as Type;
  }
  if (type.$$typeof === MEMO && type.type) {
    const inner = adapt(type.type);
    return inner
      ? (memo(inner as never, type.compare) as unknown as Type)
      : null;
  }
  if (type.$$typeof === LAZY && type._init) {
    const init = type._init;
    const payload = type._payload;
    return lazy(async () => {
      for (;;) {
        try {
          const loaded = init(payload);
          return { default: (adapt(loaded) ?? loaded) as never };
        } catch (pending) {
          const wait = (pending as { then?: unknown } | null)?.then;
          if (typeof wait !== "function") throw pending;
          await new Promise((settle) =>
            (wait as (done: () => void, failed: () => void) => void).call(
              pending,
              () => settle(undefined),
              () => settle(undefined),
            ),
          );
        }
      }
    }) as unknown as Type;
  }
  return null;
}

function AdaptedOutput({ output }: { output: ReactNode }): ReactNode {
  return root(output, useContext(ControlHref));
}

/** The control as a native anchor around an output with no one native root. */
function holder(output: ReactNode, href: string): ReactNode {
  return createElement(
    "a",
    {
      href,
      style: {
        color: "inherit",
        textDecoration: "inherit",
        display: "inline-block",
      },
      ref: (element: HTMLAnchorElement | null) => {
        if (element) linkControls.add(element);
      },
    },
    createElement(
      "span",
      { inert: true, style: { display: "contents" } },
      output,
    ),
  );
}
