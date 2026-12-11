import type { ReactNode } from "react";

import { MockLink } from "@mokly/mokly";

import { Icon } from "../icons";
import { TextBar } from "../placeholders";

/** One column: its key, its header and whether its figures align right. */
export interface ListColumn {
  key: string;
  label: string;
  numeric?: boolean;
}

/** One row: its key, where it leads when it leads anywhere, and its cells. */
export interface ListRow {
  id: string;
  to?: string;
  cells: Readonly<Record<string, ReactNode>>;
}

/**
 * The column layouts, each named for the records it lists. The stylesheet
 * gives each its grid, so the header and every row share one set of tracks,
 * and on a phone each row stacks its first cell over the others.
 */
export type ListLayout =
  | "users"
  | "workspaces"
  | "members"
  | "memberships"
  | "accounts"
  | "projects"
  | "activity"
  | "history";

/** One cell, whose column name a phone shows beside its value. */
function Cell({
  column,
  children,
}: {
  column: ListColumn;
  children: ReactNode;
}) {
  return (
    <span
      className={
        "fo-table-cell fo-table-cell-" +
        column.key +
        (column.numeric ? " fo-table-numeric" : "")
      }
    >
      <span className="fo-table-cell-label">{column.label}</span>
      <span className="fo-table-cell-value">{children}</span>
    </span>
  );
}

/**
 * A dense table of records: a header row, then one row per record on the
 * same tracks, with hairlines between them and no stripes. A row that opens
 * a record is one link over its whole frame, with the ink at 5% on hover,
 * the focus outline inside its frame and a quiet chevron at its end. The
 * header is for the eye; each cell names its column to assistive technology
 * and, on a phone, beside its value. While the read runs, the table draws one
 * row with a bar in each cell.
 */
export function ListTable({
  label,
  layout,
  columns,
  rows,
  waiting = false,
}: {
  /** What the rows are, which names the list. */
  label: string;
  layout: ListLayout;
  columns: readonly ListColumn[];
  rows: readonly ListRow[];
  waiting?: boolean;
}) {
  const linked = !waiting && rows.some((row) => row.to !== undefined);
  const cells = (row: ListRow) =>
    columns.map((column) => (
      <Cell key={column.key} column={column}>
        {row.cells[column.key]}
      </Cell>
    ));
  return (
    <div
      className={
        "fo-table fo-table-" + layout + (linked ? " fo-table-linked" : "")
      }
    >
      <div className="fo-table-head" aria-hidden="true">
        {columns.map((column) => (
          <span
            key={column.key}
            className={
              "fo-table-cell fo-table-cell-" +
              column.key +
              (column.numeric ? " fo-table-numeric" : "")
            }
          >
            {column.label}
          </span>
        ))}
      </div>
      <ul className="fo-table-rows" aria-label={label}>
        {waiting ? (
          <li aria-hidden="true">
            <div className="fo-table-row">
              {columns.map((column, index) => (
                <Cell key={column.key} column={column}>
                  <TextBar width={index === 0 ? "11em" : "3em"} />
                </Cell>
              ))}
            </div>
          </li>
        ) : (
          rows.map((row) => (
            <li key={row.id}>
              {row.to === undefined ? (
                <div className="fo-table-row">{cells(row)}</div>
              ) : (
                <MockLink className="fo-table-row" to={row.to}>
                  {cells(row)}
                  <span className="fo-table-chevron" aria-hidden="true">
                    <Icon name="next" size={16} />
                  </span>
                </MockLink>
              )}
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
