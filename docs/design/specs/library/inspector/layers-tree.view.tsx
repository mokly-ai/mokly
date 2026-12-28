import type { CSSProperties } from "react";

import { mockLink } from "@mokly/mokly";

import {
  LayersTree,
  type LayersTreeHead,
  type LayersTreeRow,
} from "../../../../../packages/ui/src/layers-tree/layers-tree.js";
import { useCurrentPage } from "../../parts/design_navigation.js";

import type {
  LayersTreeFrame,
  LayersTreeProps,
  LayersTreeRow as LayersPartRow,
  LayersTreeState,
} from "./layers-tree.js";

/**
 * The head's states of the current frame's tree: waiting or unavailable with
 * nothing to list, or, while the frame lists component rows alone, why.
 */
function treeHead(tree: LayersTreeState): LayersTreeHead {
  switch (tree.status) {
    case "waiting":
    case "unavailable":
      return { usage: tree.status };
    case "elements":
      return {};
    case "loading":
      return { elementDetails: "loading" };
    case "components":
      return { elementDetails: "unavailable" };
  }
}

/**
 * The package row of a part's row: its layer from its kind, name, and
 * detail, its marks, and its link to the artboard that shows its layer
 * selected, current where that artboard is the rendered one.
 */
function treeRow(
  row: LayersPartRow,
  index: number,
  current: (to: string) => "page" | undefined,
): LayersTreeRow {
  const detail = row.detail ?? "";
  return {
    id: String(index),
    depth: row.depth + 1,
    disclosure: row.disclosure ?? "none",
    layer:
      row.kind === "component"
        ? { kind: "component", title: row.name, instanceId: detail }
        : row.kind === "slot"
          ? { kind: "slot", name: row.name, writer: detail }
          : { kind: "element", name: row.name },
    marked: row.state === "selected",
    hovered: row.state === "hover",
    edited: row.edited,
    ...(row.destination === undefined
      ? {}
      : {
          href: mockLink(row.destination),
          current: current(row.destination) === "page",
        }),
  };
}

/**
 * A frame's row, one level above the rows of its page. In the compact form a
 * row that the canvas does not show there hides by its name's mark: a row of
 * the wide canvas alone, or a pick that the frame picker does not show.
 */
function frameRow(
  frame: LayersTreeFrame,
  row: Pick<LayersTreeRow, "disclosure" | "marked">,
  form: "pick" | "wide" | undefined,
  current: (to: string) => "page" | undefined,
): LayersTreeRow {
  return {
    id: `${form ?? "frame"}-${frame.id}`,
    depth: 0,
    ...row,
    edited: frame.edited,
    layer: {
      kind: "frame",
      glyph: frame.kind,
      name:
        form === undefined ? (
          frame.label
        ) : (
          <span
            className={`cv-layers-${form}`}
            data-cv-frame={form === "pick" ? frame.id : undefined}
          >
            {frame.label}
          </span>
        ),
    },
    ...(frame.destination === undefined
      ? {}
      : {
          href: mockLink(frame.destination),
          current: current(frame.destination) === "page",
        }),
  };
}

/** The count of the frames, as the head words it. */
const frameCount = (frames: number) =>
  frames === 1 ? "1 frame" : `${frames} frames`;

/**
 * The shipped Layers tree of the frames that the canvas shows, at the top of
 * Inspect, drawn as a static depiction: a row for each frame, and under the
 * current frame's row the rows of its page. Each row opens the artboard of
 * its selection, or is a picture of itself, and the separator is a picture of
 * its grip. A compact canvas that shows one frame alone lists that frame, so
 * the rows of the others and the wide count hide there. The wrapper is the
 * tree's part of the mockups' own split of Inspect: where the reader dragged
 * the separator, the tree takes that share of the panel's greatest height.
 */
export function LayersTreeView({
  alone = false,
  current: currentFrame,
  frames,
  picks,
  selected = false,
  separator,
  share,
  tree,
}: LayersTreeProps) {
  const current = useCurrentPage();
  const layers = "rows" in tree ? tree.rows : [];
  const holds = layers.length > 0;
  const split:
    (CSSProperties & Record<"--cv-layers-share", string>) | undefined =
    share === undefined ? undefined : { "--cv-layers-share": `${share / 100}` };
  const open = {
    disclosure: holds ? "open" : "none",
    marked: selected,
  } as const;
  const rows = frames.flatMap((frame): LayersTreeRow[] => {
    if (frame.id !== currentFrame)
      return [
        frameRow(
          frame,
          { disclosure: holds ? "closed" : "none", marked: false },
          alone || picks ? "wide" : undefined,
          current,
        ),
      ];
    return [
      ...(picks
        ? picks.map((pick) => frameRow(pick, open, "pick", current))
        : [frameRow(frame, open, undefined, current)]),
      ...layers.map((row, index) => treeRow(row, index, current)),
    ];
  });
  const count = frameCount(frames.length);
  return (
    <div className="cv-layers" style={split}>
      <LayersTree
        count={
          (alone || picks) && frames.length > 1 ? (
            <>
              <span className="cv-layers-count-wide">{count}</span>
              <span className="cv-layers-count-compact">{frameCount(1)}</span>
            </>
          ) : (
            count
          )
        }
        head={treeHead(tree)}
        interactive={false}
        rows={rows}
        separator={separator ? {} : undefined}
      />
    </div>
  );
}
