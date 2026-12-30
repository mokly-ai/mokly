import { ToneLabel } from "../../../components/button-parts";
import {
  pricingThread,
  threadCopy,
  threadStartingPath,
} from "../../../fixtures/threads";
import { useMockupRenderContext } from "../../../render-context";
import { AgentGlyph } from "../agent-icons";
import { Action } from "../page-parts";

/** Create thread in the foot of the New thread box, in each state of the box. */

const copy = threadCopy.box;

/**
 * What stands around the box's message:
 *
 * - `ready` and `blank`: Create thread waits disabled while both the title
 *   and the message are blank, or while an attachment holds the message.
 * - `creating`: the write runs, and both fields keep their text, disabled.
 * - `failed`: GitHub refused the new branch.
 * - `no-start`: the start branch is gone, so the same create cannot pass and
 *   Create thread keeps its label.
 * - `limit`: the workspace's two running turns refuse the first message.
 * - `paused`: the operator pauses agent messages, which a line over the
 *   message says, and the title alone still creates the thread.
 * - `spent` and `no-login`: no message can start a turn, so the notice takes
 *   its place, and the title alone still creates the thread.
 * - `sign-in`: no branch can be made with the reader's GitHub token, so the
 *   notice takes the whole box.
 */
export type BoxState =
  | "ready"
  | "blank"
  | "creating"
  | "failed"
  | "no-start"
  | "limit"
  | "paused"
  | "spent"
  | "no-login"
  | "sign-in";

/** The states whose Create thread leads to the drawing of the new thread. */
const leading: readonly BoxState[] = ["ready", "paused", "spent", "no-login"];

/** Create thread, the box's one filled action, with its Enter glyph. */
export function Create({
  state,
  message,
  files = false,
}: {
  state: BoxState;
  message: boolean;
  /**
   * Whether files or a context go with the message, which the drawing of the
   * started thread does not hold, so Create thread leads nowhere.
   */
  files?: boolean;
}) {
  const { viewport } = useMockupRenderContext();
  if (state === "creating")
    return (
      <Action
        instance="new-thread-create"
        label={copy.creating}
        tone="primary"
        size="sm"
        busy={copy.creatingHeard}
      />
    );
  const again = state === "failed" || state === "limit";
  // A phone's foot has room for one word beside its other controls.
  const label = again
    ? threadCopy.retry
    : viewport === "mobile"
      ? copy.createShort
      : copy.create;
  return (
    <Action
      instance="new-thread-create"
      label={label}
      {...(label === copy.createShort ? { whole: copy.create } : {})}
      tone="primary"
      size="sm"
      {...(state === "blank" ? { disabled: true } : {})}
      {...(leading.includes(state) && !files
        ? { to: message ? threadStartingPath : pricingThread.to }
        : {})}
      content={
        <span className="fo-message-box-send">
          <ToneLabel label={label} tone="primary" size="sm" />
          <AgentGlyph name="enter" size={14} />
        </span>
      }
    />
  );
}
