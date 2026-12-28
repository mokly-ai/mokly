/**
 * The edits of components on a page after a publication changes the schema of
 * one: each render request holds only the edits that fit the installed
 * schemas, so one outdated edit never stops the others.
 */

import "./typed_input.js";

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { fireEvent } from "@testing-library/react";

import {
  ACTION,
  FIRST_ACTION,
  mountInstanceEdits,
  TOOLBAR,
  type ComponentShape,
} from "./instance_edit_fixture.js";
import { HOME } from "./refresh_publication_fixtures.js";

const set = (value: string) => ({ kind: "set", value });
const TITLE = { [TOOLBAR]: { title: set("Quick") } };

/** The first Action with other parts. */
function changed(change: (shape: ComponentShape) => void): ComponentShape {
  const shape = structuredClone(FIRST_ACTION);
  change(shape);
  return shape;
}

/**
 * Edit both components, render the edits, and leave `last` selected. Then a
 * test publishes an Action of another schema.
 */
async function editedShell(t: TestContext, last: "Action" | "Toolbar") {
  const shell = await mountInstanceEdits(t);
  const { choose, form, settle } = shell;
  const type = (label: string, value: string) =>
    settle(() =>
      fireEvent.input(form().getByLabelText(label), { target: { value } }),
    );
  const editAction = async () => {
    await choose(/Action/u);
    await shell.answerAction(FIRST_ACTION);
    await type("Label", "Go on");
    await type("Hint", "Later");
    await settle(() => fireEvent.click(form().getByLabelText("Set Size")));
    await settle(() =>
      fireEvent.change(form().getByLabelText("Size"), {
        target: { value: "1" },
      }),
    );
  };
  const editToolbar = async () => {
    await choose(/Toolbar/u);
    await shell.answerToolbar();
    await type("Title", "Quick");
  };
  if (last === "Toolbar") await editAction();
  await editToolbar();
  if (last === "Action") await editAction();
  await shell.endDebounce();
  assert.deepEqual(shell.sent(), {
    [ACTION]: { label: set("Go on"), hint: set("Later"), size: set("l") },
    ...TITLE,
  });
  await shell.accept();
  return shell;
}

test("an edit of a prop whose control is gone leaves, and the other edits render", async (t) => {
  const shell = await editedShell(t, "Action");
  await shell.publishNext();
  // The edits of the Toolbar render before the new Action arrives.
  assert.deepEqual(shell.sent(), TITLE);
  await shell.answerAction(
    changed(({ controls, properties }) => {
      delete controls.hint;
      delete properties.hint;
    }),
  );
  assert.deepEqual(shell.sent(), {
    [ACTION]: { label: set("Go on"), size: set("l") },
    ...TITLE,
  });
  assert.equal(shell.form().queryByLabelText("Hint"), null);
  assert.ok(shell.form().getByText("2 props edited"));
});

test("a value that a narrower limit rejects stays in its field, and neither it nor its last render is sent", async (t) => {
  const shell = await editedShell(t, "Action");
  await shell.publishNext();
  await shell.answerAction(
    changed(({ controls, properties }) => {
      properties.label = { type: "string", maxLength: 3 };
      controls.label = { kind: "text", label: "Label", maxLength: 3 };
    }),
  );
  assert.deepEqual(shell.sent(), {
    [ACTION]: { hint: set("Later"), size: set("l") },
    ...TITLE,
  });
  const label = shell.form().getByLabelText<HTMLTextAreaElement>("Label");
  assert.equal(label.value, "Go on");
  assert.equal(label.getAttribute("aria-invalid"), "true");
  assert.ok(shell.form().getByText("Enter up to 3 characters."));
});

test("an unset prop that is now required shows its empty input with an error until the reader enters a value", async (t) => {
  const shell = await editedShell(t, "Action");
  await shell.settle(() =>
    fireEvent.click(shell.form().getByLabelText("Set Hint")),
  );
  await shell.accept();
  await shell.publishNext();
  await shell.answerAction(
    changed((shape) => {
      shape.required = ["label", "hint"];
    }),
  );
  assert.deepEqual(shell.sent(), {
    [ACTION]: { label: set("Go on"), size: set("l") },
    ...TITLE,
  });
  const hint = shell.form().getByLabelText<HTMLInputElement>("Hint");
  assert.deepEqual(
    [hint.hidden, hint.value, hint.getAttribute("aria-invalid")],
    [false, "", "true"],
  );
  assert.ok(shell.form().getByText("Enter an allowed value."));
  assert.equal(shell.form().queryByText("Not set"), null);
  assert.ok(shell.form().getByRole("button", { name: "Undo Hint" }));
  await shell.settle(() => fireEvent.input(hint, { target: { value: "Now" } }));
  await shell.endDebounce();
  assert.deepEqual(shell.sent()?.[ACTION], {
    label: set("Go on"),
    hint: set("Now"),
    size: set("l"),
  });
  assert.equal(shell.form().queryByText("Enter an allowed value."), null);
});

