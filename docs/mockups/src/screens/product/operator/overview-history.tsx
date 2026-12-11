import { historyColumns, historyRows } from "../../../fixtures/operator";
import { history } from "../../../fixtures/operator-history";
import { formatCount } from "../charts/format";
import { DataCard, CardNote } from "../dashboard/card";
import { ListTable } from "../dashboard/list-table";

/**
 * The exact counts of the newest stored days, newest first, in a compact
 * table of tabular figures with hairlines between its rows. A phone keeps
 * the day and the three counts that change daily.
 */
export function OverviewHistory({
  stored,
  waiting,
}: {
  stored: boolean;
  waiting: boolean;
}) {
  const days = history.slice(-historyRows).reverse();
  return (
    <DataCard
      title="Daily history"
      meta={"Last " + historyRows + " days"}
      flush
    >
      {stored ? (
        <ListTable
          label="Daily history"
          layout="history"
          waiting={waiting}
          columns={historyColumns.map((column) => ({
            key: column.key,
            label: column.label,
            numeric: column.key !== "day",
          }))}
          rows={days.map((day) => ({
            id: day.day,
            cells: {
              day: day.day,
              users: formatCount(day.users),
              signUps: formatCount(day.signUps),
              builds: formatCount(day.builds),
              active: formatCount(day.active),
              workspaces: formatCount(day.workspaces),
              projects: formatCount(day.projects),
              publications: formatCount(day.publications),
            },
          }))}
        />
      ) : (
        <CardNote>No daily counts yet.</CardNote>
      )}
    </DataCard>
  );
}
