import { useCallback, useState } from "react";
import type { ReactNode } from "react";

import type { Member, Role, User, Workspace } from "../../api/types";
import { Action } from "../../components/action";
import { Pending, Section } from "../../components/page-parts";
import { PaneResource } from "../../components/resource-state";
import { useResource } from "../../data/use-resource";
import { listMembers } from "../../data/workspaces";

import { ChangeRole } from "./member-details";
import { InviteMember } from "./member-invite";
import { RemoveMember } from "./member-remove";
import { RevokeInvitation } from "./member-revoke";
import { MemberList, PeopleWait } from "./member-rows";
import type { RowAction } from "./member-rows";
import { useSeatCosts } from "./seat-cost";

/** Whether a role manages the workspace's people and invitations. */
function manages(role: Role): boolean {
  return role === "owner" || role === "admin";
}

/**
 * The pane's one list under its heading, with Invite, which opens the invite
 * modal, for a reader who manages people. While the list is read, the heading
 * and Invite, whose label is known, keep their places, and Invite waits
 * disabled. The pane and its wait both draw it.
 */
function PeopleSection({
  manage,
  onInvite,
  children,
}: {
  manage: boolean;
  /** Opens the invite modal; nothing while the list is read. */
  onInvite?: () => void;
  children: ReactNode;
}) {
  return (
    <div className="fo-stack">
      <Section
        title="People"
        action={
          manage ? (
            <Action
              label="Invite"
              tone="secondary"
              size="sm"
              icon="start"
              disabled={onInvite === undefined}
              onPress={onInvite}
              testID="invite-member"
            />
          ) : undefined
        }
      >
        {children}
      </Section>
    </div>
  );
}

/**
 * The pane while the members are read, or, with no `workspace`, while the
 * settings scope loads. The heading and Invite keep their places, and one
 * placeholder row stands for the list. Without a workspace the reader's role
 * is not known yet, so the wait draws the controls of a reader who manages
 * people, the most common reader of this pane.
 */
export function MembersWait({ workspace }: { workspace?: Workspace }) {
  const manage = workspace === undefined || manages(workspace.role);
  return (
    <PeopleSection manage={manage}>
      <PeopleWait manage={manage} />
    </PeopleSection>
  );
}

/** What the reader asked of the pane, which a modal over it answers. */
type Asked =
  { kind: "invite" } | { kind: RowAction; person: Member } | undefined;

/**
 * Everyone in the workspace and every pending invitation in one list. Inviting,
 * changing a role, removing someone and revoking an invitation each ask in a
 * modal over the pane, so the list keeps its place, and each write that lands
 * reads the list again. `reader` is the signed-in account, whose own row says
 * You.
 */
export function MembersPane({
  workspace,
  reader,
}: {
  workspace: Workspace;
  reader: User;
}) {
  const members = useResource(
    () => listMembers(workspace.id),
    "members:" + workspace.id,
  );
  // Read beside the members, so the seat's price is there with the form.
  const costs = useSeatCosts(workspace);
  const [asked, setAsked] = useState<Asked>(undefined);
  const close = useCallback(() => setAsked(undefined), []);
  const manage = manages(workspace.role);

  return (
    <>
      <PaneResource
        resource={members.state}
        waiting={
          <Pending label="Loading members" labelMode="screen-reader-only">
            <MembersWait workspace={workspace} />
          </Pending>
        }
        failure="Members couldn’t load"
        onRetry={members.reload}
      >
        {(items) => (
          <PeopleSection
            manage={manage}
            onInvite={() => setAsked({ kind: "invite" })}
          >
            <MemberList
              members={items}
              reader={workspace.role}
              readerEmail={reader.email}
              onAct={(kind, person) => setAsked({ kind, person })}
            />
          </PeopleSection>
        )}
      </PaneResource>
      {asked?.kind === "invite" && (
        <InviteMember
          workspace={workspace}
          costs={costs}
          onClose={close}
          onInvited={members.reload}
        />
      )}
      {asked?.kind === "role" && (
        <ChangeRole
          member={asked.person}
          workspace={workspace}
          onClose={close}
          onChanged={members.reload}
        />
      )}
      {asked?.kind === "remove" && (
        <RemoveMember
          member={asked.person}
          workspace={workspace}
          onClose={close}
          onRemoved={members.reload}
        />
      )}
      {asked?.kind === "revoke" && (
        <RevokeInvitation
          invitation={asked.person}
          workspace={workspace}
          onClose={close}
          onRevoked={members.reload}
        />
      )}
    </>
  );
}
