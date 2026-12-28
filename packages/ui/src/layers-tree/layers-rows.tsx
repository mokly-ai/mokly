/**
 * The rows of the Layers tree: a tree widget with one tab stop, or, in a
 * static depiction that runs no script, a list of rows that are links or
 * pictures of themselves.
 */

import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

import { PlainList } from "../plain-list/plain-list.js";

import { LayerRowContent, layerRowMarks, layerRowStyle } from "./layer-row.js";
import { useKeptMarkedRow } from "./layers-keep.js";
import { layersKeyAction, layersRelations } from "./layers-keys.js";
import type { LayersTreeRow } from "./layers-records.js";
import { scrollRowIntoView } from "./layers-scroll.js";

/** How the tree widget reports the reader's choices. */
export interface LayersRowActions {
  /** Receives the id of a frame, component, or element row that the reader presses. */
  onSelect?: ((id: string) => void) | undefined;
  /** Receives a row's id and the open state that the reader chose. */
  onDisclosure?: ((id: string, open: boolean) => void) | undefined;
  /**
   * Receives the id of the row under the pointer, and `undefined` when the
   * pointer leaves it or the row goes. A new `rows` array reports the row
   * that stays under the pointer again, so keep the array while no row
   * changes what it names.
   */
  onHover?: ((id: string | undefined) => void) | undefined;
}

/** A static row: a link to its address, or a picture of itself. */
function StaticRow({ row }: { row: LayersTreeRow }) {
  const shared = {
    "aria-current": row.current
      ? ("page" as const)
      : row.marked
        ? ("true" as const)
        : undefined,
    className: "mbk-layer mbk-reset",
    ...layerRowMarks(row),
    style: layerRowStyle(row.depth),
  };
  return (
    <li className="mbk-reset">
      {row.href === undefined ? (
        <span {...shared}>
          <LayerRowContent row={row} />
        </span>
      ) : (
        <a href={row.href} {...shared}>
          <LayerRowContent row={row} />
        </a>
      )}
    </li>
  );
}

/** The rows of a static depiction, as a list in the rows region. */
export function StaticLayersRows({ rows }: { rows: readonly LayersTreeRow[] }) {
  return (
    <div className="mbk-layers-scroll mbk-reset">
      <PlainList className="mbk-layers-rows">
        {rows.map((row) => (
          <StaticRow key={row.id} row={row} />
        ))}
      </PlainList>
    </div>
  );
}

/** The row that a press acts on: a select, or a disclosure of a slot row. */
function press(row: LayersTreeRow, actions: LayersRowActions): void {
  if (row.layer.kind !== "slot") actions.onSelect?.(row.id);
  else if (row.disclosure !== "none")
    actions.onDisclosure?.(row.id, row.disclosure === "closed");
}

/**
 * Report the row under the pointer, and report it again after each change of
 * the rows, because its id can then name another layer. A browser reports no
 * leave of an element that the page removes, so a row that goes, or whose
 * tree goes, ends its hover here. Rows that the host builds during its answer
 * to such a report bring no other report, so a host whose rows are new at each
 * render does not answer itself without an end.
 */
function useRowHover(
  rows: readonly LayersTreeRow[],
  onHover: LayersRowActions["onHover"],
): (id: string | undefined) => void {
  const hovered = useRef<string>(undefined);
  const latest = useRef(onHover);
  const reporting = useRef(false);
  useLayoutEffect(() => {
    latest.current = onHover;
  });
  useLayoutEffect(() => {
    if (hovered.current === undefined) return;
    if (!rows.some(({ id }) => id === hovered.current))
      hovered.current = undefined;
    else if (reporting.current) return;
    // React renders the host's answer to this report before the microtask.
    reporting.current = true;
    queueMicrotask(() => {
      reporting.current = false;
    });
    latest.current?.(hovered.current);
  }, [rows]);
  useLayoutEffect(
    () => () => {
      if (hovered.current === undefined) return;
      hovered.current = undefined;
      latest.current?.(undefined);
    },
    [],
  );
  return (id) => {
    hovered.current = id;
    onHover?.(id);
  };
}

