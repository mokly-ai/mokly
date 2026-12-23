import { agentCopy } from "../../../fixtures/agent-copy";
import { Action } from "../page-parts";

import { holdsSend } from "./agent-attachment-chips";
import { ComposerFrame, MessageField } from "./agent-composer";
import type { ComposerAttachments, MenuState } from "./agent-composer";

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
  /** The drawing that a press on the clip leads to. */
  clip?: string;
  /**
   * The chips of the message's attachments and the drop zone. A drawing
   * with chips draws Send as the app does: disabled while the field is
   * blank or while a chip holds the send, so only a drawing that the check
   * lets draw a disabled Send holds such a chip or a blank field.
   */
  attachments?: ComposerAttachments;
  /** The model menu of the drawing that draws the open menu. */
  menu?: MenuState;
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
  /**
   * Whether Send is off while the operator pauses agent messages, whatever
   * the field holds. The field keeps the reader's draft.
   */
  held?: boolean;
}

/**
 * Whether Send can send: the field holds text that is not blank, or Send
 * reads Try again, which sends the kept messages again.
 */
function canSend(value: string, retry: boolean): boolean {
  return retry || value.trim() !== "";
}

/**
 * The composer under the log: the chips of its attachments over the field,
 * "Message Claude", or "Steer Claude while it works" while a turn runs, over
 * the foot with the clip, the model menu, Stop while a turn runs, and Send,
 * an up arrow, which reads Try again after a refusal that the same send can
 * pass, and waits for the uploads of its chips. A message during a turn
 * steers it, so the field stays open while the agent works. Under the log
 * the composer keeps the panel's inset, and inside a refusal that keeps the
 * inset, `box` draws its box alone.
 */
export function SessionComposer({
  working = false,
  value = "",
  clip,
  menu,
  attachments,
  retry = false,
  sendFollowsText = false,
  held = false,
  frame = "panel",
}: ComposerState & { frame?: "panel" | "box" }) {
  const chips = attachments?.chips ?? [];
  const blocked =
    held ||
    ((sendFollowsText || chips.length > 0) &&
      (!canSend(value, retry) || holdsSend(chips)));
  return (
    <ComposerFrame
      prefix="agent"
      frame={frame}
      field={
        <MessageField
          instance="agent-message"
          labelId="mkc-agent-message-label"
          name={working ? copy.steer : copy.field}
          rows={2}
          value={value}
        />
      }
      {...(clip === undefined ? {} : { clip })}
      {...(menu === undefined ? {} : { menu })}
      {...(attachments === undefined ? {} : { attachments })}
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
