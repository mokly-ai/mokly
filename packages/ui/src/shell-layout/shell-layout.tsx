/**
 * The layout of the Browse shell: the standalone root with its skip link, top
 * bar, navigation, and main region, the route status that announces each
 * navigation, and the state that takes a viewer root's place while it has no
 * shell to show. An embedded root lays out the same parts with its host's
 * slots. In the Canvas layout the main region is the canvas below the top
 * bar, the catalogue floats over it, and the dock of the compact layout
 * floats at its bottom.
 */

import type { ReactNode, Ref } from "react";

import type { Appearance } from "../appearance-selector/appearance-selector.js";
import { EmptyState, type EmptyStateRoot } from "../empty-state/empty-state.js";
import {
  FloatingPanel,
  type FloatingPanelSheet,
} from "../floating-panel/floating-panel.js";

import {
  canvasLayoutMarks,
  rootClassName,
  type ShellResizing,
} from "./root-marks.js";

export type { ShellResizing } from "./root-marks.js";

/**
 * The catalogue that floats over the canvas, or, below the layout
 * breakpoint, opens as its sheet.
 */
export function FloatingCatalogue({
  children,
  interactive = true,
  sheet,
}: {
  /** The catalogue's navigation, with the host's rail content of an embedded root. */
  children?: ReactNode;
  /**
   * Whether the sheet's grabber and close control are buttons, as they are
   * by default. A static depiction that runs no script sets `false`, which
   * draws each as a picture of itself.
   */
  interactive?: boolean;
  sheet: FloatingPanelSheet;
}) {
  return (
    <FloatingPanel
      interactive={interactive}
      noun="catalogue"
      sheet={sheet}
      side="left"
    >
      {children}
    </FloatingPanel>
  );
}

/** The link that takes a keyboard reader past the chrome to the main region. */
export function SkipLink({ href }: { href: string }) {
  return (
    <a className="mbk-skip-link mbk-reset" href={href}>
      Skip to content
    </a>
  );
}

/** The row below the top bar: the navigation beside the main region. */
export function ShellBody({ children }: { children?: ReactNode }) {
  return <div className="mbk-body mbk-reset">{children}</div>;
}

/** The polite status that announces each navigation to a screen reader. */
export function RouteStatus({
  children,
  id,
}: {
  /** The announcement of the last navigation. */
  children?: ReactNode;
  id: string;
}) {
  return (
    <p
      aria-atomic="true"
      aria-live="polite"
      className="mbk-route-status mbk-reset"
      id={id}
      role="status"
    >
      {children}
    </p>
  );
}

/**
 * The main region, which holds the routed view. It takes focus after a
 * navigation and is the target of the skip link.
 */
export function MainRegion({
  baseline,
  children,
  id,
  ref,
}: {
  /** The digest of a removed entry's record, as `data-mokly-baseline`. */
  baseline?: string | undefined;
  children?: ReactNode;
  id: string;
  /** Receives the region, which the host focuses after a navigation. */
  ref?: Ref<HTMLElement> | undefined;
}) {
  return (
    <main
      className="mbk-main mbk-reset"
      data-mokly-view=""
      data-mokly-baseline={baseline}
      id={id}
      ref={ref}
      tabIndex={-1}
    >
      {children}
    </main>
  );
}

/**
 * The root of the standalone shell. It carries the shell's root class, which
 * holds the theme, and states its appearance and its preview scheme. It marks
 * a drag of the navigation's separator for the stylesheets. With
 * `catalogueSheet` it draws the Canvas layout: the catalogue floats over the
 * canvas, and the root marks `data-canvas-layout`. Without it, the
 * navigation stands in a column beside the main region.
 */
