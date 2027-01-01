import { createElement } from "react";
import type { ReactElement, ReactNode } from "react";

/**
 * A native control root under the static adaptation: an active control
 * becomes one anchor, and an inactive one keeps its element.
 */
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

export function nativeControl(child: ReactElement): child is NativeControl {
  return ["a", "button", "div", "span"].some((tag) => child.type === tag);
}

export function renderControl(child: NativeControl, href: string): ReactNode {
  const { attributes, content, inactive } = controlProps(child);
  return inactive
    ? createElement(
        child.type,
        {
          ...attributes,
          ...(child.key === null ? {} : { key: child.key }),
          ...(child.type === "button" ? { type: "button" } : {}),
          "data-nav-href": href,
        },
        content,
      )
    : createElement(
        "a",
        {
          ...attributes,
          ...(child.key === null ? {} : { key: child.key }),
          href,
          "data-mokly-link-control": child.type,
        },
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
