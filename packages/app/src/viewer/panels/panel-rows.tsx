import { createListStyles, List, ListItem } from "@firna/ui/list";
import { useSharedUiTheme } from "@firna/ui/theme";
import type { ReactNode } from "react";

import { AppLink } from "../../components/app-link";
import { RowContent, StateDot } from "../../components/controls";
import type { RowPress, StatusTone } from "../../components/controls";
import { WaitingDot } from "../../components/placeholder-rows";
import { TextBar } from "../../components/placeholders";
import { useCompact } from "../../layout/viewport";

/**
 * How a row's title reads: a branch is a reference and reads in mono, a pull
 * request keeps its number and title in sans, and anything else is plain.
 */
type TitleForm = "plain" | "reference" | "pullRequest";

/**
 * One row of a panel's list: the switcher's references, History's commits,
 * Share's screens and the projects panel's projects.
 * A row that goes somewhere is the link as a whole, and a row that chooses is
 * the button as a whole. The row the reader is on takes the neutral fill,
 * and its `mark` says so at the row's end.
 */
export type PanelRow = {
  id: string;
  title: string;
  form?: TitleForm;
  detail?: string;
  status?: StatusTone;
  /**
   * The glyph that leads a row with no status, such as an action's or a
   * screen's, in the status dot's column.
   */
  glyph?: ReactNode;
  /** The short SHA, in mono before the row's end. */
  sha?: string;
  /** Whether this is the row the reader is on. */
  current?: boolean;
  /**
   * Whether the row stands first, out of the list's order: the entry the
   * stage shows when the list's page does not hold it.
   */
  pinned?: boolean;
  /** What the row's end says for the row the reader is on, such as Current. */
  mark?: string;
  /**
   * The row's one status, at its end in the danger tone, such as Build
   * failed. With `href` it is a link of its own beside the row's link.
   */
  flag?: RowFlag;
} & RowPress;

/** A row's one status: its words, and where it leads when it is a link. */
export interface RowFlag {
  label: string;
  href?: string;
  /** Takes the destination's place, for a flag whose owner drives the move. */
  onFollow?: () => void;
}

/**
 * One row while the list's read runs, in the loaded row's own frame: an empty
 * title or detail is the answer's, so it draws as a bar, a detail that is
 * absent draws no line. A row that goes somewhere or chooses is no link and no
 * button yet, because its target needs the answer.
 */
export interface WaitingPanelRow {
  id: string;
  waiting: true;
  title: string;
  detail?: string;
  /** Whether the loaded row leads with a status dot. */
  status?: boolean;
  /** Whether the loaded row carries a short SHA. */
  sha?: boolean;
}

/** The size of a row's density in the package's list scale. */
export type RowSize = "sm" | "md";

/** The row's title in its form. */
function Title({ title, form = "plain" }: Pick<PanelRow, "title" | "form">) {
  if (form === "pullRequest") {
    // A pull request's title starts with its number, which never holds a
    // space, so the first word is the number.
    const [number, ...words] = title.split(" ");
    return (
      <span className="fo-canvas-row-title">
        <span className="fo-canvas-row-number">{number}</span> {words.join(" ")}
      </span>
    );
  }
  const reference = form === "reference";
  return (
    <span
      className={
        reference
          ? "fo-canvas-row-title fo-canvas-row-reference"
          : "fo-canvas-row-title"
      }
    >
      {title}
    </span>
  );
}

/**
 * The row's end: its flag, the mark of the row the reader is on, or an empty
 * column that keeps the SHAs in line. A flag that leads somewhere is a link
 * beside the row's own link, never inside it, so a press on it opens its own
 * place and a press on the rest of the row opens the row's. `endId` is the
 * id of the flag or the mark, for an option that it names too.
 */
export function RowEnd({ row, endId }: { row: PanelRow; endId?: string }) {
  const { flag } = row;
  if (flag !== undefined)
    return (
      <span className="fo-canvas-row-end" id={endId}>
        {flag.href === undefined ? (
          <span className="fo-canvas-row-flag">{flag.label}</span>
        ) : (
          <AppLink
            href={flag.href}
            onPress={flag.onFollow}
            className="fo-canvas-row-flag"
          >
            {flag.label}
          </AppLink>
        )}
      </span>
    );
  return row.mark === undefined ? (
    <span className="fo-canvas-row-end" />
  ) : (
    <span className="fo-canvas-row-end fo-canvas-row-mark" id={endId}>
      {row.mark}
    </span>
  );
}

