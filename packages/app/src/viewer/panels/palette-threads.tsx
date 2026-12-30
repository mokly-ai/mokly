import { Action } from "../../components/action";
import { Pending, StateMessage } from "../../components/page-parts";
import { PaneResource } from "../../components/resource-state";
import type { Resource } from "../../data/use-resource";
import { threadCopy } from "../threads/copy";

import type { ThreadOpening } from "./open-thread";
import { OpeningFrame } from "./opening-frame";
import { paletteNoMatch } from "./palette-tabs";
import { RefGroup } from "./ref-group";
import type { RefPlace } from "./refs-read";
import { SearchList } from "./search-list";
import type { ListField } from "./search-list";
import { startRow, threadGroups } from "./thread-groups";
import type { PaletteWork } from "./threads-read";

/**
 * What a capped read shows, in the one sentence that is true of it.
 *
 * The walk stops at `referencePageLimit`, and a list that stopped early looks
 * exactly like a complete one. The count is what was read rather than what
 * exists, because the read stopped before anything could count the rest.
 *
 * No action is offered. The search filters the rows already read, so it cannot
 * reach a reference past the cap, and the product has no control that opens one
 * by name: an instruction that cannot work costs the reader the effort of
 * trying it and leaves them believing the reference is gone.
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
 * directly under the search field, above the rows.
 */
function MoreReferences({ shown }: { shown: number }) {
  return (
    <StateMessage
      title="More branches and pull requests"
      icon="branch"
      testID="palette-more-references"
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
            testID="palette-set-up-publishing"
          />
        ) : undefined
      }
    >
      Branches appear here once Mokly has seen this repository.
    </StateMessage>
  );
}

/**
 * The command palette's Threads tab: the project's threads and the references
 * that belong to none, as `threadGroups` lists them, with the keys of
 * `SearchList`. The keys start on the reader's own thread or reference, and
 * Enter there closes the panel, because they are already there. A refused open
 * of a reference stands over the list, which stays.
 */
export function ThreadsTab({
  work,
  reload,
  opening,
  place,
  query,
  onQuery,
  field,
  setUpPublishing,
}: {
  work: Resource<PaletteWork>;
  reload: () => void;
  opening: ThreadOpening;
  place: RefPlace;
  query: string;
  onQuery: (next: string) => void;
  field: ListField;
  /**
   * Where Set up publishing goes; absent for a reader who does not administer
   * the project, as on the stage.
   */
  setUpPublishing?: string;
}) {
  const loaded = work.status === "ready" ? work.value : undefined;
  return (
    <SearchList
      field={field}
      query={query}
      onQuery={onQuery}
      groups={threadGroups(loaded, place, query, opening)}
      start={startRow(place)}
      listName={threadCopy.title}
    >
      {({ listbox, rows }) => (
        <PaneResource
          resource={work}
          waiting={
            // No text place here is the read's, so it is named for screen
            // readers only.
            <Pending label="Loading threads" labelMode="screen-reader-only">
              <RefGroup label={threadCopy.title} waiting="6em" />
              <RefGroup label={threadCopy.palette.add} waiting="9em" />
            </Pending>
          }
          failure={threadCopy.readFailed}
          onRetry={reload}
        >
          {({ refs, active }) => {
            const shown = refs.branches.length + refs.pullRequests.length;
            // A search that matches nothing and a project that has nothing
            // are different states, and only one has a search to clear.
            if (query.trim().length === 0 && shown + active.length === 0)
              return <NoBranches setUpPublishing={setUpPublishing} />;
            // One card, not two. While the read is capped, the reason a
            // search found nothing is the cap rather than the search.
            if (rows === 0)
              return (
                <StateMessage title={paletteNoMatch.threads.title}>
                  {refs.truncated ? capped(shown) : paletteNoMatch.threads.line}
                </StateMessage>
              );
            return (
              <OpeningFrame opening={opening}>
                {refs.truncated && <MoreReferences shown={shown} />}
                {listbox}
              </OpeningFrame>
            );
          }}
        </PaneResource>
      )}
    </SearchList>
  );
}
