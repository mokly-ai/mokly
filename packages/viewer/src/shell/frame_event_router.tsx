/**
 * Root-scoped navigation for authenticated events from visible frame
 * sessions. A catalogue link routes in the shell. A link that opens a new
 * tab, external or catalogue, opens it only after a recent reader action,
 * because a script in a scripted frame can send the event without a click.
 */

import { useEffect, useRef } from "react";

import type { FrameNavigation } from "@mokly/frame";

import { viewHref } from "../navigation/routes.js";

import type { Catalogue } from "./catalogue.js";
import { useOptionalShellFrameRegistry } from "./frame_registry.js";
import { useShellStore } from "./store_context.js";

/** Route frame navigation without scanning or mutating another shell root. */
export function ShellFrameEventRouter() {
  const registry = useOptionalShellFrameRegistry();
  const store = useShellStore();
  const latest = useRef(store);
  latest.current = store;
  useEffect(() => {
    if (!registry) return;
    return registry.subscribeEvents((session, event) => {
      // Only link events need the visibility check, which reads the layout
      // of every frame.
      if (event.type !== "navigation" && event.type !== "external-link") return;
      if (!registry.inspection.visibleSessions().includes(session)) return;
      if (event.type === "navigation")
        routeNavigation(latest.current, event.navigation);
      else if (readerActivated()) latest.current.openExternal(event.url);
    });
  }, [registry]);
  return null;
}

/**
 * Whether the reader acted on the page within the browser's activation
 * window. A click inside a frame also activates the page. A browser without
 * the activation API leaves the decision to its popup blocker.
 */
function readerActivated(): boolean {
  const activation = (globalThis.navigator as Partial<Navigator> | undefined)
    ?.userActivation;
  return activation === undefined || activation.isActive;
}

function routeNavigation(
  store: ReturnType<typeof useShellStore>,
  navigation: FrameNavigation,
): void {
  const href = frameNavigationHref(store.catalogue, navigation);
  if (!store.catalogue.byPath.has(navigation.screenPath)) {
    store.navigateFrame(href, navigation);
    return;
  }
  const target = navigation.target;
  if (
    target.kind === "blank" ||
    target.kind === "named" ||
    (target.kind === "self" && navigation.activation !== "primary")
  ) {
    // A new tab follows a recent reader action, as for an external link.
    if (readerActivated())
      store.openFrame(href, target.kind === "named" ? target.name : "_blank");
  } else store.navigateFrame(href, navigation);
}

/** Resolve one logical frame destination without consulting delivery aliases. */
export function frameNavigationHref(
  catalogue: Catalogue,
  navigation: FrameNavigation,
): string {
  const entry = catalogue.byPath.get(navigation.screenPath);
  const pathname = entry
    ? viewHref(entry.path)
    : viewHref(navigation.screenPath);
  const url = new URL(pathname, "https://mokly.invalid");
  if (navigation.fragment)
    url.searchParams.set("fragment", navigation.fragment);
  return `${url.pathname}${url.search}`;
}
