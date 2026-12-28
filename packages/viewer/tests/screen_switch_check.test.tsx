/**
 * A switch between two screens of a static catalogue whose deployment the
 * shell checks before the new page loads. The switch starts at the click:
 * the old page's session ends, and its painted element becomes the picture
 * at once. The new element mounts behind the picture when the check ends.
 * The picture stays through a rejected check, a second switch, and a
 * replaced catalogue, and it goes when the new page paints.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { fireEvent } from "@testing-library/react";

import {
  assertSameElement,
  assertSameList,
} from "../../../tests/helpers/dom_assertions.js";

import { flush } from "./data_fakes.js";
import {
  heldAdapter,
  INSTALLED_DEPLOYMENT,
  renderSwitchShell,
} from "./screen_switch_fixture.js";

const DOCUMENTS = "https://catalogue.test/static/mokly-generated";
const HOME = "product/browse/home";
const DETAILS = "product/browse/details";
const EMPTY = "product/browse/home/empty";

/** The desktop document of the entry at `path`. */
const desktop = (path: string) => `${DOCUMENTS}/${path}/index.desktop.html`;

/** Whether `element` is a picture only: no input, no name, no state. */
const isPicture = (element: HTMLIFrameElement) =>
  element.getAttribute("aria-hidden") === "true" &&
  element.hasAttribute("inert") &&
  element.getAttributeNames().every((name) => !name.startsWith("data-"));

/**
 * A static catalogue on home, whose page has painted. `onCommit` hears each
 * commit of the shell.
 */
async function checkedShell(t: TestContext, onCommit?: () => void) {
  const { adapter, mounts } = heldAdapter();
  const shell = await renderSwitchShell(t, {
    adapter,
    animationFrames: true,
    staticCatalogue: true,
    ...(onCommit ? { onCommit } : {}),
  });
  const mountOf = (path: string) => {
    const mount = mounts.findLast(({ url }) => url === desktop(path));
    if (!mount) throw new Error(`No mount of ${path}`);
    return mount;
  };
  /** Answer the page of `path`, and let two animation frames pass. */
  const paint = async (path: string) => {
    await shell.step(() => mountOf(path).resolve());
    await shell.step(flush);
    await shell.nextFrame();
    await shell.nextFrame();
  };
  /** Answer the oldest deployment check that waits. */
  const answer = (reply: { deploymentId: string } | Error) =>
    shell.step(() => {
      const pending = shell.source.deployment();
      if (reply instanceof Error) pending.reject(reply);
      else pending.resolve({ schemaVersion: 1, ...reply });
    });
  /** The document that the newest mount on `frame` loads. */
  const documentOf = (frame: HTMLIFrameElement | null) =>
    mounts.findLast((mount) => mount.frame === frame)?.url ?? null;
  await paint(HOME);
  const home = shell.frame();
  assert.ok(home);
  return { ...shell, answer, documentOf, home, mountOf, paint };
}

/** Expect the frame to hold only `picture`, as a picture, with no page. */
function assertPictureOnly(
  shell: Awaited<ReturnType<typeof checkedShell>>,
  picture: HTMLIFrameElement,
) {
  assert.deepEqual(
    {
      elements: shell.elements().length,
      kept: shell.elements()[0] === picture,
      live: shell.frame() === null,
      picture: isPicture(picture),
    },
    { elements: 1, kept: true, live: true, picture: true },
  );
}

for (const reply of [
  { deploymentId: INSTALLED_DEPLOYMENT },
  new Error("deployment file unavailable"),
])
  test(`a switch during a deployment check that ${reply instanceof Error ? "fails" : "passes"} shows the old page as the picture from the click until the new page paints`, async (t) => {
    const shell = await checkedShell(t);
    await shell.go(`/view/${EMPTY}/`);
    assert.equal(shell.source.deployments.length, 1);
    // The old page's session ends at the click.
    assert.equal(shell.mountOf(HOME).disposed, true);
    assertPictureOnly(shell, shell.home);

    await shell.answer(reply);
    const empty = shell.frame();
    assert.ok(empty);
    assert.equal(shell.documentOf(empty), desktop(EMPTY));
    assertSameList(shell.elements(), [shell.home, empty]);
    await shell.nextFrame();
    await shell.nextFrame();
    assert.equal(isPicture(shell.home), true);

    await shell.paint(EMPTY);
    assertSameList(shell.elements(), [empty]);
    assert.equal(shell.home.isConnected, false);
  });

