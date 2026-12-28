import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";

import type { FamilyDetailFile } from "@mokly/model";

import { detailFileFixture } from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";
import { RICH_INSTANCE, richDetails } from "./reader_unknown_fixtures.js";
import {
  changeHomeUsage,
  DOCUMENT_KEY,
  DOCUMENT_DETAIL_ID,
  HOME,
  homeDetail,
  homeScreen,
  publication,
  USAGE_DETAIL_ID,
  type DetailPair,
} from "./refresh_publication_fixtures.js";
import {
  registerShellDocument,
  renderPublicationShell,
} from "./refresh_shell_fixture.js";

/**
 * Record each offset that the shell gives the rail. The current row stands
 * below the rail's view, so a scroll to the row moves the rail.
 */
function watchRailScroll(t: TestContext, container: Element): number[] {
  const rail = container.querySelector(".mbk-nav-scroll")!;
  const offsets: number[] = [];
  t.mock.getter(rail, "clientHeight", () => 50);
  t.mock.getter(rail, "scrollTop", () => offsets.at(-1) ?? 0);
  t.mock.setter(rail, "scrollTop", (top: number) => offsets.push(top));
  t.mock.method(
    HTMLAnchorElement.prototype,
    "getBoundingClientRect",
    () => new DOMRect(0, 200, 100, 20),
  );
  return offsets;
}

test("a publication keeps the rail scroll when the routed record is rebound", async (t) => {
  registerShellDocument(t);
  const shell = await renderPublicationShell(publication(0), [homeDetail(0)]);
  const current = shell.view.container.querySelector<HTMLAnchorElement>(
    `a[data-entry-id="${HOME}"][aria-current="page"]`,
  );
  assert.ok(current);
  const scrolls = watchRailScroll(t, shell.view.container);

  await shell.publish(publication(1), homeDetail(1));
  await shell.publish(
    publication(2, (index) => {
      homeScreen(index).title = "Updated home";
    }),
    homeDetail(2),
  );

  assert.match(current.textContent, /^Updated home/);
  assert.deepEqual(scrolls, []);
});

test("a publication that restores a missing route keeps the rail scroll", async (t) => {
  registerShellDocument(t, "/view/guide/");
  const initial = publication(0, (index) => {
    index.pages = [];
    index.tree = index.tree.filter(({ path }) => path !== "guide");
  });
  const shell = await renderPublicationShell(initial, []);
  const scrolls = watchRailScroll(t, shell.view.container);

  await shell.publish(publication(1));

  const current = shell.view.container.querySelector(
    'a[data-entry-id="guide"][aria-current="page"]',
  );
  assert.match(current?.textContent ?? "", /^Guide/);
  assert.deepEqual(scrolls, []);
});

const EVIDENCE_DETAIL_ID = "e".repeat(64);

test("a publication updates only changed usage and remounts only a changed document", async (t) => {
  registerShellDocument(t);
  const shell = await renderPublicationShell(publication(0), [homeDetail(0)]);
  const mobile = shell.mounts.find(
    ({ frame }) => frame.dataset.workspaceFrame === "mobile",
  )!;
  const desktop = shell.mounts.find(
    ({ frame }) => frame.dataset.workspaceFrame === "desktop",
  )!;
  const effects = () => ({
    mounts: shell.mounts
      .map(({ frame }) => frame.dataset.workspaceFrame)
      .sort(),
    mobile: mobile.updates.map(({ status }) => status),
    desktop: desktop.updates.map(({ status }) => status),
  });
  const observed = [];

  await shell.publish(publication(1), homeDetail(1));
  observed.push(effects());
  await shell.publish(
    publication(2, (index) => {
      homeScreen(index).detailId = EVIDENCE_DETAIL_ID;
    }),
    homeDetail(2, (detail) => {
      detail.detailId = EVIDENCE_DETAIL_ID;
      detail.entries[0]!.views[0]!.state = "unchanged";
    }),
  );
  observed.push(effects());
  await shell.publish(
    publication(3, (index) => {
      homeScreen(index).detailId = USAGE_DETAIL_ID;
    }),
    homeDetail(3, changeHomeUsage),
  );
  observed.push(effects());
  await shell.publish(
    publication(4, (index) => {
      const screen = homeScreen(index);
      screen.detailId = DOCUMENT_DETAIL_ID;
    }),
    homeDetail(4, (detail) => {
      changeHomeUsage(detail);
      detail.detailId = DOCUMENT_DETAIL_ID;
      detail.entries[0]!.views[1]!.documentKey = DOCUMENT_KEY;
    }),
  );
  observed.push(effects());

  assert.deepStrictEqual(observed, [
    { mounts: ["desktop", "mobile"], mobile: [], desktop: [] },
    { mounts: ["desktop", "mobile"], mobile: [], desktop: [] },
    { mounts: ["desktop", "mobile"], mobile: ["pending"], desktop: [] },
    {
      mounts: ["desktop", "desktop", "mobile"],
      mobile: ["pending"],
      desktop: [],
    },
  ]);
  assert.equal(mobile.frame.isConnected, true);
  assert.equal(desktop.frame.isConnected, false);
});

