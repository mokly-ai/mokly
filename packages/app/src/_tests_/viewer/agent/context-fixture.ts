import type { MessageContextState } from "../../../viewer/agent/use-message-context";

/** A stage that gives no context: no chip, and no `context` in a send. */
export const noContext: MessageContextState = {
  context: undefined,
  remove: () => undefined,
  sent: () => undefined,
  onStageView: () => undefined,
  onStageSelection: () => undefined,
};
