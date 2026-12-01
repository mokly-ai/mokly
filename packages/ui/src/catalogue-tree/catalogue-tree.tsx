/**
 * The catalogue tree: sections and folders as native `<details>`, and entry
 * rows. The host builds the tree
 * as plain records and receives each disclosure choice through a callback,
 * and the elements that it moves focus or scroll to through refs.
 */

import type { Ref } from "react";

import { ChevronIcon, FolderIcon, FolderOpenIcon } from "../icons/icons.js";

import {
  disclosureHandlers,
  filterMark,
  type DisclosureActions,
} from "./tree-disclosure.js";
import { RowLink, rowStyle } from "./tree-link.js";
import type {
  NavigationFolder,
  NavigationLeaf,
  NavigationRow,
  NavigationSection,
} from "./tree-records.js";

export type {
  NavigationDisclosure,
  NavigationEntryKind,
  NavigationFolder,
  NavigationLeaf,
  NavigationLink,
  NavigationRow,
  NavigationSection,
} from "./tree-records.js";

/** The elements of the tree that a host moves focus or scroll to. */
export interface NavigationTargets {
  /**
   * Receives the link of the current page's row, such as for a host that
   * scrolls it into view after a navigation.
   */
  currentRowRef?: Ref<HTMLAnchorElement> | undefined;
  /**
   * Names the summary of each section and folder by its disclosure key, such
   * as for a host that focuses a folder that it reveals. Keep the ref of each
   * key the same across renders.
   */
  summaryRef?:
    ((disclosure: string) => Ref<HTMLElement> | undefined) | undefined;
}

/** An authored folder row and the rows that it holds. */
function Folder({
  actions,
  folder,
  targets,
}: {
  actions: DisclosureActions;
  folder: NavigationFolder;
  targets: NavigationTargets;
}) {
  const handlers = disclosureHandlers(actions, folder);
  return (
    <details
      className="mbk-nav-group mbk-reset"
      data-filter-open={filterMark(folder.filterOpen)}
      data-nav-folder={folder.key}
      data-nav-disclosure={folder.disclosure}
      hidden={folder.hidden}
      onToggle={handlers.onToggle}
      open={folder.open}
    >
      <summary
        className="mbk-nav-row mbk-reset"
        onClick={handlers.onSummaryClick}
        ref={targets.summaryRef?.(folder.disclosure)}
        style={rowStyle(folder.depth)}
      >
        <span className="mbk-nav-ico folder mbk-reset">
          <FolderIcon />
          <FolderOpenIcon />
        </span>
        <span className="mbk-nav-label mbk-reset">{folder.label}</span>
        {folder.count > 0 ? (
          <span className="mbk-nav-count mbk-reset">{folder.count}</span>
        ) : null}
      </summary>
      <Rows actions={actions} rows={folder.rows} targets={targets} />
    </details>
  );
}

/** An entry row: one link. */
function Leaf({
  leaf,
  targets,
}: {
  leaf: NavigationLeaf;
  targets: NavigationTargets;
}) {
  return <RowLink currentRef={targets.currentRowRef} link={leaf.link} />;
}

/** Every row at one level of a section or a folder. */
function Rows({
  actions,
  rows,
  targets,
}: {
  actions: DisclosureActions;
  rows: readonly NavigationRow[];
  targets: NavigationTargets;
}) {
  return (
    <>
      {rows.map((row) =>
        row.kind === "folder" ? (
          <Folder
            actions={actions}
            folder={row}
            key={row.key}
            targets={targets}
          />
        ) : (
          <Leaf key={row.link.key} leaf={row} targets={targets} />
        ),
      )}
    </>
  );
}

/** A top-level section and its rows. */
function Section({
  actions,
  section,
  targets,
}: {
  actions: DisclosureActions;
  section: NavigationSection;
  targets: NavigationTargets;
}) {
  const handlers = disclosureHandlers(actions, section);
  return (
    <details
      className="mbk-nav-section mbk-reset"
      data-filter-open={filterMark(section.filterOpen)}
      data-nav-disclosure={section.disclosure}
      data-nav-section={section.id}
      hidden={section.hidden}
      onToggle={handlers.onToggle}
      open={section.open}
    >
      <summary
        className="mbk-nav-section-head mbk-reset"
        onClick={handlers.onSummaryClick}
        ref={targets.summaryRef?.(section.disclosure)}
      >
        <span aria-hidden="true" className="mbk-nav-section-chevron mbk-reset">
          <ChevronIcon />
        </span>
        {section.label}
      </summary>
      <Rows actions={actions} rows={section.rows} targets={targets} />
    </details>
  );
}

/**
 * Every section of the tree. Section and folder summaries report a choice
 * through `onDisclosure` only while the tree is interactive; otherwise each
 * `<details>` keeps its native toggle. An entry's toggle always reports.
 */
export function CatalogueTree({
  currentRowRef,
  interactive,
  onDisclosure,
  sections,
  summaryRef,
}: NavigationTargets & {
  interactive: boolean;
  /**
   * Receives a disclosure key and the open state that the reader chose for a
   * section, a folder, or an entry's list.
   */
  onDisclosure?: ((disclosure: string, open: boolean) => void) | undefined;
  sections: readonly NavigationSection[];
}) {
  const actions = { interactive, onDisclosure };
  const targets = { currentRowRef, summaryRef };
  return (
    <>
      {sections.map((section) => (
        <Section
          actions={actions}
          key={section.disclosure}
          section={section}
          targets={targets}
        />
      ))}
    </>
  );
}
