import type { ReactNode } from "react";

import { withAuthoringErrors } from "./errors.js";
import type { AuthoringRuntime } from "./runtime.js";

export interface ReviewIgnoreProps {
  children?: ReactNode;
  id: string;
  materialKey?: string;
}
export interface ReviewIgnoreScopeProps {
  children?: ReactNode;
  enabled: boolean;
}

export function markerHelpers(runtime: AuthoringRuntime) {
  function ReviewIgnoreScope(props: ReviewIgnoreScopeProps): ReactNode {
    return withAuthoringErrors(() => {
      if (typeof props.enabled !== "boolean")
        throw new Error("ReviewIgnoreScope.enabled must be boolean");
      return runtime.react.createElement(
        runtime.contexts.ignore.Provider,
        { value: props.enabled },
        props.children,
      );
    });
  }
  function ReviewIgnore(props: ReviewIgnoreProps): ReactNode {
    return withAuthoringErrors(() => {
      if (
        typeof props.id !== "string" ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(props.id)
      )
        throw new Error("ReviewIgnore.id must be lowercase kebab-case");
      if (
        props.materialKey !== undefined &&
        (typeof props.materialKey !== "string" ||
          !/^[a-f0-9]{64}$/.test(props.materialKey))
      )
        throw new Error("ReviewIgnore.materialKey must be a SHA-256 digest");
      const enabled = runtime.react.useContext(runtime.contexts.ignore);
      if (!enabled) return props.children;
      const session = runtime.session();
      const [start, end] = session.boundaries(
        `mokly-ignore:start id="${props.id}"${props.materialKey ? ` key="${props.materialKey}"` : ""}`,
        `mokly-ignore:end id="${props.id}"`,
      );
      return runtime.react.createElement(
        runtime.react.Fragment,
        null,
        start,
        props.children,
        end,
      );
    });
  }
  return { ReviewIgnoreScope, ReviewIgnore };
}
