import {
  operatorNewWorkspace,
  operatorWorkspace,
} from "../../../fixtures/operator-workspace";
import type { ScreenState } from "../../../fixtures/product-states";
import { DataCard, CardNote } from "../dashboard/card";
import { ListTable } from "../dashboard/list-table";
import { RecordCell, RecordMark } from "../dashboard/record-cells";

import { userDetailPath } from "./users-screen";

/**
 * A workspace's members and its GitHub accounts, side by side on a wide
 * page. Each member's row opens that account; an account's row opens
 * nothing. A new workspace has its owner and no GitHub account yet.
 */
export function WorkspacePeople({ state }: { state: ScreenState }) {
  const waiting = state === "loading";
  const members =
    state === "empty"
      ? [operatorNewWorkspace.owner]
      : operatorWorkspace.members;
  return (
    <div className="fo-detail-pair">
      <DataCard title="Members" flush>
        <ListTable
          label="Members"
          layout="members"
          waiting={waiting}
          columns={[
            { key: "member", label: "Member" },
            { key: "role", label: "Role" },
          ]}
          rows={members.map((person, index) => ({
            id: person.id,
            to: userDetailPath,
            cells: {
              member: (
                <RecordCell
                  mark={
                    <RecordMark
                      kind="person"
                      text={person.email}
                      size={28}
                      instance={"operator-member-" + index}
                    />
                  }
                  title={person.email}
                />
              ),
              role: <span className="fo-muted">{person.role}</span>,
            },
          }))}
        />
      </DataCard>
      <DataCard title="GitHub accounts" flush>
        {state === "empty" ? (
          <CardNote>No GitHub accounts yet.</CardNote>
        ) : (
          <ListTable
            label="GitHub accounts"
            layout="accounts"
            waiting={waiting}
            columns={[
              { key: "account", label: "Account" },
              { key: "kind", label: "Kind" },
            ]}
            rows={operatorWorkspace.installations.map((account) => ({
              id: account.id,
              cells: {
                account: <span className="fo-mono-strong">{account.name}</span>,
                kind: <span className="fo-muted">{account.kind}</span>,
              },
            }))}
          />
        )}
      </DataCard>
    </div>
  );
}
