/**
 * A switch between two current screens keeps the stage and each frame. The
 * new screen's page loads in a new `<iframe>` element behind the old page's
 * element, which stays in place as a picture until the new page is ready
 * and two animation frames have passed. This holds with comparisons and
 * without, for a variant, and through Back and Forward. A frame holds at most
 * two elements, a failed page drops the picture, and a switch to a component
 * gives new frames with no picture.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { assertSameElement } from "../../../tests/helpers/dom_assertions.js";
import { LATE_FRAME_DELAY_MS } from "../src/shell/frame_late.js";

import { flush } from "./data_fakes.js";
import { heldAdapter, renderSwitchShell } from "./screen_switch_fixture.js";

const DOCUMENTS = "https://catalogue.test/static/mokly-generated";
const HOME = "product/browse/home";
const DETAILS = "product/browse/details";
const EMPTY = "product/browse/home/empty";

/** The desktop document of the entry at `path`. */
const desktop = (path: string) => `${DOCUMENTS}/${path}/index.desktop.html`;

/** The shell with held mounts and held animation frames. */
async function heldShell(
  t: Parameters<typeof renderSwitchShell>[0],
  options: { comparisons?: boolean; fakeTimers?: boolean } = {},
) {
  const { adapter, mounts } = heldAdapter();
  const shell = await renderSwitchShell(t, {
    adapter,
    animationFrames: true,
    ...options,
  });
  /** Answer the mount of the desktop page of `path`. */
  const resolve = (path: string) =>
    shell.step(() => {
      const mount = mounts.findLast(({ url }) => url === desktop(path));
      if (!mount) throw new Error(`No mount of ${path}`);
      mount.resolve();
    });
  /** Answer the page of `path`, and let two animation frames pass. */
  const paint = async (path: string) => {
    await resolve(path);
    await shell.step(flush);
    await shell.nextFrame();
    await shell.nextFrame();
  };
  await paint(HOME);
  /** The document that the newest mount on `frame` loads. */
  const documentOf = (frame: HTMLIFrameElement | null) =>
    mounts.findLast((mount) => mount.frame === frame)?.url ?? null;
  return { ...shell, documentOf, mounts, paint, resolve };
}

/** Whether `element` is a picture only: no input, no name, no state. */
function isPicture(element: HTMLIFrameElement): boolean {
  return (
    element.getAttribute("aria-hidden") === "true" &&
    element.hasAttribute("inert") &&
    element.tabIndex === -1 &&
    !element.hasAttribute("title") &&
    !element.hasAttribute("aria-busy") &&
    element.getAttributeNames().every((name) => !name.startsWith("data-"))
  );
}

for (const comparisons of [true, false])
  test(`a switch between screens loads the new page in a new element behind the old page's picture, which goes once the new page is ready and painted, ${comparisons ? "with" : "without"} comparisons`, async (t) => {
    const shell = await heldShell(t, { comparisons });
    for (const [move, path] of [
      [() => shell.go(`/view/${DETAILS}/`), DETAILS],
      [shell.back, HOME],
      [shell.forward, DETAILS],
      [shell.back, HOME],
      [() => shell.go(`/view/${EMPTY}/`), EMPTY],
    ] as const) {
      const old = shell.frame();
      assert.ok(old);
      const oldSource = old.getAttribute("src");
      await move();
      assert.equal(window.location.pathname, `/view/${path}/`);
      const live = shell.frame();
      assert.ok(live);
      assert.equal(live === old, false, path);
      assert.deepEqual(
        shell.elements().map((element) => element === old),
        [true, false],
        path,
      );
      assert.equal(isPicture(old), true, path);
      assert.equal(old.getAttribute("src"), oldSource);
      assert.equal(
        shell.mounts.findLast(({ frame }) => frame === old)?.disposed,
        true,
      );
      assert.equal(shell.documentOf(live), desktop(path));

      await shell.resolve(path);
      await shell.step(flush);
      assert.equal(old.isConnected, true, `${path}: ready, not painted`);
      await shell.nextFrame();
      assert.equal(old.isConnected, true, `${path}: one frame`);
      await shell.nextFrame();
      assert.equal(old.isConnected, false, `${path}: painted`);
      assert.deepEqual(
        shell.elements().map((element) => element === live),
        [true],
      );
    }

    await shell.go("/view/components/action/");
    assertSameElement(
      shell.container.querySelector("[data-mokly-stage] .mbk-frag-picture"),
      null,
    );
  });

test("at a second switch before the new page paints, the page that still loads goes and the last painted page stays the picture", async (t) => {
  const shell = await heldShell(t);
  const home = shell.frame()!;
  await shell.go(`/view/${EMPTY}/`);
  const empty = shell.frame()!;
  // Ready, but not painted yet: the page of Empty does not become the picture.
  await shell.resolve(EMPTY);
  await shell.go(`/view/${DETAILS}/`);
  const details = shell.frame()!;
  assert.equal(empty.isConnected, false);
  assert.deepEqual(
    shell.elements().map((element) => [element === home, element === details]),
    [
      [true, false],
      [false, true],
    ],
  );
  await shell.paint(DETAILS);
  assert.deepEqual(shell.elements().length, 1);

  // A page that painted before the next switch is the picture.
  await shell.go(`/view/${HOME}/`);
  await shell.paint(HOME);
  const painted = shell.frame()!;
  await shell.go(`/view/${DETAILS}/`);
  assert.deepEqual(
    shell.elements().map((element) => element === painted),
    [true, false],
  );
  assert.equal(isPicture(painted), true);
});

