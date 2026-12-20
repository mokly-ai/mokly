import type { FrameNavigation } from "@mokly/frame";

import type { Catalogue } from "./catalogue.js";
import { changesActivation, changesRow } from "./changes_activation.js";
import type { ShellContext } from "./context.js";
import type { ShellElements } from "./root_context.js";
import { routeFromUrl, routeHref } from "./routes.js";
import {
  eligibleShellAnchor,
  type ShellClickEvent,
} from "./store_browser_routes.js";
import type { ShellState } from "./store_state.js";

interface ShellBrowserActionInput {
  elements?: ShellElements | undefined;
  catalogue: Catalogue;
  context: ShellContext;
  navigate(href: string): Promise<void>;
  state(): ShellState;
  transition(
    requested: URL,
    push: boolean,
    activated?: ReturnType<typeof routeFromUrl>,
  ): Promise<void>;
}

/**
 * The features of a tab for a frame's external link. The tab sends no
 * referrer, as the publication that holds the link sends none.
 */
export const EXTERNAL_TAB = "noopener,noreferrer";

/** Browser-only actions returned to the React shell provider. */
export interface ShellBrowserActions {
  navigateFrame(href: string, navigation?: FrameNavigation): void;
  /** Activate the same in-shell link as a catalogue or change step. */
  navigateLink(href: string, source: "catalogue" | "stepper"): void;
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
    navigateLink: (href, source) => {
      activateLink(
        input,
        new URL(href, window.location.href),
        source === "catalogue",
      );
    },
    openFrame: (href, target) => window.open(href, target, "noopener"),
    openExternal: (url) => window.open(url, "_blank", EXTERNAL_TAB),
    onShellClick: (event) => handleShellClick(event, input),
  };
}

function handleShellClick(
  event: ShellClickEvent,
  input: ShellBrowserActionInput,
): void {
  const target = event.target instanceof Element ? event.target : undefined;
  if (!target) return;
  if (input.elements?.inTagPicker(target)) return;
  const anchor = target.closest<HTMLAnchorElement>("a[href]");
  if (!anchor || !eligibleShellAnchor(event, anchor, window.location)) return;
  event.preventDefault();
  activateLink(
    input,
    new URL(anchor.href, window.location.href),
    changesRow(anchor, input.elements),
    anchor,
  );
}

function activateLink(
  input: ShellBrowserActionInput,
  requested: URL,
  fromCatalogue: boolean,
  anchor?: HTMLAnchorElement,
): void {
  const route = routeFromUrl(input.catalogue, requested);
  const activated = fromCatalogue
    ? changesActivation(
        input.catalogue,
        input.context,
        input.state().selection,
        route,
      )
    : route;
  if (anchor) input.elements?.pressRoute(anchor, activated);
  if (activated === route || activated.view.kind !== "target") {
    void input.navigate(requested.href);
    return;
  }
  const href = routeHref(activated.view.target.entry.path, activated.fragment, {
    ...(activated.comparison ? { comparison: activated.comparison } : {}),
    ...(activated.instance ? { instance: activated.instance } : {}),
    ...(activated.snapshot ? { snapshot: activated.snapshot } : {}),
  });
  void input.transition(new URL(href, requested), true, activated);
}
