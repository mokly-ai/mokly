import type { Page } from "@playwright/test";

import { apiFailure } from "../api-responses";
import { failureShape } from "../fragment";
import { expect, freshEmail, openDialog, signIn, test } from "../harness";
import { pressWrite } from "../writes";

import { claudeRow, connectModal } from "./agent-logins";

/**
 * The member's own Agents pane against the real login routes: a refused
 * value is reported where the form can place it, and the Connect modal and
 * the Remove question hold still while their writes run.
 */

/** The route of the reader's own Claude login. */
const route = "/v1/account/agent-logins/claude";

/** What a refused value says, on its field or above Connect. */
const cause = "Check the values and try again.";

/**
 * Hold the next write with `method` until the test has read its modal, then
 * refuse it, so the modal is still open afterwards only if nothing closed it
 * while the write ran.
 */
async function holdThenRefuse(page: Page, method: string) {
  const arrived = Promise.withResolvers<void>();
  const answer = Promise.withResolvers<void>();
  const { status, body } = apiFailure("unavailable");
  await page.route("**" + route, async (sent) => {
    if (sent.request().method() !== method) return sent.continue();
    arrived.resolve();
    await answer.promise;
    return sent.fulfill({ status, contentType: "application/json", body });
  });
  return { arrived: arrived.promise, refuse: () => answer.resolve() };
}

test("a refused value is reported on its field, or above Connect for an own endpoint", async ({
  page,
}) => {
  await signIn(page, freshEmail("agents-refused-values"));
  // The reader's own pane needs no workspace.
  await openDialog(page, "/new?settings=agents");
  await claudeRow(page).getByRole("button", { name: "Connect Claude" }).click();
  const modal = connectModal(page);
  await expect(
    modal.getByRole("radio", { name: "Subscription" }),
  ).toBeChecked();
  await expect(modal.getByRole("radio")).toHaveCount(3);
  const connect = modal.getByTestId("connect-agent-login");

  // A key holds visible characters only, so the API refuses this one. The
  // form has one field, so the cause stands on it, and Connect keeps its name.
  await modal.getByRole("radio", { name: "API key" }).click();
  await modal
    .getByLabel("Anthropic API key", { exact: true })
    .fill("not a key");
  await connect.click();
  await expect(modal.getByText(cause)).toHaveCount(1);
  await expect(connect).toHaveText("Connect");
  expect(await failureShape(page, "connect-agent-login")).toEqual({
    causeAbove: false,
    references: 1,
    detailsBelow: true,
  });

  // The refusal belongs to the form that sent it.
  await modal.getByRole("radio", { name: "Own endpoint" }).click();
  await expect(modal.getByText(cause)).toHaveCount(0);

  // An own endpoint's address uses https, so the API refuses this one. It
  // does not say which value it refused, so the cause stands above Connect.
  const address = modal.getByLabel("Address", { exact: true });
  await address.fill("http://gateway.example.com");
  await modal.getByLabel("Key", { exact: true }).fill("gateway-key");
  await connect.click();
  await expect(modal.getByRole("alert")).toHaveText(cause);
  await expect(modal.getByText(cause)).toHaveCount(1);
  await expect(connect).toHaveText("Try again");
  expect(await failureShape(page, "connect-agent-login")).toEqual({
    causeAbove: true,
    references: 1,
    detailsBelow: true,
  });
  await expect(address).toHaveValue("http://gateway.example.com");

  await address.fill("https://gateway.example.com");
  await pressWrite(page, connect, "PUT", route);
  await expect(modal).toHaveCount(0);
  await expect(claudeRow(page)).toContainText("Own endpoint");
});

test("Connect and Remove hold still while their writes run", async ({
  page,
}) => {
  await signIn(page, freshEmail("agents-held"));
  await openDialog(page, "/new?settings=agents");
  await claudeRow(page).getByRole("button", { name: "Connect Claude" }).click();
  const modal = connectModal(page);
  const token = modal.getByLabel("Subscription token", { exact: true });
  await token.fill("held-subscription-token");
  const connect = modal.getByTestId("connect-agent-login");
  const connecting = await holdThenRefuse(page, "PUT");
  await connect.click();
  await connecting.arrived;

  await expect(connect).toHaveText("Connecting…");
  await expect(token).not.toBeEditable();
  for (const kind of ["Subscription", "API key", "Own endpoint"])
    await expect(modal.getByRole("radio", { name: kind })).toBeDisabled();
  await expect(
    modal.getByRole("button", { name: "Cancel", exact: true }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  connecting.refuse();
  await expect(connect).toHaveText("Try again");
  await expect(token).toHaveValue("held-subscription-token");
  await page.unrouteAll();
  await pressWrite(page, connect, "PUT", route);
  await expect(modal).toHaveCount(0);

  await claudeRow(page)
    .getByRole("button", { name: "Actions for Claude" })
    .click();
  await page.getByRole("menuitem", { name: "Remove", exact: true }).click();
  const question = page.getByRole("dialog", {
    name: "Remove your Claude login?",
  });
  const remove = question.getByTestId("confirm-remove-agent-login");
  const removing = await holdThenRefuse(page, "DELETE");
  await remove.click();
  await removing.arrived;
  await expect(remove).toHaveText("Removing…");
  await expect(
    question.getByRole("button", { name: "Cancel", exact: true }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  removing.refuse();
  await expect(remove).toHaveText("Try again");
  await page.unrouteAll();
  // At rest, Escape declines the question, and the login stays.
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  await expect(claudeRow(page)).toContainText("Subscription");
});
