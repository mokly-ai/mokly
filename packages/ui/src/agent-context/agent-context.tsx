/**
 * The chip of a message's context in the Agent tab: what the reader looked
 * at when they wrote the message, which goes to the agent with it. The chip
 * names the most specific part of the context, such as a selected element,
 * with its place, such as the screen that holds it. In the composer it ends
 * with Remove, which leaves the context out of the message. Under a sent
 * message it has no control. The host gives every word and glyph.
 *
 * `look` draws the chip as a compact pill, or with the face of an
 * attachment chip: a tile with the glyph, then the name over its place.
 */

import type { ReactNode } from "react";

import { AttachmentFace } from "../agent-attachment/agent-attachment.js";
import { AgentGlyph } from "../agent-shared/agent-shared.js";

/** Remove of a chip in the composer. */
export interface AgentContextRemove {
  /** The accessible name and tooltip, such as "Remove button.hero-action". */
  label: string;
  /** The host's glyph, such as a cross. */
  glyph: ReactNode;
  onPress?: (() => void) | undefined;
}

export function AgentContextChip({
  glyph,
  look = "pill",
  name,
  place,
  remove,
}: {
  /** The host's glyph of what the chip names: an element, an instance or a screen. */
  glyph: ReactNode;
  look?: "pill" | "face";
  /** What the chip names, such as `button.hero-action`. */
  name: string;
  /** Where it is, such as "in Home" for the pill or "Home · Desktop" for the face. */
  place: string;
  remove?: AgentContextRemove | undefined;
}) {
  const control = remove && (
    <button
      aria-label={remove.label}
      className="mbk-agent-attachment-control mbk-reset"
      onClick={remove.onPress}
      title={remove.label}
      type="button"
    >
      <AgentGlyph>{remove.glyph}</AgentGlyph>
    </button>
  );
  if (look === "face")
    return (
      <span className="mbk-agent-attachment mbk-agent-context-face mbk-reset">
        <AttachmentFace detail={place} glyph={glyph} name={name} />
        {control}
      </span>
    );
  return (
    <span className="mbk-agent-context mbk-reset">
      <AgentGlyph>{glyph}</AgentGlyph>
      <span className="mbk-agent-context-name mbk-reset">{name}</span>
      <span className="mbk-agent-context-place mbk-reset">{place}</span>
      {control}
    </span>
  );
}
