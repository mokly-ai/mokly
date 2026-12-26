/**
 * The change stepper on the canvas: a raised group named Changes, left of
 * the zoom pill, that reads where the shown entry stands among the entries
 * that the Changes filter lists, then Previous change and Next change, which
 * open the entry before and after it. The host gives the place, the count,
 * and the address of each step. Hovering a step shows its name. In the
 * compact layout the stepper stands above the dock.
 */

import { CanvasIcon } from "../icons/canvas-icons.js";
import { useKeyTooltip } from "../key-tooltip/key-tooltip.js";

/** The direction of a step, which its stylesheet reads to turn the glyph. */
type StepDirection = "next" | "previous";

/**
 * One step. A step at an end of the list is a disabled button, also when the
 * host gives it an address. Otherwise a step with an address is a link, and a
 * step without one is a picture of itself, which only a static depiction
 * draws. The glyph points down, and the stylesheet turns Previous change's
 * glyph upside down.
 */
function Step({
  direction,
  end,
  href,
  label,
}: {
  direction: StepDirection;
  end: boolean;
  href: string | undefined;
  label: string;
}) {
  const hint = useKeyTooltip({
    control: direction,
    keyHints: undefined,
    label,
  });
  const icon = <CanvasIcon name="chevron" size={15} />;
  if (end)
    return (
      <>
        <button
          {...hint.anchor}
          aria-label={label}
          className="mbk-change-stepper-step mbk-reset"
          data-change-step={direction}
          disabled
          type="button"
        >
          {icon}
        </button>
        {hint.tooltip}
      </>
    );
  if (href === undefined)
    return (
      <span
        aria-label={label}
        className="mbk-change-stepper-step mbk-reset"
        data-change-step={direction}
        role="img"
      >
        {icon}
      </span>
    );
  return (
    <>
      <a
        {...hint.anchor}
        aria-label={label}
        className="mbk-change-stepper-step mbk-reset"
        data-change-step={direction}
        href={href}
      >
        {icon}
      </a>
      {hint.tooltip}
    </>
  );
}

export function ChangeStepper({
  nextHref,
  position,
  previousHref,
  total,
}: {
  /** The shown entry's place among the entries that the Changes filter lists, from 1. */
  position: number;
  /** How many entries the Changes filter lists. */
  total: number;
  /** The address of the change before the shown one. */
  previousHref?: string | undefined;
  /** The address of the change after the shown one. */
  nextHref?: string | undefined;
}) {
  return (
    <div className="mbk-change-stepper-place mbk-reset">
      <div
        aria-label="Changes"
        className="mbk-change-stepper mbk-reset"
        data-change-stepper=""
        role="group"
      >
        <span className="mbk-change-stepper-count mbk-reset">
          {`Change ${position} of ${total}`}
        </span>
        <span className="mbk-change-stepper-steps mbk-reset">
          <Step
            direction="previous"
            end={position <= 1}
            href={previousHref}
            label="Previous change"
          />
          <Step
            direction="next"
            end={position >= total}
            href={nextHref}
            label="Next change"
          />
        </span>
      </div>
    </div>
  );
}
