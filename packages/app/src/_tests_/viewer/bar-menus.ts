import "../dom";

import { registerHooks } from "node:module";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { Fragment, createElement, useRef } from "react";

import type { CloudStatusInput } from "../../viewer/cloud-status";
import type { BarPerson } from "../../viewer/presence-menu";

// Expo Router cannot load outside its runtime, so the router resolves to the
// press doubles. The package Button and Popover stay the real ones, because
// the menus open from them.
const doubles = new URL("../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return { url: doubles, shortCircuit: true };
    return next(specifier, context);
  },
});

// happy-dom lays nothing out, so React Native Web reads a document 0px wide,
// and the app would draw its touch composition, whose menus open as sheets.
// A pointer viewport is wide, so the document takes a desktop width.
for (const [side, size] of [
  ["clientWidth", 1280],
  ["clientHeight", 800],
] as const)
  Object.defineProperty(document.documentElement, side, { value: size });
window.dispatchEvent(new Event("resize"));

/** Maya reads Home, so her menu offers Go to and Follow. */
export const maya: BarPerson = {
  id: "maya",
  name: "Maya Chen",
  color: 1,
  place: "Home",
};
export const sam: BarPerson = { id: "sam", name: "Sam", color: 2 };
export const alex: BarPerson = { id: "alex", name: "Alex", color: 3 };
export const priya: BarPerson = { id: "priya", name: "Priya Shah", color: 7 };
/** Noor's page shows no publication, so her menu offers no row. */
export const noor: BarPerson = { id: "noor", name: "Noor Haddad", color: 5 };

/** The reader, whom the account menu names. */
export const reader = "Jordan Lee";

/**
 * The focused element by its role and its name, such as `menuitem Go to`, or
 * `page` when focus is on no element. A test compares these words, not the
 * elements: a failed comparison of happy-dom elements prints their whole
 * document.
 */
export function focused(): string {
  const active = document.activeElement;
  if (active === null || active === document.body) return "page";
  const role = active.getAttribute("role") ?? active.tagName.toLowerCase();
  const name = active.getAttribute("aria-label") ?? active.textContent ?? "";
  return role + " " + name.trim();
}

/**
 * What a test draws: the people, the cloud machine, and whether an overlay
 * covers the viewer.
 */
export interface BarState {
  people: readonly BarPerson[];
  /** Whether the address names an overlay, such as after Forward. */
  overlaid?: boolean;
  /** The cloud machine behind the open reference, where it has one. */
  cloud?: CloudStatusInput;
}

/**
 * The full bar's people, its cloud and the account menu over the bar's one
 * open menu, in the DOM, as the viewer screen composes them.
 */
export async function loadBar() {
  const { CompactBarProvider } = await import("../../viewer/bar-width");
  const { AccountMenu } = await import("../../viewer/account-menu");
  const { CloudControl } = await import("../../viewer/cloud-status");
  const { useViewerMenus } = await import("../../viewer/menus");
  const { usePresenceMenu } = await import("../../viewer/presence-controls");
  const { PresenceSlot } = await import("../../viewer/presence-stack");
  const nothing = () => undefined;

  function Bar({ people, overlaid = false, cloud }: BarState) {
    const menus = useViewerMenus(false, overlaid);
    const bar = { compact: false, following: false, closed: overlaid };
    const shown = usePresenceMenu(people, bar, menus.people);
    const slot = useRef<HTMLSpanElement>(null);
    const { menuOpen, accountOpen, onAccountOpen } = menus.slots;
    const { cloudOpen, onCloudOpen } = menus.slots;
    return createElement(
      Fragment,
      null,
      createElement(PresenceSlot, {
        input: {
          people,
          reconnecting: false,
          menu: shown,
          menuOpen,
          onMenu: menus.people.choose,
          onGoTo: nothing,
          onFollow: nothing,
          onStop: nothing,
        },
      }),
      cloud &&
        createElement(CloudControl, {
          status: cloud,
          open: cloudOpen,
          another: menuOpen && !cloudOpen,
          onOpenChange: onCloudOpen,
        }),
      createElement(AccountMenu, {
        reader: { name: reader },
        open: accountOpen,
        another: menuOpen && !accountOpen,
        onOpenChange: onAccountOpen,
        actions: {
          onSettings: nothing,
          onSignOut: nothing,
          onSignIn: nothing,
          onLeave: nothing,
        },
        slotRef: slot,
      }),
    );
  }

  return (state: BarState) =>
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(CompactBarProvider, {
        compact: false,
        labels: true,
        children: createElement(Bar, state),
      }),
    });
}
