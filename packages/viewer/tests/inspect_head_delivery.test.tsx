/**
 * Inspect's head while the route's details load, after they failed, after
 * another deployment answered, and once they arrive, in the standalone shell
 * over a data source whose every detail request waits for the test. The head
 * shows the title and the Details rows of the index at once; the
 * description, the rationale and the related docs wait for every route
 * detail.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";

import { detailFileFixture, indexFixture } from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";
import { HOME, HOME_URL } from "./refresh_publication_fixtures.js";
import {
  registerShellDocument,
  renderPublicationShell,
} from "./refresh_shell_fixture.js";

const LOADING = "Loading description…";
const FAILED = "Description couldn’t be loaded.";
/** The detail id of a family file that another deployment wrote. */
const OTHER_DETAIL_ID = "1".repeat(64);
/** The source path that the index fixture gives the home screen. */
const HOME_SOURCE = "specs/product/browse/home.mockup.tsx";

/** The head of the shown shell. */
function inspectHead(view: Awaited<ReturnType<typeof renderPublicationShell>>) {
  return within(view.view.getByRole("region", { name: "Details" }));
}

/** The value of the head's Path row and Source row, as their text. */
function pathAndSource(head: ReturnType<typeof inspectHead>) {
  const value = (label: string) =>
    head.queryByText(label)?.nextElementSibling?.textContent;
  return { path: value("Path"), source: value("Source") };
}

test("a screen's head waits for its family file, then shows its description, rationale and related docs", async (t) => {
  registerShellDocument(t, HOME_URL);
  const shell = await renderPublicationShell(indexFixture(), []);
  const head = inspectHead(shell);
  assert.equal(head.getByRole("heading", { level: 2 }).textContent, "Home");
  assert.equal(head.getByRole("status").textContent, LOADING);
  // The index gives the Details rows, so they show while the text waits.
  assert.deepEqual(pathAndSource(head), { path: HOME, source: HOME_SOURCE });
  assert.equal(head.queryByText("The landing screen.")?.textContent, undefined);
  assert.equal(head.queryByText("Related docs")?.textContent, undefined);
  assert.equal(
    shell.view.queryByRole("region", { name: "Why this screen" })?.textContent,
    undefined,
  );

  const detail = detailFileFixture({ path: HOME });
  detail.entries[0]!.details.rationale = "It opens the product.";
  detail.entries[0]!.details.relatedDocs = ["docs/notes.md"];
  await act(async () => {
    shell.source.detail(HOME).resolve(detail);
    await flush();
  });
  assert.equal(head.queryByRole("status")?.textContent, undefined);
  assert.equal(head.getByText("The landing screen.").tagName, "P");
  assert.equal(head.getByText("Related docs").textContent, "Related docs");
  assert.equal(
    shell.view.getByRole("region", { name: "Why this screen" }).textContent,
    "Why this screenIt opens the product.",
  );
});

test("after the route's detail failed, the head's Try again loads it again", async (t) => {
  registerShellDocument(t, HOME_URL);
  const shell = await renderPublicationShell(indexFixture(), []);
  await act(async () => {
    shell.source.detail(HOME).reject(new Error("offline"));
    await flush();
  });
  const head = inspectHead(shell);
  assert.equal(head.getByRole("alert").textContent, FAILED);
  assert.equal(head.queryByRole("status")?.textContent, undefined);
  assert.deepEqual(pathAndSource(head), { path: HOME, source: HOME_SOURCE });

  fireEvent.click(head.getByRole("button", { name: "Try again" }));
  assert.deepEqual(
    shell.source.details.map(({ input }) => input),
    [{ path: HOME }, { path: HOME }],
  );
  assert.equal(head.getByRole("status").textContent, LOADING);
  await act(async () => {
    shell.source.detail(HOME).resolve(detailFileFixture({ path: HOME }));
    await flush();
  });
  assert.equal(head.queryByRole("alert")?.textContent, undefined);
  assert.equal(head.getByText("The landing screen.").tagName, "P");
});

