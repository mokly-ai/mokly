/**
 * The head of a use case's step that shows several frames, one for each
 * view, above the labels of those frames: the step's number in a dark tag,
 * its title as the link that opens the step's screen, with a chevron, and
 * its description, which reads muted below. It keeps its size at every zoom,
 * and a line too long for the step's frames ends in an ellipsis.
 */

import { FrameName, StepTag, type CanvasFrameLink } from "./frame-label.js";

export function CanvasStepHead({
  description,
  link,
  step,
  title,
}: {
  description?: string | undefined;
  /** The link that the title is, which opens the step's screen. */
  link: CanvasFrameLink;
  /** The step's number, from 1. */
  step: number;
  title: string;
}) {
  return (
    <div className="mbk-canvas-step-head mbk-reset">
      <div className="mbk-canvas-step-title mbk-reset">
        <StepTag step={step} />
        <FrameName label={title} link={link} />
      </div>
      {description ? (
        <p className="mbk-canvas-step-description mbk-reset">{description}</p>
      ) : null}
    </div>
  );
}
