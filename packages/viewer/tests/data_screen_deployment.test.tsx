import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import type { DeploymentFileV1 } from "@mokly/model";

import { detailFileFixture, indexFixture } from "./catalogue_reader_fixture.js";
import { FakeDataSource, flush } from "./data_fakes.js";
import { HOME } from "./refresh_publication_fixtures.js";
import {
  registerShellDocument,
  renderPublicationShell,
} from "./refresh_shell_fixture.js";

test("an unvisited screen variant waits for the deployment check of its held family", async (t) => {
  registerShellDocument(t);
  const index = indexFixture();
  const source = new FakeDataSource(false, true);
  const { view } = await renderPublicationShell(index, [], [], source);
  const request = { path: HOME };
  const preview = () => view.container.querySelector("iframe");
  await act(async () => {
    source.detail(HOME).resolve(detailFileFixture(request));
    await flush();
  });
  assert.ok(preview());
  assert.equal(source.deployments.length, 0);

  const nextDeployment: DeploymentFileV1 = {
    schemaVersion: 1,
    deploymentId: "1".repeat(64),
  };
  const variant = view.getByRole("link", { name: "Empty" });
  await act(async () => {
    fireEvent.click(variant);
    await flush();
  });
  assert.deepEqual(
    source.details.map(({ input }) => input),
    [request],
  );
  assert.deepEqual(
    { checks: source.deployments.length, preview: preview() !== null },
    { checks: 1, preview: false },
  );

  await act(async () => {
    source.deployment().resolve(nextDeployment);
    await flush();
  });
  assert.equal(source.deploymentChanges, 1);
  assert.equal(preview(), null);
});
