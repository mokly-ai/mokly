import { useCallback, useState } from "react";

import type { Billing, Workspace } from "../../api/types";
import { Action } from "../../components/action";
import { Field } from "../../components/field";
import { formFailure } from "../../components/form-failure";
import { inviteMember } from "../../data/workspaces";
import { useDraft } from "../dirty";
import { draftKey } from "../drafts";
import { SettingsModal } from "../modal";
import { useWrite } from "../write";

import { seatConsequence } from "./billing-facts";
import { RoleField } from "./member-rows";
import type { InviteRole } from "./member-rows";

/**
 * The invite form, asked in a modal over the list from Invite in its heading.
 * The bill is the material consequence of this write, so the seat the chosen
 * role adds is named above the control that sends it. The address the reader
 * typed is a settings draft, so it is still there when the modal opens again
 * after Escape or a press outside, or after a pane change, and leaving
 * settings asks about it first. Cancel discards it, and a sent invitation
 * clears it. While the write runs, the fields and Cancel wait disabled and
 * nothing closes the modal; once it lands the modal closes and the list is
 * read again. A refusal stays in the modal, on the address where the address
 * caused it.
 */
export function InviteMember({
  workspace,
  costs,
  onClose,
  onInvited,
}: {
  workspace: Workspace;
  /** What the workspace's seats cost, where the reader may read it. */
  costs: Billing | undefined;
  onClose: () => void;
  onInvited: () => void;
}) {
  const [email, setEmail] = useDraft(
    draftKey("workspace", workspace.id, "invite-email"),
    "",
  );
  const [role, setRole] = useState<InviteRole>("reviewer");
  const sending = useWrite(
    useCallback(() => {
      onClose();
      onInvited();
    }, [onClose, onInvited]),
    email.trim().length > 0,
  );
  const seat = seatConsequence(costs, role);
  const invite = useCallback(
    () =>
      sending.run(async () => {
        await inviteMember(workspace.id, { email: email.trim(), role });
        setEmail("");
      }),
    [email, role, workspace.id, sending, setEmail],
  );
  // Cancel declines the invitation, so it takes the typed address with it.
  const discard = useCallback(() => {
    setEmail("");
    onClose();
  }, [setEmail, onClose]);
  const failure = formFailure(sending, {
    "already-member": "email",
    "validation-failed": "email",
  });
  return (
    <SettingsModal
      title="Invite someone"
      onClose={onClose}
      dismissible={!sending.working}
      testID="invite-member-modal"
    >
      <Field
        label="Email"
        name="invitation-email"
        type="email"
        value={email}
        onChange={setEmail}
        autoFocus
        disabled={sending.working}
        error={failure.on("email")}
      />
      <RoleField value={role} onChange={setRole} disabled={sending.working} />
      {seat && <p className="fo-copy">{seat}</p>}
      {failure.around(
        <div className="review-inline">
          <Action
            label={failure.label("Send invitation", "Sending…")}
            tone="primary"
            size="md"
            write={sending}
            operation="Sending invitation"
            onPress={() => void invite()}
            testID="send-invitation"
          />
          <Action
            label="Cancel"
            tone="quiet"
            size="md"
            disabled={sending.working}
            onPress={discard}
            testID="cancel-invitation"
          />
        </div>,
      )}
    </SettingsModal>
  );
}
