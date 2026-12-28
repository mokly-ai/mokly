/**
 * The edits of a page while its own file loads again. The file of an edited
 * component can answer from a newer publication than the installed one. The
 * shell then installs the index of that publication, and the page waits for
 * its file. Its edits stay, and end only as the reader or the catalogue ends
 * them.
 */

import "./typed_input.js";

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { fireEvent } from "@testing-library/react";

import type { CatalogueReadModel, FamilyDetailFile } from "@mokly/model";

import { detailFileFixture } from "./catalogue_reader_fixture.js";
import {
  ACTION,
  FIRST_ACTION,
  mountInstanceEdits,
  TOOLBAR,
} from "./instance_edit_fixture.js";
import { HOME, HOME_URL } from "./refresh_publication_fixtures.js";

const set = (value: string) => ({ kind: "set", value });
const EDITS = {
  [ACTION]: { label: set("Go on") },
  [TOOLBAR]: { title: set("Quick") },
};

/** Give the screen a prop of its own. */
function ownProp(detail: FamilyDetailFile): void {
  Object.assign(detail, {
    propSchema: {
      type: "object",
      additionalProperties: false,
      properties: { heading: { type: "string" } },
      required: ["heading"],
    },
    controls: { heading: { kind: "text", label: "Heading" } },
    controlOrder: ["heading"],
  });
  for (const entry of detail.entries)
    Object.assign(entry, { props: { heading: ["string", "Home"] } });
}

/** The tree without the node at `path` and the nodes under it. */
function withoutNode(
  nodes: CatalogueReadModel["tree"],
  path: string,
): CatalogueReadModel["tree"] {
  return nodes.flatMap((node) =>
    node.path === path
      ? []
      : [
          node.children
            ? { ...node, children: withoutNode(node.children, path) }
            : node,
        ],
  );
}

function unlistToolbar(index: CatalogueReadModel): void {
  index.components = index.components.filter(
    ({ path }) => !path.startsWith(TOOLBAR),
  );
}

/** Edit the screen's own prop, and a prop of each component on it. */
async function editedScreen(t: TestContext, url?: string) {
  const shell = await mountInstanceEdits(t, ownProp, url);
  const { form, settle, view } = shell;
  const live = shell.source.live!;
  const type = (label: string, value: string) =>
    settle(() =>
      fireEvent.input(form().getByLabelText(label), { target: { value } }),
    );
  fireEvent.click(view.getByRole("tab", { name: "Inspect" }));
  await shell.choose(/Desktop/u);
  await type("Heading", "Start");
  await shell.choose(/Toolbar/u);
  await shell.answerToolbar();
  await type("Title", "Quick");
  await shell.choose(/Action/u);
  await shell.answerAction(FIRST_ACTION);
  await type("Label", "Go on");
  await shell.endDebounce();
  /** The overrides of the screen's own props in the running renders. */
  const own = () =>
    live.renders
      .filter(({ signal }) => !signal.aborted)
      .map(({ input }) => input.request.overrides);
  const open = (name: string) =>
    settle(() =>
      fireEvent.click(view.getByRole("link", { name: `${name} Changed` })),
    );
  /** Every edit is in the running render of each shown frame. */
  const assertEditsRender = () => {
    assert.deepEqual(shell.sent(), EDITS);
    assert.deepEqual(own(), [
      { heading: set("Start") },
      { heading: set("Start") },
    ]);
  };
  assertEditsRender();
  await shell.accept();
  /** What the form of the screen's own prop shows. */
  const heading = async () => {
    fireEvent.click(view.getByRole("tab", { name: "Inspect" }));
    await shell.choose(/Desktop/u);
    return form().getByLabelText<HTMLTextAreaElement>("Heading").value;
  };
  return { ...shell, assertEditsRender, heading, open, own };
}

test("the edits of a page render again after its file arrives behind a newer component file", async (t) => {
  const shell = await editedScreen(t);
  await shell.loadActionAhead();
  // The renders of the publication between the two stop.
  assert.equal(shell.sent(), undefined);
  await shell.answerScreen();
  shell.assertEditsRender();
  assert.equal(
    shell.form().getByLabelText<HTMLTextAreaElement>("Label").value,
    "Go on",
  );
  assert.equal(await shell.heading(), "Start");
  await shell.settle(() =>
    fireEvent.click(shell.form().getByRole("button", { name: /Reset/u })),
  );
  assert.deepEqual(shell.sent(), EDITS);
  assert.deepEqual(shell.own(), [{}, {}]);
});

