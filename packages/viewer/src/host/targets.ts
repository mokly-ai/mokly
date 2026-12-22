/** What a host points at in a view, and how the viewer placed its markers. */

import type { ReactNode } from "react";

export interface InstanceRef {
  screenPath: string;
  /** Required for a flow occurrence; absent for a standalone screen or component. */
  stepIndex?: number;
  viewport: "mobile" | "desktop";
  colorScheme: "light" | "dark";
  key: string;
}
/**
 * The owner region of a described element: the root region of a component's
 * own page, or the copy of an instance or slot region, counted from 0 in
 * the order of the view's usage records.
 */
export type ElementOwner =
  { kind: "root" } | { kind: "instance" | "slot"; key: string; copy: number };
/** One element of one view, described by its owner, path, and layer details. */
export interface ElementRef {
  screenPath: string;
  stepIndex?: number;
  viewport: "mobile" | "desktop";
  colorScheme: "light" | "dark";
  /** The owner region, or null for an element outside every region. */
  owner: ElementOwner | null;
  /** The child indexes from the owner region down to the element. */
  path: readonly number[];
  tag: string;
  id: string | null;
  className: string | null;
  /** The own-text digest. */
  text: number;
}
/** How the viewer found a described element: exactly at its path, or by score. */
export type ElementMatch = "exact" | "guess";
export type ViewerMarker =
  | { id: string; instance: InstanceRef; content: ReactNode }
  | { id: string; element: ElementRef; content: ReactNode };
export type MarkerStatus = "visible" | "hidden" | "unavailable";
/**
 * Why a marker is `unavailable`:
 * - `absent`: the catalogue has no such view, or the view has no such part.
 * - `other-view`: the stage does not show the marker's view.
 * - `comparison`: the stage compares the marker's view.
 * - `pending`: the view's page, its usage or its elements are not there yet.
 * - `unknown`: the viewer cannot tell, such as after a failed read.
 */
export type MarkerCause =
  "absent" | "other-view" | "comparison" | "pending" | "unknown";
export interface MarkerState {
  id: string;
  status: MarkerStatus;
  /** For an `unavailable` marker only. */
  cause?: MarkerCause;
  /** For an element marker that is `visible` or `hidden` only. */
  match?: ElementMatch;
}
