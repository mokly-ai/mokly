import assert from "node:assert/strict";
import test from "node:test";

import { viewHref } from "../src/navigation/routes.js";
import { ShellElements } from "../src/shell/root_context.js";
import { routeFromUrl, type ShellRoute } from "../src/shell/routes.js";
import { shellBrowserActions } from "../src/shell/store_browser_actions.js";
import type { ShellClickEvent } from "../src/shell/store_browser_routes.js";
import type { EmbeddedShellEnvironment } from "../src/shell/store_host.js";
import { hostClick } from "../src/shell/store_host_routes.js";
import { createInitialShellState } from "../src/shell/store_initial.js";

import { registerDom } from "./canvas_frame_fixture.js";
import { catalogue, context } from "./shell_state_fixture.js";

/** The saved variant that a row of the Browse tab's Variants list links. */
const VARIANT = "components/action/default";

/**
 * The shell's elements with the right panel, which holds a saved variant's
 * link as the Variants list does, and the same link outside the panel.
 */
function links() {
  const elements = new ShellElements();
  const panel = document.createElement("section");
  const inside = document.createElement("a");
  const outside = document.createElement("a");
  for (const link of [inside, outside]) link.href = viewHref(VARIANT);
  panel.append(inside);
  document.body.append(panel, outside);
  elements.panel.current = panel;
  return { elements, inside, outside };
}

/** A primary click on a link, as the shell root hears it. */
function click(link: HTMLAnchorElement): ShellClickEvent {
  return {
    altKey: false,
    button: 0,
    ctrlKey: false,
    currentTarget: document.body,
    defaultPrevented: false,
    metaKey: false,
    preventDefault() {},
    shiftKey: false,
    target: link,
  } as ShellClickEvent;
}

test("a standalone press on a saved variant's link in the panel installs its route and marks it for the sheet pan", (t) => {
  registerDom(t);
  const { elements, inside, outside } = links();
  const route = routeFromUrl(catalogue, new URL(location.href));
  const state = createInitialShellState(catalogue, context, route, undefined);
  const navigated: string[] = [];
  const actions = shellBrowserActions({
    catalogue,
    context,
    elements,
    navigate: async (href) => {
      navigated.push(new URL(href).pathname);
    },
    setState: () => undefined,
    state: () => state,
    transition: async () => undefined,
  });
  actions.onShellClick(click(inside));
  assert.deepEqual(navigated, [viewHref(VARIANT)]);
  assert.deepEqual(elements.takePanelRoute(), {
    instance: undefined,
    path: VARIANT,
  });
  assert.equal(elements.takePanelRoute(), undefined);
  actions.onShellClick(click(outside));
  assert.equal(elements.takePanelRoute(), undefined);
});

test("an embedded press on a saved variant's link in the panel requests its route and marks it for the sheet pan", (t) => {
  registerDom(t);
  const { elements, inside, outside } = links();
  const route = routeFromUrl(catalogue, new URL(location.href));
  const state = createInitialShellState(catalogue, context, route, undefined);
  const requested: ShellRoute[] = [];
  const environment = {
    baseUrl: new URL(location.href),
    events: () => ({}),
  } as unknown as EmbeddedShellEnvironment;
  const press = (link: HTMLAnchorElement) =>
    hostClick(
      click(link),
      catalogue,
      context,
      environment,
      (next) => requested.push(next),
      state,
      elements,
    );
  press(inside);
  assert.deepEqual(
    requested.map((next) =>
      next.view.kind === "target" ? next.view.target.entry.path : undefined,
    ),
    [VARIANT],
  );
  assert.deepEqual(elements.takePanelRoute(), {
    instance: undefined,
    path: VARIANT,
  });
  press(outside);
  assert.equal(elements.takePanelRoute(), undefined);
});
