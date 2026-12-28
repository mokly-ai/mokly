/**
 * The edit of a component that leaves the catalogue while the page waits for
 * its own file. The edit goes, also when the component is back before the file
 * arrives. The edits of the other components stay.
 */

import "./typed_input.js";

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { fireEvent } from "@testing-library/react";

import type { CatalogueReadModel } from "@mokly/model";

import {
  ACTION,
  FIRST_ACTION,
  mountInstanceEdits,
  TOOLBAR,
} from "./instance_edit_fixture.js";

const ACTION_EDIT = { [ACTION]: { label: { kind: "set", value: "Go on" } } };

/** Mount the screen with the form of its Toolbar, and then select its Action. */
async function mountScreen(t: TestContext) {
  const shell = await mountInstanceEdits(t);
  const { settle } = shell;
  const renders = shell.source.live!.renders;
  /** Edit a prop in the open form, and wait until its render starts. */
  const type = async (label: string, value: string) => {
    await settle(() =>
      fireEvent.input(shell.form().getByLabelText(label), {
        target: { value },
      }),
    );
    await shell.endDebounce();
  };
  /** Fail the running renders, and give the message of the form. */
  const failRenders = async () => {
    await settle(() => {
      for (const { reject } of renders.splice(0)) reject(new Error("offline"));
    });
    return shell.form().getByRole("alert").textContent!;
  };
  /** The index of the next publication, before the Toolbar left it. */
  let listed: CatalogueReadModel | undefined;
  const loadWithoutToolbar = () =>
    shell.loadActionAhead((index) => {
      listed = structuredClone(index);
      index.components = index.components.filter(
        ({ path }) => !path.startsWith(TOOLBAR),
      );
    });
  /** Publish the Toolbar again, with the file of the screen. */
  const listToolbar = async () => {
    assert.ok(listed);
    const revision = listed.revision + 1;
    await shell.publish({ ...listed, revision });
    await shell.answerScreen(revision);
  };
  return { ...shell, failRenders, listToolbar, loadWithoutToolbar, type };
}

test("the edit of a component goes when the catalogue stops to list it for one publication", async (t) => {
  const shell = await mountScreen(t);
  await shell.choose(/Toolbar/u);
  await shell.answerToolbar();
  await shell.type("Title", "Quick");
  await shell.choose(/Action/u);
  await shell.answerAction(FIRST_ACTION);
  await shell.type("Label", "Go on");
  await shell.accept();
  await shell.loadWithoutToolbar();
  await shell.failScreen();
  await shell.listToolbar();
  assert.deepEqual(shell.sent(), ACTION_EDIT);
});

test("the render of an edit goes with its component", async (t) => {
  const shell = await mountScreen(t);
  await shell.choose(/Toolbar/u);
  await shell.answerToolbar();
  await shell.type("Title", "Quick");
  await shell.choose(/Action/u);
  await shell.answerAction(FIRST_ACTION);
  await shell.accept();
  await shell.loadWithoutToolbar();
  await shell.answerScreen();
  assert.equal(shell.sent(), undefined);
  assert.equal(
    shell.view.container.querySelectorAll('[aria-busy="true"]').length,
    0,
  );
  await shell.type("Label", "Go on");
  assert.match(await shell.failRenders(), /preview shows the saved props\./u);
});
