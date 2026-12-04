import type { CSSProperties } from "react";

import { mockLink } from "@mokly/mokly";

import { count } from "../../../../../../packages/ui/src/count/count.js";
import { ELEMENT_DETAILS_LINES } from "../../canvas/parts/element_details.js";
import { useCurrentPage } from "../../parts/design_navigation.js";
import { CanvasGlyph } from "../canvas/glyphs.js";

import type {
  LayersTreeProps,
  LayersTreeRow,
  LayersTreeState,
} from "./layers-tree.js";

/** The glyph of each kind of row. */
const GLYPHS = {
  component: "component",
  element: "element",
  slot: "slot",
} as const;

/**
 * The head's lines below the title: the count line of the frame's
 * instances, or the line that says why the tree shows none, and the line of
 * a frame without element details, or the polite status of a frame whose
 * element details load.
 */
function HeadLines({ tree }: { tree: LayersTreeState }) {
  if (tree.status === "waiting")
    return (
      <p className="cv-layers-line" role="status">
        Waiting for the component preview.
      </p>
    );
  if (tree.status === "unavailable")
    return (
      <p className="cv-layers-line">
        Component inspection is unavailable for this view.
      </p>
    );
  return (
    <>
      <p className="cv-layers-line">
        {tree.instances === 0
          ? "No registered components are used in this view."
          : `${count(tree.instances, "instance")} · ${count(tree.components, "component")}`}
      </p>
      {tree.status === "components" ? (
        <p className="cv-layers-line">{ELEMENT_DETAILS_LINES.unavailable}</p>
      ) : null}
      {tree.status === "loading" ? (
        <p className="cv-layers-line" role="status">
          {ELEMENT_DETAILS_LINES.loading}
        </p>
      ) : null}
    </>
  );
}

/**
 * The frame that the head names: the frame that the tree lists, or, on a
 * phone with nothing selected, one label for each frame that the picker
 * offers, of which the compact form shows the picked frame's.
 */
function FrameName({ frames }: { frames: LayersTreeProps["frames"] }) {
  const [only, ...others] = frames;
  return (
    <span className="cv-layers-frame">
      {others.length === 0
        ? only?.label
        : frames.map((frame) => (
            <span
              className="cv-layers-pick"
              data-cv-frame={frame.id}
              key={frame.id}
            >
              {frame.label}
            </span>
          ))}
    </span>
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
  frames,
  separator,
  share,
  tree,
}: LayersTreeProps) {
  const rows = "rows" in tree ? tree.rows : [];
  const split:
    (CSSProperties & Record<"--cv-layers-share", string>) | undefined =
    share === undefined ? undefined : { "--cv-layers-share": `${share}%` };
  return (
    <section aria-label="Layers" className="cv-layers" style={split}>
      <div className="cv-layers-head">
        <h3 className="cv-layers-title">
          Layers <FrameName frames={frames} />
        </h3>
        <HeadLines tree={tree} />
      </div>
      {rows.length === 0 ? null : (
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