test("a second switch during a deployment check keeps the first page as the picture until the last page paints, and an intent meanwhile waits for that paint", async (t) => {
  const shell = await checkedShell(t);
  await shell.go(`/view/${EMPTY}/`);
  await shell.go(`/view/${DETAILS}/`);
  assertSameElement(shell.elements()[0], shell.home);
  assert.equal(isPicture(shell.home), true);
  assert.ok(shell.elements().length <= 2);
  // An intent while the switch loads adds no third document.
  await shell.step(() => {
    const link = shell.container.querySelector(`a[href="/view/${HOME}/"]`);
    assert.ok(link);
    fireEvent.pointerDown(link, { button: 0 });
  });
  assert.ok(shell.elements().length <= 2);
  while (shell.source.deployments.some((check) => !check.signal.aborted))
    try {
      await shell.answer({ deploymentId: INSTALLED_DEPLOYMENT });
    } catch {
      break;
    }
  assert.equal(isPicture(shell.home), true);

  assert.ok(shell.elements().length <= 2);

  await shell.paint(DETAILS);
  const details = shell.frame();
  assert.ok(details);
  assert.equal(shell.documentOf(details), desktop(DETAILS));
  // Once the last page has painted, the screen that waits loads its standby.
  const [shown, standby, ...rest] = shell.elements();
  assert.equal(shown, details);
  assert.equal(rest.length, 0);
  assert.ok(standby);
  assert.equal(isPicture(standby), true);
  assert.equal(shell.documentOf(standby), desktop(HOME));
});

test("a replaced catalogue keeps the old page as the picture, with no page behind it", async (t) => {
  const shell = await checkedShell(t);
  await shell.go(`/view/${EMPTY}/`);
  await shell.answer({ deploymentId: "1".repeat(64) });
  assert.equal(shell.source.deploymentChanges, 1);
  await shell.nextFrame();
  await shell.nextFrame();
  assertPictureOnly(shell, shell.home);
});

test("a late link of the old page during a deployment check opens nothing", async (t) => {
  const shell = await checkedShell(t);
  // Each frame is drawn, so the router counts its page as shown.
  t.mock.method(HTMLIFrameElement.prototype, "getClientRects", () => ({
    length: 1,
    item: () => null,
  }));
  const opened: unknown[] = [];
  t.mock.method(window, "open", (...args: unknown[]) => {
    opened.push(args);
    return null;
  });
  const receive = shell.mountOf(HOME).receive;
  assert.ok(receive);
  await shell.go(`/view/${EMPTY}/`);
  await shell.step(() =>
    receive({ type: "external-link", url: "https://example.com/" }),
  );
  assert.deepEqual(opened, []);
  assert.equal(window.location.pathname, `/view/${EMPTY}/`);
});

test("each commit from the click until the new page is ready holds the frame's cell, also while only the picture shows during the check", async (t) => {
  // Whether the desktop cell holds its page from input, at each commit.
  const commits: { held: boolean; path: string }[] = [];
  const shell = await checkedShell(t, () =>
    commits.push({
      held:
        document.querySelector(
          '[data-mokly-stage] figure[data-canvas-frame="desktop"] [data-canvas-held]',
        ) !== null,
      path: window.location.pathname,
    }),
  );
  await shell.go(`/view/${EMPTY}/`);
  assertSameElement(shell.frame(), null);
  await shell.answer({ deploymentId: INSTALLED_DEPLOYMENT });
  const switched = commits.filter(({ path }) => path.endsWith("/empty/"));
  assert.equal(switched.length > 0, true);
  assert.deepEqual(
    switched.filter(({ held }) => !held),
    [],
  );
});
