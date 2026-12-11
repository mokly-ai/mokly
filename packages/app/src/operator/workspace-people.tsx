import { accountKindLabels, roleLabel } from "../api/labels";
import type { OperatorWorkspaceDetail } from "../api/types";
import { CardNote, DataCard } from "../components/dashboard/card";
import { ListTable } from "../components/dashboard/list-table";
import { RecordCell, RecordMark } from "../components/dashboard/record-cells";
import { operatorUserPath } from "../navigation/paths";

/**
 * A workspace's members and its GitHub accounts, side by side on a wide
 * page, as the catalogue's `workspace-people.tsx` draws them. Each member's
 * row opens that account; an account's row opens nothing, and a suspended
 * account says so beside its kind. Without a workspace, each table waits.
 */
export function WorkspacePeople({
  workspace,
}: {
  workspace: OperatorWorkspaceDetail | undefined;
}) {
  const waiting = workspace === undefined;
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
          rows={(workspace?.members ?? []).map((member) => ({
            id: member.userId,
            href: operatorUserPath(member.userId),
            cells: {
              member: (
                <RecordCell
                  mark={
                    <RecordMark kind="person" text={member.email} size={28} />
                  }
                  title={member.email}
                />
              ),
              role: <span className="fo-muted">{roleLabel(member.role)}</span>,
            },
          }))}
        />
      </DataCard>
      <DataCard title="GitHub accounts" flush>
        {workspace?.githubAccounts.length === 0 ? (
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
            rows={(workspace?.githubAccounts ?? []).map((account) => ({
              id: account.id,
              cells: {
                account: (
                  <span className="fo-mono-strong">{account.account}</span>
                ),
                kind: (
                  <span className="fo-muted">
                    {accountKindLabels[account.accountKind] +
                      (account.state === "suspended" ? " · Suspended" : "")}
                  </span>
                ),
              },
            }))}
          />
        )}
      </DataCard>
    </div>
  );
}
