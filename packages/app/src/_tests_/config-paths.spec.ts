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

/** Walk a new account through the installation to the repository step. */
async function reachRepositoryStep(page: Page, label: string): Promise<void> {
  await signIn(page, freshEmail(label));
  await createWorkspace(page, `${label} Org`);
  await installApp(page);
  await atRepositoryStep(page);
}

/**
 * The offered paths under Config path: the buttons of the group that the
 * "Also found:" line names, so a reader who reaches one by Tab hears what it
 * is. Each button is named by its whole path.
 */
function offered(page: Page) {
  return page.getByRole("group", { name: "Also found:" }).getByRole("button");
}

test("a chosen repository fills Config path, offers the other paths, and creates with the field's path", async ({
  page,
}) => {
  await reachRepositoryStep(page, "config-paths");
  const configPath = page.getByLabel("Config path");
  await expect(configPath).toHaveValue("mokly.config.json");
  await expect(page.getByText("Also found:")).toHaveCount(0);

  await pickRepository(page);
  await expect(configPath).toHaveValue(web);
  await expect(page.getByText("Also found:", { exact: true })).toBeVisible();
  await expect(page.getByRole("group", { name: "Also found:" })).toBeVisible();
  await expect(offered(page)).toHaveText([emails, ui]);
  for (const path of [emails, ui])
    await expect(
      page.getByRole("button", { name: path, exact: true }),
    ).toBeVisible();

  // One press puts the path in the field, and the path it replaced is
  // offered in turn, in the order of the result.
  await offered(page).filter({ hasText: emails }).click();
  await expect(configPath).toHaveValue(emails);
  await expect(offered(page)).toHaveText([web, ui]);
  await offered(page).filter({ hasText: web }).click();
  await expect(configPath).toHaveValue(web);

  // While Create project's write runs, nothing in the block can change the
  // path it sends.
  const gate = requestGate();
  await page.route(
    (url) => /^\/v1\/workspaces\/[^/]+\/projects$/.test(url.pathname),
    async (route) => {
      if (route.request().method() === "POST") await gate.wait;
      await route.continue();
    },
  );
  const creation = page.waitForRequest(
    (request) =>
      request.method() === "POST" &&
      /\/v1\/workspaces\/[^/]+\/projects$/.test(request.url()),
  );
  await page.getByTestId("create-project").click();
  const sent = (await creation).postDataJSON() as { configPath: string };
  expect(sent.configPath).toBe(web);
  await expect(configPath).toBeDisabled();
  for (const path of [emails, ui])
    await expect(offered(page).filter({ hasText: path })).toBeDisabled();
  gate.release();
  await page.waitForURL((url) => /^\/[^/]+\/[^/]+\/setup$/.test(url.pathname));
  await page.unrouteAll();
});

test("a path the reader types survives a result that arrives later", async ({
  page,
}) => {
  await reachRepositoryStep(page, "config-paths-typed");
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

  // The field stays editable while the read runs.
  const configPath = page.getByLabel("Config path");
  await configPath.fill("custom/mokly.config.json");
  const answer = page.waitForResponse((response) =>
    isConfigPathsRead(new URL(response.url())),
  );
  gate.release();
  await answer;

  // The field the reader holds is not replaced, and every path is offered.
  await expect(offered(page)).toHaveText([web, emails, ui]);
  await expect(configPath).toHaveValue("custom/mokly.config.json");
  await page.unrouteAll();
});
