/**
 * The Props tab of a selected component that Serve can edit in place: the
 * form of its props, or how the load of its controls stands.
 */

import type { ReactNode } from "react";

import { PropsStatus } from "@mokly/ui/props-panel";

import { CONTROLS_COPY } from "./component_controls_copy.js";
import type { InstanceEditTarget } from "./component_instance_target.js";
import type { ControlTarget } from "./control_values.js";
import type { RetryFocus } from "./retry_focus.js";

/**
 * The form, or none for a component whose props the tab only lists: one that
 * the catalogue does not list, and one without a control.
 */
export function instanceControls({
  focus,
  form,
  instance,
}: {
  /** The focus of Try again, which moves to the loading status first. */
  focus: RetryFocus;
  form(key: string, target: ControlTarget): ReactNode;
  instance: InstanceEditTarget | undefined;
}): ReactNode {
  const controls = instance?.controls;
  if (!instance || !controls || controls.status === "gone") return undefined;
  if (instance.target)
    return instance.target.controlOrder.length
      ? form(instance.key, instance.target)
      : undefined;
  return (
    <PropsStatus
      focusRef={focus.status}
      onRetry={
        controls.status === "failed" ? focus.retry(controls.retry) : undefined
      }
      status={controls.status === "failed" ? "failed" : "loading"}
      wording={{
        failed: CONTROLS_COPY.loadFailed,
        loading: CONTROLS_COPY.loading,
        retry: CONTROLS_COPY.retry,
      }}
    />
  );
}
