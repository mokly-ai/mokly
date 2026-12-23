import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import { detailFileFixture } from "./catalogue_reader_fixture.js";
import { flush, liveDescriptor } from "./data_fakes.js";
import { showPropsSection } from "./props_section_on.js";
import {
  LIVE_GENERATION,
  publication,
} from "./refresh_publication_fixtures.js";
import {
  registerShellDocument,
  renderPublicationShell,
} from "./refresh_shell_fixture.js";

const PARENT = "components/action";
const VARIANT = "components/action/default";

test("a component variant whose controls differ from its parent's edits its own controls in Props", async (t) => {
  showPropsSection(t);
  registerShellDocument(t, `/view/${VARIANT}/`);
  // The family's head labels the label control "Label". The variant holds its
  // own control, as a story's argTypes give one, with another label.
  const family = detailFileFixture({ path: PARENT });
  const variant = family.entries.find(({ path }) => path === VARIANT);
  assert.ok(variant);
  variant.controls = { label: { kind: "text", label: "Story label" } };
  const { view, source } = await renderPublicationShell(publication(0), [
    [{ path: PARENT }, family],
  ]);
  await act(async () => {
    source.live!.descriptor().resolve(liveDescriptor(LIVE_GENERATION));
    await flush();
  });

  const field = (label: string) =>
    view.queryByLabelText(label)?.getAttribute("data-prop-control");
  assert.deepEqual(
    { "Story label": field("Story label"), Label: field("Label") },
    { "Story label": "label", Label: undefined },
  );
});
