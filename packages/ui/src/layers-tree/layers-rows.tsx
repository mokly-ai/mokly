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
  type RefObject,
} from "react";

import { LayerRowContent, layerRowMarks, layerRowStyle } from "./layer-row.js";
import { layersKeyAction, layersRelations } from "./layers-keys.js";
import type { LayersTreeRow } from "./layers-records.js";
import { scrollRowIntoView } from "./layers-scroll.js";

/** The row height that a selection keeps in view above and below its row. */
const SELECTION_MARGIN = 24;

/** How the tree widget reports the reader's choices. */
export interface LayersRowActions {
  /** Receives the id of a component row or an element row that the reader presses. */
  onSelect?: ((id: string) => void) | undefined;
  /** Receives a row's id and the open state that the reader chose. */
  onDisclosure?: ((id: string, open: boolean) => void) | undefined;
  /** Receives the id of the row under the pointer, and `undefined` when it leaves. */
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

/** The rows of a static depiction, as a list. */
export function StaticLayersRows({ rows }: { rows: readonly LayersTreeRow[] }) {
  return (
    <ul className="mbk-layers-rows mbk-reset">
      {rows.map((row) => (
        <StaticRow key={row.id} row={row} />
      ))}
    </ul>
  );
}

/** The row that a press acts on: a select, or a disclosure of a slot row. */
function press(row: LayersTreeRow, actions: LayersRowActions): void {
  if (row.layer.kind !== "slot") actions.onSelect?.(row.id);
  else if (row.disclosure !== "none")
    actions.onDisclosure?.(row.id, row.disclosure === "closed");
}

/**
 * The tree widget. The row that holds the tab stop is the row that the
 * reader last moved to, else the selection's row, else the first row. A new
 * selection takes the tab stop, and scrolls its row into view with a row of
 * room above and below it, and its start into view sideways. A region that
 * shrinks keeps the selection's row in view when it stood in view.
 */
export function LayersRowsTree({
  actions,
  regionRef,
  rows,
}: {
  actions: LayersRowActions;
  /** The rows' scroll region. */
  regionRef: RefObject<HTMLDivElement | null>;
  rows: readonly LayersTreeRow[];
}) {
  const relations = useMemo(() => layersRelations(rows), [rows]);
  const list = useRef<HTMLUListElement>(null);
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
  const scrolled = useRef<string>(undefined);

  const rowAt = (index: number) => list.current?.children.item(index);
  useLayoutEffect(() => {
    const region = regionRef.current;
    const item = rowAt(active);
    if (!focusMove.current || !region || !(item instanceof HTMLElement)) return;
    focusMove.current = false;
    item.focus({ preventScroll: true });
    scrollRowIntoView(region, item, rows[active]?.depth ?? 0, 0);
  });
  useLayoutEffect(() => {
    if (markedId === undefined) {
      scrolled.current = undefined;
      return;
    }
    const region = regionRef.current;
    const item = rowAt(marked);
    if (scrolled.current === markedId || !region) return;
    if (!(item instanceof HTMLElement)) return;
    scrolled.current = markedId;
    scrollRowIntoView(region, item, rows[marked]?.depth ?? 0, SELECTION_MARGIN);
  }, [marked, markedId, regionRef, rows]);
  // A region that shrinks, such as in a phone's sheet that a selection
  // lowers, keeps the marked row in view, with its row of room, when the row
  // stood in view before.
  useLayoutEffect(() => {
    const region = regionRef.current;
    if (!region || marked < 0 || typeof ResizeObserver === "undefined") return;
    let height = region.clientHeight;
    const observer = new ResizeObserver(() => {
      const before = height;
      height = region.clientHeight;
      const item = rowAt(marked);
      if (height >= before || !(item instanceof HTMLElement)) return;
      // The row in view, with `room` above and below it.
      const shown = (view: number, room: number) =>
        item.offsetTop - room >= region.scrollTop &&
        item.offsetTop + item.offsetHeight + room <= region.scrollTop + view;
      // A height transition shrinks the region in steps, so each step keeps
      // the room, not only the row.
      if (shown(before, 0) && !shown(height, SELECTION_MARGIN))
        scrollRowIntoView(
          region,
          item,
          rows[marked]?.depth ?? 0,
          SELECTION_MARGIN,
        );
    });
    observer.observe(region);
    return () => observer.disconnect();
  }, [marked, regionRef, rows]);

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
          onPointerEnter={() => actions.onHover?.(row.id)}
          onPointerLeave={() => actions.onHover?.(undefined)}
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
                    actions.onDisclosure?.(row.id, row.disclosure === "closed");
                  }
            }
            row={row}
          />
        </li>
      ))}
    </ul>
  );
}
