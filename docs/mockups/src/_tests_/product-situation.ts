import type { productFamilies, productStates } from "./product-families";

export type ProductSituation = {
  path: string;
  family: keyof typeof productFamilies;
  screen: string;
  name: string;
  states: readonly (typeof productStates)[number][];
  /**
   * The folder that holds the situation when it does not sit in its screen's
   * folder, such as the Menus folder that holds the account menu.
   */
  folder?: string;
  /** The path of the situation this one belongs to, rather than the screen. */
  parent?: string;
  /**
   * The situation is a screen beside its parent, in the folder the parent's
   * path owns, and never one of the parent's variants: the build details
   * beside the running build are screens of their own.
   */
  sibling?: boolean;
  /**
   * The drawing holds a write or a read in flight, so a refused press or a
   * control that waits disabled is the point.
   */
  pending?: boolean;
  /**
   * The label of the one control that the plan keeps disabled in the drawing,
   * as it keeps Create project disabled while Private is chosen on the free
   * plan, on the page itself or on the page beneath its open layer. Every
   * other control of the drawing is drawn enabled, but the one that
   * `unavailable` names. A control whose label is shorter on a phone gives
   * both labels.
   */
  gated?: string | readonly string[];
  /**
   * The label of the one control that the deployment keeps disabled in the
   * drawing, as it keeps Upgrade disabled where it has no billing to start
   * Checkout with, because no press can succeed.
   */
  unavailable?: string;
  /**
   * The pane opened an overlay over itself — a confirmation, a reveal or its
   * row menu — so the document carries the overlay's dialog beside the
   * frame's, and the mobile layer carries the overlay's where a pane alone
   * carries none.
   */
  overlay?: boolean;
};
