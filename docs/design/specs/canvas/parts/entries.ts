import type { ChangeStatus } from "../../components/parts/comparison_fixtures.js";
import { ENTRY_PATHS } from "../../parts/entry_paths.js";

import { COMPONENT_IDENTITIES } from "./component_identity.js";

/** The kind of entry a Canvas artboard selects, which decides its frames. */
export type CanvasEntryKind = "component" | "document" | "screen" | "use-case";

/**
 * The selected entry of a Canvas artboard: its title, the last segment of
 * its path, which leads the label of a phone's one frame, its path, its
 * kind, and its change status on the depicted branch.
 */
export interface CanvasEntry {
  title: string;
  slug: string;
  path: string;
  kind: CanvasEntryKind;
  /** The status pill; absent for an unmodified or a moved entry. */
  status?: ChangeStatus | undefined;
  /**
   * Whether the right panel has the Inspect tab: a screen or a component
   * whose Inspect holds a selection, its props, or its usage. A page, a
   * Markdown document, a use case, and a removed screen's previous version
   * show Browse alone.
   */
  inspectable: boolean;
}

/** The entries that the Canvas artboards select, on the canonical branch. */
export const CANVAS_ENTRIES = {
  welcome: {
    title: "Welcome",
    slug: "welcome",
    path: ENTRY_PATHS.welcome,
    kind: "screen",
    status: "changed",
    inspectable: true,
  },
  details: {
    title: "Details",
    slug: "details",
    path: ENTRY_PATHS.details,
    kind: "screen",
    status: "added",
    inspectable: true,
  },
  profile: {
    title: "Profile",
    slug: "profile",
    path: ENTRY_PATHS.profile,
    kind: "screen",
    inspectable: true,
  },
  action: {
    title: COMPONENT_IDENTITIES.action.title,
    slug: "action",
    path: COMPONENT_IDENTITIES.action.path,
    kind: "component",
    inspectable: true,
  },
  toolbar: {
    title: COMPONENT_IDENTITIES.toolbar.title,
    slug: "toolbar",
    path: COMPONENT_IDENTITIES.toolbar.path,
    kind: "component",
    inspectable: true,
  },
  paymentTerms: {
    title: "Payment terms",
    slug: "payment-terms",
    path: ENTRY_PATHS.paymentTerms,
    kind: "document",
    inspectable: false,
  },
  gettingStarted: {
    title: "Getting started",
    slug: "getting-started",
    path: ENTRY_PATHS.gettingStarted,
    kind: "document",
    inspectable: false,
  },
  tour: {
    title: "Example tour",
    slug: "tour",
    path: ENTRY_PATHS.tour,
    kind: "use-case",
    status: "changed",
    inspectable: false,
  },
} as const satisfies Record<string, CanvasEntry>;