test("a detail of another deployment keeps the head waiting without an alert or Try again", async (t) => {
  registerShellDocument(t, HOME_URL);
  const shell = await renderPublicationShell(indexFixture(), []);
  // The family file of the installed revision, written by another deployment.
  await act(async () => {
    shell.source.detail(HOME).resolve({
      ...detailFileFixture({ path: HOME }),
      detailId: OTHER_DETAIL_ID,
    });
    await flush();
  });
  // The shell asks once for the full page load, which this source does not
  // perform, so the route stays replaced.
  assert.equal(shell.source.deploymentChanges, 1);
  const head = inspectHead(shell);
  assert.deepEqual(
    {
      status: head.queryByRole("status")?.textContent,
      alert: head.queryByRole("alert")?.textContent,
      // The Path row draws its folders as buttons, so name the one to find.
      retry: head.queryByRole("button", { name: "Try again" })?.textContent,
    },
    { status: LOADING, alert: undefined, retry: undefined },
  );
});

test("a use case's head waits for the family file of each step screen", async (t) => {
  registerShellDocument(t, "/view/tour/");
  const shell = await renderPublicationShell(indexFixture(), []);
  const head = inspectHead(shell);
  assert.equal(head.getByRole("heading", { level: 2 }).textContent, "Tour");
  await act(async () => {
    shell.source.detail("tour").resolve(detailFileFixture({ path: "tour" }));
    await flush();
  });
  // Its own text arrived, but a step screen's family file still loads.
  assert.equal(head.getByRole("status").textContent, LOADING);
  assert.equal(
    head.queryByText("A walk through the product.")?.textContent,
    undefined,
  );
  await act(async () => {
    for (const path of [HOME, "product/browse/details"])
      shell.source.detail(path).resolve(detailFileFixture({ path }));
    await flush();
  });
  assert.equal(head.queryByRole("status")?.textContent, undefined);
  assert.equal(head.getByText("A walk through the product.").tagName, "P");
});

/** The removed screen of an index, and the address that opens it. */
function removedScreen(index: ReturnType<typeof indexFixture>) {
  const record = index.removedEntries.find(
    (item) => item.entry.kind === "screen",
  );
  assert.ok(record?.snapshotId);
  const request = { path: record.entry.path, snapshotId: record.snapshotId };
  return {
    record,
    request,
    url: `/view/${request.path}/?snapshot=${request.snapshotId}`,
  };
}

test("a removed entry's head waits for its historical file", async (t) => {
  const index = indexFixture();
  const { record, request, url } = removedScreen(index);
  registerShellDocument(t, url);
  const shell = await renderPublicationShell(index, []);
  const head = inspectHead(shell);
  assert.equal(
    head.getByRole("heading", { level: 2 }).textContent,
    record.entry.title,
  );
  assert.equal(head.getByRole("status").textContent, LOADING);
  await act(async () => {
    shell.source
      .detail(request.path, request.snapshotId)
      .resolve(detailFileFixture(request));
    await flush();
  });
  assert.equal(head.queryByRole("status")?.textContent, undefined);
  assert.equal(head.getByText("A screen that no longer exists.").tagName, "P");
});

test("a removed entry that the shell cannot request shows its head without a waiting line", async (t) => {
  // Without a comparison generation the shell requests no historical file.
  const index = indexFixture((raw) => {
    raw.comparisonUrl = null;
  });
  const { record, url } = removedScreen(index);
  registerShellDocument(t, url);
  const shell = await renderPublicationShell(index, []);
  const head = inspectHead(shell);
  assert.equal(
    head.getByRole("heading", { level: 2 }).textContent,
    record.entry.title,
  );
  assert.deepEqual(shell.source.details, []);
  assert.equal(head.queryByRole("status")?.textContent, undefined);
  assert.equal(head.queryByRole("alert")?.textContent, undefined);
});
