/**
 * The edits of a component variant while the file of its family loads again.
 * The chosen row of the variant set owns them, not the route or the file.
 */

import "./typed_input.js";

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import type { CatalogueReadModel, FamilyDetailFile } from "@mokly/model";

import { detailFileFixture } from "./catalogue_reader_fixture.js";
import { flush, liveDescriptor } from "./data_fakes.js";
import {
  LIVE_GENERATION,
  publication,
} from "./refresh_publication_fixtures.js";
import {
  registerShellDocument,
  renderPublicationShell,
} from "./refresh_shell_fixture.js";

const ACTION = "components/action";
const VARIANT = `${ACTION}/default`;
const TOOLBAR = "components/toolbar";
const TOOLBAR_FILE = "b".repeat(64);

/** The index of a revision that also lists a Toolbar. */
function indexOf(revision: number): CatalogueReadModel {
  return publication(revision, (index) => {
    const action = index.components.find(({ path }) => path === ACTION);
    assert.ok(action);
    const toolbar = { detailId: TOOLBAR_FILE, path: TOOLBAR, title: "Toolbar" };
    index.components = [
      ...index.components,
      { ...action, ...toolbar } as typeof action,
    ];
  });
}

/** The family of the Action, whose frames each render a Toolbar. */
function familyOf(revision: number): FamilyDetailFile {
  const detail = detailFileFixture({ path: ACTION });
  detail.revision = revision;
  const records = {
    instances: [
      {
        id: "tools",
        componentId: TOOLBAR,
        owner: { kind: "entry" },
        props: { label: ["string", "Tools"] },
      },
    ],
    ranges: [
      ...detail.records.ranges,
      { id: "r-1", target: { kind: "instance", instance: 0 } },
    ],
  };
  Object.assign(detail.records, records);
  const usage = {
    status: "ready",
    instances: [0],
    slots: [],
    ranges: [0, 1],
  };
  for (const view of detail.entries.flatMap(({ views }) => views))
    Object.assign(view, { usage });
  return detail;
}

function toolbarOf(revision: number): FamilyDetailFile {
  const detail = detailFileFixture({ path: ACTION });
  return {
    ...detail,
    revision,
    detailId: TOOLBAR_FILE,
    path: TOOLBAR,
    entries: [{ ...detail.entries[0]!, path: TOOLBAR }],
  };
}

/**
 * Edit the label of the variant, and answer the file of the Toolbar on it from
 * the next publication, so the file of the family loads again.
 */
async function editedVariant(t: TestContext) {
  registerShellDocument(t, `/view/${VARIANT}/`);
  const { source, view } = await renderPublicationShell(indexOf(0), [
    [{ path: ACTION }, familyOf(0)],
  ]);
  const settle = (action: () => void) =>
    act(async () => {
      action();
      await flush();
    });
  const live = source.live!;
  await settle(() =>
    live.descriptor().resolve(liveDescriptor(LIVE_GENERATION)),
  );
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const click = (role: string, name: RegExp) =>
    settle(() => fireEvent.click(view.getAllByRole(role, { name })[0]!));
  const label = () => view.getByLabelText("Label") as HTMLTextAreaElement;
  /** Show the form of a row. */
  const choose = async (row: RegExp) => {
    await click("treeitem", row);
    await click("tab", /^Props/u);
  };
  await click("tab", /^Inspect/u);
  await choose(/^Default · Light/u);
  assert.equal(label().value, "Continue");
  await settle(() =>
    fireEvent.input(label(), { target: { value: "Try this" } }),
  );
  await click("treeitem", /Toolbar/u);
  await settle(() => source.detail(TOOLBAR).resolve(toolbarOf(1)));
  await settle(() => source.index().resolve(indexOf(1)));
  return {
    choose,
    click,
    label,
    answerFamily: () =>
      settle(() => source.detail(ACTION).resolve(familyOf(1))),
    /** The entry and the overrides of each running render. */
    running: () =>
      live.renders
        .filter(({ signal }) => !signal.aborted)
        .map(({ input: { request } }) => [
          request.entryPath,
          request.overrides,
        ]),
  };
}

test("the edits of a variant row render again after the file of its family arrives", async (t) => {
  const shell = await editedVariant(t);
  await shell.answerFamily();
  await shell.choose(/^Default · Light/u);
  assert.equal(shell.label().value, "Try this");
  assert.deepEqual(shell.running(), [
    [VARIANT, { label: { kind: "set", value: "Try this" } }],
  ]);
});

test("another row that is chosen while the file loads takes no edit", async (t) => {
  const shell = await editedVariant(t);
  await shell.click("treeitem", /^Action · Light/u);
  await shell.answerFamily();
  await shell.choose(/^Action · Light/u);
  assert.equal(shell.label().value, "Go");
  assert.deepEqual(shell.running(), []);
});
