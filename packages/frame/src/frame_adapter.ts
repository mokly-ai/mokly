import type { CatalogueUsage } from "@mokly/model";

/** Finite CSS pixels in the coordinate system of the measurement. */

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface InstanceBoundary {
  key: string;
  ranges: readonly { id: string; boxes: readonly Box[] }[];
}
export interface BoxSides {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
export interface InstanceBoxModel {
  box: Box;
  border: BoxSides;
  padding: BoxSides;
}
export interface ElementLayer {
  /** The session id of the element. */
  element: number;
  tag: string;
  namespace: "html" | "svg" | "mathml" | "other";
  /** The session id of the parent layer, or null for a child of `body`. */
  parent: number | null;
  /** The `r-n` id of the owner region, or null outside every region. */
  region: string | null;
  id: string | null;
  className: string | null;
  /** The own-text digest. */
  text: number;
}
/** The place of a region that holds no layer. */
export interface RegionPlace {
  region: string;
  /** The session id of the nearest layer that holds the region, or null. */
  parent: number | null;
  /** The children with a layer of `parent`, or of `body`, before the region. */
  position: number;
}
export interface ElementLayers {
  layers: readonly ElementLayer[];
  places: readonly RegionPlace[];
}
export interface ElementBoundary {
  element: number;
  boxes: readonly Box[];
}
export interface FrameMount {
  /** Cancel a pending mount or its active session. */
  signal?: AbortSignal;
  /** Receive events from the visible document while the adapter mounts. */
  onEvent?: (event: FrameEvent) => void;
  url: URL;
  usage: CatalogueUsage;
  /** Forward the document's canvas input as canvas events while a listener is subscribed. */
  canvasInput?: boolean;
  /**
   * With `canvasInput`, forward the plain wheel as `canvas-scroll` in place
   * of the document's own scroll, until `canvasScroll` changes the choice.
   */
  canvasScroll?: boolean;
  /** The key names to forward with canvas input. An empty list forwards none. */
  canvasKeys?: readonly string[];
}
export type NavigationTarget =
  | { kind: "self" | "top" | "parent" | "blank" }
  | { kind: "named"; name: string };
export interface FrameNavigation {
  screenPath: string;
  fragment?: string;
  target: NavigationTarget;
  activation: "primary" | "modified" | "middle";
}
export type FrameErrorCode =
  | "origin"
  | "timeout"
  | "unavailable"
  | "invalid-message"
  | "invalid-boundary"
  | "limit"
  | "missing-instance"
  | "disposed"
  | "version";
/** A matching keydown in a document read by the current frame runtime. */
export type CanvasKeyEvent = {
  type: "canvas-key";
  key: string;
  code: string;
  shift: boolean;
  mod: "ctrl" | "meta" | null;
  repeat: boolean;
};
/** The fixed values that a probe of wire version 9 or earlier forwards. */
export type EarlierCanvasKeyEvent = {
  type: "canvas-key";
  key: "zoom-in" | "zoom-out" | "zoom-100" | "fit" | "escape" | "search";
};
export type FrameEvent =
  | {
      type: "hover";
      key: string | null;
      boxes: readonly Box[];
      /** The session id of the element under the pointer. */
      element?: number;
    }
  | {
      type: "click";
      key: string | null;
      boxes: readonly Box[];
      element?: number;
    }
  /** The element layers or the region places of the document changed. */
  | { type: "layers" }
  | { type: "navigation"; navigation: FrameNavigation }
  /** An activated link to another web origin, for the host to open in a new tab. */
  | { type: "external-link"; url: string }
  | { type: "pick-end"; reason: "escape" }
  | { type: "geometry" }
  | {
      type: "canvas-wheel";
      deltaY: number;
      deltaMode: 0 | 1 | 2;
      x: number;
      y: number;
    }
  | { type: "canvas-pinch"; scale: number; x: number; y: number }
  | CanvasKeyEvent
  | EarlierCanvasKeyEvent
  | { type: "canvas-focus"; visible: boolean }
  | { type: "canvas-blur" }
  | {
      type: "canvas-scroll";
      deltaX: number;
      deltaY: number;
      deltaMode: 0 | 1 | 2;
    }
  | { type: "canvas-press" }
  | {
      type: "canvas-pointer";
      x: number | null;
      y: number | null;
      scrollX: number;
      scrollY: number;
    }
  | { type: "live"; state: "ready" | "failed" }
  | { type: "error"; code: FrameErrorCode };
export interface MountedFrame {
  /** Refresh validated usage for the same document without replacing its session. */
  updateUsage?(usage: CatalogueUsage): Promise<void>;
  listInstanceBoundaries(): Promise<readonly InstanceBoundary[]>;
  highlight(
    keys: readonly string[],
    mode: "off" | "highlight" | "pick",
  ): Promise<void>;
  scrollTo(key: string): Promise<void>;
  /** Measure the unclipped border box and sides of a single element root. */
  boxModel?(key: string): Promise<InstanceBoxModel | null>;
  /** Measure the document's content in CSS pixels from its origin. */
  contentBox?(): Promise<Box | null>;
  /** Request one live start. The start outcome arrives as a `live` event. */
  startLive?(): Promise<void>;
  /** List the element layers of the document, by session id. */
  listElements?(): Promise<ElementLayers>;
  listElementBoundaries?(
    elements: readonly number[],
  ): Promise<readonly ElementBoundary[]>;
  elementBoxModel?(element: number): Promise<InstanceBoxModel | null>;
  scrollToElement?(element: number): Promise<void>;
  pickElements?(active: boolean): Promise<void>;
  /**
   * Choose whether a mount with `canvasInput` forwards the plain wheel as
   * `canvas-scroll` in place of the document's own scroll. A session that
   * cannot forward it keeps the document's scroll.
   */
  canvasScroll?(forward: boolean): Promise<void>;
  /** Replace the key names that a mount with canvas input forwards. */
  canvasKeys?(keys: readonly string[]): Promise<void>;
  /**
   * Scroll the document down by a distance in CSS pixels, or up for a negative
   * one, at once. A session that cannot scroll it has no such method.
   */
  scrollBy?(deltaY: number): Promise<void>;
  /**
   * Turn the frame's Inspect state on or off. While it is on, the frame stops
   * the default action and propagation of each unmodified primary press and
   * click. The frame still reports the click.
   */
  inspect?(on: boolean): Promise<void>;
  /**
   * Add a listener until the returned cleanup runs. Passing the mount's own
   * `onEvent` adopts that receiver, matched by function identity, instead of
   * adding it twice. A wrapper that changes the event stream passes the
   * wrapped callback it gave as `onEvent`; any other callback adds a second
   * listener, so every event arrives twice.
   */
  subscribe(listener: (event: FrameEvent) => void): () => void;
  dispose(): void;
}
/** The attributes with which a host creates the `<iframe>` of a mount. */
export interface FrameOpening {
  sandbox:
    | "allow-same-origin allow-scripts"
    | "allow-same-origin allow-scripts allow-forms";
  src: string;
}
export interface FrameAdapter {
  /**
   * The attributes with which the mount of `url` opens a new frame on a page
   * of `hostOrigin`, or undefined when that mount would reject. A host sets
   * them before the `<iframe>` enters the document, and calls `mount` with
   * the same `url` before the frame can load, such as in the same task. The
   * frame's one navigation is then the navigation of the mount. An adapter
   * without this method navigates each frame itself.
   */
  opening?(
    url: URL,
    hostOrigin: string,
    options?: { live?: boolean },
  ): FrameOpening | undefined;
  mount(frame: HTMLIFrameElement, view: FrameMount): Promise<MountedFrame>;
}
