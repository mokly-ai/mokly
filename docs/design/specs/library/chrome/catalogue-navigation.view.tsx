import { useId } from "react";

import { mockLink, type Viewport } from "@mokly/mokly";

import {
  CatalogueNavigation,
  type NavigationSearch,
  type NavigationStatus,
} from "../../../../../packages/ui/src/catalogue-navigation/catalogue-navigation.js";
import { useCurrentPage } from "../../parts/design_navigation.js";
import { optional } from "../composition.js";
import { tagPicker } from "../controls/tag-picker.js";

import {
  navigationSections,
  type NavigationRow,
} from "./catalogue-navigation-sections.js";
import type { CatalogueNavigationProps } from "./catalogue-navigation.js";

type ChangesStatus = NonNullable<CatalogueNavigationProps["changesStatus"]>;

/**
 * The status line under Changes, as the shell words it: the detection at
 * work or failed, or no changed row. It shows only while Changes is chosen,
 * and a ready Changes list with rows hides it.
 */
function navigationStatus(
  changesStatus: ChangesStatus,
  changedOnly: boolean,
  rows: number,
): NavigationStatus {
  return {
    hidden: !changedOnly || (changesStatus === "ready" && rows > 0),
    message: changesStatus === "ready" ? "none" : changesStatus,
  };
}

/**
 * The search of the column. Its toggle links to the artboard that shows the
 * search opened or closed, as Close search does, and each without one is a
 * picture. The field ends with the registered tag picker. Search has no key
 * here, as in the cloud, whose command palette takes the search keys.
 */
function navigationSearch(
  id: string,
  search: CatalogueNavigationProps["search"],
): NavigationSearch {
  if (search === undefined) return { id, open: false };
  const { activeTag, open, pickerDestination, pickerOpen, query, tags } =
    search;
  const toggle =
    search.toggleDestination === undefined
      ? undefined
      : mockLink(search.toggleDestination);
  return {
    closeHref: open ? toggle : undefined,
    id,
    open,
    query,
    tagPicker: open ? (
      <tagPicker.Component
        tags={tags}
        open={pickerOpen}
        {...optional("activeTag", activeTag)}
        {...optional("toggleDestination", pickerDestination)}
      />
    ) : null,
    toggleHref: toggle,
  };
}

/**
 * The shipped catalogue navigation. A static artboard runs no script, so the
 * filter links to the artboard that shows the other view, and the search's
 * toggle to the one that shows the search opened or closed. Collapse all and
 * the separator are pictures, and each section keeps its native disclosure.
 * Changes that is not ready shows its status line in place of the rows. Its
 * frame carries the drawer flag that this component's stylesheet draws: the
 * drawer presentation, and every mobile render, draw the open drawer.
 */
export function CatalogueNavigationView({
  activeDestination,
  activeKey,
  activeLabel,
  changedCount,
  changedOnly,
  changesStatus = "ready",
  showChanges = true,
  rows,
  presentation,
  search,
  allDestination,
  changesDestination,
  viewport,
}: CatalogueNavigationProps & { viewport: Viewport }) {
  const id = useId();
  const currentPage = useCurrentPage();
  const shown = changedOnly && changesStatus !== "ready" ? [] : rows;
  // The selected row, and a row that opens the artboard itself, are current.
  const current = (row: NavigationRow) =>
    (activeKey !== undefined
      ? row.key === activeKey
      : activeDestination !== undefined
        ? row.to === activeDestination
        : activeLabel !== undefined && row.label === activeLabel) ||
    (row.to !== undefined && currentPage(row.to) === "page");
  const drawer = presentation === "drawer" || viewport === "mobile";
  return (
    <div className="mbk-nav-frame" data-drawer={drawer ? "" : undefined}>
      <CatalogueNavigation
        busy={
          changedOnly &&
          (changesStatus === "pending" || changesStatus === "preparing")
        }
        filter={
          showChanges
            ? {
                count: changedCount,
                status: changesStatus,
                view: changedOnly ? "changes" : "all",
              }
            : undefined
        }
        filterHref={(view) => {
          const to =
            view === "all"
              ? changedOnly
                ? allDestination
                : undefined
              : changedOnly
                ? undefined
                : changesDestination;
          return to === undefined ? undefined : mockLink(to);
        }}
        id={id}
        interactive={false}
        maximumWidth={480}
        operable={false}
        resizable={!drawer}
        search={navigationSearch(`${id}search`, search)}
        sections={navigationSections(shown, { current })}
        status={
          showChanges
            ? navigationStatus(changesStatus, changedOnly, shown.length)
            : undefined
        }
        width={248}
      />
    </div>
  );
}
