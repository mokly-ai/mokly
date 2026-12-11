import { visibilityLabel } from "../api/labels";
import type { OperatorWorkspaceDetail } from "../api/types";
import { CardNote, DataCard } from "../components/dashboard/card";
import { ListTable } from "../components/dashboard/list-table";
import type { ListRow } from "../components/dashboard/list-table";
import { StateBadge } from "../components/dashboard/record-cells";

import { instantMoment, referenceName, shortCommit } from "./format";
import { buildStates, publicationStates } from "./states";
import type { StateWords } from "./states";

/** The columns of both activity tables: reference, commit, result and time. */
function columns(heading: string) {
  return [
    { key: "reference", label: "Reference" },
    { key: "commit", label: "Commit" },
    { key: "result", label: heading },
    { key: "time", label: "Time" },
  ];
}

/** One build or publication as its row reads. */
function activityRow(
  record: {
    id: string;
    branch: string | null;
    pullRequest: number | null;
    headSha: string | null;
    createdAt: string;
  },
  state: StateWords,
): ListRow {
  return {
    id: record.id,
    cells: {
      reference: referenceName(record),
      commit: <span className="fo-mono">{shortCommit(record.headSha)}</span>,
      result: <StateBadge label={state.label} tone={state.tone} />,
      time: <span className="fo-muted">{instantMoment(record.createdAt)}</span>,
    },
  };
}

/**
 * A workspace's projects, then its newest builds and publications across
 * them, newest first, as the catalogue's `workspace-activity.tsx` draws them.
 * A build or a publication is a record here: its result as a badge whose
 * word carries it, its commit in mono and its time; its output and its
 * screens stay with the customer. Without a workspace, each table waits.
 */
export function WorkspaceActivity({
  workspace,
}: {
  workspace: OperatorWorkspaceDetail | undefined;
}) {
  const waiting = workspace === undefined;
  const lists = [
    {
      title: "Recent builds",
      heading: "Result",
      none: "No builds yet.",
      rows: workspace?.builds.map((build) =>
        activityRow(build, buildStates[build.state]),
      ),
    },
    {
      title: "Recent publications",
      heading: "State",
      none: "No publications yet.",
      rows: workspace?.publications.map((publication) =>
        activityRow(publication, publicationStates[publication.state]),
      ),
    },
  ] as const;
  return (
    <>
      <DataCard title="Projects" flush>
        {workspace?.projects.length === 0 ? (
          <CardNote>No projects yet.</CardNote>
        ) : (
          <ListTable
            label="Projects"
            layout="projects"
            waiting={waiting}
            columns={[
              { key: "name", label: "Project" },
              { key: "repository", label: "Repository" },
              { key: "visibility", label: "Visibility" },
              { key: "published", label: "Last publication" },
            ]}
            rows={(workspace?.projects ?? []).map((project) => ({
              id: project.id,
              cells: {
                name: <strong className="fo-strong">{project.name}</strong>,
                repository: (
                  <span className="fo-mono">{project.repository}</span>
                ),
                visibility: visibilityLabel(project.visibility),
                published: (
                  <span className="fo-muted">
                    {project.lastPublishedAt === null
                      ? "Not published"
                      : instantMoment(project.lastPublishedAt)}
                  </span>
                ),
              },
            }))}
          />
        )}
      </DataCard>
      {lists.map((list) => (
        <DataCard key={list.title} title={list.title} flush>
          {list.rows !== undefined && list.rows.length === 0 ? (
            <CardNote>{list.none}</CardNote>
          ) : (
            <ListTable
              label={list.title}
              layout="activity"
              waiting={waiting}
              columns={columns(list.heading)}
              rows={list.rows ?? []}
            />
          )}
        </DataCard>
      ))}
    </>
  );
}
