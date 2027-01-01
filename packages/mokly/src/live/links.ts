import { Fragment, createElement, isValidElement } from "react";
import type { ReactNode } from "react";

import type { MockLinkProps } from "../authoring/links.js";

import { controlRoot } from "./link-controls.js";
import { mockLink } from "./link-values.js";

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
  return controlRoot(children, href);
}
