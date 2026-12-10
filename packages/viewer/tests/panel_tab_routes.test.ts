/**
 * The right panel's tab of a route: a full page load opens the Browse tab,
 * and a route that names an instance opens Inspect, on the first route and
 * on each in-shell navigation. Any other navigation keeps the selected tab.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { catalogueNavSections } from "../src/shell/nav_model.js";
import { routeFromUrl } from "../src/shell/routes.js";
import { withRoute } from "../src/shell/store_filters.js";
import { createInitialShellState } from "../src/shell/store_initial.js";

import { catalogue, context } from "./shell_state_fixture.js";

const HOME = "https://example.test/view/product/browse/home/";
const INSTANCE = `?instance=${"a".repeat(64)}`;
const sections = catalogueNavSections(catalogue);
const route = (search = "") =>
  routeFromUrl(catalogue, new URL(`${HOME}${search}`));

test("a full page load selects the Browse tab, and Inspect for a route that names an instance", () => {
  for (const [search, tab] of [
    ["", "browse"],
    ["?comparison=side", "browse"],
    [INSTANCE, "inspect"],
  ] as const) {
    const state = createInitialShellState(
      catalogue,
      context,
      route(search),
      undefined,
    );
    assert.equal(state.panelTab, tab, search || "no query");
  }
});

test("a navigation to a route that names an instance selects Inspect, and any other keeps the selected tab", () => {
  const first = createInitialShellState(catalogue, context, route(), undefined);
  for (const kept of ["browse", "changes"] as const) {
    const state = { ...first, panelTab: kept };
    assert.equal(
      withRoute(state, route(INSTANCE), catalogue, sections).panelTab,
      "inspect",
      kept,
    );
    assert.equal(
      withRoute(state, route("?viewport=mobile"), catalogue, sections).panelTab,
      kept,
      kept,
    );
  }
});
