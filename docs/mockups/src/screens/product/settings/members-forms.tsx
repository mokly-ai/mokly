import type { Viewport } from "@mokly/mokly";

import { Input } from "../../../entries/design/input.mockup";
import { Segmented } from "../../../entries/design/segmented.mockup";
import { roleDescriptions, roles } from "../../../fixtures/product";
import { billing, membership } from "../../../fixtures/product-states";
import { Action } from "../page-parts";

import { MembersPane, membersPath } from "./members-pane";
import { SettingsModal } from "./settings-modal";

/**
 * The two forms the Members pane opens in a modal over itself: Invite, from
 * the list's heading, and Change role…, from a person's row menu. Both choose
 * a role in the same field, which describes the chosen role in one line. While
 * a form's write runs, its control is busy, and its fields and Cancel wait
 * disabled, so nothing can change what is being sent.
 */

const roleOptions = roles.map((role) => ({ label: role, value: role }));

/** The role an invitation starts with, which takes a Collaborator seat. */
const invitedRole = roles[0];

/** The role choice as a form field, with the chosen role's description. */
function RoleField({
  instance,
  value,
  disabled,
}: {
  instance: string;
  value: (typeof roles)[number];
  disabled: boolean;
}) {
  return (
    <Segmented
      moklyInstance={instance}
      label="Role"
      value={value}
      options={roleOptions}
      field
      helper={roleDescriptions[value]}
      {...(disabled ? { disabled: true } : {})}
    />
  );
}

/**
 * The invite form, with the address the reader typed. The bill is the
 * material consequence of this write, so the seat the chosen role adds is
 * named above the control that sends it.
 */
function InviteModal({ sending }: { sending: boolean }) {
  return (
    <SettingsModal title="Invite someone" instance="member-invite">
      <Input
        label="Email"
        name="invitation-email"
        type="email"
        value={membership.inviting}
        {...(sending ? { disabled: true } : {})}
      />
      <RoleField
        instance="invite-role"
        value={invitedRole}
        disabled={sending}
      />
      <p className="fo-copy">{billing.collaborators.seat}</p>
      <div className="review-inline">
        <Action
          label={sending ? "Sending…" : "Send invitation"}
          tone="primary"
          size="md"
          busy={sending ? "Sending invitation" : undefined}
        />
        <Action
          label="Cancel"
          tone="quiet"
          size="md"
          to={membersPath}
          disabled={sending}
        />
      </div>
    </SettingsModal>
  );
}

/** The role form for the person whose row menu opened it. */
function RoleModal({ saving }: { saving: boolean }) {
  return (
    <SettingsModal
      title={"Change " + membership.managed.name + "’s role"}
      instance="member-role"
    >
      <RoleField
        instance="member-role-choice"
        value={membership.askedRole}
        disabled={saving}
      />
      <div className="review-inline">
        <Action
          label={saving ? "Saving…" : "Save role"}
          tone="primary"
          size="md"
          busy={saving ? "Saving role" : undefined}
        />
        <Action
          label="Cancel"
          tone="quiet"
          size="md"
          to={membersPath}
          disabled={saving}
        />
      </div>
    </SettingsModal>
  );
}

export function SettingsMembersInviteScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <MembersPane
      viewport={viewport}
      state="default"
      screen={membersPath + "/invite"}
      modal={<InviteModal sending={false} />}
    />
  );
}

/** Send invitation's write: the address and the role it sends wait disabled. */
export function SettingsMembersInvitationSendingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <MembersPane
      viewport={viewport}
      state="default"
      screen={membersPath + "/invitation-sending"}
      modal={<InviteModal sending />}
    />
  );
}

export function SettingsMembersRoleScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <MembersPane
      viewport={viewport}
      state="default"
      screen={membersPath + "/role"}
      modal={<RoleModal saving={false} />}
    />
  );
}

/** Save role's write: the role it sends waits disabled. */
export function SettingsMembersRoleSavingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <MembersPane
      viewport={viewport}
      state="default"
      screen={membersPath + "/role-saving"}
      modal={<RoleModal saving />}
    />
  );
}
