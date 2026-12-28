import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";

import type { EntryDetailV6 } from "@mokly/model";

import { assertSameElement } from "../../../tests/helpers/dom_assertions.js";

import { detailFileFixture, indexFixture } from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";
import { openPropsTab } from "./props_tab.js";
import { HOME } from "./refresh_publication_fixtures.js";
import {
  registerShellDocument,
  renderPublicationShell,
} from "./refresh_shell_fixture.js";

test("one screen detail request delivers the complete Props in declaration order", async (t) => {
  registerShellDocument(t);
  const { view, source } = await renderPublicationShell(indexFixture(), []);
  const requests = () => source.details.map(({ input }) => input);
  assert.deepEqual(requests(), [{ path: HOME }]);
  // Props of a page show with one of its frames selected in Inspect.
  fireEvent.click(view.getByRole("tab", { name: "Inspect" }));
  fireEvent.click(view.getByRole("treeitem", { name: "Desktop · Light" }));
  openPropsTab(view.container);
  assert.equal(view.getByText("Loading props…").getAttribute("role"), "status");
  assertSameElement(view.queryByLabelText("Supplied props"), null);

  const detail = {
    ...detailFileFixture({ path: HOME }),
    propSchema: {
      type: "object",
      additionalProperties: false,
      properties: { alpha: { type: "string" }, zeta: { type: "string" } },
    },
    controls: { alpha: { kind: "text" }, zeta: { kind: "text" } },
    controlOrder: ["zeta", "alpha"],
  } satisfies EntryDetailV6;
  detail.entries[0]!.props = {
    alpha: ["string", "First"],
    zeta: ["string", "Last"],
  };
  await act(async () => {
    source.detail(HOME).resolve(detail);
    await flush();
  });

  assert.deepEqual(requests(), [{ path: HOME }]);
  assertSameElement(view.queryByText("Loading props…"), null);
  const props = within(view.getByLabelText("Supplied props"));
  assert.deepEqual(
    props.getAllByRole("term").map((term) => term.textContent),
    ["zeta", "alpha"],
  );
  assert.deepEqual(
    props.getAllByRole("definition").map((value) => value.textContent),
    ['"Last"', '"First"'],
  );
});
