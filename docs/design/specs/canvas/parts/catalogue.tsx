import type { CSSProperties } from "react";

import { CanvasGlyph } from "../../library/canvas/glyphs.js";
import {
  rowReaders,
  type RowReadersProps,
} from "../../library/chrome/row-readers.js";
import { optional, useDesignInstance } from "../../library/composition.js";
import { floatingPanel } from "../../library/panels/floating-panel.js";
import {
  NavTree,
  type CatalogueSearch,
  type ChangesStatus,
  type NavNode,
} from "../../parts/nav.js";

import type { CanvasChange } from "./change_steps.js";
import type { CanvasDestination } from "./destinations.js";
import { CANVAS_ALL_ROWS, CANVAS_CHANGES_ROWS, retarget } from "./nav_rows.js";
import type { PanelTab } from "./panel.js";
import { rowTarget } from "./row_targets.js";

/** The catalogue's filter, and the row of the selected entry. */
export interface CatalogueView {
  filter: "all" | "changes";
  /** The key of the selected entry's row; none with nothing selected. */
  activeKey?: string | undefined;
  /**
   * The artboards that other rows open where they differ from what the row
   * rule gives, by the row's key.
   */
  targets?: Readonly<Record<string, CanvasDestination>> | undefined;
  /**
   * The rows that the filter draws instead of the canonical branch's rows,
   * such as a catalogue that a tag filters.
   */
  rows?: readonly NavNode[] | undefined;
  /**
   * The entries that the Changes filter lists, in its order, from which the
   * change stepper counts: the canonical branch's by default, and none for a
   * catalogue whose `rows` replace the canonical ones.
   */
  changes?: readonly CanvasChange[] | undefined;
  /** The open search over the rows; the search is closed by default. */
  search?: CatalogueSearch | undefined;
  /** The Changes filter's availability, while the comparison is not ready. */
  changesStatus?: ChangesStatus | undefined;
  /** The count beside the Changes filter; the canonical branch's by default. */
  changedCount?: number | undefined;
  /** False for a catalogue without comparison data, which has no Changes filter. */
  showChanges?: boolean | undefined;
  /**
   * The people who have each row's entry open in a host that shows
   * presence, by the row's key, in the order in which they arrived.
   */
  readers?: Readonly<Record<string, RowReadersProps["readers"]>> | undefined;
}

/**
 * The readers of one row, anchored to the row of its entry at the row's end,
 * because the rows of the navigation part carry no readers.
 * `design-canvas-presence.css` names the anchor of each row that a drawing
 * gives readers.
 */
function RowReadersPlace({
  people,
  row,
}: {
  people: RowReadersProps["readers"];
  row: string;
}) {
  const anchor: CSSProperties & Record<"--cv-row-anchor", string> = {
    "--cv-row-anchor": `--cv-row-${row}`,
  };
  return (
    <span className="cv-readers-place" style={anchor}>
      <rowReaders.Component
        moklyInstance={useDesignInstance(`readers-${row}`)}
        readers={people}
      />
    </span>
  );
}

/** The foot of the Changes filter: the base that it compares with. */
function ChangesBase() {
  return (
    <span className="cv-base">
      <CanvasGlyph name="folder-branch" size={14} />
      Compared with <b>origin/main</b>
    </span>
  );
}

/**
 * The floating catalogue: the shipped catalogue navigation in the All or
 * Changes filter, in a floating panel, or in the catalogue sheet of the
 * compact form. Its rows open Canvas artboards only. The shipped tree marks
 * the selected row as the current page, so that row opens the artboard that
 * renders the catalogue. Every other row keeps the right panel's tab where
 * its entry has an artboard on it, unless the view names its artboard.
 */
export function CanvasCatalogue({
  close,
  design,
  sheet,
  tab,
  view,
}: {
  close?: CanvasDestination | undefined;
  /** The artboard that renders the catalogue. */
  design: CanvasDestination;
  sheet: boolean;
  /** The right panel's tab; none while no entry is selected. */
  tab: PanelTab | undefined;
  view: CatalogueView;
}) {
  const changes = view.filter === "changes";
  const rows = view.rows ?? (changes ? CANVAS_CHANGES_ROWS : CANVAS_ALL_ROWS);
  const { activeKey, targets = {} } = view;
  const target = (row: (typeof rows)[number]) =>
    row.key === activeKey
      ? design
      : (targets[row.key] ??
        (row.to === undefined || tab === undefined
          ? undefined
          : rowTarget(row.to, tab)));
  return (
    <floatingPanel.Component
      moklyInstance={useDesignInstance("catalogue-panel")}
      side="left"
      label="Catalogue"
      sheet={sheet}
      {...optional("closeDestination", sheet ? close : undefined)}
      {...(changes ? { foot: <ChangesBase /> } : {})}
    >
      <NavTree
        activeKey={activeKey}
        changedOnly={changes}
        changes={view.showChanges}
        changesStatus={view.changesStatus}
        changedCount={view.changedCount}
        search={view.search}
        nodes={rows.map((row) => {
          const to = target(row);
          return to === undefined ? row : retarget(row, to);
        })}
      />
      {Object.entries(view.readers ?? {}).map(([row, people]) => (
        <RowReadersPlace key={row} people={people} row={row} />
      ))}
    </floatingPanel.Component>
  );
}
