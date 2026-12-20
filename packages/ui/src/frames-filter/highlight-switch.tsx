/**
 * The Highlight components switch of the Frames filter: its glyph and name,
 * then a drawn track under a transparent native switch, and the description
 * that assistive technology reads. While highlighting is unavailable, the
 * switch is disabled and its tooltip and description name why.
 */

import type { Ref } from "react";

import { CanvasIcon } from "../icons/canvas-icons.js";
import { useKeyTooltip, type KeyHints } from "../key-tooltip/key-tooltip.js";

import type { FramesFilterControl, FramesHighlight } from "./frames-filter.js";

/** The switch's name. */
const NAME = "Highlight components";

/** What the switch describes while highlighting is available. */
const HIGHLIGHT_DESCRIPTION =
  "Inspect component regions and their supplied props.";

export function HighlightSwitch({
  descriptionId,
  highlight,
  highlightRef,
  keyHints,
  onHighlight,
}: {
  descriptionId: string;
  highlight: FramesHighlight | undefined;
  highlightRef: Ref<HTMLInputElement> | undefined;
  keyHints: KeyHints<FramesFilterControl> | undefined;
  onHighlight: (() => void) | undefined;
}) {
  const available = highlight?.available === true;
  const reason = available ? undefined : highlight?.reason;
  // A reason has no other visible place, so its tooltip shows also without
  // a key.
  const hint = useKeyTooltip({
    keys: keyHints?.keys.highlight,
    label: reason ?? NAME,
    named: reason === undefined,
    platform: keyHints?.platform,
  });
  return (
    <>
      <label {...hint.anchor} className="mbk-frames-switch mbk-reset">
        <CanvasIcon name="highlight" size={14} />
        <span className="mbk-frames-switch-name mbk-reset">{NAME}</span>
        <input
          aria-describedby={descriptionId}
          aria-keyshortcuts={hint.keyShortcuts}
          checked={available && highlight?.active === true}
          className="mbk-reset"
          data-workspace-highlight=""
          disabled={!available}
          onChange={() => onHighlight?.()}
          ref={highlightRef}
          role="switch"
          type="checkbox"
        />
        <span aria-hidden="true" className="mbk-frames-track mbk-reset" />
      </label>
      {hint.tooltip}
      <span className="mbk-frames-description mbk-reset" id={descriptionId}>
        {reason ?? HIGHLIGHT_DESCRIPTION}
      </span>
    </>
  );
}
