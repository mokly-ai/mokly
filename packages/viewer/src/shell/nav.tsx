/**
 * The catalogue column. This container reads the store, the identifier, the
 * shared hierarchy, and the host's readers, builds the column's records, and
 * `@mokly/ui/catalogue-navigation` renders them. The scroll restoration,
 * the folder reveal, and the drag mark on the shell root stay here, because
 * they read the store or span the shell root.
 */

import { useMemo } from "react";

import { CatalogueNavigation } from "@mokly/ui/catalogue-navigation";

import type { ShellContext } from "./context.js";
import { useShellIdentifier } from "./identifier_context.js";
import { navEntryLinks, navEntryStep } from "./nav_entry_step.js";
import { navFilter, navStatus } from "./nav_filter.js";
import { useNavigationResize } from "./nav_resize.js";
import { navSection } from "./nav_rows.js";
import { useNavigationScroll } from "./nav_scroll.js";
import { useCatalogueSearch } from "./nav_search.js";
import { useCatalogueReaders } from "./remote_presence.js";
import { useShellRoot } from "./root_context.js";
import { useShellKeyAction } from "./shell_key_bindings.js";
import { useShellKeyHints } from "./shell_key_sheet.js";
import { useLatestShellStore, useShellStore } from "./store_context.js";

/** The served catalogue navigation column. */
/** The command of the All and Changes filter. */
const FILTER_KEYS = { filter: "filter" } as const;

export function CatalogueNav({ context }: { context: ShellContext }) {
  const store = useShellStore();
  const latest = useLatestShellStore(store);
  const navigationId = useShellIdentifier("mb-nav");
  const collapseAllRef = useShellRoot()?.elements.collapseAll;

  const resize = useNavigationResize(store, latest);
  const { context: runtimeContext, interactive, sections } = store;
  const {
    disclosures,
    filterBaseline,
    selection: { view, search, tags },
  } = store.state;
  const { activeId } = context;
  const readers = useCatalogueReaders();
  const navSelection = useMemo(
    () => ({ view, search, tags }),
    [view, search, tags],
  );
  const rows = useMemo(
    () =>
      sections.map((section) =>
        navSection(section, {
          activeId,
          context: runtimeContext,
          readers,
          state: { disclosures, filterBaseline, selection: navSelection },
        }),
      ),
    [
      activeId,
      disclosures,
      filterBaseline,
      navSelection,
      readers,
      runtimeContext,
      sections,
    ],
  );
  const entries = useMemo(
    () => rows.flatMap((section) => navEntryLinks(section.rows)),
    [rows],
  );
  const scroll = useNavigationScroll(store, rows);
  const catalogueSearch = useCatalogueSearch(store);
  const actions = useMemo(
    () => ({
      onCollapseAll: () => latest.current.collapseAll(),
      onDisclosure: (key: string, open: boolean) =>
        latest.current.setDisclosure(key, open),
      onScroll: (top: number) => latest.current.setNavScroll(top),
      onView: (view: "all" | "changes") => latest.current.setView(view),
    }),
    [latest],
  );
  const filter = useMemo(
    () => navFilter(context, navSelection.view),
    [context, navSelection.view],
  );
  const step = (direction: 1 | -1): boolean => {
    if (latest.current.state.panelShown === "changes") return false;
    const entry = navEntryStep(
      entries,
      direction,
      context.snapshotId !== undefined,
    );
    if (!entry?.href) return false;
    latest.current.navigateLink(entry.href);
    return true;
  };
  useShellKeyAction("nextEntry", () => step(1));
  useShellKeyAction("previousEntry", () => step(-1));
  useShellKeyAction("filter", () => {
    if (!filter) return false;
    actions.onView(filter.view === "all" ? "changes" : "all");
    return true;
  });
  const keyHints = useShellKeyHints(FILTER_KEYS);
  return useMemo(() => {
    return (
      <CatalogueNavigation
        {...actions}
        {...resize}
        {...scroll}
        base={context.base}
        busy={
          navSelection.view === "changes" &&
          (filter?.status === "pending" || filter?.status === "preparing")
        }
        collapseAllRef={collapseAllRef}
        filter={filter}
        id={navigationId}
        interactive={interactive}
        keyHints={keyHints}
        search={catalogueSearch}
        sections={rows}
        status={navStatus(context, navSelection, rows)}
      />
    );
  }, [
    actions,
    collapseAllRef,
    context,
    filter,
    interactive,
    keyHints,
    navSelection,
    navigationId,
    resize,
    rows,
    scroll,
    catalogueSearch,
  ]);
}
