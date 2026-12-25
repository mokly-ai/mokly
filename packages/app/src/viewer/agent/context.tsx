import { AgentContextChip } from "@mokly/ui/agent-context";

import { AgentIcon } from "../../components/agent-icons";

import { attachmentCopy } from "./copy";
import { contextChip } from "./message-context";
import type { MessageContext } from "./message-context";

/**
 * The chip of a message's context, first in the row of chips: over the
 * composer's field with Remove, and under a sent message without it, as
 * `agent-sessions-context.md` gives it.
 */

const glyphSize = 13;

export function ContextChip({
  context,
  onRemove,
}: {
  context: MessageContext;
  onRemove?: (() => void) | undefined;
}) {
  const facts = contextChip(context);
  return (
    <AgentContextChip
      glyph={<AgentIcon name={facts.glyph} size={glyphSize} />}
      name={facts.name}
      place={facts.place}
      remove={
        onRemove && {
          label: attachmentCopy.remove(facts.name),
          glyph: <AgentIcon name="remove" size={glyphSize} />,
          onPress: onRemove,
        }
      }
    />
  );
}
