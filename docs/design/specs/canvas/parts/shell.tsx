import type { CSSProperties, ReactNode } from "react";

import {
  MainRegion,
  SkipLink,
} from "../../../../../packages/ui/src/shell-layout/shell-layout.js";
import { optional, useDesignInstance } from "../../library/composition.js";
import { phoneDock } from "../../library/panels/phone-dock.js";
import { useRenderedAppearance } from "../../parts/appearance.js";
import type { ArtboardViewport } from "../../parts/artboards.js";
import { canvasScope } from "../../parts/canvas_palette.js";
import {
  DesignNavigation,
  useDesignNavigation,
} from "../../parts/design_navigation.js";
import { DepictedTabScope } from "../../parts/sketch_links.js";
import { TopBar, type TopBarPeople } from "../../parts/top_bar.js";

import { CanvasCatalogue, type CatalogueView } from "./catalogue.js";
import { ChangeSteps } from "./change_steps.js";
import { CANVAS_PAGES, type CanvasDestination } from "./destinations.js";
import type { CanvasEntry } from "./entries.js";
import {
  KeySheetLayer,
  ZoomPlace,
  type CanvasHint,
  type CanvasKeys,
} from "./keys.js";
import { RightPanel, type PanelTab } from "./panel.js";

/** The sheet that a compact artboard shows open. */
export type CanvasSheet = "catalogue" | "panel";

/**
 * The selected entry, which the right panel shows, with its selected tab and
 * that tab's body; on home and on a route that matches no entry, none.
 */
type CanvasSelected =
  | {
      entry: CanvasEntry;
      /** The body of the right panel's selected tab. */
      panel: ReactNode;
      /** The right panel's selected tab, which the dock names. */
      tab: PanelTab;
    }
  | { entry?: undefined; panel?: undefined; tab?: undefined };

type CanvasShellProps = CanvasSelected & {
  design: CanvasDestination;
  viewport: ArtboardViewport;
  /** The catalogue's filter, its search and its selected row. */
  catalogue: CatalogueView;
  /** The sheet that the compact form shows open. */
  sheet?: CanvasSheet | undefined;
  /** The open sheet takes its expanded height, as after a drag on its grabber. */
  expanded?: boolean | undefined;
  /** The pill above the dock that names the selection, in the compact form. */
  pill?: ReactNode;
  /** The stage's zoom in percent, which the zoom pill shows. */
  zoom?: number | undefined;
  /**
   * The zoom pill's place where the zoom follows the Frames filter; by
   * default the pill shows `zoom`.
   */
  zoomPlace?: ReactNode;
  /** The canvas holds a fixed document and shows only the keys button. */
  fixed?: boolean | undefined;
  /**
   * The compact form's zoom in percent, which the dock's Fit restores and at
   * which the compact form draws a component's frames.
   */
  compactZoom?: number | undefined;
  /** The key sheet, open over the shell. */
  keys?: CanvasKeys | undefined;
  /** The control that the pointer hovers, which shows its key's tooltip. */
  hint?: CanvasHint | undefined;
  /** The others who have the project open, whom the cloud's bar shows. */
  people?: TopBarPeople | undefined;
  /** The stage on the canvas. */
  children: ReactNode;
};

/** The id of the main region, one shell per document. */
const MAIN_ID = "cv-main";

/**
 * The root of a Canvas artboard: the theme's root class with the Canvas
 * palette in the rendered appearance, and the design artboard class, whose
 * Highlight components rule reveals the frames' highlight. A mobile render
 * draws the compact form at every width. A startup page, which the shell
 * draws before the catalogue arrives, holds its one state in this root
 * alone.
 */
export function CanvasRoot({
  children,
  viewport,
}: {
  children: ReactNode;
  viewport: ArtboardViewport;
}) {
  const scope = canvasScope(useRenderedAppearance());
  return (
    <div
      {...scope}
      className={`${scope.className} ce-design cv-root`}
      data-cv-layout={viewport === "mobile" ? "compact" : undefined}
    >
      {children}
    </div>
  );
}

