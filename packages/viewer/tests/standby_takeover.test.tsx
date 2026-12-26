/**
 * The standby of a canvas frame, and its takeover at the switch. A press on
 * a screen's link loads that screen's page behind the live page, in an
 * element that takes no input and that no query of a live frame finds. At
 * the click, that element becomes the frame's element: its page does not
 * load again, and the adapter mounts nothing new. A standby that has painted
 * shows at once with no picture; one that still loads goes on loading behind
 * the picture; one that failed goes, and the click loads as with no standby.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { fireEvent, within } from "@testing-library/react";

import { assertSameList } from "../../../tests/helpers/dom_assertions.js";
import { SINGLE_KEYS_STORAGE_KEY } from "../src/shell/shell_key_sheet.js";

import { detailFileFixture } from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";
import { press } from "./shell_command_fixture.js";
import {
  isStandby,
  page,
  standbyShell,
  type StandbyMount,
} from "./standby_fixture.js";

const DETAILS = "product/browse/details";
const HOME = "product/browse/home";

/** Turn the Single-key shortcuts switch off in the key sheet, as a reader does. */
async function singleKeysOff(
  t: TestContext,
  step: (run: () => void) => Promise<void>,
) {
  const storage = window.localStorage;
  t.after(() => storage.removeItem(SINGLE_KEYS_STORAGE_KEY));
  await step(() => {
    press("?", { shiftKey: true, code: "Slash" });
  });
  await step(() => {
    fireEvent.click(
      within(document.body).getByRole("switch", {
        name: "Single-key shortcuts",
      }),
    );
  });
  const sheet = document.querySelector("dialog");
  assert.ok(sheet);
  await step(() => {
    fireEvent(sheet, new Event("cancel"));
  });
}

test("a press loads the next screen's page behind the live page, and the click shows that element with no new load and no picture once it has painted, with the frame's canvas settings at the switch", async (t) => {
  const shell = await standbyShell(t, { withheld: [DETAILS] });
  const home = shell.frame()!;
  // A press in home's page makes its frame the active one, which keeps the
  // wheel in its page.
  const homeMount = shell.mountOf(HOME);
  await shell.step(() => homeMount.send({ type: "canvas-press" }));
  assert.equal(homeMount.canvas.canvasScroll, false);
  await shell.press(DETAILS);
  const [live, standby, ...rest] = shell.elements();
  assert.equal(rest.length, 0);
  assert.equal(live, home);
  assert.ok(standby);
  assert.equal(isStandby(standby), true);
  assertSameList(shell.liveFrames(), [home]);
  const mount = shell.mountOf(DETAILS);
  assert.equal(mount.frame, standby);
  assert.deepEqual(mount.usage, { status: "pending" });
  assert.equal(mount.canvasInput, true);
  assert.equal(mount.canvas.canvasScroll, false);
  const keys = mount.canvas.canvasKeys;
  assert.deepEqual(keys, homeMount.canvas.canvasKeys);
  // The hidden mobile frame loads no standby, and no detail loads on intent.
  assert.equal(
    shell.mounts.some(({ url }) => url === page(DETAILS, "mobile")),
    false,
  );
  assert.equal(
    shell.source.details.some(({ input }) => input.path === DETAILS),
    false,
  );
  await shell.paint(DETAILS);
  // The Single-key shortcuts switch goes off while the standby waits. Only
  // the live page hears of the new keys.
  await singleKeysOff(t, shell.step);
  assert.notDeepEqual(homeMount.canvas.canvasKeys, keys);
  assert.deepEqual(mount.canvas.canvasKeys, keys);
  assert.deepEqual(mount.calls, []);

  const count = shell.loads(DETAILS);
  await shell.go(`/view/${DETAILS}/`);
  assert.equal(window.location.pathname, `/view/${DETAILS}/`);
  assert.equal(shell.frame(), standby);
  assertSameList(shell.elements(), [standby]);
  assert.equal(shell.loads(DETAILS), count);
  assert.equal(mount.disposed, false);
  // No frame is active after the move to another entry, so the page
  // forwards the wheel, and it has the keys of the switch.
  assert.deepEqual(mount.canvas, {
    canvasScroll: true,
    canvasKeys: homeMount.canvas.canvasKeys,
  });
  assert.equal(mount.listeners, 0);
  assert.equal(standby.getAttribute("aria-hidden"), null);
  assert.equal(standby.hasAttribute("title"), true);

  await shell.step(() =>
    shell.source.detail(DETAILS).resolve(detailFileFixture({ path: DETAILS })),
  );
  await shell.step(flush);
  assert.equal(mount.updates.length, 1);
  assert.equal(mount.updates[0]?.status, "ready");
  assert.equal(standby.getAttribute("data-mokly-frame-state"), "ready");
});

test("a standby that still loads at the click goes on loading behind the old page's picture", async (t) => {
  const shell = await standbyShell(t);
  const home = shell.frame()!;
  await shell.press(DETAILS);
  const standby = shell.elements()[1]!;
  const count = shell.loads(DETAILS);
  await shell.go(`/view/${DETAILS}/`);
  assert.equal(shell.frame(), standby);
  assertSameList(shell.elements(), [home, standby]);
  assert.equal(home.getAttribute("aria-hidden"), "true");
  assert.equal(standby.getAttribute("data-mokly-frame-state"), "loading");
  assert.equal(shell.loads(DETAILS), count);

  await shell.paint(DETAILS);
  assertSameList(shell.elements(), [standby]);
  assert.equal(standby.getAttribute("data-mokly-frame-state"), "ready");
  assert.equal(shell.loads(DETAILS), count);
  // The detail was held at the click, so the session gives its usage.
  assert.deepEqual(
    shell.mountOf(DETAILS).updates.map(({ status }) => status),
    ["ready"],
  );
});

