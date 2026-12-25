import assert from "node:assert/strict";
import test from "node:test";

import { viewHref } from "../src/navigation/routes.js";
import { ShellElements } from "../src/shell/root_context.js";
import type { ShellRoute } from "../src/shell/routes.js";
import { shellBrowserActions } from "../src/shell/store_browser_actions.js";
import type { ShellClickEvent } from "../src/shell/store_browser_routes.js";
import type { EmbeddedShellEnvironment } from "../src/shell/store_host.js";
import { hostClick } from "../src/shell/store_host_routes.js";

import { registerDom } from "./canvas_frame_fixture.js";
import { catalogue } from "./shell_state_fixture.js";

/** The saved variant that a row of the Browse tab's Variants list links. */
const VARIANT = "components/action/default";

/** An instance key, as the address of a Used by link names it. */
const INSTANCE = "a".repeat(64);

/**
 * The shell's elements with the right panel, which holds a link as the
 * Variants list or a Used by row does, and the same link outside the panel.
 */
function links(href = viewHref(VARIANT)) {
  const elements = new ShellElements();
  const panel = document.createElement("section");
  const inside = document.createElement("a");
  const outside = document.createElement("a");
  for (const link of [inside, outside]) link.href = href;
  panel.append(inside);
  document.body.append(panel, outside);
  elements.panel.current = panel;
  return { elements, inside, outside };
}

/** A primary click on a link, as the shell root hears it. */
function click(
  link: HTMLAnchorElement,
  nativeEvent?: ShellClickEvent["nativeEvent"],
): ShellClickEvent {
  return {
    altKey: false,
    button: 0,
    ctrlKey: false,
    currentTarget: document.body,
    defaultPrevented: false,
    metaKey: false,
    nativeEvent,
    preventDefault() {},
    shiftKey: false,
    target: link,
  } as ShellClickEvent;
}

/** The press of a standalone root, and the paths that it navigated to. */
function standalone(elements: ShellElements) {
  const navigated: string[] = [];
  const actions = shellBrowserActions({
    catalogue,
    elements,
    navigate: async (href) => {
      navigated.push(new URL(href).pathname);
    },
  });
  return {
    navigated,
    press: (link: HTMLAnchorElement) => actions.onShellClick(click(link)),
  };
}

/** The press of an embedded root, and the entries of the routes it requested. */
function embedded(elements: ShellElements) {
  const requested: ShellRoute[] = [];
  const environment = {
    baseUrl: new URL(location.href),
    events: () => ({}),
  } as unknown as EmbeddedShellEnvironment;
  return {
    requested: () =>
      requested.map((next) =>
        next.view.kind === "target" ? next.view.target.entry.path : undefined,
      ),
    press: (
      link: HTMLAnchorElement,
      nativeEvent?: ShellClickEvent["nativeEvent"],
    ) =>
      hostClick(
        click(link, nativeEvent),
        catalogue,
        environment,
        (next) => requested.push(next),
        elements,
      ),
  };
}

test("a standalone press on a saved variant's link in the panel installs its route and marks it for the sheet pan", (t) => {
  registerDom(t);
  const { elements, inside, outside } = links();
  const root = standalone(elements);
  root.press(inside);
  assert.deepEqual(root.navigated, [viewHref(VARIANT)]);
  assert.deepEqual(elements.takePanelRoute(), {
    instance: undefined,
    path: VARIANT,
  });
  assert.equal(elements.takePanelRoute(), undefined);
  // A press outside the panel forgets the record that still waits.
  root.press(inside);
  root.press(outside);
  assert.equal(elements.takePanelRoute(), undefined);
});

test("an embedded press on a saved variant's link in the panel requests its route and marks it for the sheet pan", (t) => {
  registerDom(t);
  const { elements, inside, outside } = links();
  const root = embedded(elements);
  root.press(inside);
  assert.deepEqual(root.requested(), [VARIANT]);
  assert.deepEqual(elements.takePanelRoute(), {
    instance: undefined,
    path: VARIANT,
  });
  // A press outside the panel forgets the record that still waits.
  root.press(inside);
  root.press(outside);
  assert.equal(elements.takePanelRoute(), undefined);
});

test("a press on a link whose route names an instance, as a Used by link does, records the instance in both roots", (t) => {
  registerDom(t);
  const href = `${viewHref(VARIANT)}?instance=${INSTANCE}`;
  for (const root of [standalone, embedded]) {
    const { elements, inside } = links(href);
    root(elements).press(inside);
    assert.deepEqual(
      elements.takePanelRoute(),
      { instance: INSTANCE, path: VARIANT },
      root.name,
    );
  }
});

test("a link that leaves the page during its click stays with its owner, the viewer or a host's portal", (t) => {
  registerDom(t);
  const { elements } = links();
  const shell = document.createElement("div");
  document.body.append(shell);
  elements.root.current = shell;
  for (const [owner, parent, requested] of [
    ["viewer", shell, [VARIANT]],
    ["host", document.body, []],
  ] as const) {
    const root = embedded(elements);
    const link = document.createElement("a");
    link.href = viewHref(VARIANT);
    // A browser fixes the path as it sends the click, before the link leaves.
    const path = [link, parent, document.body, document, window];
    root.press(link, { composedPath: () => path });
    assert.deepEqual(root.requested(), requested, owner);
  }
});
