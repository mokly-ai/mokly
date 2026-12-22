import type { Dispatch, SetStateAction } from "react";

import type { FrameNavigation } from "@mokly/frame";

import type { Catalogue } from "./catalogue.js";
import type { ShellElements } from "./root_context.js";
import { routeFromUrl } from "./routes.js";
import {
  eligibleShellAnchor,
  type ShellClickEvent,
  type ShellKeyEvent,
} from "./store_browser_routes.js";
import { shellKeyDown } from "./store_interactions.js";
import type { ShellState } from "./store_state.js";

interface ShellBrowserActionInput {
  elements?: ShellElements | undefined;
  catalogue: Catalogue;
  navigate(href: string): Promise<void>;
  setState: Dispatch<SetStateAction<ShellState>>;
  state(): ShellState;
}

/**
 * The features of a tab for a frame's external link. The tab sends no
 * referrer, as the publication that holds the link sends none.
 */
export const EXTERNAL_TAB = "noopener,noreferrer";

/** Browser-only actions returned to the React shell provider. */
export interface ShellBrowserActions {
  navigateFrame(href: string, navigation?: FrameNavigation): void;
  onShellClick(event: ShellClickEvent): void;
  onShellKeyDown(event: ShellKeyEvent): void;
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
    openFrame: (href, target) => window.open(href, target, "noopener"),
    openExternal: (url) => window.open(url, "_blank", EXTERNAL_TAB),
    onShellClick: (event) => handleShellClick(event, input),
    onShellKeyDown: (event) =>
      shellKeyDown(event, input.setState, input.state(), input.elements),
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
  const requested = new URL(anchor.href, window.location.href);
  input.elements?.pressRoute(anchor, routeFromUrl(input.catalogue, requested));
  void input.navigate(requested.href);
}
