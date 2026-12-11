import type { Page } from "@playwright/test";

import { projectQueryPathFor } from "../addresses";
import { countRequests, failWith } from "../api-responses";
import { expect, freshEmail, openDialog, signIn, test } from "../harness";
import { createProject } from "../project-setup";

import { chooseRevoke, makeKey, rowMenu } from "./keys";

/** Open the project API keys pane of a new project, as its owner. */
async function keysPane(page: Page, label: string): Promise<string> {
  await signIn(page, freshEmail(label));
  const projectId = await createProject(page, `${label} Org`);
  await openDialog(
    page,
    await projectQueryPathFor(page, projectId, "settings=project-keys"),
  );
  return projectId;
}

/** The body of the next key creation that the page sends for one project. */
function createdKey(page: Page, projectId: string) {
  return page
    .waitForRequest(
      (request) =>
        request.method() === "POST" &&
        new URL(request.url()).pathname ===
          `/v1/projects/${projectId}/api-keys`,
    )
    .then((request) => request.postDataJSON() as unknown);
}

/** One key's row in the list of active keys. */
function keyRow(page: Page, name: string) {
  return page.locator(".fo-note").filter({ hasText: name });
}

test("a project key is created, revealed once and revoked behind a confirmation", async ({
  page,
}) => {
  const projectId = await keysPane(page, "project-key");
  await expect(page.getByText("Create a project API key")).toBeVisible();
  const sent = createdKey(page, projectId);
  await makeKey(page, "GitHub Actions");
  // A project key starts as the publishing key that CI needs, for 90 days.
  expect(await sent).toEqual({
    name: "GitHub Actions",
    scopes: ["publish"],
    expiresIn: "90-days",
  });
  const secret = page.locator(".fo-secret");
  await expect(secret).toHaveText(/^mkc_[0-9a-f]{64}$/);
  // The one render of the secret is closed only by its own Done.
  await page.keyboard.press("Escape");
  await page.mouse.click(10, 10);
  await expect(secret).toBeVisible();
  await page.getByTestId("key-done").click();
  await expect(page.locator(".fo-secret")).toHaveCount(0);
  const row = keyRow(page, "GitHub Actions");
  await expect(row.locator(".mono-value")).toHaveText(/^mkc_[0-9a-f]{8}…$/);
  await expect(row).toContainText("Publications: publish");
  await expect(row).toContainText("Not used yet");
  await page.reload();
  await expect(page.locator(".fo-secret")).toHaveCount(0);
  await chooseRevoke(page, "GitHub Actions");
  await expect(
    page.getByText("Anything that uses this key stops working."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Revoke key" }).click();
  // A revoked key leaves the list of active keys.
  await expect(page.getByText("Create a project API key")).toBeVisible();
  await expect(rowMenu(page, "GitHub Actions")).toHaveCount(0);
});

test("a project key holds the access and the end that its creator chose", async ({
  page,
}) => {
  const projectId = await keysPane(page, "key-access");
  await page.getByTestId("new-key").click();
  await page.getByLabel("Key name").fill("Release workflow");
  await page.getByLabel("Publications", { exact: true }).click();
  await page.getByRole("option", { name: "Read and publish" }).click();
  await page.getByLabel("Builds", { exact: true }).click();
  await page.getByRole("option", { name: "Read and write" }).click();
  await page.getByLabel("Expires", { exact: true }).click();
  await page.getByRole("option", { name: "Never" }).click();
  const sent = createdKey(page, projectId);
  await page.getByTestId("create-key").click();
  expect(await sent).toEqual({
    name: "Release workflow",
    scopes: ["publications:read", "publish", "builds:read", "builds:write"],
    expiresIn: "never",
  });
  await page.getByTestId("key-done").click();
  const row = keyRow(page, "Release workflow");
  await expect(row).toContainText(
    "Publications: read and publish · Builds: read and write",
  );
  await expect(row).toContainText("Never expires · Not used yet");
});

test("a failed key revoke says so and offers one retry", async ({ page }) => {
  await keysPane(page, "revoke-key-fails");
  await makeKey(page, "Doomed key");
  await page.getByTestId("key-done").click();

  await failWith(page, "**/v1/projects/*/api-keys/*", "DELETE", "unavailable");
  await chooseRevoke(page, "Doomed key");
  const confirm = page.getByTestId("confirm-revoke");
  await confirm.click();
  await expect(page.getByRole("alert")).toContainText("Mokly is busy");
  await expect(confirm).toHaveText("Try again");
  await expect(confirm).toBeEnabled();
  await page.getByText("Details").last().click();
  await expect(page.getByText("Reference")).toBeVisible();
});

test("a key is reported copied only when it was, whatever the clipboard does", async ({
  page,
}) => {
  // A browser that will not copy: a page served over plain http, an older
  // permission path, a reader who has refused. The secret is on screen, so
  // saying it was copied when it was not is the one unrecoverable answer.
  await page.addInitScript(() => {
    Object.defineProperty(window.navigator, "clipboard", {
      configurable: true,
      value: undefined,
    });
  });
  await keysPane(page, "clipboard");

  await test.step("a key is reported copied only when it was", async () => {
    await makeKey(page, "Uncopyable key");
    const copy = page.getByTestId("copy-key");
    const secret = await page.locator(".fo-secret").textContent();

    await copy.click();
    await expect(copy).toHaveText("Copy key");
    await expect(page.getByRole("alert")).toContainText("Copying didn’t work");
    await expect(page.locator(".fo-secret")).toHaveText(secret ?? "");
    await page.getByTestId("key-done").click();
  });

  await test.step("a clipboard that refuses is not reported as a copy", async () => {
    // The clipboard is replaced in the running page, which no reader can do.
    await page.evaluate(() => {
      Object.defineProperty(window.navigator, "clipboard", {
        configurable: true,
        value: { writeText: () => Promise.reject(new Error("denied")) },
      });
    });
    await makeKey(page, "Refused key");
    const copy = page.getByTestId("copy-key");
    await copy.click();
    await expect(copy).toHaveText("Copy key");
    await expect(page.getByRole("alert")).toContainText("Copying didn’t work");
  });
});

test("pressing a destructive control twice sends one write", async ({
  page,
}) => {
  await keysPane(page, "one-write");
  await makeKey(page, "Twice pressed");
  await page.getByTestId("key-done").click();

  const sent = await countRequests(
    page,
    "**/v1/projects/*/api-keys/*",
    "DELETE",
  );
  await chooseRevoke(page, "Twice pressed");
  const confirm = page.getByTestId("confirm-revoke");
  // Two presses in one task, before anything can be disabled in between: the
  // control has to refuse the second itself, not rely on being greyed out.
  // While its write works it is busy, which refuses a press and keeps focus.
  await confirm.evaluate((node: HTMLElement) => {
    node.click();
    node.click();
  });
  await expect(confirm).toHaveAttribute("aria-busy", "true");
  await expect(rowMenu(page, "Twice pressed")).toHaveCount(0);
  expect(sent()).toBe(1);
});
