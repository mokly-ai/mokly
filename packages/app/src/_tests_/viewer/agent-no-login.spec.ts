import type { Page } from "@playwright/test";

import { expect, open, test } from "../harness";
import { claudeRow, connectModal } from "../settings/agent-logins";
import { pressWrite } from "../writes";

import { minutesAgo, startDouble } from "./new-branch-doubles";
import { publishedProject, publishedViewerReady } from "./support";

/*
 * The ways on of the no-login notice keep the reader's unsent message. In
 * the Agent tab, the notice goes when the settings that it opened close, and
 * the next send asks Mokly again. In the New branch dialog, each way on keeps
 * the message, the model and the start branch for the next opening. The
 * suite's API runs no branch sandbox, so `agent-routes.ts` answers the agent
 * routes and refuses the sends, and the Agents pane connects through the
 * real login route.
 */

const loginRoute = "/v1/account/agent-logins/claude";
const message = "Give the cards one height";

/** The branches of the Start from list on `main`. */
const branches = [
  { name: "main", default: true, committedAt: minutesAgo(3 * 24 * 60) },
  { name: "feature/cards", default: false, committedAt: minutesAgo(40) },
];

/** The settings that a notice opened, at the reader's Agents pane. */
async function agentsPaneOpens(page: Page): Promise<void> {
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("settings") === "agents",
  );
}

/** Close the settings dialog, and wait until the address drops it. */
async function closeSettings(page: Page): Promise<void> {
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await expect(page).toHaveURL((url) => !url.searchParams.has("settings"));
}

test("the Agent tab's no-login notice gives back the composer with its message when the settings close, and a send that no login can run brings the notice back", async ({
  page,
}) => {
  const made = await publishedProject(page, "agent-no-login");
  const { double } = await startDouble(page, made.projectId, "main", branches);
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, made.publicationPath);
  await publishedViewerReady(page);
  // The right panel shows beside an open screen.
  await page
    .getByRole("navigation", { name: "Catalogue" })
    .getByRole("link", { name: /^Start/ })
    .click();
  await page.getByRole("tab", { name: "Agent" }).click();
  const panel = page.getByRole("tabpanel", { name: "Agent" });
  const field = panel.getByRole("textbox", { name: "Message Claude" });
  const notice = panel.getByText("Keep going with your own Claude login");
  const connect = panel.getByRole("button", { name: "Connect Claude" });

  await test.step("a send that no login can run puts the notice in the composer's place", async () => {
    double.refuseSend = { reason: "agent-login-required" };
    await field.fill(message);
    await panel.getByRole("button", { name: "Send" }).click();
    await expect(notice).toBeVisible();
    await expect(field).toHaveCount(0);
  });

  await test.step("a close with no change gives back the composer with the message and the focus, and the next send meets the notice again", async () => {
    await connect.click();
    await agentsPaneOpens(page);
    await closeSettings(page);
    await expect(field).toHaveValue(message);
    await expect(field).toBeFocused();
    await panel.getByRole("button", { name: "Send" }).click();
    await expect(notice).toBeVisible();
  });

  await test.step("a connect in the Agents pane and a return give back the composer with the message, which then goes", async () => {
    await connect.click();
    await agentsPaneOpens(page);
    await claudeRow(page)
      .getByRole("button", { name: "Connect Claude" })
      .click();
    const modal = connectModal(page);
    await modal
      .getByLabel("Subscription token", { exact: true })
      .fill("reader-token");
    await pressWrite(
      page,
      modal.getByTestId("connect-agent-login"),
      "PUT",
      loginRoute,
    );
    await expect(modal).toHaveCount(0);
    // The reader's new login runs the next message.
    delete double.refuseSend;
    await closeSettings(page);
    await expect(field).toHaveValue(message);
    await expect(field).toBeFocused();
    await panel.getByRole("button", { name: "Send" }).click();
    await expect(
      panel.getByRole("region", { name: "Conversation" }).getByText(message),
    ).toBeVisible();
    expect(double.sent).toEqual([message]);
  });
});

test("a way on of the New branch dialog's notice keeps its message, start branch and model for the next opening, and the dialog's own close drops them", async ({
  page,
}) => {
  const made = await publishedProject(page, "new-branch-kept");
  const { start } = await startDouble(page, made.projectId, "main", branches);
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, made.publicationPath);
  await publishedViewerReady(page);
  const plus = page.getByRole("button", { name: "New branch" });
  const dialog = page.getByRole("dialog", { name: "New branch" });
  const field = dialog.getByRole("textbox", { name: "Message Claude" });
  const model = dialog.getByRole("button", { name: /^Model and effort:/ });
  const startFrom = (branch: string) =>
    dialog.getByRole("button", { name: "Start from " + branch });

  await test.step("a start that no login can run puts the notice in place of the field", async () => {
    await plus.click();
    await startFrom("main").click();
    await page
      .getByRole("listbox", { name: "Start from" })
      .getByRole("option", { name: /feature\/cards/ })
      .click();
    await model.click();
    await page.getByRole("menuitem", { name: "Sonnet", exact: true }).click();
    await model.click();
    await page.getByRole("menuitem", { name: "Low", exact: true }).click();
    await field.fill(message);
    start.refuse = { reason: "agent-login-required" };
    await dialog.getByRole("button", { name: "Create" }).click();
    await expect(
      dialog.getByText("Keep going with your own Claude login"),
    ).toBeVisible();
  });

  await test.step("Connect Claude closes the dialog for the Agents pane, and the next opening shows the message, the start branch and the model", async () => {
    await dialog.getByRole("button", { name: "Connect Claude" }).click();
    await agentsPaneOpens(page);
    await expect(dialog).toHaveCount(0);
    await closeSettings(page);
    await plus.click();
    await expect(field).toHaveValue(message);
    await expect(startFrom("feature/cards")).toBeVisible();
    await expect(model).toHaveAccessibleName("Model and effort: Sonnet, Low");
  });

  await test.step("the dialog's own close drops them, so the opening after it starts afresh", async () => {
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await plus.click();
    await expect(field).toHaveValue("");
    await expect(startFrom("main")).toBeVisible();
    await expect(model).toHaveAccessibleName("Model and effort: Opus, High");
  });
});