export function ShellLayout({
  announcement,
  catalogueSheet,
  colorScheme,
  dock,
  drawerOpen,
  interactive = true,
  main,
  mainHref,
  navigation,
  navigationWidth,
  ref,
  resizing,
  statusId,
  theme,
  topBar,
}: {
  /** The route status's announcement of the last navigation. */
  announcement: string;
  /**
   * The catalogue's sheet of the compact layout. With it, the catalogue
   * floats over the canvas, and below the layout breakpoint it opens as
   * this sheet.
   */
  catalogueSheet?: FloatingPanelSheet | undefined;
  /** The scheme of the shown previews, as `data-mokly-color-scheme`. */
  colorScheme: "dark" | "light";
  /** The dock of the compact layout, such as a `CanvasDock`, over the canvas. */
  dock?: ReactNode;
  /**
   * Whether the navigation drawer of a narrow shell is open, as
   * `data-drawer`. In the Canvas layout it is the catalogue's sheet.
   */
  drawerOpen: boolean;
  /**
   * Whether the catalogue's sheet draws its grabber and close control as
   * buttons, as it does by default. A static depiction that runs no script
   * sets `false`, which draws each as a picture of itself.
   */
  interactive?: boolean;
  /** The main region with the routed view. */
  main: ReactNode;
  /** The address of the main region, for the skip link. */
  mainHref: string;
  navigation: ReactNode;
  /**
   * The width that the reader chose for the catalogue, in pixels, as
   * `--mbk-nav-width` on the root. The floating catalogue and the canvas's
   * start inset follow it. Without it, the catalogue takes its starting
   * width.
   */
  navigationWidth?: number | undefined;
  /** Receives the shell root. */
  ref?: Ref<HTMLDivElement> | undefined;
  /**
   * The separator that the reader drags, which marks the root with
   * `mbk-nav-resizing`: the whole shell keeps the drag's cursor, and no frame
   * takes the pointer.
   */
  resizing?: ShellResizing | undefined;
  statusId: string;
  /** The appearance that the root states, as `data-mokly-theme`. */
  theme: Appearance;
  topBar: ReactNode;
}) {
  return (
    <div
      className={rootClassName("mbk", { resizing })}
      {...canvasLayoutMarks(catalogueSheet !== undefined, { navigationWidth })}
      data-drawer={drawerOpen ? "open" : "closed"}
      data-mokly-color-scheme={colorScheme}
      data-mokly-shell=""
      data-mokly-theme={theme}
      ref={ref}
    >
      <SkipLink href={mainHref} />
      {topBar}
      <ShellBody>
        {catalogueSheet === undefined ? (
          navigation
        ) : (
          <FloatingCatalogue interactive={interactive} sheet={catalogueSheet}>
            {navigation}
          </FloatingCatalogue>
        )}
        {main}
        {dock}
      </ShellBody>
      <RouteStatus id={statusId}>{announcement}</RouteStatus>
    </div>
  );
}

/** What a viewer root shows while it has no shell to show. */
export type RootStateKind =
  | {
      state: "loading";
      /** Receives the state, which the host focuses after Try again. */
      focusRef?: Ref<HTMLDivElement> | undefined;
    }
  | { state: "failed"; onRetry: () => void }
  | {
      state: "version";
      /** The headline, which the host's error report shares. */
      message: string;
      /**
       * Reloads the page. With it, the state offers Reload and carries
       * `data-mokly-version-error`, as the standalone shell's state does.
       */
      onReload?: (() => void) | undefined;
    }
  | { state: "unavailable" };

/**
 * The state that takes a viewer root's place: the catalogue loads, cannot be
 * loaded, or needs a compatible viewer, or the requested view is unavailable.
 */
export function RootState(props: RootStateKind & { root: EmptyStateRoot }) {
  const { root } = props;
  switch (props.state) {
    case "loading":
      return (
        <EmptyState
          body="Loading catalogue…"
          busy
          focusRef={props.focusRef}
          root={root}
        />
      );
    case "failed":
      return (
        <EmptyState
          action={{ label: "Try again", onClick: props.onRetry }}
          role="alert"
          root={root}
          title="The catalogue could not be loaded"
        />
      );
    case "version":
      return (
        <EmptyState
          action={
            props.onReload === undefined
              ? undefined
              : { label: "Reload", onClick: props.onReload }
          }
          mark={
            props.onReload === undefined
              ? undefined
              : "data-mokly-version-error"
          }
          role="alert"
          root={root}
          title={props.message}
        />
      );
    case "unavailable":
      return (
        <EmptyState role="alert" root={root}>
          The requested view is unavailable.
        </EmptyState>
      );
  }
}