test("equal usage keeps an active highlight and selected instance during a publication", async (t) => {
  registerShellDocument(t);
  const detail = richDetails().find(({ path }) => path === HOME)!;
  detail.detailId = USAGE_DETAIL_ID;
  const indexAt = (revision: number) =>
    publication(revision, (index) => {
      homeScreen(index).detailId = detail.detailId;
    });
  const key = RICH_INSTANCE;
  const shell = await renderPublicationShell(
    indexAt(0),
    [[{ path: HOME }, detail]],
    [
      {
        key,
        ranges: [{ id: "r-0", boxes: [{ x: 4, y: 8, width: 20, height: 16 }] }],
      },
    ],
  );
  const desktop = shell.mounts.find(
    ({ frame }) => frame.dataset.workspaceFrame === "desktop",
  )!;
  const toggle = shell.view.getByRole("switch", {
    name: "Highlight components",
  });
  assert.ok(toggle instanceof HTMLInputElement);
  const selection = shell.view.container.querySelector<HTMLElement>(
    '[data-inspect-section="selection"]',
  );
  assert.ok(selection);
  const selectedComponent = () =>
    within(selection)
      .getByRole("link", { name: "Action" })
      .getAttribute("href");

  await act(async () => {
    fireEvent.click(toggle);
    await flush();
  });
  // A click on a frame selects in Inspect.
  await act(async () => {
    fireEvent.click(shell.view.getByRole("tab", { name: "Inspect" }));
    await flush();
  });
  await act(async () => {
    desktop.receive?.({ type: "click", key, boxes: [] });
    await flush();
  });
  assert.equal(toggle.checked, true);
  assert.deepStrictEqual(desktop.highlighted, [key]);
  assert.equal(selectedComponent(), "/view/components/action/");

  await shell.publish(indexAt(1), [
    { path: HOME },
    { ...structuredClone(detail), revision: 1 },
  ]);

  assert.equal(toggle.checked, true);
  assert.deepStrictEqual(desktop.highlighted, [key]);
  assert.equal(selectedComponent(), "/view/components/action/");
  assert.deepStrictEqual(
    desktop.clearedOnUpdate.flat(),
    [],
    "the probe cleared the active highlight during the publication",
  );
});

const VARIANT = "components/action/default";
const PARENT = "components/action";

function componentPair(
  revision: number,
  edit?: (detail: FamilyDetailFile) => void,
): DetailPair {
  const request = { path: PARENT };
  const detail = detailFileFixture(request);
  detail.revision = revision;
  edit?.(detail);
  return [request, detail];
}

// A component route builds a new usage object for each frame on every
// publication, so only the frame hook's value check keeps an equal usage
// from restarting the frame probe.
test("a component route updates a frame only when its usage value changes", async (t) => {
  registerShellDocument(t, `/view/${VARIANT}/`);
  const shell = await renderPublicationShell(publication(0), [
    componentPair(0),
  ]);
  const effects = () =>
    Object.fromEntries(
      shell.mounts.map(({ frame, updates }) => [
        frame.dataset.workspaceVariant,
        {
          connected: frame.isConnected,
          updates: updates.map(({ status }) => status),
        },
      ]),
    );
  const unchanged = { connected: true, updates: [] };
  assert.equal(shell.mounts.length, 2);
  assert.deepStrictEqual(effects(), {
    [PARENT]: unchanged,
    [VARIANT]: unchanged,
  });

  await shell.publish(publication(1), componentPair(1));
  assert.equal(shell.mounts.length, 2);
  assert.deepStrictEqual(effects(), {
    [PARENT]: unchanged,
    [VARIANT]: unchanged,
  });

  await shell.publish(
    publication(2, (index) => {
      const component = index.components.find(({ path }) => path === PARENT);
      assert.ok(component && "detailId" in component);
      component.detailId = USAGE_DETAIL_ID;
    }),
    componentPair(2, (detail) => {
      detail.detailId = USAGE_DETAIL_ID;
      const member = detail.entries.find(({ path }) => path === VARIANT)!;
      const desktop = member.views.find((view) => view.viewport === "desktop");
      assert.ok(desktop);
      desktop.usage = { status: "pending" };
    }),
  );
  assert.equal(shell.mounts.length, 2);
  assert.deepStrictEqual(effects(), {
    [PARENT]: unchanged,
    [VARIANT]: { connected: true, updates: ["unavailable"] },
  });
});