/**
 * The Canvas viewer shell of one artboard: the top bar over a full-bleed
 * dot-grid canvas, the floating catalogue and right panel, the zoom pill, the
 * change stepper of an entry that the Changes filter lists, and the compact
 * form's dock. A desktop render draws both floating panels and
 * the zoom pill, and turns compact below the shell's breakpoint. A mobile
 * render draws only the sheet it shows open, the change stepper, and the
 * dock, whose Fit takes the zoom pill's place. The canvas knows the selected tab, so the page
 * sketches on it follow their links on Browse alone.
 */
export function CanvasShell(props: CanvasShellProps) {
  return (
    <DesignNavigation design={props.design}>
      <CanvasRoot viewport={props.viewport}>
        <SkipLink href={`#${MAIN_ID}`} />
        <CanvasTopBar {...props} />
        <MainRegion id={MAIN_ID}>
          <CanvasWork {...props} />
        </MainRegion>
        {props.keys === undefined ? null : <KeySheetLayer keys={props.keys} />}
      </CanvasRoot>
    </DesignNavigation>
  );
}

/**
 * The package top bar, which draws no menu, as the shell's bar does: the
 * dock's Catalogue opens the catalogue sheet, and the sheet's close control
 * closes it. Its brand opens the Canvas home. It is the cloud's bar, with the
 * cloud's controls in its host slots, unless the design stands in the npm
 * package's Serve scope.
 */
function CanvasTopBar({ people, viewport }: CanvasShellProps) {
  return (
    <TopBar
      links={{ brand: CANVAS_PAGES.home }}
      people={people}
      viewport={viewport}
    />
  );
}

function CanvasWork(props: CanvasShellProps) {
  const {
    catalogue,
    children,
    compactZoom,
    design,
    expanded,
    fixed,
    hint,
    pill,
    sheet,
    viewport,
    zoom,
    zoomPlace,
  } = props;
  const transitions = useDesignNavigation().canvas ?? {};
  const compact = viewport === "mobile";
  const dockInstance = useDesignInstance("dock");
  // The compact form draws a component's frames at the zoom that the dock's
  // Fit restores.
  const fit: (CSSProperties & Record<"--cv-compact-zoom", number>) | undefined =
    compactZoom === undefined
      ? undefined
      : { "--cv-compact-zoom": compactZoom / 100 };
  return (
    <div
      className="cv-work"
      data-cv-sheet={expanded ? "expanded" : undefined}
      style={fit}
    >
      <div className="cv-canvas">
        <DepictedTabScope tab={props.tab}>{children}</DepictedTabScope>
      </div>
      {!compact && (fixed || zoom !== undefined)
        ? (zoomPlace ?? <ZoomPlace hint={hint} zoom={zoom} />)
        : null}
      {props.tab === undefined ? null : (
        <ChangeSteps tab={props.tab} view={catalogue} />
      )}
      {!compact || sheet === "catalogue" ? (
        <CanvasCatalogue
          sheet={compact}
          tab={props.tab}
          view={catalogue}
          close={transitions.close}
          design={design}
        />
      ) : null}
      {props.entry !== undefined && (!compact || sheet === "panel") ? (
        <RightPanel
          close={transitions.close}
          design={design}
          entry={props.entry}
          hint={hint}
          selected={props.tab}
          sheet={compact}
        >
          {props.panel}
        </RightPanel>
      ) : null}
      {pill === undefined ? null : <div className="cv-pill-place">{pill}</div>}
      <div className="cv-dock-place">
        <phoneDock.Component
          moklyInstance={dockInstance}
          catalogueDestination={
            transitions.catalogueSheet ?? CANVAS_PAGES.catalogue
          }
          {...optional("tab", props.tab)}
          {...optional("tabDestination", transitions.panelSheet)}
          {...optional(
            "zoom",
            props.entry === undefined ? undefined : compactZoom,
          )}
          {...optional("fitDestination", transitions.fit)}
          {...optional("keys", compact ? undefined : true)}
          {...optional("keysDestination", transitions.keys)}
        />
      </div>
    </div>
  );
}
