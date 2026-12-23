import type {
  LayersTreeRow,
  LayersTreeState,
} from "../../library/inspector/layers-tree.js";

import type { CanvasDestination } from "./destinations.js";
import type { CanvasInstance } from "./instances.js";

/** The kind of a Layers row: a component instance, an element, or a slot. */
type LayerKind = LayersTreeRow["kind"];

/**
 * One node of a view's Layers tree, nested as the element layers nest the
 * elements on the page: an element by its tag and its first class; a
 * component above the top elements of its instance region, by its title and
 * its instance's id; and a slot above the top elements of slot content, by
 * the slot's name and the region that wrote the content. Slot content sits
 * under the component that holds it on the page. A node opens the artboard
 * that shows it selected, where one exists.
 */
export interface LayerNode {
  kind: LayerKind;
  name: string;
  /** A component's instance id, or the region that wrote slot content. */
  detail?: string | undefined;
  to?: CanvasDestination | undefined;
  /**
   * The artboard that shows the node selected while the frame's element
   * details load, where one exists. A row opens it in place of `to` while
   * the tree shows the loading status.
   */
  loadingTo?: CanvasDestination | undefined;
  children: readonly LayerNode[];
}

/** An element row, by its tag and its first class, such as `div.firna-text`. */
export function layerElement(
  name: string,
  children: readonly LayerNode[] = [],
  to?: CanvasDestination,
): LayerNode {
  return { kind: "element", name, children, to };
}

/**
 * A component row above the top elements of an instance's region, which
 * opens the artboard that shows the instance selected, where one exists, or
 * the one that shows it selected while the element details load.
 */
export function layerComponent(
  instance: Pick<CanvasInstance, "component" | "id"> & {
    page?: CanvasDestination | undefined;
    loadingPage?: CanvasDestination | undefined;
  },
  children: readonly LayerNode[],
): LayerNode {
  return {
    kind: "component",
    name: instance.component,
    detail: instance.id,
    to: instance.page,
    loadingTo: instance.loadingPage,
    children,
  };
}

/** A slot row above slot content: the slot's name and the content's writer. */
export function layerSlot(
  name: string,
  writer: string,
  children: readonly LayerNode[],
): LayerNode {
  return { kind: "slot", name, detail: writer, children };
}

/** What the tree shows of a view's nodes, as the reader left it. */
export interface LayersView {
  /**
   * The selected node: its own row and each row on its path open, and its
   * row is marked.
   */
  selected?: LayerNode | undefined;
  /** The row under the pointer, whose canvas outline the stage draws. */
  hover?: LayerNode | undefined;
  /** Rows that the reader opened beyond the default depth. */
  open?: readonly LayerNode[] | undefined;
  /** The rows of the components whose props the reader edited. */
  edited?: readonly LayerNode[] | undefined;
  /**
   * Rows that open another artboard than their node's own in this view,
   * such as a row whose selection keeps the view's highlight.
   */
  links?: ReadonlyMap<LayerNode, CanvasDestination> | undefined;
  /** The artboard that renders the tree, which the selected row opens. */
  design?: CanvasDestination | undefined;
}

/** The nodes from a root down to the target, the target last. */
function pathTo(
  nodes: readonly LayerNode[],
  target: LayerNode,
): LayerNode[] | undefined {
  for (const node of nodes) {
    if (node === target) return [node];
    const below = pathTo(node.children, target);
    if (below !== undefined) return [node, ...below];
  }
  return undefined;
}

/** The rows from a root down to a node, the node last; none for no node. */
function pathOf(
  nodes: readonly LayerNode[],
  node: LayerNode | undefined,
): LayerNode[] {
  if (node === undefined) return [];
  const path = pathTo(nodes, node);
  if (path === undefined) throw new Error(`No layer ${node.name} in the tree`);
  return path;
}

/** Every node of the tree, in page order. */
function allLayers(nodes: readonly LayerNode[]): LayerNode[] {
  return nodes.flatMap((node) => [node, ...allLayers(node.children)]);
}

/** Whether a row holds a component below it on the page. */
function holdsComponent(node: LayerNode): boolean {
  return allLayers(node.children).some((below) => below.kind === "component");
}

/** The state of a row that the selection or the pointer marks. */
function rowState(node: LayerNode, view: LayersView) {
  if (node === view.selected) return { state: "selected" } as const;
  if (node === view.hover) return { state: "hover" } as const;
  return {};
}

/**
 * The rows that the tree draws: only the rows under open rows, in page
 * order. At the default depth, only the element and slot rows that hold a
 * component stand open, so the paths down to the outermost components show.
 * Every other element row and every component row stands closed. Inside a
 * component that the reader opens, the rows follow the same rule. A
 * selection opens each row on its path and its own row, whatever its kind,
 * so the selected row shows what it holds, and a hovered row keeps its path
 * open. With component rows only, as a frame lists them while its element
 * details load or where it gives none, each component stands under the
 * component that holds it on the page, as the usage ranges nest. While the
 * element details load, a row opens the artboard that shows its node
 * selected while they load, where one exists.
 */
function layerRows(
  nodes: readonly LayerNode[],
  view: LayersView,
  status: Exclude<LayersStatus, "unavailable" | "waiting">,
): LayersTreeRow[] {
  const componentsOnly = status !== "elements";
  const loading = status === "loading";
  const opened = new Set([
    ...pathOf(nodes, view.selected),
    ...pathOf(nodes, view.hover).slice(0, -1),
    ...(view.open ?? []),
  ]);
  const rows: LayersTreeRow[] = [];
  const visit = (node: LayerNode, depth: number) => {
    if (componentsOnly && node.kind !== "component") {
      for (const child of node.children) visit(child, depth);
      return;
    }
    const open =
      (node.kind !== "component" && holdsComponent(node)) || opened.has(node);
    const parent = componentsOnly
      ? holdsComponent(node)
      : node.children.length > 0;
    const to =
      node === view.selected
        ? (view.design ?? node.to)
        : (view.links?.get(node) ??
          (loading ? node.loadingTo : undefined) ??
          node.to);
    rows.push({
      kind: node.kind,
      depth,
      name: node.name,
      ...(node.detail === undefined ? {} : { detail: node.detail }),
      ...(parent ? { disclosure: open ? "open" : "closed" } : {}),
      ...rowState(node, view),
      ...(view.edited?.includes(node) ? { edited: true } : {}),
      ...(to === undefined ? {} : { destination: to }),
    });
    if (open) for (const child of node.children) visit(child, depth + 1);
  };
  for (const node of nodes) visit(node, 0);
  return rows;
}

/**
 * The number of instances and of distinct components in a view's tree, as
 * the details of a selected frame name them.
 */
export function layerCounts(nodes: readonly LayerNode[]): {
  instances: number;
  components: number;
} {
  const instances = allLayers(nodes).filter(
    (node) => node.kind === "component",
  );
  return {
    instances: instances.length,
    components: new Set(instances.map((node) => node.name)).size,
  };
}

/** How a frame's tree reads: its rows, or why it shows none. */
export type LayersStatus = LayersTreeState["status"];

/**
 * The tree of the current frame, as the Layers part takes it: waiting or
 * unavailable with nothing to list, or the frame's rows. A frame whose
 * element details load, or that gives none, lists its component rows alone,
 * so no tree shows either status above element rows.
 */
export function frameLayers(
  nodes: readonly LayerNode[],
  status: LayersStatus,
  view: LayersView = {},
): LayersTreeState {
  if (status === "waiting" || status === "unavailable") return { status };
  return { status, rows: layerRows(nodes, view, status) };
}
