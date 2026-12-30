import { createListStyles } from "@firna/ui/list";
import { useSharedUiTheme } from "@firna/ui/theme";
import { useEffect, useId, useRef } from "react";
import type { CSSProperties } from "react";

import { AppLink } from "../../components/app-link";
import { TextBar } from "../../components/placeholders";
import { useCompact } from "../../layout/viewport";

import { rowElementId } from "./active-row";
import { frameClass, PanelList, RowEnd, RowItem } from "./panel-rows";
import type { PanelRow, RowSize, WaitingPanelRow } from "./panel-rows";

/** A reference while the switcher's read runs: its name and its line are the read's. */
const waitingRef: WaitingPanelRow = {
  id: "waiting",
  waiting: true,
  title: "",
  detail: "",
};

/**
 * The reset that the package's list gives its own list and items, for the
 * list and items of the options, which the package's list cannot hold.
 */
const listReset: CSSProperties = {
  listStyle: "none",
  margin: 0,
  padding: 0,
  position: "relative",
};

/**
 * One option of a listbox, in a list item of its own: a row that leads
 * somewhere is its link, which takes the option's role, id and selection and
 * keeps its address and presses, a row that chooses is its choice, which takes
 * the whole frame's press and the pointer as the button of `RowContent` does,
 * and the row the reader is on, which is neither, is its frame. The end of a
 * link's row, a flag or a mark, stands outside the option, so it names the
 * option too. The active option draws the row focus on its item, around the
 * item's own padding, and the whole item scrolls into view, also when a read
 * that updates the rows moves it to another `place` in the listbox.
 */
function OptionRow({
  row,
  size,
  padding,
  id,
  place,
  active,
}: {
  row: PanelRow;
  size: RowSize;
  padding: CSSProperties;
  id: string;
  /** How many options the listbox lists before this one. */
  place: number;
  active: boolean;
}) {
  const item = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (active) item.current?.scrollIntoView({ block: "nearest" });
  }, [active, place]);
  const content = <RowItem row={row} size={size} />;
  const endId = (row.flag ?? row.mark) && id + "-end";
  return (
    <li ref={item} role="none" style={{ ...listReset, ...padding }}>
      {row.onChoose ? (
        <div className={frameClass(row, active)}>
          <div
            className="row-choice"
            role="option"
            id={id}
            aria-selected={active}
            onClick={row.onChoose}
          >
            {content}
          </div>
          <RowEnd row={row} />
        </div>
      ) : row.href === undefined ? (
        <div
          className={frameClass(row, active)}
          role="option"
          id={id}
          aria-selected={active}
        >
          {content}
          <RowEnd row={row} />
        </div>
      ) : (
        <div className={frameClass(row, active)}>
          <AppLink
            href={row.href}
            onPress={row.onFollow}
            className="row-link"
            option={{
              id,
              selected: active,
              labelledBy: endId && id + " " + endId,
            }}
          >
            {content}
          </AppLink>
          <RowEnd row={row} endId={endId} />
        </div>
      )}
    </li>
  );
}

/** A length of the package's list styles as a CSS length. */
function cssLength(length: unknown): number | string | undefined {
  return typeof length === "number" || typeof length === "string"
    ? length
    : undefined;
}

/**
 * A group's rows as options of the switcher's listbox: the same rows at the
 * same density as `PanelList`, in a list and list items that `listReset` and
 * the package's item padding draw, because the package's list holds only
 * list items, which a listbox may not hold. The list and its items have no
 * role of their own. Each option's id comes from `listId`, the listbox's own
 * id, and the key of its row; the option of the row with the key `active` is
 * selected and draws the focus. `before` counts the options of the groups
 * above this one. Under a head that stands outside the listbox, the list is
 * itself the listbox's group, with the element id and the name of `group`.
 */
export function RefOptions({
  group,
  rows,
  listId,
  before,
  active,
}: {
  group?: { id: string; label: string };
  rows: readonly PanelRow[];
  listId: string;
  before: number;
  active?: string;
}) {
  const size = useCompact() ? "md" : "sm";
  const { list, item } = createListStyles(useSharedUiTheme(), size);
  const across = cssLength(item.paddingHorizontal);
  const along = cssLength(item.paddingVertical);
  const padding = {
    paddingRight: across,
    paddingLeft: across,
    paddingTop: along,
    paddingBottom: along,
  };
  return (
    <div
      className="fo-canvas-rows"
      {...(group && {
        role: "group",
        id: group.id,
        "aria-label": group.label,
      })}
    >
      <ul role="none" style={{ ...listReset, width: cssLength(list.width) }}>
        {rows.map((row, index) => (
          <OptionRow
            key={row.id}
            row={row}
            size={size}
            padding={padding}
            id={rowElementId(listId, row.id)}
            place={before + index}
            active={row.id === active}
          />
        ))}
      </ul>
    </div>
  );
}

/**
 * One group of the switcher's references under its label, as the catalogue's
 * `RefGroup` draws it. Only a group with references shows, so while the read
 * runs, `waiting` is the label's width in its own type, as a CSS length: the
 * label is a bar, and one placeholder row, `row` or a reference's, stands for
 * the rows. A loaded group is a group of the switcher's listbox, `listId`,
 * named by its label, `before` counts the options of the groups above it, and
 * `active` is the key of the row that the search's keys are on, when it is in
 * the group. A `name` label is a name that a person wrote, such as a branch,
 * so it keeps its own case, and a `hidden` label names the group for
 * assistive technology only.
 */
export function RefGroup(
  props: { label: string; name?: boolean; hidden?: boolean } & (
    | { rows: PanelRow[]; listId: string; before: number; active?: string }
    | { waiting: string; row?: WaitingPanelRow }
  ),
) {
  const labelId = useId();
  if ("waiting" in props)
    return (
      <section className="fo-ref-group">
        <span className="fo-group-label" aria-hidden="true">
          <TextBar width={props.waiting} />
        </span>
        <PanelList label={props.label} rows={[props.row ?? waitingRef]} />
      </section>
    );
  if (props.rows.length === 0) return null;
  const options = (
    <RefOptions
      rows={props.rows}
      listId={props.listId}
      before={props.before}
      active={props.active}
    />
  );
  if (props.hidden)
    return (
      <section className="fo-ref-group" role="group" aria-label={props.label}>
        {options}
      </section>
    );
  return (
    <section className="fo-ref-group" role="group" aria-labelledby={labelId}>
      <span
        className={
          props.name ? "fo-group-label fo-palette-name" : "fo-group-label"
        }
        id={labelId}
      >
        {props.label}
      </span>
      {options}
    </section>
  );
}
