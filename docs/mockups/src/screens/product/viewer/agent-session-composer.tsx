import { agentCopy } from "../../../fixtures/agent-copy";
import { sessionChoices } from "../../../fixtures/agent-models";
import type { ModelChoice } from "../../../fixtures/agent-models";
import { Action } from "../page-parts";

import { ComposerFrame, MessageField } from "./agent-composer";
import type { ClipState, MenuState } from "./agent-composer";
import { useSessionAgent } from "./agent-session-agent";

/**
 * The reader's own composer of the Agent tab, in the shared frame and
 * controls of `agent-composer.tsx`.
 */

const copy = agentCopy.composer;

/** What the composer's controls can do. */
export interface ComposerState {
  /** A turn runs: the field steers it, and Stop stands beside Send. */
  working?: boolean;
  /** What the field holds, such as a message that a refusal kept. */
  value?: string;
  /** The clip of the drawing that draws its popover. */
  clip?: ClipState;
  /** The model menu of the drawing that draws the open menu. */
  menu?: MenuState;
  /**
   * The choice that the model menu's face shows, from the model list: by
   * default the choice of a session of the session's agent.
   */
  choice?: ModelChoice;
  /**
   * Whether a refusal that the same send can pass stands around the
   * composer, so that Send reads Try again, as the Write failure rule asks.
   */
  retry?: boolean;
  /**
   * Whether Send follows the field's text, as the app's Send does: disabled
   * while the field is blank, unless it reads Try again. The mockup check
   * lets only a drawing of an empty or a loading state, or of a read that
   * runs, draw a disabled action. So only those drawings and the limit
   * refusal, whose field keeps the message, set it. Every other drawing keeps
   * Send enabled beside its blank field until the check accepts a disabled
   * Send at rest.
   */
  sendFollowsText?: boolean;
}

/**
 * Whether Send can send: the field holds text that is not blank, or Send
 * reads Try again, which sends the kept messages again.
 */
function canSend(value: string, retry: boolean): boolean {
  return retry || value.trim() !== "";
}

/**
 * The composer under the log: the field, "Message Claude", or "Steer Claude
 * while it works" while a turn runs, each with the session's agent, over the
 * foot with the clip, the model menu, whose face shows the session's choice,
 * Stop while a turn runs, and Send, an up arrow, which reads Try again
 * after a refusal that the same send can pass. A message during a turn
 * steers it, so the field stays open while the agent works. Under the log
 * the composer keeps the panel's inset, and inside a refusal that keeps the
 * inset, `box` draws its box alone.
 */
export function SessionComposer({
  working = false,
  value = "",
  clip,
  menu,
  choice,
  retry = false,
  sendFollowsText = false,
  frame = "panel",
}: ComposerState & { frame?: "panel" | "box" }) {
  const blocked = sendFollowsText && !canSend(value, retry);
  const agent = useSessionAgent();
  return (
    <ComposerFrame
      prefix="agent"
      frame={frame}
      field={
        <MessageField
          instance="agent-message"
          labelId="mkc-agent-message-label"
          name={working ? copy.steer(agent) : copy.field(agent)}
          rows={2}
          value={value}
        />
      }
      {...(clip === undefined ? {} : { clip })}
      choice={choice ?? sessionChoices[agent]}
      {...(menu === undefined ? {} : { menu })}
      end={
        <>
          {working && (
            <Action
              instance="agent-stop"
              label={copy.stop}
              icon="stop"
              tone="secondary"
              size="sm"
            />
          )}
          <Action
            instance="agent-send"
            label={retry ? copy.retry : copy.send}
            icon="send"
            iconOnly
            tone="secondary"
            size="sm"
            {...(blocked ? { disabled: true } : {})}
          />
        </>
      }
    />
  );
}
