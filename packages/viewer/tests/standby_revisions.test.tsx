/**
 * The standby across revisions and deployment checks. A revision that lists
 * another detailId for the family of the screen that waits loads its standby
 * again, and any other revision keeps it. A page that loaded before an edit
 * does not stay after the click: when the detail that arrives has another
 * detailId than the index had at the load, the frame loads its page again.
 * In a static catalogue, a ready standby waits for the deployment check only
 * where the frames of a switch wait for it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  assertNotSameElement,
  assertSameElement,
  assertSameList,
} from "../../../tests/helpers/dom_assertions.js";

import { detailFileFixture } from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";
import {
  homeDetail,
  LIVE_GENERATION,
  publication,
  publish,
} from "./refresh_publication_fixtures.js";
import { INSTALLED_DEPLOYMENT } from "./screen_switch_fixture.js";
import { isStandby, standbyShell } from "./standby_fixture.js";

const DETAILS = "product/browse/details";
const EMPTY = "product/browse/home/empty";
const EDITED = "e".repeat(64);

/** Give the index the live delivery of Serve, which publishes revisions. */
function live(raw: { live?: { generation: string } }) {
  raw.live = { generation: LIVE_GENERATION };
}

/** A publication whose index lists `detailId` for the details screen. */
function withDetailsId(revision: number, detailId?: string) {
  return publication(revision, (index) => {
    const details = index.screens.find(({ path }) => path === DETAILS);
    if (detailId && details && "detailId" in details)
      details.detailId = detailId;
  });
}

test("a revision with another detailId for the family of the screen that waits loads its standby again, and a revision with the same one keeps it", async (t) => {
  const shell = await standbyShell(t, { editIndex: live });
  await shell.press(DETAILS);
  const first = shell.elements()[1]!;
  await shell.paint(DETAILS);
  const count = shell.loads(DETAILS);

  await publish(shell.source, withDetailsId(1), [homeDetail(1)]);
  await shell.step(flush);
  assert.equal(shell.elements()[1], first);
  assert.equal(shell.loads(DETAILS), count);

  await publish(shell.source, withDetailsId(2, EDITED), [homeDetail(2)]);
  await shell.step(flush);
  const second = shell.elements()[1]!;
  assert.notEqual(second, first);
  assert.equal(first.isConnected, false);
  assert.equal(isStandby(second), true);
  assert.equal(shell.loads(DETAILS), count + 1);
  assert.equal(shell.mountOf(DETAILS).frame, second);
});

test("a revision with another detailId before the first mount settles loads the standby again, and the end of the cancelled mount leaves the new standby", async (t) => {
  const shell = await standbyShell(t, { editIndex: live });
  await shell.press(DETAILS);
  const cancelled = shell.mountOf(DETAILS);
  const count = shell.loads(DETAILS);

  // The cancelled mount rejects with `disposed` as its signal aborts.
  await publish(shell.source, withDetailsId(1, EDITED), [homeDetail(1)]);
  await shell.step(flush);
  assert.equal(cancelled.aborted(), true);
  const replacement = shell.mountOf(DETAILS);
  assert.notEqual(replacement, cancelled);
  assert.equal(shell.loads(DETAILS), count + 1);
  assert.equal(replacement.frame.isConnected, true);
  assert.equal(replacement.aborted(), false);
  assert.equal(isStandby(replacement.frame), true);

  await shell.paint(DETAILS);
  await shell.go(`/view/${DETAILS}/`);
  assert.equal(shell.frame(), replacement.frame);
  assert.equal(shell.loads(DETAILS), count + 1);
});

test("when the detail that arrives after the switch has another detailId than the index had at the standby's load, the frame loads its page again", async (t) => {
  const shell = await standbyShell(t, { editIndex: live, withheld: [DETAILS] });
  await shell.press(DETAILS);
  const standby = shell.elements()[1]!;
  await shell.paint(DETAILS);
  await shell.go(`/view/${DETAILS}/`);
  assert.equal(shell.frame(), standby);
  const count = shell.loads(DETAILS);

  const detail = detailFileFixture({ path: DETAILS });
  detail.revision = 1;
  detail.detailId = EDITED;
  // The detail of a newer revision makes the shell read the index again.
  await shell.step(() => shell.source.detail(DETAILS).resolve(detail));
  await shell.step(() =>
    shell.source.index().resolve(withDetailsId(1, EDITED)),
  );
  await shell.step(flush);
  const reloaded = shell.frame()!;
  assert.notEqual(reloaded, standby);
  assert.equal(shell.loads(DETAILS), count + 1);
  assert.equal(shell.mountOf(DETAILS).frame, reloaded);
});

