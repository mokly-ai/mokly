/**
 * The labels of highlighted component instances over a preview: a layer that
 * lets the pointer through to the preview, and in it one button for each
 * instance, at the place that the host measured. A press selects the
 * instance. A static depiction that runs no script draws a label as a link to
 * an address, or as a picture of itself. A label that only draws lets the
 * pointer through to the preview too.
 */

import type { CSSProperties, ReactNode, Ref } from "react";

/**
 * Where a label layer lies: over the whole viewport, as the workspace's labels
 * do, or over its viewer root, as the labels of a host's inspection do.
 */
export type LabelLayerPlacement = "root" | "viewport";

/**
 * The inline place of each layer, in the order that the shell writes it. The
 * viewport layer lies over the canvas and its highlight masks, and under the
 * canvas's floating chrome, which covers the labels as it covers the frames.
 */
const PLACEMENT: Readonly<Record<LabelLayerPlacement, CSSProperties>> = {
  root: { position: "absolute", inset: 0, pointerEvents: "none" },
  viewport: {
    inset: 0,
    overflow: "hidden",
    pointerEvents: "none",
    position: "fixed",
    zIndex: 5,
  },
};

/**
 * The layer that holds the labels. A layer without a placement takes its
 * place from the stylesheet of its viewer root.
 */
export function LabelLayer({
  children,
  depth,
  placement,
  ref,
}: {
  children?: ReactNode;
  /**
   * The mark of the depth that the labels show, such as the selection that
   * focuses the highlight, as `data-mokly-label-depth`, which
   * `labelLayerDepth` reads.
   */
  depth?: string | undefined;
  placement?: LabelLayerPlacement | undefined;
  /** Receives the layer, against which the host measures the labels. */
  ref?: Ref<HTMLDivElement> | undefined;
}) {
  return (
    <div
      className="mbk-reset"
      data-mokly-label-depth={depth}
      data-mokly-label-layer=""
      ref={ref}
      style={placement === undefined ? undefined : PLACEMENT[placement]}
    >
      {children}
    </div>
  );
}

/** The mark of the depth that a layer's labels show, if the host gave one. */
export function labelLayerDepth(layer: Element): string | undefined {
  return layer.getAttribute("data-mokly-label-depth") ?? undefined;
}

/**
 * The box of a label that shows, with the workspace instance that it names
 * and the id of the label.
 */
export interface LabelBox {
  box: DOMRect;
  /** The label's `instanceKey`, if it names a workspace instance. */
  instanceKey: string | undefined;
  /** The label's `labelKey`, if the host gave it one. */
  labelKey: string | undefined;
}

/**
 * The boxes of the labels of a layer that show, in CSS pixels from the
 * viewport, each with its instance and its id, for a host that places the
 * labeled instances in view or that measures its labels.
 */
export function labelLayerBoxes(layer: Element): LabelBox[] {
  return [
    ...layer.querySelectorAll<HTMLElement>(".mbk-highlight-label"),
  ].flatMap((label) => {
    const box = label.getBoundingClientRect();
    return box.width > 0 || box.height > 0
      ? [
          {
            box,
            instanceKey: label.dataset.instanceKey,
            labelKey: label.dataset.moklyLabelKey,
          },
        ]
      : [];
  });
}

/**
 * A distance from an edge of the layer: pixels, or, in a static depiction
 * that cannot measure, a CSS length such as `calc(100% - 145px)`.
 */
export type LabelOffset = number | string;

/**
 * One label: the instance's name at its place over the preview. A label names
 * the instance of the workspace that it selects, or the label of a host's
 * inspection.
 */
export function HighlightLabel({
  current = false,
  href,
  instanceKey,
  interactive = true,
  labelKey,
  left,
  onSelect,
  pointerEvents,
  text,
  top,
}: {
  /**
   * Whether the label's address is the page that shows it, which marks the
   * link as the current page.
   */
  current?: boolean | undefined;
  /**
   * The address that a static depiction opens instead of selecting the
   * instance, such as another document that shows the instance selected. The
   * label is then a link.
   */
  href?: string | undefined;
  /** The key of the workspace instance, as `data-instance-key`. */
  instanceKey?: string | undefined;
  /**
   * Whether a label without an address is a button, as it is by default.
   * `false` draws such a label as a picture of itself, for a label that only
   * draws and for a static depiction that runs no script. The pointer passes
   * through the picture to the preview under it.
   */
  interactive?: boolean;
  /**
   * The id of the label among the labels of its layer, such as a host
   * inspection's label, as `data-mokly-label-key`.
   */
  labelKey?: string | undefined;
  /** The distance from the layer's left edge. */
  left: LabelOffset;
  /** Receives each press of the button. */
  onSelect?: (() => void) | undefined;
  /**
   * `auto` also states the label's pointer events in its own style, as the
   * labels of a host's inspection do, so that no rule of the layer turns them
   * off. A picture with `auto` takes the pointer, and `none` lets the pointer
   * pass through a button or a link.
   */
  pointerEvents?: "auto" | "none" | undefined;
  /** The instance's name, such as "Button · primary". */
  text: string;
  /** The distance from the layer's top edge. */
  top: LabelOffset;
}) {
  const style = { left, pointerEvents, top };
  // Every kind of label keeps the keys that name it, so a host can measure it.
  const keys = {
    "data-instance-key": instanceKey,
    "data-mokly-label-key": labelKey,
  };
  if (href !== undefined)
    return (
      <a
        aria-current={current ? "page" : undefined}
        className="mbk-highlight-label mbk-reset"
        href={href}
        style={style}
        {...keys}
      >
        {text}
      </a>
    );
  if (!interactive)
    return (
      <span className="mbk-highlight-label mbk-reset" style={style} {...keys}>
        {text}
      </span>
    );
  return (
    <button
      className="mbk-highlight-label mbk-reset"
      {...keys}
      onClick={() => onSelect?.()}
      style={style}
      type="button"
    >
      {text}
    </button>
  );
}
