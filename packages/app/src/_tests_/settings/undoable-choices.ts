import type { UndoableWrite } from "./undoable-writes";
import { choose, pane, press } from "./write-steps";

/**
 * The undoable writes of `undoable-writes.ts` whose input is a choice or a
 * confirmation rather than typed text: a role chosen on the role form, and
 * the confirmations whose own close is the way back out.
 */
export const choiceWrites: readonly UndoableWrite[] = [
  {
    where: "members/save-role",
    control: "save-role",
    visit: pane("members"),
    resting: "Save role",
    url: "**/v1/workspaces/*/members/*",
    method: "PATCH",
    settles: "resting",
    give: async (page, subject) => {
      await page
        .locator(".fo-member-row")
        .filter({ hasText: subject.colleague })
        .getByRole("button", { name: "Manage" })
        .click();
      await page
        .getByRole("region", { name: /^Manage / })
        .getByRole("radio", { name: "Admin" })
        .click();
    },
    undo: async (page) => {
      await page
        .getByRole("region", { name: /^Manage / })
        .getByRole("radio", { name: "Reviewer" })
        .click();
    },
  },
  {
    where: "project/confirm-visibility",
    control: "confirm-visibility",
    visit: pane("project"),
    url: "**/v1/projects/*",
    method: "PATCH",
    settles: "closed",
    give: press("Make public"),
    undo: press("Keep private"),
  },
  {
    where: "project-keys/confirm-revoke",
    control: "confirm-revoke",
    visit: pane("project-keys"),
    url: "**/v1/projects/*/api-keys/*",
    method: "DELETE",
    settles: "closed",
    give: choose(/^Actions for /, "Revoke"),
    undo: press("Keep key"),
  },
  {
    where: "members/confirm-remove-member",
    control: "confirm-remove-member",
    visit: pane("members"),
    url: "**/v1/workspaces/*/members/*",
    method: "DELETE",
    settles: "closed",
    give: async (page, subject) => {
      await page
        .locator(".fo-member-row")
        .filter({ hasText: subject.colleague })
        .getByRole("button", { name: "Manage" })
        .click();
      await page.getByTestId("remove-member").click();
    },
    undo: press("Keep access"),
  },
];
