import type { ReactNode } from "react";

import { Action } from "../components/action";
import { ContentList, RecordTable } from "../components/controls";
import type { ContentRow, RecordColumn } from "../components/controls";
import { Field } from "../components/field";
import { ExternalLink, Facts } from "../components/page-parts";
import {
  ControlPlaceholder,
  TextBar,
  factPlaceholder,
} from "../components/placeholders";

/**
 * The parts every operator screen composes from the shared Folio parts, as
 * the catalogue's `screens/product/operator/parts.tsx` draws them: the search
 * field over a list, the list's page control, a list of records, a group of
 * counts and a table.
 */

/** One record row of a list: its title, its line, its end and where it leads. */
export type RecordRow = ContentRow;

/**
 * A list's search field, on the Form composition's column. While the list's
 * first read runs, it draws its waiting form, as every control in a wait does.
 */
export function SearchField({
  label,
  name,
  value,
  onChange,
  waiting = false,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (next: string) => void;
  waiting?: boolean;
}) {
  return (
    <div className="fo-form">
      {waiting ? (
        <Field label={label} name={name} type="identifier" waiting />
      ) : (
        <Field
          label={label}
          name={name}
          type="identifier"
          value={value}
          onChange={onChange}
        />
      )}
    </div>
  );
}

/**
 * The list's next page, in Folio's inline control row. The last page draws
 * none. While the list is read, whether there is a next page waits too.
 */
export function NextPage({
  onPress,
  waiting = false,
}: {
  /** The next page, or nothing on the last page. */
  onPress: (() => void) | undefined;
  waiting?: boolean;
}) {
  if (waiting) return <ControlPlaceholder size="sm" width={92} />;
  if (onPress === undefined) return null;
  return (
    <div className="review-inline">
      <Action label="Next page" size="sm" onPress={onPress} />
    </div>
  );
}

/** Records in a panel; while the read runs, one placeholder row. */
export function RecordList({
  label,
  rows,
  waiting = false,
}: {
  label: string;
  rows: readonly RecordRow[];
  waiting?: boolean;
}) {
  return (
    <div className="fo-panel">
      <ContentList
        label={label}
        rows={
          waiting
            ? [{ id: "waiting", title: "", detail: "", meta: true, waiting }]
            : rows
        }
      />
    </div>
  );
}

/** One labelled count, or another fact, as a fact row shows it. */
export type CountRow = readonly [label: string, value: string];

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
  rows: readonly CountRow[];
  link?: FactLink;
  waiting?: boolean;
}) {
  const facts: (readonly [string, ReactNode])[] = rows.map(([label, value]) =>
    waiting
      ? factPlaceholder(label, "3em")
      : [
          label,
          <span className="numeric" key={label}>
            {value}
          </span>,
        ],
  );
  if (link !== undefined)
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

/** One row of a records table: its key and the text of each column. */
export type TableRow = { id: string; cells: Record<string, string> };

/** A table of records in a panel; while the read runs, one waiting row. */
export function OperatorTable({
  label,
  columns,
  rows,
  waiting = false,
}: {
  label: string;
  columns: readonly RecordColumn[];
  rows: readonly TableRow[];
  waiting?: boolean;
}) {
  const drawn = waiting
    ? [
        {
          id: "waiting",
          cells: Object.fromEntries(
            columns.map((column) => [
              column.key,
              <TextBar key={column.key} width="70%" />,
            ]),
          ),
        },
      ]
    : rows;
  return (
    <div className="fo-panel">
      <RecordTable label={label} columns={columns} rows={drawn} />
    </div>
  );
}

/** What a list or a record says when one has nothing in it. */
export function NoneYet({ children }: { children: ReactNode }) {
  return <p className="fo-copy">{children}</p>;
}
