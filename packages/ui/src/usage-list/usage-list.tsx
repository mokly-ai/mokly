/**
 * The Used by section at the end of the Browse tab: the use cases, screens
 * and components that use the entry, and, for a changed component, the
 * consumers that its change affects. Each row is one link to its consumer,
 * with the glyph of the consumer's kind and the count of its instances. A
 * list shows its first rows, and Show all shows the rest.
 */

import { useState, type ReactNode, type Ref } from "react";

import { count } from "../count/count.js";
import { CanvasIcon, FlowIcon } from "../icons/icons.js";
import { InspectHint, InspectSection } from "../inspect-panel/inspect-panel.js";
import { PlainList } from "../plain-list/plain-list.js";
import { TextButton } from "../text-button/text-button.js";

/** What a consumer is, which its row's glyph shows. */
export type UsageRowKind = "component" | "screen" | "use-case";

/** How a consumer uses the component. */
export interface UsageRowUse {
  /** Whether the consumer uses the component itself, not through another component. */
  direct: boolean;
  /** The number of the consumer's instances of the component. */
  instances: number;
}

/** One consumer of the entry. */
export interface UsageRow {
  /**
   * The consumer's address, which selects its recorded instance. Without it,
   * the row is a picture.
   */
  href?: string | undefined;
  /** The row's identity, which the row carries in `data-usage-link`. */
  id: string;
  /** The row's stable key: a row keeps its link element while its key stays. */
  key: string;
  kind: UsageRowKind;
  /** Whether the consumer is removed on the branch. */
  removed: boolean;
  title: string;
  /** The consumer's use of a component. A use case names its screens only. */
  use?: UsageRowUse | undefined;
}

/** The number of rows that a list shows before Show all. */
const SHOWN_ROWS = 5;

/** The lists, each with its heading. */
const LISTS = {
  "used-by": "Used by",
  affected: "Affected screens and components",
} as const;

/**
 * The glyph of each kind, drawn when a row renders. The module creates no
 * element while it loads, as `metadata-row.tsx` says.
 */
const GLYPHS: Record<UsageRowKind, () => ReactNode> = {
  component: () => <CanvasIcon name="component" size={14} />,
  screen: () => <CanvasIcon name="screen" size={14} />,
  "use-case": () => <FlowIcon size={14} />,
};

/** The count of a consumer's instances, short on screen and whole when read. */
function RowUse({ direct, instances }: UsageRowUse) {
  return (
    <>
      <span aria-hidden="true" className="mbk-usage-use mbk-reset">
        {direct ? "" : "nested · "}
        {`${instances}×`}
      </span>
      <span className="mbk-usage-use-text mbk-reset">
        {direct ? "" : "Nested use, "}
        {count(instances, "instance")}
      </span>
    </>
  );
}

/** One consumer: a link over its whole row, or a picture of it. */
function ConsumerRow({ row }: { row: UsageRow }) {
  const content = (
    <>
      {GLYPHS[row.kind]()}
      <span className="mbk-usage-title mbk-reset">
        {row.title}
        {row.removed ? " · Removed" : ""}
      </span>
      {row.use === undefined ? null : <RowUse {...row.use} />}
    </>
  );
  return row.href === undefined ? (
    <span className="mbk-usage-row mbk-reset">{content}</span>
  ) : (
    <a className="mbk-usage-row mbk-reset" href={row.href}>
      {content}
    </a>
  );
}

function UsageRows({
  headingRef,
  initiallyExpanded = false,
  list,
  rows,
  toggleHref,
}: {
  headingRef?: Ref<HTMLHeadingElement> | undefined;
  initiallyExpanded?: boolean | undefined;
  list: keyof typeof LISTS;
  rows: readonly UsageRow[];
  toggleHref?: string | undefined;
}) {
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const shown = expanded ? rows : rows.slice(0, SHOWN_ROWS);
  return (
    <InspectSection
      count={rows.length === 0 ? undefined : rows.length}
      headingRef={headingRef}
      label={LISTS[list]}
      name={list}
    >
      {rows.length === 0 ? (
        <InspectHint>No recorded consumers.</InspectHint>
      ) : (
        <PlainList className="mbk-usage-list">
          {shown.map((row) => (
            <li className="mbk-reset" data-usage-link={row.id} key={row.key}>
              <ConsumerRow row={row} />
            </li>
          ))}
        </PlainList>
      )}
      {rows.length > SHOWN_ROWS ? (
        <div className="mbk-usage-toggle mbk-reset">
          <TextButton
            href={toggleHref}
            onClick={() => setExpanded((current) => !current)}
          >
            {expanded ? "Show fewer" : `Show all ${rows.length}`}
          </TextButton>
        </div>
      ) : null}
    </InspectSection>
  );
}

/**
 * The consumers that use the entry, and, when it has any, the consumers that
 * its change affects.
 */
export function UsageList({
  affected,
  focusRef,
  initiallyExpanded,
  toggleHref,
  usedBy,
}: {
  affected: readonly UsageRow[];
  /** Receives the first heading, which the host focuses after Try again. */
  focusRef?: Ref<HTMLHeadingElement> | undefined;
  /** Whether Used by starts with all its rows. */
  initiallyExpanded?: boolean | undefined;
  /**
   * The address that Show all or Show fewer of Used by opens in a static
   * depiction, such as the document that shows the other state of the list.
   */
  toggleHref?: string | undefined;
  usedBy: readonly UsageRow[];
}) {
  return (
    <div className="mbk-usage mbk-reset" data-inspect-section="usage">
      <UsageRows
        headingRef={focusRef}
        initiallyExpanded={initiallyExpanded}
        list="used-by"
        rows={usedBy}
        toggleHref={toggleHref}
      />
      {affected.length ? <UsageRows list="affected" rows={affected} /> : null}
    </div>
  );
}

/**
 * The Used by section while its data loads, after the load failed, with Try
 * again, or while the catalogue has not been checked. It shows no count. A
 * static depiction that runs no script gives Try again an address, which
 * draws it as a link.
 */
export function UsageStatus({
  focusRef,
  onRetry,
  retryHref,
  status,
}: {
  /** Receives the loading status, which the host focuses after Try again. */
  focusRef?: Ref<HTMLParagraphElement> | undefined;
  /** Receives each press of Try again. */
  onRetry?: (() => void) | undefined;
  /**
   * The address that Try again opens in a static depiction, such as the
   * document that shows the data loading again.
   */
  retryHref?: string | undefined;
  status: "failed" | "loading" | "unchecked";
}) {
  return (
    <div className="mbk-usage mbk-reset" data-inspect-section="usage">
      <InspectSection label={LISTS["used-by"]} name="usage-status">
        {status === "unchecked" ? (
          <InspectHint>
            Usage is unavailable until the catalogue has been checked.
          </InspectHint>
        ) : status === "failed" ? (
          <>
            <p className="mbk-inspect-hint mbk-reset" role="alert">
              Usage couldn’t be loaded.
            </p>
            <TextButton href={retryHref} onClick={onRetry}>
              Try again
            </TextButton>
          </>
        ) : (
          <p
            className="mbk-inspect-hint mbk-reset"
            ref={focusRef}
            role="status"
            tabIndex={focusRef === undefined ? undefined : -1}
          >
            Loading usage…
          </p>
        )}
      </InspectSection>
    </div>
  );
}
