import { fillHistory, fillPullRequest } from "../database-fixture";
import { expect, open, test } from "../harness";
import { apiOrigin } from "../origins";
import { publish } from "../publish";

import { holdReads } from "./held-reads";
import { publicationReference, publishedProject } from "./support";
import {
  expectActiveRow,
  referencesName,
  row,
  searchName,
} from "./switcher-active-row";

test("the open switcher activates Current when the publication resolves", async ({
  page,
}) => {
  const made = await publishedProject(page, "switcher-late-current", {
    branch: "topic-2",
  });
  fillHistory(made.projectId, "main", 1, 101);
  const pull = {
    number: 613,
    title: "Review the viewer",
    author: "octocat",
    branch: "topic-2",
  };
  fillPullRequest(made.projectId, pull);
  await publish(made.token, made.projectId, {
    branch: pull.branch,
    pullRequest: pull.number,
  });

  const publication = await holdReads(
    page,
    (url) =>
      url.origin === apiOrigin &&
      url.pathname.endsWith(`/publications/${made.publicationId}`),
  );
  const panel = page.getByTestId("viewer-panel-switcher");
  const search = panel.getByRole("combobox", { name: searchName, exact: true });
  const popup = panel.getByRole("listbox", {
    name: referencesName,
    exact: true,
  });
  const branches = popup.getByRole("group", { name: "Branches", exact: true });
  const pulls = popup.getByRole("group", {
    name: "Pull requests",
    exact: true,
  });
  const current = row(branches, "topic-2");

  try {
    await open(page, `${made.publicationPath}?panel=switcher`);
    await publication.arrived;
    await expect(panel.getByText("Branches", { exact: true })).toBeVisible();
    await expect(
      panel.getByText("Pull requests", { exact: true }),
    ).toBeVisible();
    await expect
      .poll(async () => {
        const id = await search.getAttribute("aria-controls");
        const target = page.locator(`[id=${JSON.stringify(id ?? "")}]`);
        return {
          expanded: await search.getAttribute("aria-expanded"),
          listboxes: await panel.getByRole("listbox").count(),
          controlledListboxes: await popup.and(target).count(),
          branches: await branches.getByRole("option").count(),
          pullRequests: await pulls.getByRole("option").count(),
        };
      }, "the expanded combobox controls one listbox with both groups")
      .toEqual({
        expanded: "true",
        listboxes: 1,
        controlledListboxes: 1,
        branches: 2,
        pullRequests: 1,
      });
    await expect(current).toBeVisible();
    await expect(current).not.toContainText("Current");
  } finally {
    publication.release();
  }

  const pullName = "#613 Review the viewer";
  const listedNames = ["main", "topic-2", pullName];
  await expect(current).toHaveAccessibleName(/\bCurrent\b/);
  await expect(current).not.toHaveAttribute("href");
  await expectActiveRow(panel, search, "topic-2", listedNames);

  await test.step("arrows cross into the Pull requests group and Enter opens the pull request", async () => {
    await expect(row(pulls, pullName)).toHaveAttribute("href", /\S/);

    await page.keyboard.press("ArrowDown");
    await expectActiveRow(panel, search, pullName, listedNames);

    await page.keyboard.press("ArrowUp");
    await expectActiveRow(panel, search, "topic-2", listedNames);
    await page.keyboard.press("ArrowDown");
    await expectActiveRow(panel, search, pullName, listedNames);

    await page.keyboard.press("Enter");
    await expect(panel).toHaveCount(0);
    await expect(publicationReference(page)).toHaveText(pullName);
  });
});
