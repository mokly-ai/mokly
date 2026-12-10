import type { Page } from "@playwright/test";

import { installApp } from "./github-installation";
import { expect, freshEmail, signIn, test } from "./harness";
import { pickRepository, recordedConfigPaths } from "./project-setup";
import { requestGate } from "./readable-addresses-support";
import { atRepositoryStep, createWorkspace } from "./setup-walks";

const [web, emails, ui] = recordedConfigPaths;

/** The repository step's config paths read, by its address. */
function isConfigPathsRead(url: URL): boolean {
  return /^\/v1\/github\/repositories\/[^/]+\/config-paths$/.test(url.pathname);
}

/** The project create, which a test holds to see the step while it runs. */
function isProjectCreate(url: URL): boolean {
  return /^\/v1\/workspaces\/[^/]+\/projects$/.test(url.pathname);
}

/** Walk a new account through the installation to the repository step. */
async function reachRepositoryStep(page: Page, label: string): Promise<void> {
  await signIn(page, freshEmail(label));
  await createWorkspace(page, `${label} Org`);
  await installApp(page);
  await atRepositoryStep(page);
}

/**
 * Hold the real config paths read until `release`, and pick the installed
 * repository, so the test sees the step while the read runs. `answered`
 * resolves once the held answer has reached the page.
 */
async function pickWithHeldRead(page: Page) {
  const gate = requestGate();
  await page.route(isConfigPathsRead, async (route) => {
    await gate.wait;
    await route.continue();
  });
  const read = page.waitForRequest((request) =>
    isConfigPathsRead(new URL(request.url())),
  );
  await pickRepository(page);
  await read;
  const answered = page.waitForResponse((response) =>
    isConfigPathsRead(new URL(response.url())),
  );
  return { release: gate.release, answered };
}

/** The found paths: the buttons of the group that the "Found:" line names. */
function found(page: Page) {
  return page.getByRole("group", { name: "Found:" }).getByRole("button");
}

/** The found path named `path`, by its whole path. */
function foundPath(page: Page, path: string) {
  return page.getByRole("button", { name: path, exact: true });
}

/** Which found paths are pressed, in the order of the row. */
async function expectPressed(page: Page, pressed: string | undefined) {
  await expect(found(page)).toHaveText([web, emails, ui]);
  for (const path of [web, emails, ui])
    await expect(foundPath(page, path)).toHaveAttribute(
      "aria-pressed",
      String(path === pressed),
    );
}

test("a chosen repository waits for its read, fills Config path, and creates with the pressed path", async ({
  page,
}) => {
  await reachRepositoryStep(page, "config-paths");
  const configPath = page.getByLabel("Config path");
  const create = page.getByTestId("create-project");
  await expect(configPath).not.toHaveAccessibleDescription(
    "Finding config files",
  );
  await expect(page.getByText("Found:")).toHaveCount(0);

  // While the read runs, the field stays editable with the loader, and the
  // step sends nothing until the reader can see the path.
  const held = await pickWithHeldRead(page);
  await expect(configPath).toHaveAccessibleDescription("Finding config files");
  await expect(configPath).toBeEditable();
  await expect(configPath).toHaveValue("mokly.config.json");
  await expect(create).toBeDisabled();
  held.release();
  await held.answered;
  await expect(configPath).toHaveValue(web);
  await expect(configPath).not.toHaveAccessibleDescription(
    "Finding config files",
  );
  await expect(create).toBeEnabled();
  await expectPressed(page, web);

  // A press fills the field and moves the pressed state; the row keeps its
  // controls, so the pressed one keeps focus. A press on it again does nothing.
  await foundPath(page, emails).click();
  await expect(configPath).toHaveValue(emails);
  await expectPressed(page, emails);
  await expect(foundPath(page, emails)).toBeFocused();
  await foundPath(page, emails).click();
  await expect(configPath).toHaveValue(emails);
  await foundPath(page, web).click();
  await expect(configPath).toHaveValue(web);

  // While Create project's write runs, nothing in the block can change the
  // path it sends.
  const gate = requestGate();
  await page.route(isProjectCreate, async (route) => {
    if (route.request().method() === "POST") await gate.wait;
    await route.continue();
  });
  const creation = page.waitForRequest(
    (request) =>
      request.method() === "POST" && isProjectCreate(new URL(request.url())),
  );
  await create.click();
  const sent = (await creation).postDataJSON() as { configPath: string };
  expect(sent.configPath).toBe(web);
  await expect(configPath).toBeDisabled();
  for (const path of [web, emails, ui])
    await expect(foundPath(page, path)).toBeDisabled();
  gate.release();
  await page.waitForURL((url) => /^\/[^/]+\/[^/]+\/setup$/.test(url.pathname));
  await page.unrouteAll();
});

test("a path the reader types survives a result that arrives later", async ({
  page,
}) => {
  await reachRepositoryStep(page, "config-paths-typed");
  const held = await pickWithHeldRead(page);
  const configPath = page.getByLabel("Config path");
  await configPath.fill("custom/mokly.config.json");
  held.release();
  await held.answered;

  // The answer lands while the reader is in the field they typed in: it does
  // not replace their path, and no found path is pressed.
  await expectPressed(page, undefined);
  await expect(configPath).toHaveValue("custom/mokly.config.json");
  await page.unrouteAll();
});

test("an answer that lands while Config path has focus fills it when the reader presses Create project", async ({
  page,
}) => {
  await reachRepositoryStep(page, "config-paths-focus");
  const held = await pickWithHeldRead(page);
  const configPath = page.getByLabel("Config path");
  await configPath.focus();
  held.release();
  await held.answered;

  // The row shows at once with nothing pressed, and the field keeps its text
  // while the reader is in it.
  await expectPressed(page, undefined);
  await expect(configPath).toBeFocused();
  await expect(configPath).toHaveValue("mokly.config.json");

  // A mouse press on Create project takes focus from the field first, so the
  // waiting path fills it before the press sends it.
  const gate = requestGate();
  await page.route(isProjectCreate, async (route) => {
    if (route.request().method() === "POST") await gate.wait;
    await route.continue();
  });
  const creation = page.waitForRequest(
    (request) =>
      request.method() === "POST" && isProjectCreate(new URL(request.url())),
  );
  await page.getByTestId("create-project").click();
  const sent = (await creation).postDataJSON() as { configPath: string };
  expect(sent.configPath).toBe(web);
  await expect(configPath).toHaveValue(web);
  await expectPressed(page, web);
  gate.release();
  await page.waitForURL((url) => /^\/[^/]+\/[^/]+\/setup$/.test(url.pathname));
  await page.unrouteAll();
});