/**
 * The tree widget in its rows region. The row that holds the tab stop is
 * the row that the reader last moved to, else the selection's row, else the
 * first row. A new selection takes the tab stop, and while a row holds the
 * focus, the focus too, so the keys act from the row that holds both. A
 * cleared selection leaves the focus and the tab stop on the focused row.
 * The rule of `layers-keep.ts` keeps the selection's row in view in the
 * region.
 */
export function LayersRowsTree({
  actions: host,
  rows,
}: {
  actions: LayersRowActions;
  rows: readonly LayersTreeRow[];
}) {
  const relations = useMemo(() => layersRelations(rows), [rows]);
  const regionRef = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const noteDisclosure = useKeptMarkedRow(regionRef, list, rows);
  const hover = useRowHover(rows, host.onHover);
  // Each disclosure that the reader makes keeps the region still.
  const actions: LayersRowActions = {
    ...host,
    onDisclosure: (id, open) => {
      noteDisclosure();
      host.onDisclosure?.(id, open);
    },
  };
  const marked = rows.findIndex((row) => row.marked);
  const markedId = rows[marked]?.id;
  // The row that the reader moved to, with the selection of that moment, so
  // a later selection takes the tab stop back.
  const [moved, setMoved] = useState<{
    id: string;
    marked: string | undefined;
  }>();
  const movedIndex =
    moved !== undefined && moved.marked === markedId
      ? relations.index.get(moved.id)
      : undefined;
  const active = movedIndex ?? Math.max(marked, 0);
  // Whether the last key moved the tab stop, so the new row takes focus.
  const focusMove = useRef(false);

  const rowAt = (index: number) => list.current?.children.item(index);
  // The marked row of the last commit, so a change of it moves the focus.
  const lastMark = useRef(markedId);
  useLayoutEffect(() => {
    if (lastMark.current === markedId) return;
    lastMark.current = markedId;
    const items = list.current;
    const focused = items?.ownerDocument.activeElement;
    if (!items || !focused || focused.parentElement !== items) return;
    const item = rowAt(marked);
    if (item instanceof HTMLElement) {
      // The keep rule scrolls the new marked row into view.
      if (item !== focused) item.focus({ preventScroll: true });
      return;
    }
    const row = rows[[...items.children].indexOf(focused)];
    if (row) setMoved({ id: row.id, marked: undefined });
  });
  useLayoutEffect(() => {
    const region = regionRef.current;
    const item = rowAt(active);
    if (!focusMove.current || !region || !(item instanceof HTMLElement)) return;
    focusMove.current = false;
    item.focus({ preventScroll: true });
    scrollRowIntoView(region, item, rows[active]?.depth ?? 0, 0);
  });
  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const action = layersKeyAction(event.key, rows, relations, active);
    if (action === undefined) return;
    event.preventDefault();
    const row = rows[action.index];
    if (row === undefined) return;
    if (action.kind === "focus") {
      focusMove.current = true;
      setMoved({ id: row.id, marked: markedId });
    } else if (action.kind === "disclose")
      actions.onDisclosure?.(row.id, action.open);
    else press(row, actions);
  };
  return (
    <div className="mbk-layers-scroll mbk-reset" ref={regionRef}>
      <ul
        aria-label="Layers"
        className="mbk-layers-rows mbk-reset"
        onKeyDown={onKeyDown}
        ref={list}
        role="tree"
      >
        {rows.map((row, index) => (
          <li
            aria-expanded={
              row.disclosure === "none" ? undefined : row.disclosure === "open"
            }
            aria-level={row.depth + 1}
            aria-posinset={relations.position[index]}
            aria-selected={row.layer.kind === "slot" ? undefined : !!row.marked}
            aria-setsize={relations.size[index]}
            className="mbk-layer mbk-reset"
            {...layerRowMarks(row)}
            key={row.id}
            onClick={() => {
              setMoved({ id: row.id, marked: markedId });
              press(row, actions);
            }}
            onPointerEnter={() => hover(row.id)}
            onPointerLeave={() => hover(undefined)}
            role="treeitem"
            style={layerRowStyle(row.depth)}
            tabIndex={index === active ? 0 : -1}
          >
            <LayerRowContent
              onDisclosure={
                row.disclosure === "none"
                  ? undefined
                  : () => {
                      setMoved({ id: row.id, marked: markedId });
                      actions.onDisclosure?.(
                        row.id,
                        row.disclosure === "closed",
                      );
                    }
              }
              row={row}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
