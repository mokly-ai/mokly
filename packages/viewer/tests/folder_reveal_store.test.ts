import assert from "node:assert/strict";
import test from "node:test";

import type { CatalogueReadModel } from "@mokly/model";

import { catalogueNavSections } from "../src/shell/nav_model.js";
import { shellContext } from "../src/shell/projection.js";
import { routeFromUrl } from "../src/shell/routes.js";
import { shellStore } from "../src/shell/store_actions.js";
import { withFilterSelection, withRoute } from "../src/shell/store_filters.js";
import type { ShellState } from "../src/shell/store_state.js";

import {
  baseModel,
  initialState,
  shellCatalogue,
} from "./disclosure_evidence_fixture.js";

/** A standalone or embedded store over the public fixture with fake storage. */
function harness(
  model: CatalogueReadModel,
  initial: ShellState,
  options: {
    embedded?: boolean;
    changedEntries?: readonly string[];
    /** The state that the host's answer to a proposal installs at once. */
    answer?: (state: ShellState) => ShellState;
  } = {},
) {
  const catalogue = shellCatalogue(model);
  let state = initial;
  const stateRef = { current: state };
  const proposals: unknown[] = [];
  const store = shellStore({
    catalogue,
    context: {
      ...shellContext(catalogue.publicModel, state.selection),
      changedEntries: options.changedEntries ?? [],
      changesStatus: "ready",
    },
    embedded: options.embedded ?? false,
    interactive: true,
    navigation: {
      navigateFrame() {},
      navigateLink() {},
      linkRoute: () => undefined,
      onShellClick() {},
      openFrame() {},
      openExternal() {},
    },
    propose(selection, rawQuery) {
      proposals.push([selection, rawQuery]);
      if (options.answer) stateRef.current = state = options.answer(state);
    },
    sections: catalogueNavSections(catalogue),
    setState(action) {
      state = typeof action === "function" ? action(state) : action;
      stateRef.current = state;
    },
    state,
    stateRef,
  });
  return { proposals, state: () => state, store };
}

