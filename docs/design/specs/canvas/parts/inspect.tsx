import { Fragment, type ReactNode } from "react";

import { MetadataCode } from "../../../../../packages/ui/src/metadata-row/metadata-row.js";
import { CanvasGlyph } from "../../library/canvas/glyphs.js";
import { optional, useDesignInstance } from "../../library/composition.js";
import { changeStatusBadge } from "../../library/controls/change-status.js";
import {
  framesFilter,
  type FramesFilterProps,
} from "../../library/inspector/frames-filter.js";
import { MetaRow } from "../../parts/metadata_row.js";
import {
  PendingDescription,
  type PendingDetails,
} from "../loading/parts/details.js";

import { ElementDetailsNote } from "./element_details.js";
import type { CanvasEntry } from "./entries.js";

/**
 * A path that may wrap after each slash, so a long path breaks between its
 * folders rather than inside a name.
 */
export function WrappingPath({ path }: { path: string }) {
  const parts = path.split("/");
  return (
    <>
      {parts.map((part, index) =>
        index < parts.length - 1 ? (
          <Fragment key={index}>
            <span className="cv-path-part">{part}/</span>
            <wbr />
          </Fragment>
        ) : (
          <span className="cv-path-part" key={index}>
            {part}
          </span>
        ),
      )}
    </>
  );
}

/**
 * The class of a section, and of the section that the panel, or Inspect's
 * details, open scrolled to, as after a selection or once a reader unfolds
 * a section.
 */
function sectionClass(base: string, initial: boolean | undefined): string {
  return initial ? `${base} cv-initial` : base;
}

/**
 * One section of the right panel, in any tab: its head, with a count where
 * one is known.
 */
export function InspectSection({
  children,
  count,
  initial,
  title,
}: {
  children: ReactNode;
  count?: number | undefined;
  /** The panel opens scrolled to this section. */
  initial?: boolean | undefined;
  title: string;
}) {
  return (
    <section aria-label={title} className={sectionClass("cv-sec", initial)}>
      <h3 className="cv-sec-head">
        {title}
        {count === undefined ? null : (
          <>
            {" "}
            <span className="cv-sec-count">{count}</span>
          </>
        )}
      </h3>
      {children}
    </section>
  );
}

/**
 * A folded section of a panel tab: a native disclosure whose head names the
 * section and its count where one is known. An unfolded section starts open.
 */
function InspectFold({
  children,
  count,
  initial,
  name,
  open,
  title,
}: {
  children?: ReactNode;
  count?: number | undefined;
  /** The panel opens scrolled to this section. */
  initial?: boolean | undefined;
  name: string;
  /** The section starts unfolded. */
  open?: boolean | undefined;
  title: string;
}) {
  return (
    <details
      className={sectionClass("cv-sec cv-fold", initial)}
      data-cv-section={name}
      open={open}
    >
      <summary className="cv-sec-head">
        <span className="cv-fold-title">
          {title}
          {count === undefined ? null : (
            <>
              {" "}
              <span className="cv-sec-count">{count}</span>
            </>
          )}
        </span>
        <CanvasGlyph name="chevron" size={14} />
      </summary>
      {children === undefined ? null : (
        <div className="cv-fold-body">{children}</div>
      )}
    </details>
  );
}

/**
 * Whether Inspect draws its Props section, as `packages/viewer/src/shell/props_section.ts` says for the product. Cal
 * took the section out on 2026-12-22 and plans to bring it back, so each
 * artboard keeps the section's content, and this switch draws it again.
 */
const PROPS_SECTION_SHOWN: boolean = false;

/**
 * Inspect's folded Props section, under Selection. The artboards that own
 * the section's design draw it with `designed` while the product leaves it
 * out; the other artboards then draw nothing.
 */
export function InspectProps({
  children,
  count,
  designed = false,
  initial,
  open,
}: {
  children: ReactNode;
  count?: number | undefined;
  /** The artboard owns the design of the section. */
  designed?: boolean | undefined;
  /** The details open scrolled to the section. */
  initial?: boolean | undefined;
  /** The section starts unfolded. */
  open?: boolean | undefined;
}) {
  if (!designed && !PROPS_SECTION_SHOWN) return null;
  return (
    <InspectFold
      count={count}
      initial={initial}
      name="props"
      open={open}
      title="Props"
    >
      {children}
    </InspectFold>
  );
}

/**
 * The head of Browse: the entry's title with its kind and its change status,
 * its description, its path and source, and the rest of its Details rows.
 * The catalogue index gives the title, the status, and the rows, so they
 * show at once; until the route's details arrive, the description's place
 * holds their state.
 */
export function InspectHead({
  description,
  details,
  entry,
  rows,
  source,
}: {
  description: string;
  /**
   * The route's details while they load or failed, which carry the
   * description; they arrived by default.
   */
  details?: PendingDetails | undefined;
  entry: CanvasEntry;
  /** The entry's other Details rows, such as Schemes and Tags. */
  rows?: ReactNode;
  source: string;
}) {
  const status = useDesignInstance("inspect-status");
  return (
    <section aria-label="Details" className="cv-sec cv-ins-head">
      <div className="cv-ins-title">
        <h2>{entry.title}</h2>
        {entry.kind === "component" ? (
          <span className="cv-kind-tag">
            <CanvasGlyph name="component" size={12} />
            Component
          </span>
        ) : null}
        {entry.status === undefined ? null : (
          <changeStatusBadge.Component
            moklyInstance={status}
            status={entry.status}
          />
        )}
      </div>
      {details === undefined ? (
        <p className="cv-ins-desc">{description}</p>
      ) : (
        <PendingDescription details={details} />
      )}
      <div className="cv-ins-rows">
        <MetaRow name="path" label="Path">
          <MetadataCode>
            <WrappingPath path={entry.path} />
          </MetadataCode>
        </MetaRow>
        <MetaRow name="source" label="Source">
          <MetadataCode>
            <WrappingPath path={source} />
          </MetadataCode>
        </MetaRow>
        {rows}
      </div>
    </section>
  );
}

/**
 * The Frames section of Browse: the shown frames' count, and the Frames
 * filter with Highlight components.
 */
export function InspectFrames({
  count,
  filter,
  initial,
}: {
  count: number;
  filter: FramesFilterProps;
  /** The panel opens scrolled to the Frames section. */
  initial?: boolean | undefined;
}) {
  return (
    <InspectSection count={count} initial={initial} title="Frames">
      <framesFilter.Component
        moklyInstance={useDesignInstance("frames")}
        viewports={filter.viewports}
        mobile={filter.mobile}
        desktop={filter.desktop}
        light={filter.light}
        dark={filter.dark}
        highlight={filter.highlight}
        {...optional("lightOnly", filter.lightOnly)}
        {...optional("unavailable", filter.unavailable)}
      />
    </InspectSection>
  );
}

/**
 * Inspect's Selection section while nothing on the canvas is selected: the
 * hint, and, while the frame's element details load, the line that says so
 * directly below the section's head, above the hint, where the line stands
 * in every state of the section.
 */
export function InspectSelection({
  loading = false,
}: {
  /** The frame's element details are still loading. */
  loading?: boolean | undefined;
}) {
  return (
    <InspectSection title="Selection">
      {loading ? <ElementDetailsNote status="loading" /> : null}
      <p className="cv-hint">Click an element on a frame to inspect it.</p>
    </InspectSection>
  );
}
