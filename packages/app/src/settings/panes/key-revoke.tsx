import { useCallback } from "react";

import type { ApiKey } from "../../api/types";
import { Action } from "../../components/action";
import { SettingsModal } from "../modal";
import { alwaysSendable, useWrite } from "../write";

/**
 * Revoking asked over the row it belongs to, so the reader keeps sight of
 * which key they are answering for. While the write runs, Revoke key carries
 * the wait and Keep key waits disabled. A revoked key stops working at once
 * and leaves the list.
 */
export function KeyRevokeModal({
  apiKey,
  revoke,
  onClose,
  onRevoked,
}: {
  apiKey: ApiKey;
  revoke: (keyId: string) => Promise<void>;
  onClose: () => void;
  onRevoked: () => void;
}) {
  const write = useWrite(
    useCallback(() => {
      onClose();
      onRevoked();
    }, [onClose, onRevoked]),
    alwaysSendable,
  );
  return (
    <SettingsModal
      title={"Revoke " + apiKey.name + "?"}
      onClose={onClose}
      dismissible={!write.working}
      testID="revoke-key-modal"
    >
      <span className="fo-note-detail">
        Anything that uses this key stops working.
      </span>
      {write.around(
        <div className="review-inline">
          <Action
            label={write.label("Revoke key", "Revoking…")}
            tone="danger"
            size="md"
            write={write}
            operation="Revoking key"
            onPress={() => void write.run(() => revoke(apiKey.id))}
            testID="confirm-revoke"
          />
          <Action
            label="Keep key"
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
