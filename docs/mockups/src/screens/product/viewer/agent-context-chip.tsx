import { AgentContextChip } from "@mokly/ui/agent-context";

import { contextCopy, contexts } from "../../../fixtures/agent-context";
import type { ContextName } from "../../../fixtures/agent-context";
import { AgentGlyph } from "../agent-icons";

/**
 * The chip of a message's context, in the package's part with the panel's
 * glyphs and words: in the composer with Remove, and under a sent message
 * without it. `look` draws the compact pill or the attachment chip's face,
 * the two looks that Cal chooses between.
 */

/** The look of the chip. */
export type ContextLook = "pill" | "face";

/** A drawn context chip: which context, in which look. */
export interface ContextDraw {
  context: ContextName;
  look?: ContextLook;
}

export function ContextChip({
  draw,
  removable,
}: {
  draw: ContextDraw;
  /** Whether the chip ends with Remove, as in the composer. */
  removable: boolean;
}) {
  const fact = contexts[draw.context];
  const look = draw.look ?? "pill";
  return (
    <AgentContextChip
      glyph={<AgentGlyph name={fact.kind} size={look === "face" ? 16 : 13} />}
      look={look}
      name={fact.name}
      place={look === "face" ? fact.facePlace : fact.pillPlace}
      remove={
        removable
          ? {
              label: contextCopy.remove(fact.name),
              glyph: <AgentGlyph name="remove" size={13} />,
            }
          : undefined
      }
    />
  );
}