test("a value that the reader took out never renders again when its prop becomes required", async (t) => {
  const shell = await editedShell(t, "Action");
  await shell.settle(() =>
    fireEvent.click(shell.form().getByLabelText("Set Hint")),
  );
  // The render without the hint has no answer when the publication arrives.
  await shell.publishNext();
  await shell.answerAction(
    changed((shape) => {
      shape.required = ["label", "hint"];
    }),
  );
  const without = { label: set("Go on"), size: set("l") };
  assert.deepEqual(shell.sent()?.[ACTION], without);
  await shell.settle(() =>
    fireEvent.input(shell.form().getByLabelText("Label"), {
      target: { value: "Much too long" },
    }),
  );
  await shell.endDebounce();
  assert.deepEqual(shell.sent()?.[ACTION], without);
});

test("a selected option follows its value to its new position", async (t) => {
  const shell = await editedShell(t, "Action");
  await shell.publishNext();
  await shell.answerAction(
    changed(({ controls }) => {
      controls.size = {
        kind: "select",
        label: "Size",
        options: [
          { label: "Large", value: "l" },
          { label: "Small", value: "s" },
        ],
      };
    }),
  );
  assert.deepEqual(shell.sent()?.[ACTION], {
    label: set("Go on"),
    hint: set("Later"),
    size: set("l"),
  });
  assert.equal(
    shell.form().getByLabelText<HTMLSelectElement>("Size").value,
    "0",
  );
});

test("a failed load keeps the edit out, and Try again brings it back", async (t) => {
  const shell = await editedShell(t, "Action");
  await shell.publishNext();
  await shell.failAction();
  assert.deepEqual(shell.sent(), TITLE);
  assert.ok(shell.form().getByText("Props couldn’t be loaded."));
  await shell.settle(() =>
    fireEvent.click(shell.form().getByRole("button", { name: "Try again" })),
  );
  await shell.answerAction(FIRST_ACTION);
  assert.deepEqual(shell.sent(), {
    [ACTION]: { label: set("Go on"), hint: set("Later"), size: set("l") },
    ...TITLE,
  });
  assert.equal(
    shell.form().getByLabelText<HTMLTextAreaElement>("Label").value,
    "Go on",
  );
});

for (const last of ["Action", "Toolbar"] as const)
  test(`the file after a failed one brings the edit back while the ${last} is selected`, async (t) => {
    const shell = await editedShell(t, last);
    await shell.publishNext();
    await shell.failAction();
    await shell.publishNext();
    assert.deepEqual(shell.sent(), TITLE);
    await shell.answerAction(FIRST_ACTION);
    assert.deepEqual(shell.sent(), {
      [ACTION]: { label: set("Go on"), hint: set("Later"), size: set("l") },
      ...TITLE,
    });
  });

test("the first file again after a failed one brings the edit back", async (t) => {
  const shell = await editedShell(t, "Action");
  await shell.publishNext();
  await shell.failAction();
  assert.deepEqual(shell.sent(), TITLE);
  await shell.publishNext(true, "first");
  assert.deepEqual(shell.sent(), {
    [ACTION]: { label: set("Go on"), hint: set("Later"), size: set("l") },
    ...TITLE,
  });
});

test("Try again stays after a publication that keeps the failed file", async (t) => {
  const shell = await editedShell(t, "Action");
  await shell.publishNext();
  await shell.failAction();
  const requested = shell.source.details.length;
  await shell.publishNext(true, "same");
  assert.deepEqual(shell.sent(), TITLE);
  assert.ok(shell.form().getByRole("button", { name: "Try again" }));
  // The publication asked only for the file of the page and of the Toolbar.
  assert.deepEqual(
    shell.source.details.slice(requested).map(({ input }) => input.path),
    [HOME, TOOLBAR],
  );
});

test("the edit of a component that the catalogue no longer lists goes", async (t) => {
  const shell = await editedShell(t, "Toolbar");
  await shell.publishNext(false);
  assert.deepEqual(shell.sent(), TITLE);
  await shell.accept();
  // The first file comes back, whose schema the page knows without a load.
  await shell.publishNext(true, "first");
  assert.deepEqual(shell.sent(), TITLE);
});

test("the edit of a component that is not selected renders again after its new file arrives", async (t) => {
  const shell = await editedShell(t, "Toolbar");
  await shell.publishNext();
  assert.deepEqual(shell.sent(), TITLE);
  await shell.answerAction(
    changed(({ controls, properties }) => {
      delete controls.hint;
      delete properties.hint;
    }),
  );
  assert.deepEqual(shell.sent(), {
    [ACTION]: { label: set("Go on"), size: set("l") },
    ...TITLE,
  });
});

test("a publication that keeps the Action's file renders its edit at once", async (t) => {
  const shell = await editedShell(t, "Toolbar");
  await shell.publishNext(true, "same");
  assert.deepEqual(shell.sent(), {
    [ACTION]: { label: set("Go on"), hint: set("Later"), size: set("l") },
    ...TITLE,
  });
});
