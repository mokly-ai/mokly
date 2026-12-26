import { mockLink } from "@mokly/mokly";

import { ChangeStepper } from "../../../../../packages/ui/src/change-stepper/change-stepper.js";

import type { ChangeStepperProps } from "./change-stepper.js";

/**
 * The shipped change stepper on the canvas, left of the zoom pill: where the
 * shown entry stands among the entries that the Changes filter lists, then
 * Previous change and Next change. The first change has no previous one and
 * the last no next one, so that step is a disabled button. A static artboard
 * runs no script, so a step links to the artboard that shows its entry, and
 * a step without one is a picture of itself.
 */
export function ChangeStepperView({
  nextDestination,
  position,
  previousDestination,
  total,
}: ChangeStepperProps) {
  return (
    <ChangeStepper
      nextHref={
        nextDestination === undefined ? undefined : mockLink(nextDestination)
      }
      position={position}
      previousHref={
        previousDestination === undefined
          ? undefined
          : mockLink(previousDestination)
      }
      total={total}
    />
  );
}
