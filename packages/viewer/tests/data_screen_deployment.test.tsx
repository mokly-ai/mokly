import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import { currentDocumentPath } from "@mokly/model";

import { assertSameElement } from "../../../tests/helpers/dom_assertions.js";
import { viewRoute } from "../src/navigation/routes.js";

import { detailFileFixture, indexFixture } from "./catalogue_reader_fixture.js";
import { FakeDataSource, flush } from "./data_fakes.js";
import { HOME, HOME_URL, ORIGIN } from "./refresh_publication_fixtures.js";
import {
  registerShellDocument,
  renderPublicationShell,
} from "./refresh_shell_fixture.js";

const INSTALLED_ID = "a".repeat(64);
const emptyDocument = `${ORIGIN}/${currentDocumentPath(viewRoute("product/browse/home/empty", "desktop"))}`;
const homeDocument = `${ORIGIN}/${currentDocumentPath(viewRoute(HOME, "desktop"))}`;

for (const { name, reply, document, replacements } of [
  {
    name: "a different deployment replaces the route before Empty mounts",
    reply: { schemaVersion: 1, deploymentId: "1".repeat(64) },
    document: null,
    replacements: 1,
  },
  {
    name: "the installed deployment releases the wait for Empty",
    reply: { schemaVersion: 1, deploymentId: INSTALLED_ID },
    document: emptyDocument,
    replacements: 0,
  },
  {
    name: "a rejected deployment request releases the wait for Empty",
    reply: new Error("deployment file unavailable"),
    document: emptyDocument,
    replacements: 0,
  },
] as const)
  test(name, async (t) => {
    registerShellDocument(t, `${HOME_URL}?viewport=desktop`);
    const index = indexFixture((raw) => (raw.deploymentId = INSTALLED_ID));
    const source = new FakeDataSource(false, true);
    const { view, mounts } = await renderPublicationShell(
      index,
      [],
      [],
      source,
    );
    const request = { path: HOME };
    const preview = () =>
      view.container.querySelector<HTMLIFrameElement>(
        '[data-mokly-stage] iframe[data-workspace-frame="desktop"]',
      );
    // The document that the shown frame's newest mount loads.
    const shown = () =>
      mounts.findLast(({ frame }) => frame === preview())?.url ?? null;
    // The frames of the section, which show with or without a page.
    const frames = () =>
      view.container.querySelectorAll("[data-mokly-stage] figure").length;
    await act(async () => {
      source.detail(HOME).resolve(detailFileFixture(request));
      await flush();
    });
    const home = preview();
    assert.ok(home);
    assert.equal(shown(), homeDocument);
    assert.equal(source.deployments.length, 0);

    const variant = view.getByRole("link", { name: "Empty" });
    await act(async () => {
      fireEvent.click(variant);
      await flush();
    });
    // The section shows at once. From the click on, each frame shows its old
    // page as a picture only, and it loads no page while it waits for the
    // check.
    const elements = () => [
      ...view.container.querySelectorAll(
        '[data-mokly-stage] figure[data-canvas-frame="desktop"] iframe',
      ),
    ];
    const picture = () =>
      elements()[0] === home && home.getAttribute("aria-hidden") === "true";
    assert.deepEqual(
      {
        checks: source.deployments.length,
        elements: elements().length,
        frames: frames(),
        picture: picture(),
      },
      { checks: 1, elements: 1, frames: 2, picture: true },
    );
    assertSameElement(preview(), null);

    await act(async () => {
      const pending = source.deployment();
      if (reply instanceof Error) pending.reject(reply);
      else pending.resolve(reply);
      await flush();
    });
    // A replaced catalogue keeps the section, and its frames keep the old
    // page as the picture, with no page. Otherwise a new element loads the
    // new page, and the old page stays over it as a picture until the new
    // page paints.
    if (document === null) assert.equal(picture(), true);
    else
      assert.equal(
        !home.isConnected || home.getAttribute("aria-hidden") === "true",
        true,
      );
    assert.equal(preview() === home, false);
    assert.equal(shown(), document);
    assert.equal(frames(), 2);
    assert.equal(source.deploymentChanges, replacements);
    assert.deepEqual(
      source.details.map(({ input }) => input),
      [request],
    );
  });
