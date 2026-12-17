import type { Viewport } from "@mokly/mokly";

import { Action } from "../page-parts";

import { MembersPane, membersPath } from "./members-pane";
import { invitation } from "./members-rows";
import { SettingsModal } from "./settings-modal";

/**
 * Revoking an invitation is asked over the list, as every destructive entry of
 * a row menu is, and names the address the invitation went to.
 */
function RevokeModal({ working }: { working: boolean }) {
  return (
    <SettingsModal
      title={"Revoke the invitation to " + invitation.email + "?"}
      instance="invitation-revoke"
    >
      <span className="fo-note-detail">
        The link in the invitation email stops working.
      </span>
      <div className="review-inline">
        <Action
          label={working ? "Revoking…" : "Revoke invitation"}
          tone="danger"
          size="md"
          busy={working ? "Revoking invitation" : undefined}
        />
        <Action
          label="Keep invitation"
          tone="quiet"
          size="md"
          to={membersPath}
          disabled={working}
        />
      </div>
    </SettingsModal>
  );
}

export function SettingsMembersRevokeScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <MembersPane
      viewport={viewport}
      state="default"
      screen={membersPath + "/revoke"}
      modal={<RevokeModal working={false} />}
    />
  );
}

/**
 * Revoke invitation's write: it is busy with its working word, and Keep
 * invitation waits disabled, so neither decision can be pressed a second time.
 */
export function SettingsMembersInvitationRevokingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <MembersPane
      viewport={viewport}
      state="default"
      screen={membersPath + "/invitation-revoking"}
      modal={<RevokeModal working />}
    />
  );
}
