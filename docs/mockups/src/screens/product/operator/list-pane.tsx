import type { Viewport } from "@mokly/mokly";

import type { ScreenState } from "../../../fixtures/product-states";
import { stateScreenPath } from "../../../fixtures/product-states";
import { ListTable } from "../dashboard/list-table";
import type { ListColumn, ListLayout, ListRow } from "../dashboard/list-table";
import { Action, Pending, StateMessage } from "../page-parts";

import { NextPage, NoneYet, SearchField } from "./parts";
import { ReadFailed } from "./record-states";
import type { OperatorPaneId } from "./surface";
import { OperatorSurface, operatorPath } from "./surface";

/** What one list of records says and holds. */
export interface ListCopy {
  pane: Exclude<OperatorPaneId, "overview">;
  title: string;
  /** The search field's label and its field name. */
  search: { label: string; name: string };
  /** What the field holds when a search matches nothing. */
  unmatched: string;
  /** The empty state's title when a search matches nothing. */
  noMatch: string;
  /** What the list says when it holds no record and no search is given. */
  none: string;
  /** The read's name while it runs. */
  loading: string;
  /** The failed read's title. */
  failed: string;
  /** The table's layout, its columns and its first page of rows. */
  layout: ListLayout;
  columns: readonly ListColumn[];
  rows: readonly ListRow[];
}

/**
 * A list of every tenant's records: the search field, the first page newest
 * first, and the next page. A search that matches nothing keeps what the
 * operator typed and offers to clear it. A list with no record at all, in a
 * fresh environment, says so under the empty field and offers no page. While
 * the list is read, the field,
 * one row and the page control draw their waiting forms. A failed read keeps
 * the field, so the search can run again from it.
 */
/** A list's states, and the list that holds no record and no search. */
export type ListState = ScreenState | "none";

function List({ copy, state }: { copy: ListCopy; state: ListState }) {
  const waiting = state === "loading";
  return (
    <div className="fo-stack">
      <SearchField
        label={copy.search.label}
        name={copy.search.name}
        waiting={waiting}
        {...(state === "empty" ? { value: copy.unmatched } : {})}
      />
      {state === "empty" ? (
        <StateMessage
          title={copy.noMatch}
          action={
            <Action
              label="Clear search"
              to={operatorPath(copy.pane)}
              size="md"
            />
          }
        />
      ) : state === "error" ? (
        <ReadFailed title={copy.failed} retry={operatorPath(copy.pane)} />
      ) : state === "none" ? (
        <NoneYet>{copy.none}</NoneYet>
      ) : (
        <>
          <ListTable
            label={copy.title}
            layout={copy.layout}
            columns={copy.columns}
            rows={copy.rows}
            waiting={waiting}
          />
          <NextPage waiting={waiting} />
        </>
      )}
    </div>
  );
}

/** One list in the operator surface, in one of its four states. */
export function ListPane({
  copy,
  viewport,
  state,
}: {
  copy: ListCopy;
  viewport: Viewport;
  state: ListState;
}) {
  return (
    <OperatorSurface
      pane={copy.pane}
      viewport={viewport}
      title={copy.title}
      screen={stateScreenPath(operatorPath(copy.pane), state)}
      back={{ to: operatorPath("overview"), label: "Overview" }}
    >
      {state === "loading" ? (
        <Pending label={copy.loading} labelMode="screen-reader-only">
          <List copy={copy} state={state} />
        </Pending>
      ) : (
        <List copy={copy} state={state} />
      )}
    </OperatorSurface>
  );
}
