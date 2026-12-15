/**
 * The layout of an embedded viewer root: the shell's parts with the slots of
 * its host. The top host holds the top bar, which places the host's three
 * top-bar slots in its columns. The rail host holds the navigation between two
 * slots, and the stage host the main region with the empty state and the
 * stage overlay. The side panel follows the stage host, and the marker and
 * label layers lie over the root. In the Canvas layout the rail host floats
 * over the canvas as the catalogue, or opens as its sheet below the layout
 * breakpoint, and the dock floats at the bottom of the stage host.
 */

import {
  useMemo,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from "react";

import type { Appearance } from "../appearance-selector/appearance-selector.js";
import type { FloatingPanelSheet } from "../floating-panel/floating-panel.js";
import { LabelLayer } from "../highlight-label/highlight-label.js";
import {
  canvasLayoutMarks,
  rootClassName,
} from "../shell-layout/root-marks.js";
import {
  FloatingCatalogue,
  RouteStatus,
  ShellBody,
  SkipLink,
  type ShellResizing,
} from "../shell-layout/shell-layout.js";
import type { TopBarHost } from "../top-bar/top-bar.js";

import {
  HostSlot,
  StageOverlay,
  type HostSlotName,
  type StageOverlayContent,
} from "./host-slot.js";

export type { HostSlotName } from "./host-slot.js";

/** The content that a host places in the slots of its root. */
export interface EmbeddedSlots {
  topBarStart?: ReactNode;
  /** The content in the centre of the top bar. */
  topBarCenter?: ReactNode;
  topBarEnd?: ReactNode;
  railStart?: ReactNode;
  railEnd?: ReactNode;
  /** The panel after the stage, at the width that the host gives. */
  sidePanel?: { content: ReactNode; width: CSSProperties["width"] } | undefined;
  stageOverlay?: StageOverlayContent | undefined;
  /** The content in the place of the catalogue home. */
  emptyState?: ReactNode;
}

export function EmbeddedLayout({
  announcement,
  catalogueSheet,
  colorScheme,
  dock,
  drawerOpen,
  emptyStateShown,
  interactive = true,
  labelLayer,
  main,
  mainHref,
  markerLayer,
  navigation,
  navigationWidth,
  onClick,
  onKeyDown,
  panelWidth,
  ref,
  resizedPanelWidth,
  resizing,
  slotRef,
  slots,
  statusId,
  theme,
  topBar,
}: {
  /** The route status's announcement of the last navigation. */
  announcement: string;
  /**
   * The catalogue's sheet of the compact layout. With it, the rail host
   * floats over the canvas, and below the layout breakpoint it opens as this
   * sheet; the root marks `data-canvas-layout`.
   */
  catalogueSheet?: FloatingPanelSheet | undefined;
  /** The scheme of the shown previews, as `data-mokly-color-scheme`. */
  colorScheme: "dark" | "light";
  /** The dock of the compact layout, such as a `CanvasDock`, over the canvas. */
  dock?: ReactNode;
  /**
   * Whether the navigation drawer of a narrow root is open, as
   * `data-drawer`. In the Canvas layout it is the catalogue's sheet.
   */
  drawerOpen: boolean;
  /** Whether the empty state slot shows its content. */
  emptyStateShown: boolean;
  /**
   * Whether the catalogue's sheet draws its grabber and close control as
   * buttons, as it does by default. A static depiction that runs no script
   * sets `false`, which draws each as a picture of itself.
   */
  interactive?: boolean;
  /** The label layer, such as a host inspection's. An empty one by default. */
  labelLayer?: ReactNode;
  /** The main region with the routed view. */
  main: ReactNode;
  /** The address of the main region, for the skip link. */
  mainHref: string;
  /** The layer of the host's markers. */
  markerLayer: ReactNode;
  navigation: ReactNode;
  /**
   * The width that the reader chose for the catalogue, in pixels, which the
   * floating rail host and the canvas's start inset follow.
   */
  navigationWidth?: number | undefined;
  onClick?: ((event: MouseEvent<HTMLDivElement>) => void) | undefined;
  onKeyDown?: ((event: KeyboardEvent<HTMLDivElement>) => void) | undefined;
  /**
   * The right panel's width in the Canvas layout, in pixels, such as a host
   * tab's: the floating right panel takes it at and above the panel step,
   * and 28px less below it, and the canvas's end inset follows the panel.
   * Without it, the panel uses `resizedPanelWidth` or its starting width.
   */
  panelWidth?: number | undefined;
  /** Receives the root. */
  ref?: Ref<HTMLDivElement> | undefined;
  /** The right panel's width from the resize control, in pixels. */
  resizedPanelWidth?: number | undefined;
  /**
   * The separator that the reader drags, which marks the root with
   * `mbk-nav-resizing` or `mbk-panel-resizing`: the whole shell keeps the drag's cursor, and no frame
   * takes the pointer.
   */
  resizing?: ShellResizing | undefined;
  /**
   * Names the container of each host slot for the host, such as for a host
   * that tells a click on its own content from a click on the shell. Keep the
   * ref of each name the same across renders. The `ref` of `MarkerLayer`
   * names the container of the markers.
   */
  slotRef?:
    ((name: HostSlotName) => Ref<HTMLDivElement> | undefined) | undefined;
  slots?: EmbeddedSlots | undefined;
  statusId: string;
  /** The appearance that the root states, as `data-mokly-theme`. */
  theme: Appearance;
  /**
   * Draws the top bar with the containers of the host's three top-bar slots,
   * which the bar places in its columns.
   */
  topBar: (host: TopBarHost) => ReactNode;
}) {
  const { topBarStart, topBarCenter, topBarEnd } = slots ?? {};
  const topBarHost = useMemo<TopBarHost>(
    () => ({
      start: (
        <HostSlot name="topBarStart" ref={slotRef?.("topBarStart")}>
          {topBarStart}
        </HostSlot>
      ),
      center: (
        <HostSlot name="topBarCenter" ref={slotRef?.("topBarCenter")}>
          {topBarCenter}
        </HostSlot>
      ),
      end: (
        <HostSlot name="topBarEnd" ref={slotRef?.("topBarEnd")}>
          {topBarEnd}
        </HostSlot>
      ),
    }),
    [slotRef, topBarStart, topBarCenter, topBarEnd],
  );
  const rail = (
    <div className="mokly-rail-host mbk-reset">
      <HostSlot name="railStart" ref={slotRef?.("railStart")}>
        {slots?.railStart}
      </HostSlot>
      {navigation}
      <HostSlot name="railEnd" ref={slotRef?.("railEnd")}>
        {slots?.railEnd}
      </HostSlot>
    </div>
  );
  return (
    <div
      className={rootClassName("mbk mokly-viewer", { resizing })}
      {...canvasLayoutMarks(catalogueSheet !== undefined, {
        navigationWidth,
        panelWidth,
        resizedPanelWidth,
      })}
      data-drawer={drawerOpen ? "open" : "closed"}
      data-mokly-color-scheme={colorScheme}
      data-mokly-shell=""
      onClick={onClick}
      onKeyDown={onKeyDown}
      ref={ref}
      tabIndex={-1}
      data-mokly-theme={theme}
    >
      <SkipLink href={mainHref} />
      <div className="mokly-top-host mbk-reset">{topBar(topBarHost)}</div>
      <ShellBody>
        {catalogueSheet === undefined ? (
          rail
        ) : (
          <FloatingCatalogue interactive={interactive} sheet={catalogueSheet}>
            {rail}
          </FloatingCatalogue>
        )}
        <div className="mokly-stage-host mbk-reset">
          {main}
          <HostSlot
            hidden={!emptyStateShown}
            name="emptyState"
            ref={slotRef?.("emptyState")}
          >
            {slots?.emptyState}
          </HostSlot>
          <StageOverlay
            ref={slotRef?.("stageOverlay")}
            value={slots?.stageOverlay}
          />
          {dock}
        </div>
        <HostSlot
          name="sidePanel"
          ref={slotRef?.("sidePanel")}
          style={{ width: slots?.sidePanel?.width }}
        >
          {slots?.sidePanel?.content}
        </HostSlot>
      </ShellBody>
      {markerLayer}
      {labelLayer ?? <LabelLayer />}
      <RouteStatus id={statusId}>{announcement}</RouteStatus>
    </div>
  );
}

/** One host marker and its place over the root, in pixels. */
export interface MarkerRecord {
  id: string;
  rect: { left: number; top: number; width: number; height: number };
  /** The host's content of the marker. */
  content?: ReactNode;
}

/**
 * The layer of the host's markers, which is also the `markers` slot. Each
 * marker lies at its place and lets the pointer through.
 */
export function MarkerLayer({
  markers,
  ref,
}: {
  markers: readonly MarkerRecord[];
  /** Receives the layer, against which the host places the markers. */
  ref?: Ref<HTMLDivElement> | undefined;
}) {
  return (
    <div data-mokly-marker-layer="" data-mokly-slot="markers" ref={ref}>
      {markers.map((marker) => (
        <div
          data-mokly-marker={marker.id}
          key={marker.id}
          style={{
            position: "absolute",
            pointerEvents: "none",
            ...marker.rect,
          }}
        >
          {marker.content}
        </div>
      ))}
    </div>
  );
}
