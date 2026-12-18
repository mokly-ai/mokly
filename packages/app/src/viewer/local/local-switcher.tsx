import { useId, useState } from "react";

import type { LocalRepository } from "../../../../desktop/src/local-bridge";
import { checkoutRowId, checkoutRows } from "../../local/local-rows";
import type { ProjectMatch } from "../../local/use-project-match";
import { PanelKeys, usePanelClose } from "../panel";
import { rowElementId, useActiveRow } from "../panels/active-row";
import type { RowTab } from "../panels/active-row";
import { RefGroup } from "../panels/ref-group";
import { matching } from "../panels/ref-rows";
import { SwitcherSearch } from "../panels/switcher-search";

import { useCloudPart } from "./local-switcher-cloud";
import type { CloudActions } from "./local-switcher-cloud";

/** What the listbox of the switcher's rows holds, which names it. */
const listName = "Branches and checkouts";

/**
 * The switcher of a checkout: the search, which finds a branch or a
 * checkout, then the Local group of the repository's checkouts, then the
 * matched project's branches and pull requests, or what stands in their
 * place. The checkout the reader is on says Current and leads nowhere: a
 * plain Enter on it closes the panel, and Command or Control with Enter does
 * nothing, as in the cloud switcher. Every other local row opens its
 * checkout. The search's keys move through the local rows and the published
 * rows as one list, as in the cloud switcher.
 */
export function LocalSwitcherPanel({
  repository,
  currentId,
  homeFolder,
  match,
  onOpenCheckout,
  actions,
}: {
  repository: LocalRepository;
  currentId: string;
  homeFolder: string;
  match: ProjectMatch;
  onOpenCheckout: (checkoutId: string) => void;
  actions: CloudActions;
}) {
  const [search, setSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const close = usePanelClose();
  const listId = useId();
  const cloud = useCloudPart(match, actions);
  const local = checkoutRows(repository, currentId, {
    homeFolder,
    open: onOpenCheckout,
  });
  const groups = [
    { label: "Local", rows: matching(local, search) },
    ...cloud.groups.map((group) => ({
      label: group.label,
      rows: matching(group.rows, search),
    })),
  ];
  const rows = groups.flatMap((group) => group.rows);
  const { active, step } = useActiveRow(
    rows.map((row) => row.id),
    search,
    checkoutRowId(currentId),
  );
  const shownActive = searchFocused ? active : undefined;
  const open = (tab: RowTab) => {
    const row = rows.find((listed) => listed.id === active);
    if (row?.current) {
      if (tab === "same") close?.();
    } else if (
      tab === "new" &&
      row?.href !== undefined &&
      !row.id.startsWith(checkoutRowId(""))
    )
      window.open(row.href, "_blank", "noopener");
    else row?.onFollow?.();
  };
  return (
    <div className="fo-panel-stack">
      <PanelKeys rowActive={shownActive !== undefined} />
      <SwitcherSearch
        value={search}
        onChange={setSearch}
        disabled={false}
        label="Find a branch or checkout"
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
      {cloud.message}
    </div>
  );
}
