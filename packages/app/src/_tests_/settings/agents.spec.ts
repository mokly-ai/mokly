import { workspaceSettingsPathFor } from "../addresses";
import {
  currentWorkspaceId,
  expect,
  freshEmail,
  openDialog,
  signIn,
  test,
} from "../harness";
import { createProject } from "../project-setup";
import { pressWrite } from "../writes";

import { claudeRow, connectModal, refuseLogin } from "./agent-logins";

/**
 * The workspace's Agents pane against the real login routes: its route and
 * the rail's sections, which keep the two Agents links apart, and the
 * workspace's login that an owner connects, replaces once its provider
 * refused it, and removes.
 */

test("an owner connects, replaces and removes the workspace's Claude login", async ({
  page,
}) => {
  await signIn(page, freshEmail("agents-workspace"));
  await createProject(page, "Agents Org");
  const workspaceId = await currentWorkspaceId(page);
  const route = `/v1/workspaces/${workspaceId}/agent-logins/claude`;

  await test.step("the workspace's route opens its pane, and the rail keeps each Agents link in its section", async () => {
    await openDialog(
      page,
      await workspaceSettingsPathFor(page, workspaceId, "workspace-agents"),
    );
    await expect(page).toHaveURL(
      (url) => url.searchParams.get("settings") === "workspace-agents",
    );
    const rail = page
      .getByRole("dialog")
      .getByRole("navigation", { name: "Settings sections" });
    const own = rail
      .getByRole("group", { name: "You" })
      .getByRole("link", { name: "Agents" });
    const workspace = rail
      .getByRole("group", { name: "Workspace" })
      .getByRole("link", { name: "Agents" });
    await expect(own).toHaveCount(1);
    await expect(workspace).toHaveAttribute("aria-current", "page");
    await own.click();
    await expect(page).toHaveURL(
      (url) => url.searchParams.get("settings") === "agents",
    );
    await expect(
      page.getByText("Your sessions use these first."),
    ).toBeVisible();
    await workspace.click();
    await expect(page).toHaveURL(
      (url) => url.searchParams.get("settings") === "workspace-agents",
    );
    await expect(
      page.getByText(
        "Members without a login of their own use these, then Mokly credits.",
      ),
    ).toBeVisible();
    await expect(claudeRow(page)).toContainText("Not connected");
  });

  await test.step("Connect offers the workspace's kinds and stores an own endpoint", async () => {
    await claudeRow(page)
      .getByRole("button", { name: "Connect Claude" })
      .click();
    const modal = connectModal(page);
    await expect(modal.getByRole("radio", { name: "API key" })).toBeChecked();
    await expect(modal.getByRole("radio")).toHaveCount(2);
    await modal.getByRole("radio", { name: "Own endpoint" }).click();
    await modal
      .getByLabel("Address", { exact: true })
      .fill("https://gateway.example.com");
    await modal.getByLabel("Key", { exact: true }).fill("gateway-key");
    await pressWrite(
      page,
      modal.getByTestId("connect-agent-login"),
      "PUT",
      route,
    );
    await expect(modal).toHaveCount(0);
    await expect(claudeRow(page)).toContainText("Own endpoint");
  });

  await test.step("a refused login says so, and Replace reopens Connect on its kind", async () => {
    refuseLogin({ workspaceId });
    await openDialog(page, page.url());
    const row = claudeRow(page);
    await expect(row).toContainText("Stopped working");
    // On a wide surface Replace stands at the row's end, before the menu.
    const kind = (await row
      .getByText("Own endpoint", { exact: true })
      .boundingBox())!;
    const replace = row.getByRole("button", { name: "Replace Claude" });
    const at = (await replace.boundingBox())!;
    const menu = row.getByRole("button", { name: "Actions for Claude" });
    expect(at.x).toBeGreaterThan(kind.x + kind.width);
    expect((await menu.boundingBox())!.x).toBeGreaterThan(at.x);

    await replace.click();
    const modal = connectModal(page);
    await expect(
      modal.getByRole("radio", { name: "Own endpoint" }),
    ).toBeChecked();
    await modal.getByRole("radio", { name: "API key" }).click();
    await modal
      .getByLabel("Anthropic API key", { exact: true })
      .fill("workspace-api-key");
    await pressWrite(
      page,
      modal.getByTestId("connect-agent-login"),
      "PUT",
      route,
    );
    await expect(modal).toHaveCount(0);
    await expect(row).toContainText("API key");
    await expect(row).not.toContainText("Stopped working");
  });

  await test.step("Remove asks first, and a removed login leaves Connect", async () => {
    const row = claudeRow(page);
    const question = page.getByRole("dialog", {
      name: "Remove Agents Org’s Claude login?",
    });
    await row.getByRole("button", { name: "Actions for Claude" }).click();
    await page.getByRole("menuitem", { name: "Remove", exact: true }).click();
    await expect(question).toContainText("Turns that run on it stop.");
    await question.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(question).toHaveCount(0);
    await expect(row).toContainText("API key");

    await row.getByRole("button", { name: "Actions for Claude" }).click();
    await page.getByRole("menuitem", { name: "Remove", exact: true }).click();
    await pressWrite(
      page,
      question.getByRole("button", { name: "Remove", exact: true }),
      "DELETE",
      route,
    );
    await expect(question).toHaveCount(0);
    await expect(row).toContainText("Not connected");
    await expect(
      row.getByRole("button", { name: "Connect Claude" }),
    ).toBeVisible();
  });
});
