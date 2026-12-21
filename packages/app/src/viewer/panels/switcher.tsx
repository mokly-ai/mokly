import { Action } from "../../components/action";
import { Pending, StateMessage } from "../../components/page-parts";
import { PaneResource } from "../../components/resource-state";

import { RefGroup } from "./ref-group";
import { matching, refRowId } from "./ref-rows";
import { refRows } from "./refs-read";
import type { RefPlace, RefsRead } from "./refs-read";
import { SearchList } from "./search-list";
import type { ListField } from "./search-list";

/** What the listbox of the switcher's rows holds, which names it. */
const listName = "Branches and pull requests";

/**
 * What a capped read shows, in the one sentence that is true of it.
 *
 * The walk stops at `referencePageLimit`, and a list that stopped early looks
 * exactly like a complete one. The count is what was read rather than what
 * exists, because the read stopped before anything could count the rest.
 *
 * No action is offered. The search filters the rows already read, so it cannot
 * reach a reference past the cap, and the product has no control that opens one
 * by name — an instruction that cannot work costs the reader the effort of
 * trying it and leaves them believing the reference is gone. Milestone 13J
 * takes the search term to the API, which is what makes an action true here.
 */
export function capped(shown: number): string {
  return (
    "This list shows the first " +
    shown.toLocaleString() +
    " branches and pull requests."
  );
}

/**
 * The same sentence where the reader who cannot find their branch is looking:
 * directly under the search field, above the rows. At the foot of the list it
 * sat past a thousand rows, so a capped list still looked complete to anyone
 * who did not scroll to the very end.
 */
function MoreReferences({ shown }: { shown: number }) {
  return (
    <StateMessage
      title="More branches and pull requests"
      icon="branch"
      testID="switcher-more-references"
    >
      {capped(shown)}
    </StateMessage>
  );
}

/**
 * A project Mokly has observed nothing of yet. With no search to clear, the one
 * way on is to publish, which only a reader who administers the project is
 * offered: its address is absent for everyone else.
 */
export function NoBranches({ setUpPublishing }: { setUpPublishing?: string }) {
  return (
    <StateMessage
      title="No branches yet"
      icon="branch"
      action={
        setUpPublishing ? (
          <Action
            label="Set up publishing"
            tone="primary"
            size="md"
            icon="external"
            href={setUpPublishing}
            testID="switcher-set-up-publishing"
          />
        ) : undefined
      }
    >
      Branches appear here once Mokly has seen this repository.
    </StateMessage>
  );
}

/**
 * Every reference the reader can open: the repository's branches with the
 * default first, and the project's agent branches among them, then its pull
 * requests. Each row carries what its newest attempt did, or what an agent
 * branch's sandbox gives the stage, so choosing one is a decision the reader
 * can make from the list rather than by opening it. It is the command
 * palette's Branches tab, whose `query` the palette holds, and `refs` is the
 * palette's read of the references.
 *
 * The search keeps the keyboard, as `SearchList` gives it. Its active row is
 * the reader's own reference until the reader moves or edits, and Enter on
 * that row closes the panel, because they are already there. The rows are
 * the options of one listbox that the search controls, in a group for each
 * kind.
 */
export function SwitcherPanel({
  refs,
  place,
  query,
  onQuery,
  field,
  setUpPublishing,
}: {
  refs: RefsRead;
  place: RefPlace;
  query: string;
  onQuery: (next: string) => void;
  field?: ListField;
  /**
   * Where Set up publishing goes; absent for a reader who does not administer
   * the project, as on the stage.
   */
  setUpPublishing?: string;
}) {
  const loaded = refs.state.status === "ready" ? refs.state.value : undefined;
  const { branches, pullRequests } = refRows(loaded, place);
  // The shown groups, in their order, are also the order that the keys move
  // through, so a group cannot show without its keys or keys without a group.
  const groups = [
    { label: "Branches", rows: matching(branches, query) },
    { label: "Pull requests", rows: matching(pullRequests, query) },
  ];
  return (
    <SearchList
      field={field ?? { disabled: refs.state.status !== "ready" }}
      query={query}
      onQuery={onQuery}
      groups={groups}
      start={place.current && refRowId(place.current)}
      listName={listName}
    >
      {({ listbox, rows }) => (
        <PaneResource
          resource={refs.state}
          waiting={
            // The search keeps its place. No text place here is the read's,
            // so it is named for screen readers only.
            <Pending label="Loading branches" labelMode="screen-reader-only">
              <RefGroup label="Branches" waiting="6em" />
              <RefGroup label="Pull requests" waiting="9em" />
            </Pending>
          }
          failure="Branches couldn’t load"
          onRetry={refs.reload}
        >
          {(value) => {
            const shown = value.branches.length + value.pullRequests.length;
            if (rows === 0) {
              // A search that matches nothing and a project that has nothing
              // are different states, and only one has a search to clear.
              return query.trim().length > 0 ? (
                // One card, not two. While the read is capped, the reason a
                // search found nothing is the cap rather than the search, and
                // "clear the search to see every branch" is false beside it:
                // clearing it shows the same thousand.
                <StateMessage title="No branch or pull request matches">
                  {value.truncated
                    ? capped(shown)
                    : "Clear the search to see every branch and pull request."}
                </StateMessage>
              ) : (
                <NoBranches setUpPublishing={setUpPublishing} />
              );
            }
            return (
              <>
                {value.truncated && <MoreReferences shown={shown} />}
                {listbox}
              </>
            );
          }}
        </PaneResource>
      )}
    </SearchList>
  );
}
