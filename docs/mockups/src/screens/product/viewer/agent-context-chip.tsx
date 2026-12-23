import { AgentContextChip } from "@mokly/ui/agent-context";

import { contextCopy, contexts } from "../../../fixtures/agent-context";
import type { ContextName } from "../../../fixtures/agent-context";
import { AgentGlyph } from "../agent-icons";

/**
 * The chip of a message's context, in the package's part with the panel's
 * glyphs and words: in the composer with Remove, and under a sent message
 * without it.
 */

/** A drawn context chip: which context. */
export interface ContextDraw {
  context: ContextName;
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
  return (
    <AgentContextChip
      glyph={<AgentGlyph name={fact.kind} size={13} />}
      name={fact.name}
      place={fact.place}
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
