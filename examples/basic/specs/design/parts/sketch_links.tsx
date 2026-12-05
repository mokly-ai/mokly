import {
  createContext,
  useContext,
  type CSSProperties,
  type ReactNode,
} from "react";

import { mockLink } from "@mokly/mokly";

import { SCREEN_TARGETS } from "../canvas/parts/nav_rows.js";
import type { PanelTab } from "../canvas/parts/panel.js";

import { useCurrentPage } from "./design_navigation.js";
import type { DesignDestination } from "./destinations.js";

/** A screen that a link of a page sketch names. */
export type SketchTarget = keyof typeof SCREEN_TARGETS;

/** The artboards that the links of a page sketch open, by their screen. */
export type SketchTargets = Readonly<
  Partial<Record<SketchTarget, DesignDestination>>
>;

/**
 * The right panel's tab that a Canvas artboard depicts, which sets what a
 * click on a frame does; none outside a Canvas artboard.
 */
const DepictedTab = createContext<PanelTab | undefined>(undefined);

/**
 * Holds the tab that an artboard depicts, which its page sketches and its
 * stage read.
 */
export function DepictedTabScope({
  children,
  tab,
}: {
  children: ReactNode;
  tab: PanelTab | undefined;
}) {
  return <DepictedTab value={tab}>{children}</DepictedTab>;
}

/** The tab that the Canvas artboard depicts; none outside a Canvas artboard. */
export function useDepictedTab(): PanelTab | undefined {
  return useContext(DepictedTab);
}

/**
 * The artboards that a page sketch's links open. On a Browse artboard a
 * click follows a link, so each link opens its screen's artboard in the
 * navigation table. On Inspect, on the Changes tab, in a library sample, and
 * in a sketch that draws itself inert, such as a sketch on a branch of its
 * own, the links stay inert.
 */
export function useSketchTargets(inert: boolean | undefined): SketchTargets {
  const tab = useDepictedTab();
  return inert || tab !== "browse" ? {} : SCREEN_TARGETS;
}

/**
 * A link of a page sketch: a link to the artboard that it opens, current
 * where that artboard renders it, or else an inert copy of itself.
 */
export function SketchLink({
  children,
  className,
  style,
  to,
}: {
  children: ReactNode;
  className: string;
  style?: CSSProperties | undefined;
  to: DesignDestination | undefined;
}) {
  const current = useCurrentPage();
  return to === undefined ? (
    <span className={className} style={style}>
      {children}
    </span>
  ) : (
    <a
      aria-current={current(to)}
      className={className}
      href={mockLink(to)}
      style={style}
    >
      {children}
    </a>
  );
}
