import type { CSSProperties } from "react";

import { mockLink } from "@mokly/mokly";

import { count } from "../../../../../../packages/ui/src/count/count.js";
import { useCurrentPage } from "../../parts/design_navigation.js";
import { CanvasGlyph } from "../canvas/glyphs.js";

import type { LayersTreeProps, LayersTreeRow } from "./layers-tree.js";

/** The glyph of each kind of row. */
const GLYPHS = {
  component: "component",
  element: "element",
  slot: "slot",
} as const;

/**
 * The head's lines below the title: the count line of the frame's
 * instances, or the line that says why the tree shows none, and the line of
 * a frame without element details.
 */
function HeadLines({
  components,
  instances,
  status,
}: {
  components: number | undefined;
  instances: number | undefined;
  status: LayersTreeProps["status"];
}) {
  if (status === "waiting")
    return (
      <p className="cv-layers-line" role="status">
        Waiting for the component preview.
      </p>
    );
  if (status === "unavailable")
    return (
      <p className="cv-layers-line">
        Component inspection is unavailable for this view.
      </p>
    );
  return (
    <>
      <p className="cv-layers-line">
        {instances === undefined || instances === 0
          ? "No registered components are used in this view."
          : `${count(instances, "instance")} · ${count(components ?? 0, "component")}`}
      </p>
      {status === "components" ? (
        <p className="cv-layers-line">
          Element details aren’t available for this frame.
        </p>
      ) : null}
    </>
  );
}

/** A row's disclosure, its glyph, its name, and its quiet detail. */
function RowContent({ row }: { row: LayersTreeRow }) {
  return (
    <>
      <span
        aria-hidden="true"
        className="cv-layer-disclosure"
        data-cv-disclosure={row.disclosure}
      >
        {row.disclosure === undefined ? null : (
          <CanvasGlyph name="chevron" size={12} />
        )}
      </span>
      <CanvasGlyph name={GLYPHS[row.kind]} size={12} />
      <span className="cv-layer-name">{row.name}</span>
      {row.detail === undefined ? null : (
        <span className="cv-layer-detail">
          {row.kind === "slot" ? ` · from ${row.detail}` : ` · ${row.detail}`}
        </span>
      )}
    </>
  );
}

/**
 * One row: a link to the artboard that shows its component or element
 * selected, current where that artboard is the rendered one, or else a
 * picture of itself. Its depth sets its indent and its guides.
 */
function Row({ row }: { row: LayersTreeRow }) {
  const current = useCurrentPage();
  const depth: CSSProperties & Record<"--cv-depth", number> = {
    "--cv-depth": row.depth,
  };
  const shared = {
    className: "cv-layer",
    "data-cv-kind": row.kind,
    "data-cv-state": row.state,
    style: depth,
  };
  const selected = row.state === "selected" ? "true" : undefined;
  return (
    <li>
      {row.destination === undefined ? (
        <span aria-current={selected} {...shared}>
          <RowContent row={row} />
        </span>
      ) : (
        <a
          aria-current={current(row.destination) ?? selected}
          href={mockLink(row.destination)}
          {...shared}
        >
          <RowContent row={row} />
        </a>
      )}
    </li>
  );
}

/**
 * The Layers tree of one frame's page, at the top of Inspect: the head with
 * the label, the frame's label, and the count line, then the rows under open
 * rows in their own region, which scrolls both ways, so a deep row keeps its
 * whole name. A static artboard runs no script, so the tree widget is a
 * picture of itself: each row opens the artboard of its selection, and its
 * disclosure shows whether it stands open. The separator under the tree, a
 * picture of its grip, splits Inspect's height with the details; where the
 * reader dragged it, the tree takes up to that share of the height.
 */
export function LayersTreeView({
  components,
  frame,
  instances,
  rows,
  separator,
  share,
  status,
}: LayersTreeProps) {
  const listed = status === "elements" || status === "components";
  const split:
    (CSSProperties & Record<"--cv-layers-share", string>) | undefined =
    share === undefined ? undefined : { "--cv-layers-share": `${share}%` };
  return (
    <section aria-label="Layers" className="cv-layers" style={split}>
      <div className="cv-layers-head">
        <h3 className="cv-layers-title">
          Layers <span className="cv-layers-frame">{frame}</span>
        </h3>
        <HeadLines
          components={components}
          instances={instances}
          status={status}
        />
      </div>
      {!listed || rows.length === 0 ? null : (
        <div className="cv-layers-scroll">
          <ul className="cv-layers-rows">
            {rows.map((row, index) => (
              <Row key={index} row={row} />
            ))}
          </ul>
        </div>
      )}
      {separator ? (
        <div aria-hidden="true" className="cv-layers-separator" />
      ) : null}
    </section>
  );
}
