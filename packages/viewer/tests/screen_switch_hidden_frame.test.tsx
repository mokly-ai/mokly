/**
 * The picture of a frame that the canvas hides. The reader saw the frame's
 * first page. While the Frames filter hides the frame, its element mounts
 * again. When that mount loads a second page, a switch to a screen whose view
 * shows the frame again must not show that page, because the reader never saw
 * it. When the mount keeps the document, as a same-origin mount of another
 * fragment does, the reader saw the page, so it stays in view.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { detailFileFixture } from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";
import { standbyShell } from "./standby_fixture.js";

const HOME = "product/browse/home";
const DETAILS = "product/browse/details";

/** The pictures of both frames after a second mount of the hidden one. */
async function picturesAfterHiddenMount(
  t: TestContext,
  mountsOn: "a new document" | "the same document",
) {
  const shell = await standbyShell(t, {
    painted: false,
    updateUsage: false,
    viewport: "both",
    withheld: [HOME],
  });
  /**
   * Answer both pages of Home, each with its document, and let two animation
   * frames pass.
   */
  const paintHome = async (documents: Record<string, object>) => {
    for (const viewport of ["desktop", "mobile"] as const)
      Object.defineProperty(
        shell.mountOf(HOME, viewport).frame,
        "contentDocument",
        {
          configurable: true,
          value: documents[viewport],
        },
      );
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
  const first = { desktop: {}, mobile: {} };
  await paintHome(first);
  await visit(`/view/${HOME}/?viewport=desktop`);
  // The adapter takes no usage, so the detail loads each page again.
  const count = shell.mounts.length;
  await shell.step(() =>
    shell.source.detail(HOME).resolve(detailFileFixture({ path: HOME })),
  );
  await shell.step(flush);
  assert.equal(shell.mounts.length, count + 2);
  await paintHome(
    mountsOn === "the same document" ? first : { desktop: {}, mobile: {} },
  );

  await visit(`/view/${DETAILS}/`);
  const pictures = (viewport: "desktop" | "mobile") =>
    shell
      .elements(viewport)
      .map((element) => element.classList.contains("mbk-frag-picture"));
  return { desktop: pictures("desktop"), mobile: pictures("mobile") };
}

test("a page that loads again in a hidden frame is no picture of a switch that shows the frame, although the reader saw the page before it", async (t) => {
  assert.deepEqual(await picturesAfterHiddenMount(t, "a new document"), {
    desktop: [true, false],
    mobile: [false],
  });
});

test("a seen page that a new mount keeps in a hidden frame is the picture of a switch that shows the frame", async (t) => {
  assert.deepEqual(await picturesAfterHiddenMount(t, "the same document"), {
    desktop: [true, false],
    mobile: [true, false],
  });
});
