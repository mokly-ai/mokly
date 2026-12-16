import { useCallback } from "react";

import { agentLabels } from "../../api/labels";
import type { LoginAgent } from "../../api/types";
import { Action } from "../../components/action";
import { SettingsModal } from "../modal";
import { alwaysSendable, useWrite } from "../write";

/**
 * What assistive technology hears while Remove's write runs, a whole literal
 * for each agent, as the label comparison of the catalogue reads it.
 */
const removingHeard = {
  claude: "Removing Claude login",
  codex: "Removing Codex login",
} as const satisfies Record<LoginAgent, string>;

/**
 * Removing one agent's login, asked over its row, as every other Remove of the
 * settings dialog is. A removed login ends each turn that runs on it, so the
 * one line names that consequence for the reader to agree to. It names no
 * login that serves next, because the product's copy narrates no fallback.
 * Remove says what it is doing while it works, so the operation is named to
 * assistive technology alone rather than said twice on screen, and Cancel
 * waits disabled, so neither decision is pressed a second time.
 */
export function RemoveLogin({
  agent,
  whose,
  remove,
  onClose,
  onRemoved,
}: {
  /** The agent whose login it is, which the question names. */
  agent: LoginAgent;
  /** Whose login it is: "your", or the workspace's name with its possessive. */
  whose: string;
  remove: () => Promise<unknown>;
  onClose: () => void;
  onRemoved: () => void;
}) {
  const removal = useWrite(
    useCallback(() => {
      onClose();
      onRemoved();
    }, [onClose, onRemoved]),
    alwaysSendable,
  );
  return (
    <SettingsModal
      title={"Remove " + whose + " " + agentLabels[agent] + " login?"}
      onClose={onClose}
      dismissible={!removal.working}
      testID="remove-agent-login-modal"
    >
      <span className="fo-note-detail">Turns that run on it stop.</span>
      {removal.around(
        <div className="review-inline">
          <Action
            label={removal.label("Remove", "Removing…")}
            tone="danger"
            size="md"
            write={removal}
            operation={removingHeard[agent]}
            onPress={() => void removal.run(remove)}
            testID="confirm-remove-agent-login"
          />
          <Action
            label="Cancel"
            tone="quiet"
            size="md"
            disabled={removal.working}
            onPress={onClose}
            testID="cancel-remove-agent-login"
          />
        </div>,
      )}
    </SettingsModal>
  );
}
