/**
 * The standby after a deployment check finds another deployment, in a
 * static catalogue. The shell gives no owner to its frames and links once
 * the catalogue is replaced: each standby that no session took ends, no
 * frame starts a new one, and a later intent starts none, also on a route
 * that already holds its details.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { detailFileFixture } from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";
import { isStandby, standbyShell } from "./standby_fixture.js";

const HOME = "product/browse/home";
const DETAILS = "product/browse/details";

for (const route of ["waits for its details", "holds its details"] as const) {
  test(`after a check that finds another deployment on a route that ${route}, the standby ends and no press starts a new one`, async (t) => {
    const shell = await standbyShell(t, {
      staticCatalogue: true,
      withheld: [DETAILS],
    });
    await shell.go(`/view/${DETAILS}/`);
    await shell.paint(DETAILS);
    if (route === "holds its details") {
      await shell.step(() =>
        shell.source
          .detail(DETAILS)
          .resolve(detailFileFixture({ path: DETAILS })),
      );
      await shell.step(flush);
    }
    await shell.press(HOME);
    const standby = shell.mountOf(HOME);
    assert.equal(isStandby(standby.frame), true);
    await shell.paint(HOME);
    const loads = () => shell.loads(HOME);
    const count = loads();

    await shell.step(() =>
      shell.source
        .deployment()
        .resolve({ schemaVersion: 1, deploymentId: "f".repeat(64) }),
    );
    await shell.step(flush);
    await shell.nextFrame();
    await shell.nextFrame();
    assert.equal(standby.aborted(), true);
    assert.equal(standby.disposed, true);
    assert.equal(standby.frame.isConnected, false);
    assert.equal(loads(), count);

    await shell.press(HOME);
    await shell.nextFrame();
    assert.equal(loads(), count);
    assert.equal(shell.elements().length, 1);
  });
}
