import assert from "node:assert/strict";
import test from "node:test";

import { createTabs, tabTitle } from "../tabs.js";

import { tabsFixture } from "./tab-fixture.js";

const page = (path: string) => "mokly-app://desktop" + path;

test("a new tab loads its page, shows alone and takes focus", () => {
  const fixture = tabsFixture();
  const tabs = createTabs(fixture.dependencies);
  const first = tabs.open(page("/dashboard"));
  const second = tabs.open(page("/settings"));
  const [one, two] = fixture.views;
  assert.deepEqual(one.webContents.urls, [page("/dashboard")]);
  assert.deepEqual(fixture.attached, [one, two]);
  assert.deepEqual(
    [one.visible, two.visible],
    [false, true],
    "only the active tab shows",
  );
  assert.equal(two.webContents.focuses, 1);
  assert.deepEqual(two.bounds, { x: 0, y: 40, width: 800, height: 560 });
  assert.equal(tabs.active(), second);
  assert.deepEqual(fixture.last(), {
    tabs: [
      { id: first.id, title: "Mokly", loading: false },
      { id: second.id, title: "Mokly", loading: false },
    ],
    active: second.id,
  });
});

test("a tab without an address loads nothing", () => {
  const fixture = tabsFixture();
  createTabs(fixture.dependencies).open();
  assert.deepEqual(fixture.views[0].webContents.urls, []);
});

test("the strip shows each page's title without the product name and its loading state", () => {
  const fixture = tabsFixture();
  const tabs = createTabs(fixture.dependencies);
  tabs.open(page("/acme"));
  const contents = fixture.views[0].webContents;
  contents.title = "acme/web · Mokly";
  contents.loading = true;
  contents.emit("page-title-updated");
  assert.deepEqual(fixture.last()?.tabs[0], {
    id: contents.id,
    title: "acme/web",
    loading: true,
  });
  contents.loading = false;
  contents.emit("did-stop-loading");
  assert.equal(fixture.last()?.tabs[0].loading, false);
  assert.equal(tabTitle(" Mokly "), "Mokly");
  assert.equal(tabTitle("Mokly · Docs"), "Mokly · Docs");
});

test("a page's popups open after it, in order, and a background popup keeps the active tab", () => {
  const fixture = tabsFixture();
  const tabs = createTabs(fixture.dependencies);
  const first = tabs.open(page("/one"));
  const last = tabs.open(page("/two"));
  tabs.select(first.id);
  fixture.popups[0](page("/a"), true);
  fixture.popups[0](page("/b"), true);
  assert.equal(tabs.active(), first);
  assert.deepEqual(tabs.addresses(), {
    addresses: [page("/one"), page("/a"), page("/b"), page("/two")],
    active: 0,
  });
  fixture.popups[0](page("/c"), false);
  assert.equal(tabs.active()?.view.webContents.getURL(), page("/c"));
  assert.equal(tabs.addresses().addresses.at(-1), page("/two"));
  assert.ok(last);
});

test("closing the active tab shows its neighbour, and closing the last tab empties the window", () => {
  const fixture = tabsFixture();
  const tabs = createTabs(fixture.dependencies);
  const first = tabs.open(page("/one"));
  const second = tabs.open(page("/two"));
  const third = tabs.open(page("/three"));
  tabs.select(second.id);
  tabs.close(second.id);
  assert.equal(tabs.active(), third, "the tab to the right takes its place");
  assert.equal(fixture.views[1].webContents.closed, true);
  assert.equal(fixture.attached.includes(fixture.views[1]), false);
  tabs.close(third.id);
  assert.equal(tabs.active(), first, "the last tab gives way to the left");
  tabs.close(12345);
  assert.equal(tabs.count(), 1);
  tabs.close(first.id);
  assert.equal(tabs.count(), 0);
  assert.equal(fixture.empties(), 1);
  assert.deepEqual(fixture.last(), { tabs: [], active: undefined });
});

test("tab numbers, the last tab and cycling select tabs as in a browser", () => {
  const fixture = tabsFixture();
  const tabs = createTabs(fixture.dependencies);
  const opened = ["/1", "/2", "/3"].map((path) => tabs.open(page(path)));
  tabs.selectNumber(1);
  assert.equal(tabs.active(), opened[0]);
  tabs.selectNumber(9);
  assert.equal(tabs.active(), opened[2]);
  tabs.selectNumber(5);
  assert.equal(tabs.active(), opened[2], "a missing number keeps the tab");
  tabs.cycle(1);
  assert.equal(tabs.active(), opened[0]);
  tabs.cycle(-1);
  assert.equal(tabs.active(), opened[2]);
});

test("layout sizes every tab, navigation reports each main-frame page, and destroy ends each renderer", () => {
  const fixture = tabsFixture();
  const tabs = createTabs(fixture.dependencies);
  const first = tabs.open(page("/one"));
  tabs.open(page("/two"));
  const area = { x: 0, y: 40, width: 1000, height: 700 };
  fixture.resize(area);
  tabs.layout();
  assert.deepEqual(
    fixture.views.map((view) => view.bounds),
    [area, area],
  );
  const seen: [number, string][] = [];
  tabs.onNavigate((tab, url) => seen.push([tab.id, url]));
  const contents = fixture.views[0].webContents;
  contents.emit("did-navigate", {}, page("/next"));
  contents.emit("did-navigate-in-page", {}, "https://frame.example", false);
  contents.emit("did-navigate-in-page", {}, page("/next#part"), true);
  assert.deepEqual(seen, [
    [first.id, page("/next")],
    [first.id, page("/next#part")],
  ]);
  tabs.reloadOthers(first.id);
  assert.deepEqual(
    fixture.views.map((view) => view.webContents.reloads),
    [0, 1],
  );
  tabs.destroy();
  assert.equal(tabs.count(), 0);
  assert.ok(fixture.views.every((view) => view.webContents.closed));
});

test("a failed page load only warns", async () => {
  const fixture = tabsFixture();
  const tabs = createTabs(fixture.dependencies);
  fixture.dependencies.create = (open) => {
    const view = tabsFixture().dependencies.create(open);
    (
      view.webContents as { loadingResult?: () => Promise<void> }
    ).loadingResult = () => Promise.reject(new Error("aborted"));
    return view;
  };
  tabs.open(page("/one"));
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(fixture.errors.length, 1);
});
