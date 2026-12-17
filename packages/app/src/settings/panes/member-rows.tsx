import { roleLabel } from "../../api/labels";
import type { Member, Role } from "../../api/types";
import { Choice, PersonAvatar, StatusBadge } from "../../components/controls";
import { MemberRowPlaceholder } from "../../components/placeholder-rows";
import { RowMenu } from "../row-menu";
import type { RowMenuEntry } from "../row-menu";

import { MenuTriggerPlaceholder, MenuTriggerSpace } from "./row-placeholders";

/**
 * The Members pane's one list: everyone in the workspace, then each pending
 * invitation. A row shows the avatar, the name over the address, the role as
 * muted text and the row's own actions behind one three-dot trigger. While the
 * list is read, one placeholder row stands for it, with a placeholder for the
 * trigger, because the answer decides which rows have one. The role field that
 * the invite and role modals share lives here too, beside the roles it offers.
 */

/** The roles an invitation or a role change may set, in the order drawn. */
export const inviteRoles = [
  { label: "Reviewer", value: "reviewer" },
  { label: "Member", value: "member" },
  { label: "Admin", value: "admin" },
] as const;

/** The role an invitation or a role change may set. */
export type InviteRole = (typeof inviteRoles)[number]["value"];

/** Whether a value names a role this form may set. */
export function isInviteRole(value: string): value is InviteRole {
  return inviteRoles.some((role) => role.value === value);
}

/** What each role can do, in the one line under the role field. */
const roleDescriptions: Record<InviteRole, string> = {
  reviewer: "Opens and reads the workspace’s projects.",
  member: "Opens projects and creates new ones.",
  admin: "Manages projects, people and invitations.",
};

/** The role choice as a form field, with the chosen role's description. */
export function RoleField({
  value,
  onChange,
  disabled,
}: {
  value: InviteRole;
  onChange: (role: InviteRole) => void;
  disabled: boolean;
}) {
  return (
    <Choice
      label="Role"
      value={value}
      options={inviteRoles}
      onChange={(next) => {
        if (isInviteRole(next)) onChange(next);
      }}
      disabled={disabled}
      field
      hint={roleDescriptions[value]}
    />
  );
}

/** The diameter in px of a person's avatar in the members list. */
const avatarSize = 32;

/** One action a row's menu offers, each asked in a modal over the pane. */
export type RowAction = "role" | "remove" | "revoke";

/**
 * The actions a reader can take on one row. The menu offers no entry that the
 * API always refuses: only owners and admins manage people, only owners manage
 * owners, the role choice offers no Owner, so an owner's row has no Change
 * role…, and nobody removes the only owner. `owners` counts the workspace's
 * active owners.
 */
export function rowActions(
  person: Member,
  reader: Role,
  owners: number,
): readonly RowAction[] {
  if (reader !== "owner" && reader !== "admin") return [];
  if (person.role === "owner" && reader !== "owner") return [];
  if (person.status === "invited") return ["revoke"];
  if (person.role === "owner") return owners > 1 ? ["remove"] : [];
  return ["role", "remove"];
}

/** The words of each menu entry, and whether it is destructive. */
const entryWords: Record<RowAction, { label: string; danger?: true }> = {
  role: { label: "Change role…" },
  remove: { label: "Remove from workspace…", danger: true },
  revoke: { label: "Revoke invitation", danger: true },
};

/** Each entry's test ID, before the row's own ID. */
const entryTestIds: Record<RowAction, string> = {
  role: "change-role-",
  remove: "remove-member-",
  revoke: "revoke-invitation-",
};

/**
 * What a row is called: the name, or the address alone for an invitation,
 * which knows only the address.
 */
export function identity(person: Member): string {
  return person.status === "invited" ? person.email : person.name;
}

/** Whether an active row is the reader's own, matched by their address. */
function isReader(person: Member, readerEmail: string): boolean {
  return (
    person.status === "active" &&
    person.email.toLowerCase() === readerEmail.toLowerCase()
  );
}

/**
 * One row. The name stays on one line and ends in an ellipsis where the row
 * is narrower, so an address never breaks mid-word; the reader's own row says
 * You, and an invitation says Invited. A row with no action keeps the
 * trigger's empty place, so the roles line up.
 */
function PersonRow({
  person,
  reader,
  actions,
  onAct,
}: {
  person: Member;
  reader: boolean;
  actions: readonly RowAction[];
  onAct: (action: RowAction, person: Member) => void;
}) {
  const name = identity(person);
  const entries = actions.map((action): RowMenuEntry => ({
    id: action,
    ...entryWords[action],
    onPress: () => onAct(action, person),
    testID: entryTestIds[action] + person.id,
  }));
  return (
    <div className="fo-member-row" data-testid={"member-" + person.id}>
      <PersonAvatar name={name} size={avatarSize} />
      <div className="fo-person-copy">
        <span className="fo-person-head">
          <span className="fo-person-name">{name}</span>
          {reader && <StatusBadge label="You" tone="neutral" />}
          {person.status === "invited" && (
            <StatusBadge label="Invited" tone="neutral" dot />
          )}
        </span>
        {name !== person.email && (
          <span className="fo-person-detail">{person.email}</span>
        )}
      </div>
      <span className="fo-member-end">
        <span className="fo-role">{roleLabel(person.role)}</span>
        {entries.length > 0 ? (
          <RowMenu
            label={"Actions for " + name}
            title={name}
            entries={entries}
            testID={"member-actions-" + person.id}
          />
        ) : (
          <MenuTriggerSpace />
        )}
      </span>
    </div>
  );
}

/**
 * Everyone in the workspace, then each pending invitation, in the order the
 * API lists them. `reader` is the role the reader holds, and `readerEmail`
 * their address, which marks their own row.
 */
export function MemberList({
  members,
  reader,
  readerEmail,
  onAct,
}: {
  members: readonly Member[];
  reader: Role;
  readerEmail: string;
  onAct: (action: RowAction, person: Member) => void;
}) {
  const active = members.filter((person) => person.status === "active");
  const invited = members.filter((person) => person.status === "invited");
  const owners = active.filter((person) => person.role === "owner").length;
  return (
    <div className="fo-member-list">
      {[...active, ...invited].map((person) => (
        <PersonRow
          key={person.id}
          person={person}
          reader={isReader(person, readerEmail)}
          actions={rowActions(person, reader, owners)}
          onAct={onAct}
        />
      ))}
    </div>
  );
}

/**
 * The list while it is read: one placeholder row stands for it, with a
 * placeholder for the trigger where the reader manages people, because the
 * answer decides which rows have one.
 */
export function PeopleWait({ manage }: { manage: boolean }) {
  return (
    <div className="fo-member-list">
      <MemberRowPlaceholder
        avatar={avatarSize}
        control={manage ? <MenuTriggerPlaceholder /> : undefined}
      />
    </div>
  );
}
