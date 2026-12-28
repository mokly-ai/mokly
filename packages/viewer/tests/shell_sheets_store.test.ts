import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { catalogueNavSections } from "../src/shell/nav_model.js";
import { shellContext } from "../src/shell/projection.js";
import { routeFromUrl } from "../src/shell/routes.js";
import { shellStore } from "../src/shell/store_actions.js";
import { installShellRoute } from "../src/shell/store_routes.js";
import type { ShellState } from "../src/shell/store_state.js";

import {
  baseModel,
  initialState,
  shellCatalogue,
} from "./disclosure_evidence_fixture.js";

/**
 * A store over the public fixture, from a state on `route`: a standalone
 * shell's, or an embedded one's.
 */
function harness(route: string, embedded = false) {
  const model = baseModel();
  const catalogue = shellCatalogue(model);
  let state = initialState(model, route);
  const stateRef = { current: state };
  const store = shellStore({
    catalogue,
    context: shellContext(catalogue.publicModel, state.selection),
    embedded,
    interactive: true,
    navigation: {
      navigateFrame() {},
      navigateLink() {},
      linkRoute: () => undefined,
      onShellClick() {},
      openFrame() {},
      openExternal() {},
    },
    propose() {},
    sections: catalogueNavSections(catalogue),
    setState(action) {
      state = typeof action === "function" ? action(state) : action;
      stateRef.current = state;
    },
    state,
    stateRef,
  });
  return { catalogue, state: () => state, store };
}

/** The sheet state of a shell state. */
function sheet(state: ShellState) {
  return [state.sheet, state.sheetExpanded];
}

test("one sheet opens at a time, at its compact height, until it closes", () => {
  const { state, store } = harness("/view/product/browse/home");
  assert.deepEqual(sheet(state()), [undefined, false]);
  store.setSheet("catalogue");
  assert.deepEqual(sheet(state()), ["catalogue", false]);
  store.setSheetExpanded(true);
  assert.deepEqual(sheet(state()), ["catalogue", true]);
  store.setSheet("panel");
  assert.deepEqual(sheet(state()), ["panel", false]);
  store.setSheet(undefined);
  assert.deepEqual(sheet(state()), [undefined, false]);
});

test("a navigation closes the catalogue's sheet and keeps the panel's sheet while an entry shows", () => {
  const { catalogue, state } = harness("/view/product/browse/home");
  const sections = catalogueNavSections(catalogue);
  const install = (from: ShellState, path: string) =>
    sheet(
      installShellRoute(
        from,
        routeFromUrl(catalogue, new URL(`https://example.test${path}`)),
        catalogue,
        sections,
        "standalone",
      ),
    );
  const entry = "/view/product/browse/home";
  const open = (name: "catalogue" | "panel"): ShellState => ({
    ...state(),
    sheet: name,
    sheetExpanded: true,
  });
  assert.deepEqual(install(open("catalogue"), entry), [undefined, false]);
  assert.deepEqual(install(open("panel"), entry), ["panel", true]);
  assert.deepEqual(install(open("panel"), "/"), [undefined, false]);
});

/** An origin store for the test, which it removes after the test. */
function originStore(context: TestContext): Map<string, string> {
  const saved = new Map<string, string>();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => saved.get(key) ?? null,
      removeItem: (key: string) => saved.delete(key),
      setItem: (key: string, value: string) => saved.set(key, value),
    },
  });
  context.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });
  return saved;
}

test("the chosen catalogue width persists until a reset forgets it", (context) => {
  const saved = originStore(context);
  const { state, store } = harness("/");
  assert.equal(state().navigationWidth, undefined);
  store.setNavigationWidth(300);
  store.persistNavigationWidth(300);
  assert.equal(state().navigationWidth, 300);
  assert.equal(saved.get("mokly:navigation-width:v1"), "300");
  store.resetNavigationWidth();
  assert.equal(state().navigationWidth, undefined);
  assert.equal(saved.has("mokly:navigation-width:v1"), false);
});

test("a standalone shell keeps Inspect's chosen split for its origin until a double click forgets it, and an embedded shell keeps it in its state only", (context) => {
  const saved = originStore(context);
  const standalone = harness("/view/product/browse/home");
  assert.equal(standalone.state().inspectShare, undefined);
  standalone.store.setInspectShare(0.62513);
  standalone.store.persistInspectShare(0.62513);
  assert.equal(standalone.state().inspectShare, 0.625);
  assert.equal(saved.get("mokly:inspect-split:v1"), "0.625");
  standalone.store.resetInspectShare();
  assert.equal(standalone.state().inspectShare, undefined);
  assert.equal(saved.has("mokly:inspect-split:v1"), false);

  const embedded = harness("/view/product/browse/home", true);
  embedded.store.setInspectShare(0.3);
  embedded.store.persistInspectShare(0.3);
  assert.equal(embedded.state().inspectShare, 0.3);
  // The standalone part above left the origin store empty.
  assert.deepEqual([...saved.entries()], []);
});

test("a standalone shell keeps the right panel's chosen width, bounded, until a double click forgets it, and an embedded shell keeps it in its state only", (context) => {
  const saved = originStore(context);
  const standalone = harness("/view/product/browse/home");
  assert.equal(standalone.state().panelWidth, undefined);
  standalone.store.setPanelWidth(100);
  assert.equal(standalone.state().panelWidth, 240);
  standalone.store.setPanelWidth(9999);
  assert.equal(standalone.state().panelWidth, 480);
  standalone.store.setPanelWidth(360.4);
  standalone.store.persistPanelWidth(360.4);
  assert.equal(standalone.state().panelWidth, 360);
  assert.equal(saved.get("mokly:panel-width:v1"), "360");
  // A narrower shell keeps the chosen width, which shows within the bound.
  standalone.store.setPanelMaximum(300);
  assert.equal(standalone.state().panelWidth, 360);
  // A request or a save at the bound keeps the wider choice.
  standalone.store.setPanelWidth(316);
  standalone.store.persistPanelWidth(300);
  assert.equal(standalone.state().panelWidth, 360);
  assert.equal(saved.get("mokly:panel-width:v1"), "360");
  // A request below the bound replaces it.
  standalone.store.setPanelWidth(280);
  assert.equal(standalone.state().panelWidth, 280);
  standalone.store.resetPanelWidth();
  assert.equal(standalone.state().panelWidth, undefined);
  assert.equal(saved.has("mokly:panel-width:v1"), false);

  const embedded = harness("/view/product/browse/home", true);
  embedded.store.setPanelWidth(400);
  embedded.store.persistPanelWidth(400);
  assert.equal(embedded.state().panelWidth, 400);
  // The standalone part above left the origin store empty.
  assert.deepEqual([...saved.entries()], []);
});
