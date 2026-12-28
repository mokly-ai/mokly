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

/**
 * The marker helpers. Each reads a prop outside `withAuthoringErrors`, because
 * a getter's error is the author's, and only once the checks before it passed.
 */
export function markerHelpers(runtime: AuthoringRuntime) {
  function ReviewIgnoreScope(props: ReviewIgnoreScopeProps): ReactNode {
    const { enabled } = props;
    withAuthoringErrors(() => {
      if (typeof enabled !== "boolean")
        throw new Error("ReviewIgnoreScope.enabled must be boolean");
    });
    const { children } = props;
    return runtime.react.createElement(
      runtime.contexts.ignore.Provider,
      { value: enabled },
      children,
    );
  }
  function ReviewIgnore(props: ReviewIgnoreProps): ReactNode {
    const { id } = props;
    withAuthoringErrors(() => {
      if (typeof id !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))
        throw new Error("ReviewIgnore.id must be lowercase kebab-case");
    });
    const { materialKey } = props;
    const markers = withAuthoringErrors(() => {
      if (
        materialKey !== undefined &&
        (typeof materialKey !== "string" || !/^[a-f0-9]{64}$/.test(materialKey))
      )
        throw new Error("ReviewIgnore.materialKey must be a SHA-256 digest");
      const enabled = runtime.react.useContext(runtime.contexts.ignore);
      if (!enabled) return undefined;
      return runtime
        .session()
        .boundaries(
          `mokly-ignore:start id="${id}"${materialKey ? ` key="${materialKey}"` : ""}`,
          `mokly-ignore:end id="${id}"`,
        );
    });
    const { children } = props;
    if (!markers) return children;
    const [start, end] = markers;
    return runtime.react.createElement(
      runtime.react.Fragment,
      null,
      start,
      children,
      end,
    );
  }
  return { ReviewIgnoreScope, ReviewIgnore };
}
