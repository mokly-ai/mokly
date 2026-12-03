import { Textarea } from "../../../entries/design/textarea.mockup";
import { agentCopy } from "../../../fixtures/agent-session";
import { Action } from "../page-parts";

import { PickedChip } from "./agent-log";

/** What the composer holds and what its controls can do. */
export interface ComposerState {
  /** The element picked on the stage for the next message. */
  picked?: string;
  /** A pick runs: the member picks an element on a frame of the stage. */
  picking?: boolean;
  /** A turn runs, so Stop takes Send's place. */
  working?: boolean;
  /** The session is not ready yet, so the field and its controls wait. */
  waiting?: boolean;
}

/**
 * The message to the agent: the field, and under it the pick control, the
 * elements picked for the message, and Send, or Stop while a turn runs. A
 * message during a turn steers it, so the field stays open while the agent
 * works. Send keeps the secondary tone, because Publish is the panel's one
 * filled action. While a pick runs, a line in the pick control's place says
 * so, with Cancel, which ends the pick; a click on a frame's element ends it
 * with its chip.
 */
export function AgentComposer({
  picked,
  picking = false,
  working = false,
  waiting = false,
}: ComposerState) {
  const copy = agentCopy.composer;
  return (
    <div className="fo-agent-composer">
      <Textarea
        moklyInstance="agent-message"
        label={copy.label}
        value=""
        placeholder={copy.placeholder}
        disabled={waiting}
      />
      <div className="fo-agent-tools">
        {picking ? (
          <span className="fo-agent-picking" role="status">
            {copy.picking}
            <Action
              instance="agent-pick-cancel"
              label={copy.cancelPick}
              tone="quiet"
              size="sm"
            />
          </span>
        ) : (
          <Action
            instance="agent-pick"
            label={copy.pick}
            icon="pick"
            iconOnly
            tone="quiet"
            size="sm"
            disabled={waiting}
          />
        )}
        {picked !== undefined && (
          <PickedChip
            component={picked}
            remove={
              <Action
                instance="agent-chip-remove"
                label={copy.remove}
                icon="close"
                iconOnly
                tone="quiet"
                size="sm"
              />
            }
          />
        )}
        <span className="fo-agent-tools-end">
          {working ? (
            <Action
              instance="agent-stop"
              label={copy.stop}
              icon="stop"
              iconOnly
              tone="secondary"
              size="sm"
            />
          ) : (
            <Action
              instance="agent-send"
              label={copy.send}
              icon="send"
              iconOnly
              tone="secondary"
              size="sm"
              disabled={waiting}
            />
          )}
        </span>
      </div>
    </div>
  );
}
