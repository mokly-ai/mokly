import { useCallback } from "react";

import { Action } from "../../components/action";
import { SettingsModal } from "../modal";
import { alwaysSendable, useWrite } from "../write";

/**
 * Removing Claude's login, asked over its row, as every other Remove of the
 * settings dialog is. A removed login ends each turn that runs on it, so the
 * one line names that consequence for the reader to agree to. It names no
 * login that serves next, because the product's copy narrates no fallback.
 * Remove says what it is doing while it works, so the operation is named to
 * assistive technology alone rather than said twice on screen, and Cancel
 * waits disabled, so neither decision is pressed a second time.
 */
export function RemoveLogin({
  whose,
  remove,
  onClose,
  onRemoved,
}: {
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
      title={"Remove " + whose + " Claude login?"}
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
            operation="Removing Claude login"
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