function fakeStorage(context: test.TestContext): Map<string, string> {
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

test("folder activation records its close before filter reveal and baseline restoration", (context) => {
  const saved = fakeStorage(context);
  const model = baseModel();
  const folder = "folder:specs:product/browse";
  const { state, store } = harness(model, initialState(model, "/"));
  store.setDisclosure(folder, true);
  // The open folder's summary click reports the closed state, which the
  // column passes to the store at once. The package's navigation tests hold
  // the click itself.
  store.setDisclosure(folder, false);
  const beforeFilter = saved.get("mokly:nav-disclosure:v4");
  assert.ok(beforeFilter);
  assert.equal(state().disclosures[folder], false);
  assert.equal(JSON.parse(beforeFilter)[folder], false);

  store.setSearch("home");
  assert.equal(state().disclosures[folder], true);
  assert.equal(state().filterBaseline?.[folder], false);
  assert.equal(saved.get("mokly:nav-disclosure:v4"), beforeFilter);

  store.setDisclosure(folder, false);
  assert.equal(state().disclosures[folder], false);
  assert.equal(saved.get("mokly:nav-disclosure:v4"), beforeFilter);
  store.setSearch("");
  assert.equal(state().disclosures[folder], false);
  assert.equal(state().filterBaseline, undefined);
});

test("revealFolder opens and focuses a folder, saving v4 without touching earlier keys", (context) => {
  const saved = fakeStorage(context);
  saved.set("mokly:nav-disclosure:v3", '{"folder:pages:product/browse":false}');
  saved.set("mokly:nav-disclosure:v2", '["collection:pages:Product"]');
  const model = baseModel();
  const initial = initialState(model, "/");
  const folder = "folder:specs:product/browse";
  assert.equal(initial.disclosures[folder], false);
  const { state, store } = harness(model, initial);
  store.revealFolder("specs", "product/browse");
  assert.equal(state().disclosures[folder], true);
  assert.equal(state().disclosures["folder:specs:product"], true);
  assert.deepEqual(state().revealedFolder, {
    key: folder,
    selection: state().selection,
  });
  assert.equal(state().sheet, undefined);
  assert.equal(state().route, initial.route);
  assert.deepEqual(
    JSON.parse(saved.get("mokly:nav-disclosure:v4") ?? "{}")[folder],
    true,
  );
  assert.equal(
    saved.get("mokly:nav-disclosure:v3"),
    '{"folder:pages:product/browse":false}',
  );
  assert.equal(
    saved.get("mokly:nav-disclosure:v2"),
    '["collection:pages:Product"]',
  );
  const first = state().revealedFolder;
  store.revealFolder("specs", "product/browse");
  assert.notEqual(state().revealedFolder, first);
});

test("revealFolder clears a hiding search and keeps the revealed folder after the baseline returns", (context) => {
  const saved = fakeStorage(context);
  const model = baseModel();
  const initial = initialState(model, "/");
  const filtered = withFilterSelection(initial, {
    ...initial.selection,
    search: "zzz",
  });
  const { state, store } = harness(model, filtered);
  store.revealFolder("specs", "product/browse");
  assert.equal(state().selection.search, "");
  assert.equal(state().query, "");
  assert.equal(state().filterBaseline, undefined);
  assert.equal(state().disclosures["folder:specs:product/browse"], true);
  assert.equal(
    JSON.parse(saved.get("mokly:nav-disclosure:v4") ?? "{}")[
      "folder:specs:product/browse"
    ],
    true,
  );
});

test("revealFolder leaves Changes for All only when nothing inside changed", (context) => {
  fakeStorage(context);
  const model = baseModel();
  const initial = initialState(model, "/");
  const changes = withFilterSelection(initial, {
    ...initial.selection,
    view: "changes",
  });
  const unchanged = harness(model, changes, { changedEntries: ["guide"] });
  unchanged.store.revealFolder("specs", "product/browse");
  assert.equal(unchanged.state().selection.view, "all");
  const changed = harness(model, changes, {
    changedEntries: ["product/browse/details"],
  });
  changed.store.revealFolder("specs", "product/browse");
  assert.equal(changed.state().selection.view, "changes");
  assert.equal(
    changed.state().filterBaseline?.["folder:specs:product/browse"],
    true,
  );
});

test("an embedded reveal proposes the cleared filters and opens both disclosure maps", (context) => {
  const saved = fakeStorage(context);
  const model = baseModel();
  const initial = initialState(model, "/");
  const filtered = withFilterSelection(initial, {
    ...initial.selection,
    search: "zzz",
  });
  const { proposals, state, store } = harness(model, filtered, {
    embedded: true,
  });
  store.revealFolder("specs", "product/browse");
  assert.deepEqual(proposals, [[{ search: "", tags: [] }, ""]]);
  assert.equal(state().selection.search, "zzz");
  assert.equal(state().disclosures["folder:specs:product/browse"], true);
  assert.equal(state().filterBaseline?.["folder:specs:product/browse"], true);
  assert.equal(saved.size, 0);
});

test("an embedded reveal proposes a tag-only query cleared as a whole", (context) => {
  fakeStorage(context);
  const model = baseModel();
  const initial = initialState(model, "/");
  const tagged = withFilterSelection(initial, {
    ...initial.selection,
    tags: ["zzz"],
  });
  const { proposals, state, store } = harness(model, tagged, {
    embedded: true,
  });
  store.revealFolder("specs", "product/browse");
  assert.deepEqual(proposals, [[{ search: "", tags: [] }, ""]]);
  assert.deepEqual(state().revealedFolder?.selection.tags, ["zzz"]);
});

test("an entry that the host opens at once in its answer wins over the reveal", (context) => {
  fakeStorage(context);
  const model = baseModel();
  const catalogue = shellCatalogue(model);
  const initial = initialState(model, "/");
  const filtered = withFilterSelection(initial, {
    ...initial.selection,
    search: "zzz",
  });
  const answers = {
    entry: (state: ShellState) =>
      withRoute(
        state,
        routeFromUrl(
          catalogue,
          new URL("https://catalogue.test/view/product/browse/home/"),
        ),
        catalogue,
        catalogueNavSections(catalogue),
      ),
    filters: (state: ShellState) =>
      withFilterSelection(state, { ...state.selection, search: "" }),
  };
  for (const [name, answer] of Object.entries(answers)) {
    const { state, store } = harness(model, filtered, {
      answer,
      embedded: true,
    });
    store.revealFolder("specs", "product/browse");
    assert.equal(
      state().revealedFolder?.key,
      name === "filters" ? "folder:specs:product/browse" : undefined,
      name,
    );
  }
});

test("revealing an unknown folder changes nothing", (context) => {
  fakeStorage(context);
  const model = baseModel();
  const initial = initialState(model, "/");
  const { state, store } = harness(model, initial);
  store.revealFolder("specs", "missing");
  store.revealFolder("components", "product/browse");
  assert.equal(state(), initial);
});
