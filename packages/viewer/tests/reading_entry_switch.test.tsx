/**
 * The reading stage of a page or a Markdown document belongs to its entry.
 * A switch to another page or document removes the element of the earlier
 * page at once, so the earlier page never shows under the new title, also
 * while the next page loads and in a replaced delivery. A load of the same
 * entry, such as a fragment change, keeps its element.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { flush } from "./data_fakes.js";
import { heldAdapter, renderSwitchShell } from "./screen_switch_fixture.js";

const DOCUMENTS = "https://catalogue.test/static/mokly-generated";
const GUIDE = `${DOCUMENTS}/guide/index.html`;
const PRODUCT = `${DOCUMENTS}/product/index.html`;

/**
 * The shell on the Guide page, whose page has loaded. The shell holds the
 * detail of the Product overview only when `held`.
 */
async function guideShell(
  t: TestContext,
  { held = false, staticCatalogue = false } = {},
) {
  const { adapter, mounts } = heldAdapter();
  const shell = await renderSwitchShell(t, {
    adapter,
    path: "guide",
    staticCatalogue,
    withheld: held ? [] : ["product"],
  });
  await shell.step(() =>
    mounts.findLast(({ url }) => url === GUIDE)!.resolve(),
  );
  const elements = () => [
    ...shell.container.querySelectorAll<HTMLIFrameElement>(
      "[data-mokly-stage] iframe",
    ),
  ];
  const [guide] = elements();
  assert.ok(guide);
  assert.equal(guide.getAttribute("src"), GUIDE);
  /** Each element of the stage, with its title and the page it shows. */
  const shown = () =>
    elements().map((element) => ({
      earlier: element === guide,
      page: mounts.findLast((mount) => mount.frame === element)?.url ?? null,
      src: element.getAttribute("src"),
      title: element.title,
    }));
  const guideMount = mounts.find(({ url }) => url === GUIDE)!;
  return { ...shell, guide, guideMount, mounts, shown };
}

for (const held of [false, true])
  test(`a switch to another document removes the earlier page's element while the next page loads, with ${held ? "a held" : "no"} detail`, async (t) => {
    const shell = await guideShell(t, { held });
    await shell.go("/view/product/");
    assert.equal(shell.guide.isConnected, false);
    assert.equal(shell.guideMount.disposed, true);
    assert.deepEqual(shell.shown(), [
      {
        earlier: false,
        page: PRODUCT,
        src: PRODUCT,
        title: "Product overview",
      },
    ]);
  });

test("a switch to another document in a replaced delivery shows no element of the earlier page", async (t) => {
  const shell = await guideShell(t, { staticCatalogue: true });
  await shell.go("/view/product/");
  // While the deployment check runs, no element shows the earlier page.
  assert.equal(shell.guide.isConnected, false);
  assert.ok(shell.shown().every(({ src }) => src !== GUIDE));
  await shell.step(() =>
    shell.source
      .deployment()
      .resolve({ schemaVersion: 1, deploymentId: "1".repeat(64) }),
  );
  await shell.step(flush);
  assert.equal(shell.source.deploymentChanges, 1);
  assert.equal(shell.guide.isConnected, false);
  assert.equal(shell.guideMount.disposed, true);
  assert.ok(
    shell.shown().every(({ page, src }) => src !== GUIDE && page !== GUIDE),
  );
});

test("a fragment change of the same page keeps the page's element", async (t) => {
  const shell = await guideShell(t);
  await shell.step(() => {
    window.history.pushState(null, "", "/view/guide/?fragment=intro");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  assert.equal(shell.guide.isConnected, true);
  assert.deepEqual(
    shell.shown().map(({ earlier }) => earlier),
    [true],
  );
});