test("a detail that arrives after the switch with the detailId of the standby's load keeps the page", async (t) => {
  const shell = await standbyShell(t, { withheld: [DETAILS] });
  await shell.press(DETAILS);
  const standby = shell.elements()[1]!;
  await shell.paint(DETAILS);
  await shell.go(`/view/${DETAILS}/`);
  const count = shell.loads(DETAILS);
  await shell.step(() =>
    shell.source.detail(DETAILS).resolve(detailFileFixture({ path: DETAILS })),
  );
  await shell.step(flush);
  assert.equal(shell.frame(), standby);
  assert.equal(shell.loads(DETAILS), count);
});

test("in a static catalogue a ready standby of a screen whose family file arrived with another entry shows only after the deployment check, with no new load", async (t) => {
  const shell = await standbyShell(t, { staticCatalogue: true });
  const home = shell.frame()!;
  await shell.press(EMPTY);
  const standby = shell.elements()[1]!;
  await shell.paint(EMPTY);
  assert.equal(shell.source.deployments.length, 0);
  const count = shell.loads(EMPTY);

  await shell.go(`/view/${EMPTY}/`);
  assertSameList(shell.elements(), [home, standby]);
  assert.equal(home.getAttribute("aria-hidden"), "true");
  assert.equal(isStandby(standby), true);
  assert.equal(shell.frame(), null);

  await shell.step(() =>
    shell.source
      .deployment()
      .resolve({ schemaVersion: 1, deploymentId: INSTALLED_DEPLOYMENT }),
  );
  await shell.step(flush);
  // The standby has painted, so its page shows at once at the grant.
  assert.equal(shell.frame(), standby);
  assertSameList(shell.elements(), [standby]);
  assert.equal(shell.loads(EMPTY), count);
});

test("in a static catalogue a second switch while the check holds a painted standby keeps the old page as the picture", async (t) => {
  const shell = await standbyShell(t, { staticCatalogue: true });
  const home = shell.frame()!;
  await shell.press(EMPTY);
  const standby = shell.elements()[1]!;
  await shell.paint(EMPTY);
  await shell.go(`/view/${EMPTY}/`);
  assertSameList(shell.elements(), [home, standby]);

  // The standby painted behind the cover, but the reader never saw it.
  await shell.back();
  assert.equal(window.location.pathname, "/view/product/browse/home/");
  const [picture, live, ...rest] = shell.elements();
  assert.equal(rest.length, 0);
  assertSameElement(picture, home);
  assert.equal(home.getAttribute("aria-hidden"), "true");
  assert.ok(live);
  assertNotSameElement(live, standby);
  assertSameElement(shell.frame(), live);
});

test("in a static catalogue a check that finds another deployment ends the standby that waits for it", async (t) => {
  const shell = await standbyShell(t, { staticCatalogue: true });
  await shell.press(EMPTY);
  const mount = shell.mountOf(EMPTY);
  await shell.paint(EMPTY);
  await shell.go(`/view/${EMPTY}/`);
  assert.equal(mount.frame.isConnected, true);

  await shell.step(() =>
    shell.source
      .deployment()
      .resolve({ schemaVersion: 1, deploymentId: "f".repeat(64) }),
  );
  await shell.step(flush);
  assert.equal(mount.frame.isConnected, false);
  assert.equal(mount.disposed, true);
});

test("in a static catalogue a standby that fails while the check holds the click goes, the click loads the page after the check, and a later intent gets a standby", async (t) => {
  const shell = await standbyShell(t, { staticCatalogue: true });
  await shell.press(EMPTY);
  const mount = shell.mountOf(EMPTY);
  await shell.go(`/view/${EMPTY}/`);
  await shell.step(() => mount.reject(new Error("failed")));
  await shell.step(flush);
  assert.equal(mount.frame.isConnected, false);

  await shell.step(() =>
    shell.source
      .deployment()
      .resolve({ schemaVersion: 1, deploymentId: INSTALLED_DEPLOYMENT }),
  );
  await shell.step(flush);
  const live = shell.frame();
  assert.ok(live);
  assert.notEqual(live, mount.frame);
  assert.equal(shell.mountOf(EMPTY).frame, live);
  // Once the page has painted, a later intent of the visit gets a standby.
  await shell.paint(EMPTY);
  await shell.press(DETAILS);
  assert.equal(shell.loads(DETAILS), 1);
  assert.equal(isStandby(shell.mountOf(DETAILS).frame), true);
});

test("in a static catalogue a ready standby of a screen whose family file the shell does not hold shows at once, while the deployment check runs beside it", async (t) => {
  const shell = await standbyShell(t, {
    staticCatalogue: true,
    withheld: [DETAILS],
  });
  await shell.press(DETAILS);
  const standby = shell.elements()[1]!;
  await shell.paint(DETAILS);
  assert.equal(shell.source.deployments.length, 0);
  await shell.go(`/view/${DETAILS}/`);
  assert.equal(shell.frame(), standby);
  assertSameList(shell.elements(), [standby]);
  assert.equal(shell.source.deployments.length, 1);
});
