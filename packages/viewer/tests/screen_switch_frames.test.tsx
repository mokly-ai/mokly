/**
 * A switch between two current screens keeps the stage and each frame's
 * `<iframe>` element, and loads the new screen's page in that element. This
 * holds with comparisons and without, for a variant, and through Back and
 * Forward. A switch to a component gives new elements. While the new page
 * loads, the element shows the old page, and the frame is late one second
 * after the last switch.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { LATE_FRAME_DELAY_MS } from "../src/shell/frame_late.js";

import { flush } from "./data_fakes.js";
import { heldAdapter, renderSwitchShell } from "./screen_switch_fixture.js";

const DOCUMENTS = "https://catalogue.test/static/mokly-generated";

/** The desktop document of the entry at `path`. */
const desktop = (path: string) => `${DOCUMENTS}/${path}/index.desktop.html`;

for (const comparisons of [true, false])
  test(`a switch between screens keeps each frame's element and loads the new page in it, ${comparisons ? "with" : "without"} comparisons`, async (t) => {
    const shell = await renderSwitchShell(t, { comparisons });
    const elements = [shell.frame("desktop"), shell.frame("mobile")];
    assert.equal(elements.includes(null), false);
    const kept = () =>
      [shell.frame("desktop"), shell.frame("mobile")].map(
        (frame, at) => frame === elements[at],
      );
    assert.equal(
      shell.documentOf(elements[0]!),
      desktop("product/browse/home"),
    );

    for (const [move, path] of [
      [
        () => shell.go("/view/product/browse/details/"),
        "product/browse/details",
      ],
      [shell.back, "product/browse/home"],
      [shell.forward, "product/browse/details"],
      [shell.back, "product/browse/home"],
      [
        () => shell.go("/view/product/browse/home/empty/"),
        "product/browse/home/empty",
      ],
    ] as const) {
      await move();
      assert.equal(window.location.pathname, `/view/${path}/`);
      assert.deepEqual(kept(), [true, true], path);
      assert.equal(shell.documentOf(elements[0]!), desktop(path));
    }

    await shell.go("/view/components/action/");
    assert.deepEqual(kept(), [false, false]);
    assert.equal(shell.documentOf(shell.frame()), desktop("components/action"));
  });

test("a screen whose Changes tab shows keeps its frames' elements at a switch to a screen without changes and back", async (t) => {
  const shell = await renderSwitchShell(t);
  await shell.press('[data-panel-tab="changes"]');
  const element = shell.frame();
  assert.ok(element);
  await shell.go("/view/product/browse/details/");
  assert.equal(shell.frame() === element, true);
  assert.equal(shell.documentOf(element), desktop("product/browse/details"));
  await shell.back();
  assert.equal(shell.frame() === element, true);
  assert.equal(shell.documentOf(element), desktop("product/browse/home"));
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

test("a frame keeps the old page while the new one loads, is late one second after the last switch, and a page of a skipped screen never counts", async (t) => {
  const { adapter, mounts } = heldAdapter();
  // Whether the desktop frame takes no input, at each commit of the shell.
  const commits: { held: boolean; path: string }[] = [];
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
  await resolve("product/browse/home");
  await shell.step(flush);
  const element = shell.frame();
  assert.equal(late(), null);

  await shell.go("/view/product/browse/home/empty/");
  assert.equal(shell.frame() === element, true);
  // From the switch's first commit on, the frame takes no input.
  const switched = commits.filter(({ path }) => path.endsWith("/empty/"));
  assert.equal(switched.length > 0, true);
  assert.deepEqual(
    switched.filter(({ held }) => !held),
    [],
  );
  await tick(LATE_FRAME_DELAY_MS - 1);
  assert.equal(late(), null);
  await shell.go("/view/product/browse/details/");
  assert.equal(shell.frame() === element, true);
  await tick(LATE_FRAME_DELAY_MS - 1);
  assert.equal(late(), null);
  await tick(1);
  assert.equal(late(), "kept");

  // The page of Empty, which the reader left, arrives late and never counts.
  await resolve("product/browse/home/empty");
  assert.equal(late(), "kept");
  assert.equal(
    figure().querySelector(".mbk-canvas-frame-late")?.textContent,
    "Loading…",
  );
  await resolve("product/browse/details");
  assert.equal(late(), null);
  assert.equal(shell.frame() === element, true);
  assert.equal(
    mounts.findLast(({ frame }) => frame === element)?.url,
    desktop("product/browse/details"),
  );
});