for (const [cause, fail] of [
  [
    "a mount that rejects",
    (mount: StandbyMount) => mount.reject(new Error("401")),
  ],
  [
    "a ready page that reports a failure",
    (mount: StandbyMount) => {
      mount.resolve();
      mount.send({ type: "error", code: "timeout" });
    },
  ],
] as const)
  test(`a standby that failed goes with no message, and the click loads the page as a switch with no standby does, after ${cause}`, async (t) => {
    const shell = await standbyShell(t);
    const home = shell.frame()!;
    await shell.press(DETAILS);
    const standby = shell.elements()[1]!;
    await shell.step(() => fail(shell.mountOf(DETAILS)));
    await shell.step(flush);
    assertSameList(shell.elements(), [home]);
    assert.equal(standby.isConnected, false);
    assert.equal(shell.container.querySelector(".mbk-frame-error"), null);

    await shell.go(`/view/${DETAILS}/`);
    const live = shell.frame()!;
    assert.notEqual(live, standby);
    assertSameList(shell.elements(), [home, live]);
    assert.equal(shell.mountOf(DETAILS).frame, live);
  });

test("the mount of a standby without updateUsage loads its page again when the detail brings the usage, as a frame without the method does", async (t) => {
  const shell = await standbyShell(t, {
    updateUsage: false,
    withheld: [DETAILS],
  });
  await shell.press(DETAILS);
  const standby = shell.elements()[1]!;
  await shell.paint(DETAILS);
  await shell.go(`/view/${DETAILS}/`);
  assert.equal(shell.frame(), standby);
  const count = shell.loads(DETAILS);
  await shell.step(() =>
    shell.source.detail(DETAILS).resolve(detailFileFixture({ path: DETAILS })),
  );
  await shell.step(flush);
  assert.equal(shell.loads(DETAILS), count + 1);
  assert.equal(shell.mountOf(DETAILS).frame, standby);
  assert.equal(shell.mountOf(DETAILS).usage.status, "ready");
});

test("no event of a standby's mount reaches the shell before the switch, and each one reaches it after the switch", async (t) => {
  const shell = await standbyShell(t);
  await shell.press(DETAILS);
  const mount = shell.mountOf(DETAILS);
  await shell.paint(DETAILS);
  const focus = { type: "canvas-focus", visible: true } as const;
  const figure = () =>
    shell.container.querySelector(
      '[data-mokly-stage] figure[data-canvas-frame="desktop"]',
    );
  await shell.step(() => mount.send(focus));
  assert.equal(figure()?.hasAttribute("data-focus-visible"), false);

  await shell.go(`/view/${DETAILS}/`);
  await shell.step(() => mount.send(focus));
  assert.equal(figure()?.hasAttribute("data-focus-visible"), true);
});

test("on another origin the standby opens with the adapter's opening once, and the live element keeps its address and its sandbox at the switch", async (t) => {
  const shell = await standbyShell(t, { opening: true });
  await shell.press(DETAILS);
  const standby = shell.elements()[1]!;
  const src = `${page(DETAILS)}?mokly-host=https%3A%2F%2Fcatalogue.test`;
  assert.equal(standby.getAttribute("src"), src);
  assert.equal(
    standby.getAttribute("sandbox"),
    "allow-same-origin allow-scripts",
  );
  await shell.paint(DETAILS);
  const count = shell.loads(DETAILS);
  const asked = shell.openings.filter((url) => url === page(DETAILS)).length;
  assert.equal(asked, 1);

  await shell.go(`/view/${DETAILS}/`);
  assert.equal(shell.frame(), standby);
  assert.equal(standby.getAttribute("src"), src);
  assert.equal(
    standby.getAttribute("sandbox"),
    "allow-same-origin allow-scripts",
  );
  assert.equal(shell.loads(DETAILS), count);
  assert.equal(
    shell.openings.filter((url) => url === page(DETAILS)).length,
    asked,
  );
});

test("a second switch right after the switch to a painted standby keeps that page as the picture", async (t) => {
  const shell = await standbyShell(t, { withheld: [DETAILS] });
  await shell.press(DETAILS);
  const standby = shell.elements()[1]!;
  await shell.paint(DETAILS);
  await shell.go(`/view/${DETAILS}/`);
  assert.equal(shell.frame(), standby);

  // No animation frame passes before the next switch.
  await shell.go("/view/product/browse/home/");
  const [picture, live, ...rest] = shell.elements();
  assert.equal(rest.length, 0);
  assert.equal(picture, standby);
  assert.ok(picture?.classList.contains("mbk-frag-picture"));
  assert.equal(shell.frame(), live);
  assert.notEqual(live, standby);
});

test("Back to the screen that waits takes its standby with no new load", async (t) => {
  const shell = await standbyShell(t);
  await shell.go(`/view/${DETAILS}/`);
  await shell.paint(DETAILS);
  const details = shell.frame()!;
  await shell.press("product/browse/home");
  const [, standby] = shell.elements();
  assert.ok(standby);
  assert.equal(isStandby(standby), true);
  const mount = shell.mountOf("product/browse/home");
  assert.equal(mount.frame, standby);
  await shell.paint("product/browse/home");
  const count = shell.loads("product/browse/home");

  await shell.back();
  assert.equal(window.location.pathname, "/view/product/browse/home/");
  assert.equal(shell.frame(), standby);
  assertSameList(shell.elements(), [standby]);
  assert.equal(shell.loads("product/browse/home"), count);
  assert.equal(mount.aborted(), false);
  assert.equal(details.isConnected, false);
});
