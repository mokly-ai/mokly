import { Fragment, createElement, isValidElement } from "react";
import type { ReactElement, ReactNode } from "react";

import type { MockLinkProps } from "../authoring/links.js";

import { mockLink } from "./link-values.js";

export const linkControls = new WeakSet<Element>();

export function MockLink(props: MockLinkProps): ReactNode {
  const { to, fragment, asChild, children, ...attributes } = props;
  const href = mockLink(to, fragment);
  if (asChild === undefined || asChild === false)
    return createElement("a", { ...attributes, href }, children);
  if (
    asChild !== true ||
    Object.keys(attributes).length ||
    !isValidElement(children) ||
    children.type === Fragment
  )
    throw new Error(
      "MockLink asChild requires one child and no link attributes",
    );
  if (nativeControl(children)) return renderControl(children, href);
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
      children,
    ),
  );
}

type NativeControl = ReactElement<
  {
    children?: ReactNode;
    disabled?: boolean;
    "aria-disabled"?: boolean | "true" | "false";
    "aria-busy"?: boolean | "true" | "false";
    inert?: boolean;
    role?: string;
    type?: string;
    href?: string;
    form?: string;
    formAction?: unknown;
    formEncType?: string;
    formMethod?: string;
    formNoValidate?: boolean;
    formTarget?: string;
    name?: string;
    value?: unknown;
  },
  string
>;

function nativeControl(child: ReactElement): child is NativeControl {
  return ["a", "button", "div", "span"].some((tag) => child.type === tag);
}

function renderControl(child: NativeControl, href: string): ReactNode {
  const { attributes, content, inactive } = controlProps(child);
  return inactive
    ? createElement(
        child.type,
        {
          ...attributes,
          ...(child.type === "button" ? { type: "button" } : {}),
          "data-nav-href": href,
        },
        content,
      )
    : createElement(
        "a",
        { ...attributes, href, "data-mokly-link-control": child.type },
        content,
      );
}

function controlProps(child: NativeControl) {
  const {
    children: content,
    disabled,
    form: _form,
    formAction: _action,
    formEncType: _encoding,
    formMethod: _method,
    formNoValidate: _validate,
    formTarget: _target,
    href: _href,
    type,
    role,
    name,
    value,
    ...rest
  } = child.props;
  const inactive =
    disabled ||
    rest.inert ||
    rest["aria-disabled"] === "true" ||
    rest["aria-disabled"] === true ||
    rest["aria-busy"] === "true" ||
    rest["aria-busy"] === true;
  const attributes = {
    ...rest,
    ...(child.type !== "button" ? { name, value } : {}),
    ...(child.type !== "button" && type ? { type } : {}),
    ...(role && (role !== "button" || inactive) ? { role } : {}),
    ...(inactive && disabled ? { disabled } : {}),
  };
  return { attributes, content, inactive };
}
