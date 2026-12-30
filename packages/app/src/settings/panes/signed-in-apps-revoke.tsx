import { useCallback } from "react";

import { loginClient } from "../../api/oauth_clients";
import { outsideLogin } from "../../api/outside_clients";
import type { OAuthLogin } from "../../api/types";
import { Action } from "../../components/action";
import { revokeLogin } from "../../data/oauth";
import { SettingsModal } from "../modal";
import { alwaysSendable, useWrite } from "../write";

/**
 * Revoking asked over the row it belongs to, so the reader keeps sight of
 * which app on which device they are answering for. The danger control names
 * the app it signs out. Revoking the sign-in that this app runs on signs the
 * reader out of this app, so the question says that instead. An outside app
 * comes back only when the reader connects it again. While the write
 * runs, the danger control carries the wait and Keep signed in waits disabled.
 */
export function RevokeLogin({
  login,
  name,
  onClose,
  onRevoked,
}: {
  login: OAuthLogin;
  /** What the row is called. */
  name: string;
  onClose: () => void;
  onRevoked: () => void;
}) {
  const client = loginClient(login);
  const write = useWrite(
    useCallback(() => {
      onClose();
      onRevoked();
    }, [onClose, onRevoked]),
    alwaysSendable,
  );
  return (
    <SettingsModal
      title={"Revoke " + name + "?"}
      onClose={onClose}
      dismissible={!write.working}
      testID="revoke-login-modal"
    >
      <span className="fo-note-detail">
        {login.current
          ? "This signs you out of this app."
          : outsideLogin(login)
            ? "It stops working until you connect it again."
            : "It stops working until you sign it in again."}
      </span>
      {write.around(
        <div className="review-inline">
          <Action
            label={write.label(client.revoke, "Revoking…")}
            tone="danger"
            size="md"
            write={write}
            operation={client.revoking}
            onPress={() => void write.run(() => revokeLogin(login.id))}
            testID="confirm-revoke"
          />
          <Action
            label="Keep signed in"
            tone="quiet"
            size="md"
            disabled={write.working}
            onPress={onClose}
          />
        </div>,
      )}
    </SettingsModal>
  );
}
