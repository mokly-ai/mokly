import type { ReactNode } from "react";

import { ContentList } from "../../../entries/design/content-list.mockup";
import { Input } from "../../../entries/design/input.mockup";
import { Action } from "../page-parts";
import { ControlPlaceholder } from "../placeholders";

/**
 * The parts the operator screens compose from the shared Folio parts: the
 * search field over a list, the list's page control, the phone's list of the
 * section's parts and the line a list says when it has no record. The tables,
 * tiles, charts and cards are the shared parts under `../dashboard` and
 * `../charts`; `record-states.tsx` holds the states a read ends in when it
 * brings no record.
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
        icon="search"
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

/** What a list or a record says when one has nothing in it. */
export function NoneYet({ children }: { children: ReactNode }) {
  return <p className="fo-copy">{children}</p>;
}
