import type { Page } from "@playwright/test";

import { projectQueryPathFor } from "../addresses";
import { expect, freshEmail, openDialog, signIn, test } from "../harness";
import { apiOrigin } from "../origins";
import { createProject } from "../project-setup";

import { chooseRevoke, makeKey, rowMenu } from "./keys";

/** The body of the next personal key creation that the page sends. */
function createdKey(page: Page) {
  return page
    .waitForRequest(
      (request) =>
        request.method() === "POST" &&
        request.url() === apiOrigin + "/v1/account/api-keys",
    )
    .then((request) => request.postDataJSON() as unknown);
}

/** One key's row in the list of active keys. */
function keyRow(page: Page, name: string) {
  return page.locator(".fo-note").filter({ hasText: name });
}

/** What the CLI asks for, which a personal key starts with. */
const cliScopes = ["projects:read", "publications:read", "publish"];

test("a personal key reaches every project, or only the ones its creator chose", async ({
  page,
}) => {
  await signIn(page, freshEmail("personal-keys"));
  const projectId = await createProject(page, "Personal Keys Org");
  const projectName = await page.evaluate(
    async ([origin, id]) => {
      const answer = await fetch(`${origin}/v1/projects/${id}`, {
        credentials: "include",
      });
      return ((await answer.json()) as { name: string }).name;
    },
    [apiOrigin, projectId] as const,
  );
  await openDialog(
    page,
    await projectQueryPathFor(page, projectId, "settings=personal-keys"),
  );
  await expect(page.getByText("Create a personal API key")).toBeVisible();

  // With no project chosen, the key carries no list, so it reaches every one.
  let sent = createdKey(page);
  await makeKey(page, "Every project");
  expect(await sent).toEqual({
    name: "Every project",
    scopes: cliScopes,
    expiresIn: "90-days",
  });
  await page.getByTestId("key-done").click();

  sent = createdKey(page);
  await page.getByTestId("new-key").click();
  await page.getByLabel("Key name").fill("One project");
  await page.getByLabel("Project access").click();
  await page.getByRole("option", { name: projectName }).click();
  await page.getByTestId("create-key").click();
  expect(await sent).toEqual({
    name: "One project",
    scopes: cliScopes,
    expiresIn: "90-days",
    projectIds: [projectId],
  });
  await page.getByTestId("key-done").click();
  await expect(keyRow(page, "One project")).toContainText(
    projectName + " only",
  );
  await expect(keyRow(page, "Every project")).not.toContainText(" only");

  await chooseRevoke(page, "One project");
  await page.getByRole("button", { name: "Revoke key" }).click();
  await expect(rowMenu(page, "One project")).toHaveCount(0);
  await expect(rowMenu(page, "Every project")).toBeVisible();
});