test("a screen with a Changes section keeps its old page's element in place at a switch to a screen without changes and back", async (t) => {
  const shell = await heldShell(t);
  const section = () =>
    shell.container.querySelector('[data-inspect-section="changes"]');
  assert.ok(section());
  const home = shell.frame()!;
  await shell.go(`/view/${DETAILS}/`);
  assert.equal(section(), null);
  assert.equal(home.isConnected && isPicture(home), true);
  assert.equal(shell.documentOf(shell.frame()), desktop(DETAILS));
  await shell.paint(DETAILS);
  const details = shell.frame()!;
  await shell.back();
  assert.equal(details.isConnected && isPicture(details), true);
  assert.equal(shell.documentOf(shell.frame()), desktop(HOME));
});

test("a new page that fails drops the picture at once and shows the error note, and Try again starts empty", async (t) => {
  const shell = await heldShell(t);
  const home = shell.frame()!;
  await shell.go(`/view/${DETAILS}/`);
  await shell.step(() =>
    shell.mounts
      .findLast(({ url }) => url === desktop(DETAILS))!
      .reject(new Error("failed")),
  );
  await shell.step(flush);
  assert.equal(home.isConnected, false);
  assert.equal(shell.elements().length, 1);
  const figure = shell.container.querySelector(
    '[data-mokly-stage] figure[data-canvas-frame="desktop"]',
  )!;
  assert.match(figure.textContent ?? "", /This preview could not be loaded\./u);
  await shell.press(
    '[data-mokly-stage] figure[data-canvas-frame="desktop"] .mbk-frame-error button',
  );
  assert.equal(shell.elements().length, 1);
  assertSameElement(
    shell.container.querySelector("[data-mokly-stage] .mbk-frag-picture"),
    null,
  );
});

test("a switch to a component removes both elements of a frame", async (t) => {
  const shell = await heldShell(t);
  const home = shell.frame()!;
  await shell.go(`/view/${DETAILS}/`);
  const details = shell.frame()!;
  await shell.go("/view/components/action/");
  assert.equal(home.isConnected, false);
  assert.equal(details.isConnected, false);
});

test("without comparisons, the stage's comparison wrapper takes no focus and shows no state", async (t) => {
  const shell = await renderSwitchShell(t, { comparisons: false });
  const wrapper =
    shell.container.querySelector<HTMLElement>("[data-diff-screen]");
  assert.ok(wrapper);
  assert.equal(wrapper.hasAttribute("tabindex"), false);
  assert.equal(wrapper.hasAttribute("aria-busy"), false);
  assert.equal(
    wrapper.querySelector(".mbk-canvas-compare-state") === null,
    true,
  );
});

test("a frame keeps the old page's picture while the new one loads, is late one second after the last switch, and a page of a skipped screen never counts", async (t) => {
  // Whether the desktop frame takes no input, at each commit of the shell.
  const commits: { held: boolean; path: string }[] = [];
  const { adapter, mounts } = heldAdapter();
  const shell = await renderSwitchShell(t, {
    adapter,
    fakeTimers: true,
    onCommit: () =>
      commits.push({
        held:
          document.querySelector(
            '[data-mokly-stage] figure[data-canvas-frame="desktop"] [data-canvas-held]',
          ) !== null,
        path: window.location.pathname,
      }),
  });
  const figure = () =>
    shell.container.querySelector<HTMLElement>(
      '[data-mokly-stage] figure[data-canvas-frame="desktop"]',
    )!;
  const late = () => figure().dataset.late ?? null;
  const tick = (ms: number) => shell.step(() => t.mock.timers.tick(ms));
  const resolve = (path: string) =>
    shell.step(() => {
      const mount = mounts.findLast(({ url }) => url === desktop(path));
      if (!mount) throw new Error(`No mount of ${path}`);
      mount.resolve();
    });
  await resolve(HOME);
  await shell.step(flush);
  const home = shell.frame();
  assert.equal(late(), null);

  await shell.go(`/view/${EMPTY}/`);
  assert.equal(home?.isConnected, true);
  // From the switch's first commit on, the frame takes no input.
  const switched = commits.filter(({ path }) => path.endsWith("/empty/"));
  assert.equal(switched.length > 0, true);
  assert.deepEqual(
    switched.filter(({ held }) => !held),
    [],
  );
  await tick(LATE_FRAME_DELAY_MS - 1);
  assert.equal(late(), null);
  await shell.go(`/view/${DETAILS}/`);
  await tick(LATE_FRAME_DELAY_MS - 1);
  assert.equal(late(), null);
  await tick(1);
  assert.equal(late(), "kept");
  assert.equal(home?.isConnected, true);

  // The page of Empty, which the reader left, arrives late and never counts.
  await resolve(EMPTY);
  assert.equal(late(), "kept");
  assert.equal(
    figure().querySelector(".mbk-canvas-frame-late")?.textContent,
    "Loading…",
  );
  await resolve(DETAILS);
  assert.equal(late(), null);
  assert.equal(
    mounts.findLast(({ frame }) => frame === shell.frame())?.url,
    desktop(DETAILS),
  );
});
