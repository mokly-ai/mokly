import { AgentComposerAttachments } from "@mokly/ui/agent-composer";
import { AgentContextChip } from "@mokly/ui/agent-context";
import { AgentPromptAttachments } from "@mokly/ui/agent-log";

import { AgentIcon } from "../../components/agent-icons";

import { contextCopy } from "./copy";
import { contextChip } from "./message-context";
import type { MessageContext } from "./message-context";
import type { MessageContextState } from "./use-message-context";

/**
 * The chip of a message's context, first in the row of chips: over the
 * composer's field with Remove, and under a sent message without it, as
 * `agent-sessions-context.md` gives it.
 */

const glyphSize = 13;

function Chip({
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
          label: contextCopy.remove(facts.name),
          glyph: <AgentIcon name="remove" size={glyphSize} />,
          onPress: onRemove,
        }
      }
    />
  );
}

/** The composer's row of chips, with the context's chip and its Remove. */
export function ComposerContext({
  context,
  onRemove,
}: {
  context: MessageContext;
  onRemove: () => void;
}) {
  return (
    <AgentComposerAttachments
      attachments={[]}
      label={contextCopy.list}
      lead={<Chip context={context} onRemove={onRemove} />}
      removeGlyph={<AgentIcon name="remove" size={glyphSize} />}
      retryGlyph={null}
    />
  );
}

/**
 * The composer's row of chips while the stage gives a context, or nothing,
 * for the composer's attachments slot.
 */
export function composerContext(state: MessageContextState | undefined) {
  const context = state?.context;
  return state && context !== undefined ? (
    <ComposerContext context={context} onRemove={state.remove} />
  ) : undefined;
}

/** The chip under a sent message with a context. */
export function SentContext({ context }: { context: MessageContext | null }) {
  if (context === null) return null;
  return (
    <AgentPromptAttachments
      attachments={[]}
      label={contextCopy.list}
      lead={<Chip context={context} />}
    />
  );
}
