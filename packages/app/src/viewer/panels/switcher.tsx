import { useId, useState } from "react";

import { Action } from "../../components/action";
import { Pending, StateMessage } from "../../components/page-parts";
import { PaneResource } from "../../components/resource-state";
import { discoveryAnswer, grantedDiscovery } from "../../data/agent-discovery";
import { useConfiguration } from "../../data/configuration-provider";
import type { PublicationRef } from "../../data/publications";
import { useResource } from "../../data/use-resource";
import { PanelKeys, usePanelClose } from "../panel";

import { rowElementId, useActiveRow } from "./active-row";
import type { RowTab } from "./active-row";
import { branchRows } from "./agent-rows";
import { RefGroup } from "./ref-group";
import { followed, matching, readRefs, refRowId, rowFor } from "./ref-rows";
import { SwitcherSearch } from "./switcher-search";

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
function capped(shown: number): string {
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
 * can make from the list rather than by opening it.
 *
 * The search keeps the keyboard. Its active row is the reader's own reference
 * until the reader moves or edits, also when that reference arrives after the
 * panel opened. Each edit of the search makes the first match active, the
 * arrows move it through the listed rows, and Enter opens it: a row that leads
 * somewhere is followed as a press on it is, and the reader's own row closes
 * the panel, because they are already there. Enter with Meta or Control opens
 * a row that leads somewhere in a new tab, as a Command-click on its link
 * does, and leaves the panel as it is. The panel ends with these keys, and
 * names Move and Open only while a row is active. The rows are the options of
 * one listbox that the search controls, in a group for each kind.
 */
export function SwitcherPanel({
  projectId,
  workspaceSlug,
  projectSlug,
  current,
  address,
  onFollow,
  onFollowAgent,
  setUpPublishing,
}: {
  projectId: string;
  workspaceSlug: string;
  projectSlug: string;
  /** The reference the reader is on, whose row says Current. */
  current?: PublicationRef;
  /**
   * The reference that the address names, whose agent branch's row says
   * Current: a saved publication or a build of an agent branch is not the
   * branch's own address.
   */
  address?: PublicationRef;
  onFollow: (href: string) => void;
  /** Called as the reader follows an agent branch's row, with its name. */
  onFollowAgent?: (branch: string) => void;
  /**
   * Where Set up publishing goes; absent for a reader who does not administer
   * the project, as on the stage.
   */
  setUpPublishing?: string;
}) {
  const [search, setSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const close = usePanelClose();
  const listId = useId();
  // The rows wait for the page's configuration answer, so that agent
  // branches never join a list that the reader already sees.
  const discovery = discoveryAnswer(useConfiguration());
  const refs = useResource(
    () => readRefs(projectId, grantedDiscovery(discovery)),
    "viewer-refs:" + projectId + (discovery.kind === "on" ? "|agents" : ""),
    discovery.kind !== "pending",
  );
  const loaded = refs.state.status === "ready" ? refs.state.value : undefined;
  const branches = branchRows(loaded?.branches ?? [], {
    workspaceSlug,
    projectSlug,
    current,
    address,
    follow: onFollow,
    onFollowAgent,
  });
  const pullRequests = (loaded?.pullRequests ?? []).map((row) =>
    followed(rowFor(row, workspaceSlug, projectSlug, current), onFollow),
  );
  // The shown groups, in their order, are also the order that the keys move
  // through, so a group cannot show without its keys or keys without a group.
  const groups = [
    { label: "Branches", rows: matching(branches, search) },
    { label: "Pull requests", rows: matching(pullRequests, search) },
  ];
  const rows = groups.flatMap((group) => group.rows);
  const { active, step } = useActiveRow(
    rows.map((row) => row.id),
    search,
    current && refRowId(current),
  );
  // The active row draws the focus, and the search names it, only while the
  // search holds the focus, so the panel never shows two focus indicators.
  const shownActive = searchFocused ? active : undefined;
  const open = (tab: RowTab) => {
    const row = rows.find((listedRow) => listedRow.id === active);
    if (tab === "new") {
      // The browser opens the row's address in a tab of its own, and the
      // panel, the search's focus and the active row stay as they are. The
      // desktop shell loads a popup to one of its own addresses in its one
      // window, as it does for a Command-click on the row's link.
      if (row?.href !== undefined) window.open(row.href, "_blank", "noopener");
    } else if (row?.current) close?.();
    else row?.onFollow?.();
  };
  return (
    <div className="fo-panel-stack">
      <PanelKeys rowActive={shownActive !== undefined} />
      <SwitcherSearch
        value={search}
        onChange={setSearch}
        disabled={refs.state.status !== "ready"}
        combobox={{
          controls: listId,
          open: rows.length > 0,
          activeDescendant:
            shownActive === undefined
              ? undefined
              : rowElementId(listId, shownActive),
        }}
        onFocusChange={setSearchFocused}
        onStep={step}
        onOpen={open}
      />
      <PaneResource
        resource={refs.state}
        waiting={
          // The search keeps its place, disabled until there is something to
          // search. No text place here is the read's, so it is named for
          // screen readers only.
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
          if (rows.length === 0) {
            // A search that matches nothing and a project that has nothing are
            // different states, and only one of them has a search to clear.
            return search.trim().length > 0 ? (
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
              {/* The listbox that the search controls holds the groups and
                  nothing else. It lays them out as the panel's stack does. */}
              <div
                className="fo-panel-stack"
                role="listbox"
                id={listId}
                aria-label={listName}
              >
                {groups.map((group) => (
                  <RefGroup
                    key={group.label}
                    label={group.label}
                    rows={group.rows}
                    listId={listId}
                    active={shownActive}
                  />
                ))}
              </div>
            </>
          );
        }}
      </PaneResource>
    </div>
  );
}
