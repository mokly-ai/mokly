import type { FrameNavigation } from "@mokly/frame";

import type { Catalogue } from "./catalogue.js";
import type { ShellElements } from "./root_context.js";
import { routeFromUrl, type ShellRoute } from "./routes.js";
import {
  eligibleShellAnchor,
  type ShellClickEvent,
} from "./store_browser_routes.js";

interface ShellBrowserActionInput {
  elements?: ShellElements | undefined;
  catalogue: Catalogue;
  navigate(href: string): Promise<void>;
}

/**
 * The features of a tab for a frame's external link. The tab sends no
 * referrer, as the publication that holds the link sends none.
 */
export const EXTERNAL_TAB = "noopener,noreferrer";

/** Browser-only actions returned to the React shell provider. */
export interface ShellBrowserActions {
  navigateFrame(href: string, navigation?: FrameNavigation): void;
  /**
   * Activate an in-shell link from a catalogue or change step key, as a
   * click on the same link does.
   */
  navigateLink(href: string): void;
  /**
   * The route of the link that `event` activates, when a plain click on it
   * would open that route in place; otherwise `undefined`.
   */
  linkRoute(event: ShellClickEvent): ShellRoute | undefined;
  onShellClick(event: ShellClickEvent): void;
  openFrame(href: string, target: string): void;
  /** Open a frame's external link in a new tab, with no opener or referrer. */
  openExternal(url: string): void;
}

/** Bind DOM interactions to the browser transition owned by the store hook. */
export function shellBrowserActions(
  input: ShellBrowserActionInput,
): ShellBrowserActions {
  return {
    navigateFrame: (href) => {
      setTimeout(() => void input.navigate(href), 0);
    },
    navigateLink: (href) => {
      void input.navigate(new URL(href, window.location.href).href);
    },
    openFrame: (href, target) => window.open(href, target, "noopener"),
    openExternal: (url) => window.open(url, "_blank", EXTERNAL_TAB),
    linkRoute: (event) => shellLink(event, input)?.route,
    onShellClick: (event) => handleShellClick(event, input),
  };
}

/** The link that an activation opens in the standalone shell, with its route. */
function shellLink(
  event: ShellClickEvent,
  input: ShellBrowserActionInput,
): { anchor: HTMLAnchorElement; href: string; route: ShellRoute } | undefined {
  const target = event.target instanceof Element ? event.target : undefined;
  if (!target) return;
  if (input.elements?.inTagPicker(target)) return;
  const anchor = target.closest<HTMLAnchorElement>("a[href]");
  if (!anchor || !eligibleShellAnchor(event, anchor, window.location)) return;
  const requested = new URL(anchor.href, window.location.href);
  return {
    anchor,
    href: requested.href,
    route: routeFromUrl(input.catalogue, requested),
  };
}

function handleShellClick(
  event: ShellClickEvent,
  input: ShellBrowserActionInput,
): void {
  const link = shellLink(event, input);
  if (!link) return;
  event.preventDefault();
  input.elements?.pressRoute(link.anchor, link.route);
  void input.navigate(link.href);
}
