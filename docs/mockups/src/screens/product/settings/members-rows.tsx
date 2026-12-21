import type { RowMenuContent } from "../../../components/responsive-menu";
import { ResponsiveMenu } from "../../../entries/layout/responsive-menu.mockup";
import { Avatar } from "../../../entries/status/avatar.mockup";
import { Badge } from "../../../entries/status/badge.mockup";
import { membership } from "../../../fixtures/product-states";
import { MemberRowPlaceholder } from "../placeholder-rows";

import { MenuTriggerPlaceholder, MenuTriggerSpace } from "./row-placeholders";

/**
 * The Members pane's one list: everyone in the workspace, then each pending
 * invitation. A row shows the avatar, the name over the address, the role as
 * muted text and the row's own actions behind one three-dot trigger. While the
 * list is read, one placeholder row stands for it, with a placeholder for the
 * trigger, because the answer decides which rows have one.
 */

/** The diameter of a person's avatar in the list, in px. */
const avatarSize = 32;

/** One row of the list: a person in the workspace, or an invitation. */
export interface ListedPerson {
  name: string;
  email: string;
  role: string;
  initials: string;
  /** The row is a pending invitation, which knows only the address. */
  invited?: boolean;
}

/** The pending invitation, whose row menu revokes it. */
export const invitation: ListedPerson = {
  ...membership.invited,
  invited: true,
};

/** Everyone the canonical pane lists: the people, then the invitation. */
export const listed: readonly ListedPerson[] = [
  ...membership.active,
  invitation,
];

/** The pane of a workspace with its reader alone and no invitation. */
export const readerAlone: readonly ListedPerson[] = [membership.reader];

/**
 * What a row is called: the name, or the address alone for an invitation or
 * for someone who has not set a name.
 */
function identity(person: ListedPerson): string {
  return person.invited ? person.email : person.name;
}

/**
 * A row's own actions, which its trigger and its open sheet share. The menu
 * offers only what the reader can do: an invitation is revoked, and a person
 * changes role or leaves. The reader, Cal, is the workspace's only owner,
 * whom nobody removes, and the role choice offers no Owner, so the owner's
 * row has no menu.
 */
export function memberMenu(person: ListedPerson): RowMenuContent | undefined {
  const name = identity(person);
  if (person.invited)
    return {
      accessibilityLabel: "Actions for " + name,
      title: name,
      entries: [{ id: "revoke", label: "Revoke invitation", danger: true }],
    };
  if (person.role === "Owner") return undefined;
  return {
    accessibilityLabel: "Actions for " + name,
    title: name,
    entries: [
      { id: "role", label: "Change role…" },
      { id: "remove", label: "Remove from workspace…", danger: true },
    ],
  };
}

/**
 * One row. The name stays on one line and ends in an ellipsis where the row
 * is narrower, so an address never breaks mid-word; the reader's own row says
 * You, and an invitation says Invited.
 */
function PersonRow({
  person,
  menuOpen,
}: {
  person: ListedPerson;
  menuOpen: boolean;
}) {
  const name = identity(person);
  const slug = person.initials.toLowerCase();
  const menu = memberMenu(person);
  return (
    <div className="fo-member-row">
      <Avatar
        moklyInstance={"member-" + slug}
        label={person.initials}
        decorative
        tone="soft"
        size={avatarSize}
      />
      <div className="fo-person-copy">
        <span className="fo-person-head">
          <span className="fo-person-name">{name}</span>
          {!person.invited && person.email === membership.reader.email && (
            <Badge moklyInstance="member-you" label="You" tone="neutral" />
          )}
          {person.invited && (
            <Badge
              moklyInstance={"invited-" + slug}
              label="Invited"
              tone="neutral"
              dot
            />
          )}
        </span>
        {name !== person.email && (
          <span className="fo-person-detail">{person.email}</span>
        )}
      </div>
      <span className="fo-member-end">
        <span className="fo-role">{person.role}</span>
        {menu ? (
          <ResponsiveMenu
            moklyInstance={"member-actions-" + slug}
            {...menu}
            open={menuOpen}
            hostedSheet
          />
        ) : (
          <MenuTriggerSpace />
        )}
      </span>
    </div>
  );
}

/** The list, or its one placeholder row while it is read. */
export function People({
  people,
  opened,
  waiting = false,
}: {
  people: readonly ListedPerson[];
  /** The person whose row menu is open, if one is. */
  opened?: ListedPerson;
  waiting?: boolean;
}) {
  return (
    <div className="fo-member-list">
      {waiting ? (
        <MemberRowPlaceholder
          avatar={avatarSize}
          control={<MenuTriggerPlaceholder />}
        />
      ) : (
        people.map((person) => (
          <PersonRow
            key={person.email}
            person={person}
            menuOpen={person.email === opened?.email}
          />
        ))
      )}
    </div>
  );
}
