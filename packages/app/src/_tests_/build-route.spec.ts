import { write } from "./build-double";
import { buildScenario } from "./build-scenario";
import { stateDocumentViolations } from "./document-policy";
import { expect, open, test } from "./harness";
import { build, buildId } from "./viewer/build-fixtures";
import { publicationReference } from "./viewer/support";

/**
 * The build address itself: an unknown or unreadable build, the one screen it
 * is, and its UUID permalink. Builds in History and the switcher are rows of
 * the shared build state table, which `build-states.spec.ts` and
 * `build-states-mobile.spec.ts` run on both surfaces.
 */

test("an unknown build is unavailable and a failed read can be repeated", async ({
  page,
}) => {
  const scenario = await buildScenario(page, "build-unknown");
  const { double, projectId } = scenario;
  await open(page, scenario.buildAt(buildId(220)));
  await expect(page.getByText("This build is unavailable")).toBeVisible();
  await expect(publicationReference(page)).toHaveText("This build");
  await expect(page.locator(".fo-top-state")).toContainText(
    "Build unavailable",
  );
  await page.getByTestId("stage-choose-publication").click();
  await expect(page.getByTestId("viewer-panel-switcher")).toBeVisible();

  const id = buildId(221);
  double.builds.set(id, build({ id, projectId }));
  double.failBuild = "unavailable";
  await open(page, scenario.buildAt(id));
  await expect(page.getByText("This build couldn’t load")).toBeVisible();
  await expect(page.locator(".fo-top-state")).toContainText(
    "Build couldn’t load",
  );
  double.failBuild = undefined;
  await page.getByTestId("stage-retry").click();
  await expect(
    page.getByRole("heading", { name: "Publishing this branch" }),
  ).toBeVisible();
});

test("a build address is one screen and carries no viewer selection", async ({
  page,
}) => {
  const scenario = await buildScenario(page, "build-policy");
  const { double, projectId } = scenario;
  const id = buildId(240);
  double.builds.set(id, build({ id, projectId }));
  write(double, id, [{ text: "Fetching origin\n" }]);
  await open(
    page,
    scenario.buildAt(id) + "?view=changes&catalogueScreen=home&panel=history",
  );
  // The selection keys name nothing here, so the route corrects them away and
  // keeps the panel the address asked for.
  await page.waitForURL(
    (url) =>
      url.pathname === scenario.buildAt(id) && url.search === "?panel=history",
  );
  await expect(page.getByTestId("viewer-panel-history")).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("main")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.locator("a.skip-link")).toHaveAttribute("href", "#main");
  await expect(
    page.getByRole("heading", { level: 2, name: "Publishing this branch" }),
  ).toBeVisible();
  await expect(page.getByRole("list", { name: "Steps" })).toBeVisible();
  // The output is a named region a keyboard reader can reach and scroll.
  const output = page.getByRole("region", { name: "Output" });
  await expect(output).toContainText("Fetching origin");
  await output.focus();
  await expect(output).toBeFocused();
  expect(await page.evaluate(stateDocumentViolations)).toEqual([]);
});

test("a working build's time counts on and an ended build's time stays", async ({
  page,
}) => {
  const scenario = await buildScenario(page, "build-time");
  const { double, projectId } = scenario;
  const running = buildId(250);
  double.builds.set(running, build({ id: running, projectId }));
  // The fixture build started at 16:30:05. The clock pauses at 1:42 into it
  // before the page opens, so a slow load cannot move the time on.
  await page.clock.install({ time: new Date("2026-09-15T16:31:00Z") });
  await page.clock.pauseAt(new Date("2026-09-15T16:31:47Z"));
  await open(page, scenario.buildAt(running));
  const time = page.locator(".fo-build-reference time");
  await expect(time).toHaveText("1:42");
  await expect(time).toHaveAttribute("datetime", "PT102S");
  await page.clock.runFor(2_000);
  await expect(time).toHaveText("1:44");

  const published = buildId(251);
  double.builds.set(
    published,
    build({
      id: published,
      projectId,
      state: "published",
      step: "publish",
      finishedAt: "2026-09-15T16:32:19Z",
      canCancel: false,
    }),
  );
  await open(page, scenario.buildAt(published));
  await expect(
    page.getByRole("heading", { name: "Published this branch" }),
  ).toBeVisible();
  await expect(time).toHaveText("2:14");
  await page.clock.runFor(5_000);
  await expect(time).toHaveText("2:14");

  const queued = buildId(252);
  double.builds.set(
    queued,
    build({
      id: queued,
      projectId,
      state: "queued",
      step: null,
      startedAt: null,
    }),
  );
  await open(page, scenario.buildAt(queued));
  await expect(page.locator(".fo-build-line")).toHaveText("Waiting to start.");
  await expect(time).toHaveCount(0);
});