/**
 * The classes of a loaded row's frame: the row the reader is on, and the row
 * that a search's keys are on.
 */
export function frameClass(row: PanelRow, active: boolean): string {
  let name = "content-list-row";
  if (row.current) name += " fo-canvas-row-current";
  if (active) name += " fo-canvas-row-active";
  if (row.pinned) name += " fo-canvas-row-pinned";
  return name;
}

/** What leads a loaded row: its status dot, else its glyph, else nothing. */
function leading(row: PanelRow): ReactNode {
  if (row.status) return <StateDot tone={row.status} />;
  if (row.glyph === undefined) return undefined;
  return <span className="fo-canvas-row-glyph">{row.glyph}</span>;
}

/** A loaded row's content: the package's list row with its title in form. */
export function RowItem({ row, size }: { row: PanelRow; size: RowSize }) {
  return (
    <ListItem
      size={size}
      title={<Title title={row.title} form={row.form} />}
      description={row.detail}
      leading={leading(row)}
      trailing={
        row.sha === undefined ? undefined : (
          <span className="row-meta mono-value">{row.sha}</span>
        )
      }
    />
  );
}

/**
 * One loaded row: the package's list row, the link as a whole when the row
 * goes somewhere or the button as a whole when it chooses, with the row's end
 * beside it.
 */
function Row({ row, size }: { row: PanelRow; size: RowSize }) {
  return (
    <div className={frameClass(row, false)}>
      <RowContent row={row}>
        <RowItem row={row} size={size} />
      </RowContent>
      <RowEnd row={row} />
    </div>
  );
}

/**
 * The detail line of a waiting row: a bar in the line box that the package
 * gives a row's description at this density.
 */
function WaitingDetail({ size }: { size: RowSize }) {
  const line = createListStyles(useSharedUiTheme(), size).itemDescription;
  return (
    <span
      style={{ fontSize: line.fontSize, lineHeight: line.lineHeight + "px" }}
    >
      <TextBar width="13em" />
    </span>
  );
}

/**
 * One row while the list's read runs, in the loaded row's own frame: the
 * same title, detail, dot and SHA places, each a bar where the answer
 * supplies it, and the row's end empty.
 */
function WaitingRow({ row, size }: { row: WaitingPanelRow; size: RowSize }) {
  return (
    <div className="content-list-row">
      <ListItem
        size={size}
        title={
          row.title ? (
            <Title title={row.title} />
          ) : (
            <span className="fo-canvas-row-title">
              <TextBar width="9em" />
            </span>
          )
        }
        description={
          row.detail === undefined
            ? undefined
            : row.detail || <WaitingDetail size={size} />
        }
        leading={row.status ? <WaitingDot /> : undefined}
        trailing={
          row.sha ? (
            <span className="row-meta mono-value">
              <TextBar width="5em" />
            </span>
          ) : undefined
        }
      />
      <span className="fo-canvas-row-end" />
    </div>
  );
}

/**
 * A panel's list in Canvas, as the catalogue's `PanelList` draws it: the
 * package's list and rows at the surface's density, whose lines the shared
 * `viewer-canvas-panels.css` draws. The shared content list draws a row's title only in the package's
 * sans and has no row the reader is on, so the panels draw this one.
 */
export function PanelList({
  label,
  rows,
}: {
  label: string;
  rows: readonly (PanelRow | WaitingPanelRow)[];
}) {
  const size = useCompact() ? "md" : "sm";
  return (
    <div className="fo-canvas-rows">
      <List
        accessibilityLabel={label}
        items={[...rows]}
        itemKey={(row) => row.id}
        size={size}
        separators={false}
        renderItem={(row) =>
          "waiting" in row ? (
            <WaitingRow row={row} size={size} />
          ) : (
            <Row row={row} size={size} />
          )
        }
      />
    </div>
  );
}
