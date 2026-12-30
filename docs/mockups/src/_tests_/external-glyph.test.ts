/**
 * The actions that leave their surface draw the external glyph on every page
 * and in every view the catalogue draws them, as the application does. A
 * protocol doc names each glyph: `product-mockups-account-desktop.md` for the
 * desktop app's sign-in actions and the GitHub and billing actions of its
 * window, and `product-mockups-viewer.md` for Set up publishing. The desktop
 * app's Allow and Cancel on the approval page open the app, so they carry
 * the glyph too, while the CLI's go to its own listener and carry none.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { ComponentInstanceRecord } from "@mokly/viewer";

import { catalogueEntries, viewUsage } from "./catalogue-index";

/** Each checked action and every page that draws it. */
const outbound = {
  "Continue in browser": [
    "app/account/sign-in/desktop",
    "app/account/sign-in/mac-app",
    "app/account/sign-up/desktop",
  ],
  "Open browser again": [
    "app/account/sign-in/desktop/waiting",
    "app/account/sign-up/desktop/waiting",
  ],
  "Open Mokly": ["app/account/oauth-authorize/desktop/done"],
  "Set up publishing": ["app/viewer/menus/command-palette/threads/no-branches"],
};

/** Every view a page is drawn in, with the glyph each one must carry. */
const everyView = [
  "desktop dark: external",
  "desktop light: external",
  "mobile dark: external",
  "mobile light: external",
];

/**
 * The Checkout landings over a setup form, which draw the form, with its
 * Upgrade, beneath the wide settings dialog only: on a phone, the landing's
 * route takes the form's place.
 */
const formBeneathWideDialog = new Set([
  "app/settings/billing/repository-step",
  "app/settings/billing/cli-form",
]);

/** The views in which one page draws its actions. */
function viewsOf(page: string): string[] {
  return formBeneathWideDialog.has(page)
    ? everyView.filter((view) => view.startsWith("desktop "))
    : everyView;
}

/** One string prop of a drawn instance, or nothing when it is absent. */
function stringProp(
  instance: ComponentInstanceRecord,
  name: string,
): string | undefined {
  const value = instance.props[name];
  return value?.[0] === "string" ? value[1] : undefined;
}

/** For one action label, the glyph each page draws beside it, per view. */
function drawnGlyphs(label: string): Record<string, string[]> {
  const pages: Record<string, string[]> = {};
  for (const entry of catalogueEntries()) {
    if (entry.kind !== "screen") continue;
    for (const view of viewUsage(entry.path))
      for (const instance of view.instances) {
        if (instance.componentId !== "forms/button") continue;
        if (stringProp(instance, "label") !== label) continue;
        const glyph = stringProp(instance, "icon") ?? "none";
        (pages[entry.path] ??= []).push(
          view.viewport + " " + view.colorScheme + ": " + glyph,
        );
      }
  }
  for (const views of Object.values(pages)) views.sort();
  return pages;
}

test("the actions that leave their surface draw the external glyph in every view", () => {
  for (const [label, pages] of Object.entries(outbound))
    assert.deepEqual(
      drawnGlyphs(label),
      Object.fromEntries(pages.map((page) => [page, everyView])),
      label,
    );
});

test("in the desktop app's window each GitHub and Stripe action trades its own glyph for the external one", () => {
  // Each action keeps its label in the window, so the browser drawings of the
  // same label must still carry the action's own glyph.
  for (const [label, inWindow, own] of [
    ["Connect GitHub", "app/settings/account/desktop", "github"],
    ["Add GitHub account", "app/settings/github/desktop", "start"],
    ["Install on GitHub", "app/account/install-app/desktop", "github"],
    ["Upgrade to Team", "app/settings/billing/desktop", "none"],
    ["Manage billing", "app/settings/billing/desktop/team", "none"],
    ["Upgrade", "app/account/choose-repository/private/desktop", "none"],
  ] as const) {
    const drawn = drawnGlyphs(label);
    assert.deepEqual(drawn[inWindow], everyView, label);
    const browser = Object.entries(drawn).filter(([page]) => page !== inWindow);
    assert.ok(browser.length > 0, label + " is drawn in a browser");
    for (const [page, views] of browser)
      assert.deepEqual(
        views,
        viewsOf(page).map((view) => view.replace("external", own)),
        label + " on " + page,
      );
  }
});

test("the desktop app's Allow and Cancel leave the browser, and the CLI's do not", () => {
  const none = everyView.map((view) => view.replace("external", "none"));
  const approval = {
    "app/account/oauth-authorize": none,
    "app/account/oauth-authorize/desktop": everyView,
    "app/account/oauth-authorize/session-loading": none,
    // A web app's redirect answers in the browser, so its answers carry no
    // glyph. A custom scheme, such as Cursor's, opens the app, as the Mokly
    // app's does.
    "app/account/oauth-authorize/outside": none,
    "app/account/oauth-authorize/outside/verified": none,
    "app/account/oauth-authorize/outside/local": everyView,
    "app/account/oauth-authorize/outside-session-loading": none,
  };
  assert.deepEqual(drawnGlyphs("Allow"), approval);
  // Other surfaces draw a Cancel of their own, so only the approval pages'
  // drawings of it are read here.
  const cancel = drawnGlyphs("Cancel");
  assert.deepEqual(
    Object.fromEntries(
      Object.keys(approval).map((page) => [page, cancel[page]]),
    ),
    approval,
  );
});
