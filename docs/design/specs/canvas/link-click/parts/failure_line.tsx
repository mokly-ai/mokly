import { TextButton } from "../../../../../../packages/ui/src/text-button/text-button.js";
import { CONTROLS_COPY } from "../../../components/controls/parts/copy.js";
import { retryHref, type PendingDetails } from "../../loading/parts/details.js";

/**
 * The copy of the failure line on the canvas: the route details carry the
 * description, the props, and the usage, so the line names all three.
 */
const FAILURE_LINE = "Description, props, and usage couldn’t be loaded.";

/**
 * One failure line with Try again after the entry's title and status: in
 * the section head on the canvas, and on a second row of the compact entry
 * bar, so that it shows while no sheet is open. It draws the shipped
 * primitives alone, an alert paragraph and the text button, because no
 * shipped component draws a failure on the canvas. Try again opens the
 * artboard that shows the details loading again.
 */
export function FailureLine({
  details,
}: {
  details: Extract<PendingDetails, { status: "failed" }>;
}) {
  return (
    <div className="cv-stage-failure">
      <p role="alert">{FAILURE_LINE}</p>
      <TextButton href={retryHref(details)}>{CONTROLS_COPY.retry}</TextButton>
    </div>
  );
}
