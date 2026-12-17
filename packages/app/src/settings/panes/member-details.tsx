import { useCallback, useState } from "react";

import type { Member, Workspace } from "../../api/types";
import { Action } from "../../components/action";
import { updateMember } from "../../data/workspaces";
import { SettingsModal } from "../modal";
import { useWrite } from "../write";

import { isInviteRole, RoleField } from "./member-rows";
import type { InviteRole } from "./member-rows";

/**
 * One person's role, asked in a modal over the list from their row's menu.
 * The menu offers it only where the role choice holds the person's role, so
 * an owner, whom the choice cannot hold, is never shown a demotion they did
 * not choose. Save role sends nothing until the choice moves from the role the
 * person has. While the write runs, the choice and Cancel wait disabled and
 * nothing closes the modal; once it lands the modal closes and the list is
 * read again.
 */
export function ChangeRole({
  member,
  workspace,
  onClose,
  onChanged,
}: {
  member: Member;
  workspace: Workspace;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [role, setRole] = useState<InviteRole>(
    isInviteRole(member.role) ? member.role : "reviewer",
  );
  const saving = useWrite(
    useCallback(() => {
      onClose();
      onChanged();
    }, [onClose, onChanged]),
    role !== member.role,
  );
  return (
    <SettingsModal
      title={"Change " + member.name + "’s role"}
      onClose={onClose}
      dismissible={!saving.working}
      testID="member-role-modal"
    >
      <RoleField value={role} onChange={setRole} disabled={saving.working} />
      {saving.around(
        <div className="review-inline">
          <Action
            label={saving.label("Save role", "Saving…")}
            tone="primary"
            size="md"
            write={saving}
            operation="Saving role"
            onPress={() =>
              void saving.run(() =>
                updateMember(workspace.id, member.id, {
                  role,
                  version: member.version,
                }),
              )
            }
            testID="save-role"
          />
          <Action
            label="Cancel"
            tone="quiet"
            size="md"
            disabled={saving.working}
            onPress={onClose}
            testID="cancel-role"
          />
        </div>,
      )}
    </SettingsModal>
  );
}
