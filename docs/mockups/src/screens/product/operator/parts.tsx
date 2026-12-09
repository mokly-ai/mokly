import type { ReactNode } from "react";

import { ContentList } from "../../../entries/design/content-list.mockup";
import { Input } from "../../../entries/design/input.mockup";
import { Table } from "../../../entries/design/table.mockup";
import type { OperatorCount } from "../../../fixtures/operator";
import { Action, ExternalLink, Facts } from "../page-parts";
import { ControlPlaceholder, TextBar, factPlaceholder } from "../placeholders";

/**
 * The parts every operator screen composes from the shared Folio parts: the
 * search field over a list, the list's page control, a list of records, a
 * group of counts and a table. `record-states.tsx` holds the states a read
 * ends in when it brings no record.
 */

/** One record row of a list, in the registered content list's shape. */
export interface RecordRow {
  id: string;
  title: string;
  detail?: string;
  meta?: string;
  to?: string;
}

/** The one placeholder row a list draws while its read runs. */
const waitingRow = {
  id: "waiting",
  title: "",
  detail: "",
  meta: "",
  waiting: true,
};

/**
 * A list's search field, on the Form composition's column. While the list's
 * read runs, it draws its waiting form, as every control in a wait does.
 */
export function SearchField({
  label,
  name,
  value,
  waiting = false,
}: {
  label: string;
  name: string;
  value?: string;
  waiting?: boolean;
}) {
  return (
    <div className="fo-form">
      <Input
        moklyInstance={"operator-search-" + name}
        label={label}
        name={name}
        type="identifier"
        {...(value === undefined ? {} : { value })}
        {...(waiting ? { waiting: true } : {})}
      />
    </div>
  );
}

/**
 * The list's next page. The list reads one page at a time, newest first, so
 * the first page offers only the next. While the list is read, whether there
 * is a next page waits too.
 */
export function NextPage({ waiting = false }: { waiting?: boolean }) {
  return waiting ? (
    <ControlPlaceholder size="sm" width={92} />
  ) : (
    <div className="review-inline">
      <Action label="Next page" instance="operator-next-page" size="sm" />
    </div>
  );
}

/** Records in a panel; while the read runs, one placeholder row. */
export function RecordList({
  label,
  instance,
  rows,
  waiting = false,
}: {
  label: string;
  instance: string;
  rows: readonly RecordRow[];
  waiting?: boolean;
}) {
  return (
    <div className="fo-panel">
      <ContentList
        moklyInstance={instance}
        label={label}
        rows={waiting ? [waitingRow] : rows.map((row) => ({ ...row }))}
      />
    </div>
  );
}

/** A fact whose value leaves for another service, such as Stripe. */
export interface FactLink {
  label: string;
  text: string;
  to: string;
}

/**
 * Counts on the ruled fact column, with an optional last row that links
 * elsewhere. While the read runs, each value is a bar.
 */
export function Counts({
  rows,
  link,
  waiting = false,
}: {
  rows: readonly OperatorCount[];
  link?: FactLink;
  waiting?: boolean;
}) {
  const facts: (readonly [string, ReactNode])[] = waiting
    ? rows.map(([label]) => factPlaceholder(label, "3em"))
    : rows.map(([label, value]) => [
        label,
        <span className="numeric" key={label}>
          {value}
        </span>,
      ]);
  if (link)
    facts.push([
      link.label,
      waiting ? (
        <TextBar key={link.label} width="8em" />
      ) : (
        <ExternalLink key={link.label} to={link.to} label={link.text} />
      ),
    ]);
  return <Facts ruled rows={facts} />;
}

/** One column of a records table. */
export interface RecordColumn {
  key: string;
  label: string;
  align?: "left" | "right";
  flex?: number;
  mono?: boolean;
  muted?: boolean;
}

/** One row of a records table: its key and the text of each column. */
export type TableRow = { id: string } & Record<string, string>;

/** A table of records in a panel; while the read runs, one waiting row. */
export function RecordTable({
  label,
  instance,
  columns,
  rows,
  waiting = false,
}: {
  label: string;
  instance: string;
  columns: readonly RecordColumn[];
  rows: readonly TableRow[];
  waiting?: boolean;
}) {
  const drawn: readonly TableRow[] = waiting ? [{ id: "waiting" }] : rows;
  return (
    <div className="fo-panel">
      <Table
        moklyInstance={instance}
        label={label}
        columns={columns.map(({ key, label: name, align, flex }) => ({
          key,
          label: name,
          ...(align === undefined ? {} : { align }),
          ...(flex === undefined ? {} : { flex }),
        }))}
        rows={drawn.map((row) => ({
          id: row.id,
          ...(waiting ? { waiting: true } : {}),
          cells: columns.map((column) => ({
            key: column.key,
            value: waiting ? "" : (row[column.key] ?? ""),
            ...(column.mono ? { mono: true } : {}),
            ...(column.muted ? { muted: true } : {}),
          })),
        }))}
      />
    </div>
  );
}

/** What a list or a record says when one has nothing in it. */
export function NoneYet({ children }: { children: ReactNode }) {
  return <p className="fo-copy">{children}</p>;
}
