/** Shell-owned package refs and drag state shared by its containers. */

import {
  createContext,
  createRef,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";

import type { CanvasKeptView, CanvasStageHandle } from "@mokly/ui/canvas-stage";
import type { HostSlotName } from "@mokly/ui/embedded-layout";
import type { ShellResizing } from "@mokly/ui/shell-layout";

import { ElementRefs } from "./element_refs.js";
import type { ShellRoute } from "./routes.js";
import { DEFAULT_SHELL_FRAME_KEYS } from "./shell_frame_keys.js";
import type { ShellKeyBindings } from "./shell_key_bindings.js";
import { SHELL_KEY_COMMANDS } from "./shell_key_table.js";
import type { KeyCommand } from "./shell_keys.js";

/** The dock's controls that a closed sheet returns focus to. */
export type DockControl = "catalogue" | "tab";

/**
 * A slot container that the shell registers: a slot of the layout or of a
 * view by its name, or the container of the host tab whose `id` follows
 * `hostTab:`.
 */
export type ShellSlot = HostSlotName | `hostTab:${string}`;

/**
 * The route that a press on a link in the right panel requested: its entry
 * and the instance that it names, which the sheet pan places in view once
 * the route is installed.
 */
export interface PanelRoute {
  instance: string | undefined;
  path: string;
}

/** The package elements that input, focus, and history need to reach. */
export class ShellElements {
  readonly root = createRef<HTMLDivElement>();
  readonly keyActions: ShellKeyBindings = {};
  /**
   * The key table, the switch value and whether the key sheet is open.
   * The key provider keeps these values and the key routes read them.
   */
  readonly keyState: {
    commands: readonly KeyCommand[];
    frameKeys: readonly string[];
    sheetOpen: boolean;
    singleKeys: boolean;
  } = {
    commands: SHELL_KEY_COMMANDS,
    frameKeys: DEFAULT_SHELL_FRAME_KEYS,
    sheetOpen: false,
    singleKeys: true,
  };
  readonly main = createRef<HTMLElement>();
  readonly navigation = createRef<HTMLElement>();
  readonly cataloguePanel = createRef<HTMLElement>();
  readonly collapseAll = createRef<HTMLButtonElement>();
  /**
   * The right panel's selected tab, which takes focus when an Escape removes
   * the highlight label that had it.
   */
  readonly panelTab = createRef<HTMLButtonElement>();
  readonly tagToggle = createRef<HTMLButtonElement>();
  readonly tagPicker = createRef<HTMLDivElement>();
  readonly markers = createRef<HTMLDivElement>();
  /** The right panel, which is the panel sheet in the compact layout. */
  readonly panel = createRef<HTMLElement>();
  /** The compact layout's entry bar, which the sheet pan places marks below. */
  readonly entryBar = createRef<HTMLDivElement>();
  /** The canvas selection, whose marks the sheet pan measures. */
  readonly selection = createRef<HTMLDivElement>();
  /** The canvas's hover outline, whose marks each highlight leaves clear. */
  readonly hoverOutline = createRef<HTMLDivElement>();
  /** The label of the frame that the canvas draws selected. */
  readonly selectedFrameLabel = createRef<HTMLElement>();
  /** The layer of the workspace's highlight labels. */
  readonly labelLayer = createRef<HTMLDivElement>();
  readonly dock = new ElementRefs<DockControl, HTMLButtonElement>();
  readonly slots = new ElementRefs<ShellSlot, HTMLDivElement>();

  inTagPicker(target: Node): boolean {
    return Boolean(
      this.tagToggle.current?.contains(target) ||
      this.tagPicker.current?.contains(target),
    );
  }

  private panelRoute: PanelRoute | undefined;
  private readonly panelPresses = new Set<(route: PanelRoute) => void>();

  /** Whether a node stands in the right panel, the panel sheet on a phone. */
  inPanel(target: Node): boolean {
    return this.panel.current?.contains(target) ?? false;
  }

  /**
   * Record the route that a press on a link requests, while the link stands
   * in the right panel; a press elsewhere forgets the last one. A history
   * step is no press, so its installation carries no record.
   */
  pressRoute(link: Node, route: ShellRoute): void {
    this.panelRoute =
      this.inPanel(link) && route.view.kind === "target"
        ? { instance: route.instance, path: route.view.target.entry.path }
        : undefined;
    const pressed = this.panelRoute;
    if (pressed) for (const listener of this.panelPresses) listener(pressed);
  }

  /**
   * Hear of each press on a link in the right panel as it records its route,
   * before its navigation, such as to pan for a route that is already
   * installed, where no installation follows.
   */
  onPanelPress(listener: (route: PanelRoute) => void): () => void {
    this.panelPresses.add(listener);
    return () => this.panelPresses.delete(listener);
  }

  /** The route of the last press on a link in the right panel, once. */
  takePanelRoute(): PanelRoute | undefined {
    const route = this.panelRoute;
    this.panelRoute = undefined;
    return route;
  }

  /**
   * Whether a node is host content: it stands in a slot or in the marker
   * layer, or it stands outside the shell's root, where only a portal that
   * host content draws can put it, because the shell draws no portal. A node
   * that left the page during its click tells nothing, so it is the shell's.
   */
  inHostSlot(target: Node): boolean {
    return Boolean(
      this.slots.contains(target) ||
      this.markers.current?.contains(target) ||
      (target.isConnected &&
        this.root.current &&
        !this.root.current.contains(target)),
    );
  }
}

interface ShellRoot {
  elements: ShellElements;
  element: HTMLDivElement | null;
  ref(element: HTMLDivElement | null): void;
  resizing: ShellResizing | undefined;
  setResizing(value: ShellResizing | undefined): void;
}

/** The latest view of the routed entry's canvas, and the entry it showed. */
interface ShellCanvasView extends CanvasKeptView {
  path: string;
}

/**
 * The canvas that holds the routed entry's section, which the dock's Fit
 * refits, the registration of a canvas while it shows, and the latest view
 * of the routed entry's canvas. The view outlives the canvas, which leaves
 * while another entry loads, so the next entry can keep it.
 */
interface ShownCanvas {
  handle: CanvasStageHandle | undefined;
  last: { current: ShellCanvasView | undefined };
  show(handle: CanvasStageHandle): () => void;
}

const RootContext = createContext<ShellRoot | undefined>(undefined);
const CanvasContext = createContext<ShownCanvas | undefined>(undefined);

/** Keep one ref registry, one drag state and one shown canvas for either delivery. */
export function ShellRootProvider({ children }: { children: ReactNode }) {
  const [elements] = useState(() => new ShellElements());
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const ref = useCallback(
    (next: HTMLDivElement | null) => {
      elements.root.current = next;
      setElement(next);
    },
    [elements],
  );
  const [resizing, setResizing] = useState<ShellResizing>();
  const [handle, setHandle] = useState<CanvasStageHandle>();
  const [last] = useState<ShownCanvas["last"]>(() => ({ current: undefined }));
  const show = useCallback((shown: CanvasStageHandle) => {
    setHandle(shown);
    return () =>
      setHandle((current) => (current === shown ? undefined : current));
  }, []);
  const canvas = useMemo(() => ({ handle, last, show }), [handle, last, show]);
  return (
    <RootContext value={{ elements, element, ref, resizing, setResizing }}>
      <CanvasContext value={canvas}>{children}</CanvasContext>
    </RootContext>
  );
}

/** Read shell refs when mounted, allowing inert component-only renders. */
export function useShellRoot(): ShellRoot | undefined {
  return useContext(RootContext);
}

/** The shown canvas, if a section stands on it, and its registration. */
export function useShownCanvas(): ShownCanvas | undefined {
  return useContext(CanvasContext);
}