test("a page whose own file fails to load keeps its edits for the next load of the file", async (t) => {
  const shell = await editedScreen(t);
  await shell.loadActionAhead();
  await shell.failScreen();
  assert.equal(shell.sent(), undefined);
  assert.equal(
    shell.view.container.querySelectorAll('[aria-busy="true"]').length,
    0,
  );
  await shell.settle(() =>
    fireEvent.click(
      shell.view.getAllByRole("button", { name: "Try again" })[0]!,
    ),
  );
  await shell.answerScreen();
  shell.assertEditsRender();
  await shell.accept();
});

test("a page that failed to load keeps its edits for the next publication", async (t) => {
  const shell = await editedScreen(t);
  await shell.loadActionAhead();
  await shell.failScreen();
  await shell.publishNext(true, "same");
  shell.assertEditsRender();
  await shell.accept();
  assert.equal(await shell.heading(), "Start");
});

for (const [name, path] of [
  ["Details", "product/browse/details"],
  ["Tour", "tour"],
] as const)
  test(`the edits of a page that loads end at a visit to ${name}`, async (t) => {
    const shell = await editedScreen(t);
    await shell.loadActionAhead();
    await shell.open(name);
    const other = detailFileFixture({ path });
    other.revision = 2;
    await shell.settle(() => shell.source.detail(path).resolve(other));
    assert.equal(shell.sent(), undefined);
    await shell.open("Home");
    await shell.answerScreen();
    assert.equal(shell.sent(), undefined);
    assert.equal(await shell.heading(), "Home");
  });

test("the edits of a page end when the catalogue no longer lists it", async (t) => {
  const shell = await editedScreen(t);
  let listed: CatalogueReadModel | undefined;
  await shell.loadActionAhead((index) => {
    listed = structuredClone(index);
    for (const useCase of index.useCases)
      useCase.steps = useCase.steps.filter(
        ({ screenPath }) => screenPath !== HOME,
      );
    index.screens = index.screens.filter(({ path }) => !path.startsWith(HOME));
    index.tree = withoutNode(index.tree, HOME);
  });
  assert.ok(listed);
  const revision = listed.revision + 1;
  await shell.publish({ ...listed, revision });
  await shell.answerScreen(revision);
  assert.equal(shell.sent(), undefined);
  assert.equal(await shell.heading(), "Home");
});

test("the edit of a component that the catalogue does not list while the page has no file goes", async (t) => {
  const shell = await editedScreen(t);
  let listed: CatalogueReadModel | undefined;
  await shell.loadActionAhead((index) => {
    listed = structuredClone(index);
    unlistToolbar(index);
  });
  await shell.failScreen();
  assert.ok(listed);
  const revision = listed.revision + 1;
  await shell.publish({ ...listed, revision });
  await shell.answerScreen(revision);
  assert.deepEqual(shell.sent(), { [ACTION]: EDITS[ACTION] });
  assert.equal(await shell.heading(), "Start");
});

test("the render of an edit goes with its component while the page has no file", async (t) => {
  const shell = await mountInstanceEdits(t);
  const type = (label: string, value: string) =>
    shell.settle(() =>
      fireEvent.input(shell.form().getByLabelText(label), {
        target: { value },
      }),
    );
  await shell.choose(/Toolbar/u);
  await shell.answerToolbar();
  await type("Title", "Quick");
  await shell.choose(/Action/u);
  await shell.answerAction(FIRST_ACTION);
  await shell.endDebounce();
  await shell.accept();
  await shell.loadActionAhead(unlistToolbar);
  await shell.answerScreen();
  await type("Label", "Go on");
  await shell.endDebounce();
  await shell.settle(() => {
    for (const { reject } of shell.source.live!.renders.splice(0))
      reject(new Error("offline"));
  });
  assert.match(
    shell.form().getByRole("alert").textContent!,
    /The preview shows the saved props\./u,
  );
});

test("a row of Changes with a Before side keeps its edits until a comparison shows", async (t) => {
  const shell = await editedScreen(t, `${HOME_URL}?comparison=side`);
  await shell.loadActionAhead();
  await shell.answerScreen();
  shell.assertEditsRender();
  await shell.settle(() =>
    fireEvent.click(shell.view.getByRole("tab", { name: "Browse" })),
  );
  await shell.settle(() =>
    fireEvent.click(shell.view.getByRole("button", { name: "Side by side" })),
  );
  assert.equal(shell.sent(), undefined);
  assert.equal(await shell.heading(), "Home");
});
