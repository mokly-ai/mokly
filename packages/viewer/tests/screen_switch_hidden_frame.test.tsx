/**
 * The picture of a frame that the canvas hides. The reader saw the frame's
 * first page. While the Frames filter hides the frame, its element loads a
 * second page. A switch to a screen whose view shows the frame again must
 * not show that second page, because the reader never saw it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { detailFileFixture } from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";
import { standbyShell } from "./standby_fixture.js";

const HOME = "product/browse/home";
const DETAILS = "product/browse/details";

test("a page that loads again in a hidden frame is no picture of a switch that shows the frame, although the reader saw the page before it", async (t) => {
  const shell = await standbyShell(t, {
    painted: false,
    updateUsage: false,
    viewport: "both",
    withheld: [HOME],
  });
  /** Answer both pages of Home, and let two animation frames pass. */
  const paintHome = async () => {
    await shell.step(() => {
      shell.mountOf(HOME).resolve();
      shell.mountOf(HOME, "mobile").resolve();
    });
    await shell.step(flush);
    await shell.nextFrame();
    await shell.nextFrame();
  };
  /** Move to an address of the shell's history, as Back and Forward do. */
  const visit = (address: string) =>
    shell.step(() => {
      window.history.pushState(null, "", address);
      window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
    });
  await paintHome();
  await visit(`/view/${HOME}/?viewport=desktop`);
  // The adapter takes no usage, so the detail loads each page again.
  const count = shell.mounts.length;
  await shell.step(() =>
    shell.source.detail(HOME).resolve(detailFileFixture({ path: HOME })),
  );
  await shell.step(flush);
  assert.equal(shell.mounts.length, count + 2);
  await paintHome();

  await visit(`/view/${DETAILS}/`);
  const pictures = (viewport: "desktop" | "mobile") =>
    shell
      .elements(viewport)
      .map((element) => element.classList.contains("mbk-frag-picture"));
  assert.deepEqual(pictures("desktop"), [true, false]);
  assert.deepEqual(pictures("mobile"), [false]);
});
