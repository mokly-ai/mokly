import type { CSSProperties } from "react";

import { mockLink } from "@mokly/mokly";

import {
  LayersTree,
  type LayersTreeHead,
  type LayersTreeRow,
} from "../../../../../../packages/ui/src/layers-tree/layers-tree.js";
import { useCurrentPage } from "../../parts/design_navigation.js";

import type {
  LayersTreeProps,
  LayersTreeRow as LayersPartRow,
  LayersTreeState,
} from "./layers-tree.js";

/**
 * The head's states of the part's tree: the usage line, waiting or
 * unavailable with nothing to count, the empty line, or the count, and
 * while the frame lists component rows alone, why.
 */
function treeHead(tree: LayersTreeState): LayersTreeHead {
  if (tree.status === "waiting" || tree.status === "unavailable")
    return { usage: { kind: tree.status } };
  const usage =
    tree.instances === 0
      ? ({ kind: "empty" } as const)
      : ({
          kind: "count",
          instances: tree.instances,
          components: tree.components,
        } as const);
  if (tree.status === "elements") return { usage };
  return {
    usage,
    elementDetails: tree.status === "loading" ? "loading" : "unavailable",
  };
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
    depth: row.depth,
    disclosure: row.disclosure ?? "none",
    layer:
      row.kind === "component"
        ? { kind: "component", title: row.name, instanceId: detail }
        : row.kind === "slot"
          ? { kind: "slot", name: row.name, writer: detail }
          : { kind: "element", name: row.name },
    marked: row.state === "selected",
    hovered: row.state === "hover",
    ...(row.destination === undefined
      ? {}
      : {
          href: mockLink(row.destination),
          current: current(row.destination) === "page",
        }),
  };
}

/**
 * The frame that the head names: the frame that the tree lists, or, on a
 * phone with nothing selected, one label for each frame that the picker
 * offers, of which the compact form shows the picked frame's. The product
 * names one frame, so the labels of the picker stay in this part.
 */
function FrameName({ frames }: { frames: LayersTreeProps["frames"] }) {
  const [only, ...others] = frames;
  if (others.length === 0) return only?.label;
  return frames.map((frame) => (
    <span className="cv-layers-pick" data-cv-frame={frame.id} key={frame.id}>
      {frame.label}
    </span>
  ));
}

/**
 * The shipped Layers tree of one frame's page, at the top of Inspect, drawn
 * as a static depiction: each row opens the artboard of its selection, or
 * is a picture of itself, and the separator is a picture of its grip. The
 * wrapper is the tree's part of the mockups' own split of Inspect: where
 * the reader dragged the separator, the tree takes up to that share of the
 * height.
 */
export function LayersTreeView({
  frames,
  separator,
  share,
  tree,
}: LayersTreeProps) {
  const current = useCurrentPage();
  const rows = "rows" in tree ? tree.rows : [];
  const split:
    (CSSProperties & Record<"--cv-layers-share", string>) | undefined =
    share === undefined ? undefined : { "--cv-layers-share": `${share}%` };
  return (
    <div className="cv-layers" style={split}>
      <LayersTree
        frame={<FrameName frames={frames} />}
        head={treeHead(tree)}
        interactive={false}
        rows={rows.map((row, index) => treeRow(row, index, current))}
        separator={separator ? {} : undefined}
      />
    </div>
  );
}
