import { useCallback } from "react";

import type { Member, Workspace } from "../../api/types";
import { Action } from "../../components/action";
import { removeMember } from "../../data/workspaces";
import { SettingsModal } from "../modal";
import { alwaysSendable, useWrite } from "../write";

/**
 * Revoking an invitation, asked over the list as every destructive entry of a
 * row menu is. The question names the address the invitation went to, which
 * is all an invitation knows of the person. While the write runs, Revoke
 * invitation carries the wait and Keep invitation waits disabled; once it
 * lands the modal closes and the list is read again.
 */
export function RevokeInvitation({
  invitation,
  workspace,
  onClose,
  onRevoked,
}: {
  invitation: Member;
  workspace: Workspace;
  onClose: () => void;
  onRevoked: () => void;
}) {
  const revoking = useWrite(
    useCallback(() => {
      onClose();
      onRevoked();
    }, [onClose, onRevoked]),
    alwaysSendable,
  );
  return (
    <SettingsModal
      title={"Revoke the invitation to " + invitation.email + "?"}
      onClose={onClose}
      dismissible={!revoking.working}
      testID="revoke-invitation-modal"
    >
      <span className="fo-note-detail">
        The link in the invitation email stops working.
      </span>
      {revoking.around(
        <div className="review-inline">
          <Action
            label={revoking.label("Revoke invitation", "Revoking…")}
            tone="danger"
            size="md"
            write={revoking}
            operation="Revoking invitation"
            onPress={() =>
              void revoking.run(() =>
                removeMember(workspace.id, invitation.id, invitation.version),
              )
            }
            testID="confirm-revoke-invitation"
          />
          <Action
            label="Keep invitation"
            tone="quiet"
            size="md"
            disabled={revoking.working}
            onPress={onClose}
          />
        </div>,
      )}
    </SettingsModal>
  );
}
