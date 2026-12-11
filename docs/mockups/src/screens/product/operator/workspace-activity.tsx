import { operatorWorkspace } from "../../../fixtures/operator-workspace";
import type { ScreenState } from "../../../fixtures/product-states";
import { DataCard, CardNote } from "../dashboard/card";
import { ListTable } from "../dashboard/list-table";

import { ResultBadge, isResult } from "./record-badges";

/** A result as its badge, or the word alone where no badge names it. */
function result(word: string, instance: string) {
  return isResult(word) ? (
    <ResultBadge result={word} instance={instance} />
  ) : (
    word
  );
}

/** The columns of both activity tables: reference, commit, result and time. */
function columns(heading: string) {
  return [
    { key: "reference", label: "Reference" },
    { key: "commit", label: "Commit" },
    { key: "result", label: heading },
    { key: "time", label: "Time" },
  ];
}

/**
 * A workspace's projects, then its newest builds and publications across
 * them, newest first. A build or a publication is a record here: its result
 * as a badge whose word carries it, its commit in mono and its time; its
 * output and its screens stay with the customer. A workspace with no project
 * has none of the three and says so in each card.
 */
export function WorkspaceActivity({ state }: { state: ScreenState }) {
  const waiting = state === "loading";
  const fresh = state === "empty";
  return (
    <>
      <DataCard title="Projects" flush>
        {fresh ? (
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
            rows={operatorWorkspace.projects.map((project) => ({
              id: project.id,
              cells: {
                name: <strong className="fo-strong">{project.name}</strong>,
                repository: (
                  <span className="fo-mono">{project.repository}</span>
                ),
                visibility: project.visibility,
                published: (
                  <span className="fo-muted">{project.published}</span>
                ),
              },
            }))}
          />
        )}
      </DataCard>
      {(
        [
          [
            "Recent builds",
            "Result",
            operatorWorkspace.builds,
            "No builds yet.",
          ],
          [
            "Recent publications",
            "State",
            operatorWorkspace.publications,
            "No publications yet.",
          ],
        ] as const
      ).map(([title, heading, rows, none]) => (
        <DataCard key={title} title={title} flush>
          {fresh ? (
            <CardNote>{none}</CardNote>
          ) : (
            <ListTable
              label={title}
              layout="activity"
              waiting={waiting}
              columns={columns(heading)}
              rows={rows.map((row, index) => ({
                id: row.id,
                cells: {
                  reference: row.reference,
                  commit: <span className="fo-mono">{row.commit}</span>,
                  result: result(
                    row.result,
                    (heading === "Result"
                      ? "operator-build-"
                      : "operator-publication-") + index,
                  ),
                  time: <span className="fo-muted">{row.time}</span>,
                },
              }))}
            />
          )}
        </DataCard>
      ))}
    </>
  );
}
