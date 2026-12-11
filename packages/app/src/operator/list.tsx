import { useEffect, useState } from "react";

import { Action } from "../components/action";
import { ListTable } from "../components/dashboard/list-table";
import type {
  ListColumn,
  ListLayout,
  ListRow,
} from "../components/dashboard/list-table";
import { Pending, StateMessage } from "../components/page-parts";
import { PaneError } from "../components/resource-state";
import type { OperatorListQuery } from "../data/operator";
import { useResource } from "../data/use-resource";
import type { Resource } from "../data/use-resource";
import { operatorPath } from "../navigation/paths";
import { NotFoundScreen } from "../screens/app/not-found-screen";

import { useListAddress } from "./list-address";
import { NextPage, NoneYet, SearchField } from "./parts";
import { refusedOperator } from "./route";
import { OperatorSurface } from "./surface";

/** What one list of records says. Each list's own module writes its words. */
export interface ListCopy {
  part: "users" | "workspaces";
  /** The `data-mkc-screen` name of the list. */
  screen: string;
  title: string;
  /** The search field's label and its field name. */
  search: { label: string; name: string };
  /** The empty state's title when a search matches nothing. */
  noMatch: string;
  /** What the list says when it holds no record and no search is given. */
  none: string;
  /** The read's name while it runs. */
  loading: string;
  /** The failed read's title. */
  failed: string;
  /** The table's layout and its columns. */
  layout: ListLayout;
  columns: readonly ListColumn[];
}

/** One page of a list, as the API answers it. */
export interface ListPage<T> {
  items: T[];
  nextCursor: string | null;
}

/** What the list's layout needs from the list's read and its address. */
interface ListState {
  page: Resource<{ rows: readonly ListRow[]; next: string | null }>;
  /** Whether the search field waits too: only on the list's first read. */
  fieldWaits: boolean;
  /** Whether a search is in force, so an empty page matched nothing. */
  searching: boolean;
  draft: string;
  onDraft: (next: string) => void;
  onClear: () => void;
  onNext: (cursor: string) => void;
  onRetry: () => void;
}

/**
 * The search field, then the page, newest first, and the next page. A search
 * that matches nothing keeps what the operator typed and offers to clear it.
 * While the list is read, one row and the page control wait; on the first
 * read the field waits too. A failed read keeps the field, so the search can
 * run again from it.
 */
function ListLayout({ copy, state }: { copy: ListCopy; state: ListState }) {
  const { page } = state;
  const next = page.status === "ready" ? page.value.next : null;
  const field = (
    <SearchField
      label={copy.search.label}
      name={copy.search.name}
      value={state.draft}
      onChange={state.onDraft}
      waiting={state.fieldWaits}
    />
  );
  const waitingRows = (
    <>
      <ListTable
        label={copy.title}
        layout={copy.layout}
        columns={copy.columns}
        rows={[]}
        waiting
      />
      <NextPage onPress={undefined} waiting />
    </>
  );
  if (page.status === "loading" && state.fieldWaits)
    return (
      <Pending label={copy.loading} labelMode="screen-reader-only">
        <div className="fo-stack">
          {field}
          {waitingRows}
        </div>
      </Pending>
    );
  return (
    <div className="fo-stack">
      {field}
      {page.status === "loading" ? (
        <Pending label={copy.loading} labelMode="screen-reader-only">
          {waitingRows}
        </Pending>
      ) : page.status === "error" ? (
        <PaneError
          title={copy.failed}
          error={page.error}
          onRetry={state.onRetry}
        />
      ) : page.value.rows.length === 0 && state.searching ? (
        <StateMessage
          title={copy.noMatch}
          action={
            <Action label="Clear search" size="md" onPress={state.onClear} />
          }
        />
      ) : page.value.rows.length === 0 ? (
        <NoneYet>{copy.none}</NoneYet>
      ) : (
        <>
          <ListTable
            label={copy.title}
            layout={copy.layout}
            columns={copy.columns}
            rows={page.value.rows}
          />
          <NextPage
            onPress={next === null ? undefined : () => state.onNext(next)}
          />
        </>
      )}
    </div>
  );
}

/** A list's frame and layout while the session read runs, before any read. */
export function ListWait({ copy }: { copy: ListCopy }) {
  return (
    <OperatorSurface
      part={copy.part}
      screen={copy.screen}
      title={copy.title}
      back={{ href: operatorPath(), label: "Overview" }}
    >
      <ListLayout
        copy={copy}
        state={{
          page: { status: "loading" },
          fieldWaits: true,
          searching: false,
          draft: "",
          onDraft: () => undefined,
          onClear: () => undefined,
          onNext: () => undefined,
          onRetry: () => undefined,
        }}
      />
    </OperatorSurface>
  );
}

/**
 * One list of every tenant's records, read one page at a time by the search
 * and the cursor its address holds. A reader the API does not take for an
 * operator sees the app's not-found screen.
 */
export function ListPane<T>({
  copy,
  read,
  row,
}: {
  copy: ListCopy;
  read: (query: OperatorListQuery) => Promise<ListPage<T>>;
  row: (item: T) => ListRow;
}) {
  const address = useListAddress();
  const { search, cursor } = address;
  const loaded = useResource(
    () => read({ search, cursor }),
    copy.part + "\n" + (search ?? "") + "\n" + (cursor ?? ""),
  );
  const answer = loaded.state;
  const page: ListState["page"] =
    answer.status === "ready"
      ? {
          status: "ready",
          value: {
            rows: answer.value.items.map(row),
            next: answer.value.nextCursor,
          },
        }
      : answer;
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (page.status !== "loading") setSettled(true);
  }, [page.status]);
  const refused = page.status === "error" && refusedOperator(page.error);
  if (refused) return <NotFoundScreen />;
  return (
    <OperatorSurface
      part={copy.part}
      screen={copy.screen}
      title={copy.title}
      back={{ href: operatorPath(), label: "Overview" }}
    >
      <ListLayout
        copy={copy}
        state={{
          page,
          fieldWaits: page.status === "loading" && !settled,
          searching: search !== undefined,
          draft: address.draft,
          onDraft: address.setDraft,
          onClear: address.clear,
          onNext: address.next,
          onRetry: loaded.reload,
        }}
      />
    </OperatorSurface>
  );
}
