import type { Locator, Page } from "@playwright/test";

import { publicationPathFor } from "../addresses";
import { fillHistory, fillPullRequest } from "../database-fixture";
import { expect, freshEmail, open, signIn, test } from "../harness";
import { apiOrigin } from "../origins";
import { createProject } from "../project-setup";
import { createToken, publish } from "../publish";

import { holdReads } from "./held-reads";
import {
  publicationReference,
  publishedProject,
  publishedViewerReady,
} from "./support";

const searchName = "Find a branch or pull request";
const scrollingTopics = [
  "topic-1",
  "topic-2",
  "topic-3",
  ...Array.from(
    { length: 12 },
    (_, index) => `topic-extra-${String(index + 1).padStart(2, "0")}`,
  ),
];
const rowNames = ["main", ...scrollingTopics];

function row(panel: Locator, name: string): Locator {
  return panel.getByRole("listitem").filter({ hasText: name });
}

async function openSwitcher(page: Page, label: string): Promise<Locator> {
  await signIn(page, freshEmail(label));
  const projectId = await createProject(page, label + " Org");
  const token = await createToken(page, projectId);
  const current = await publish(token, projectId, { branch: "main" });
  for (const [index, branch] of scrollingTopics.entries()) {
    fillHistory(projectId, branch, 1, 101 + index);
  }

  await open(page, await publicationPathFor(page, projectId, current.id));
  await publishedViewerReady(page);
  await page.getByTestId("viewer-publication").click();
  const panel = page.getByTestId("viewer-panel-switcher");
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("listitem")).toHaveCount(rowNames.length);
  return panel;
}

async function expectActiveRow(
  panel: Locator,
  search: Locator,
  name: string,
  listedNames: readonly string[] = rowNames,
): Promise<void> {
  await expect(search).toBeFocused();
  const active = row(panel, name);
  await expect
    .poll(async () => {
      const id = await search.getAttribute("aria-activedescendant");
      return id ? active.locator(`[id=${JSON.stringify(id)}]`).count() : 0;
    }, `the search names a descendant of ${name}`)
    .toBe(1);
  await expect(active).toHaveCSS("outline-style", "solid");
  await expect(active).toHaveCSS("outline-width", "2px");
  await expect(active).toHaveCSS("outline-offset", "-2px");
  for (const other of listedNames.filter((listed) => listed !== name)) {
    await expect(row(panel, other)).toHaveCSS("outline-style", "none");
  }
}

test("the switcher search stays focused while its active row moves and opens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const panel = await openSwitcher(page, "switcher-keys");
  const search = panel.getByRole("combobox", { name: searchName, exact: true });

  await test.step("focus starts in the combobox and only the Current row has an outline", async () => {
    await expect(
      search,
      "the named search combobox receives focus",
    ).toBeFocused();
    await expect(search.locator("..")).toHaveCSS("box-shadow", "none");
    await expect(search).toHaveCSS("outline-style", "none");
    await expect(row(panel, "main")).toContainText("Current");
    await expectActiveRow(panel, search, "main");
  });

  await test.step("the row outline disappears while Close has focus and returns with search focus", async () => {
    await page.keyboard.press("Tab");
    await expect(panel.getByTestId("close-switcher")).toBeFocused();
    for (const name of rowNames) {
      await expect(row(panel, name)).toHaveCSS("outline-style", "none");
    }
    await page.keyboard.press("Shift+Tab");
    await expectActiveRow(panel, search, "main");
  });

  await test.step("the arrow keys move to the next and previous rows", async () => {
    await page.keyboard.press("ArrowDown");
    await expectActiveRow(panel, search, "topic-1");
    await page.keyboard.press("ArrowUp");
    await expectActiveRow(panel, search, "main");
  });

  await test.step("wrapping at either end scrolls the active row into view", async () => {
    const current = row(panel, "main");
    const last = row(panel, "topic-extra-12");
    await expect(last).not.toBeInViewport();
    await page.keyboard.press("ArrowUp");
    await expectActiveRow(panel, search, "topic-extra-12");
    await expect(last).toBeInViewport();
    await expect(current).not.toBeInViewport();
    await page.keyboard.press("ArrowDown");
    await expectActiveRow(panel, search, "main");
    await expect(current).toBeInViewport();
  });

  await test.step("Enter and ArrowDown keep the panel open and the active row during composition", async () => {
    // Playwright's keyboard cannot start an input-method composition.
    for (const key of ["Enter", "ArrowDown"]) {
      await search.dispatchEvent("keydown", {
        key,
        isComposing: true,
        bubbles: true,
        cancelable: true,
      });
      await expect(panel, `${key} keeps the panel open`).toBeVisible();
      await expectActiveRow(panel, search, "main");
    }
  });

  await test.step("typing selects the first match even when the old row still matches", async () => {
    await search.fill("topic");
    await expect(panel.getByRole("listitem")).toHaveCount(
      scrollingTopics.length,
    );
    await expectActiveRow(panel, search, "topic-1", scrollingTopics);
    await page.keyboard.press("ArrowDown");
    await expectActiveRow(panel, search, "topic-2", scrollingTopics);
    await page.keyboard.press("ArrowDown");
    await expectActiveRow(panel, search, "topic-3", scrollingTopics);
    await page.keyboard.type("-");
    await expect(search).toHaveValue("topic-");
    await expect(row(panel, "topic-3")).toBeVisible();
    await expectActiveRow(panel, search, "topic-1", scrollingTopics);
  });

  await test.step("Enter opens the active match even when it is not the first match", async () => {
    await page.keyboard.press("ArrowDown");
    await expectActiveRow(panel, search, "topic-2", scrollingTopics);
    await page.keyboard.press("Enter");
    await expect(panel).toHaveCount(0);
    await expect(publicationReference(page)).toHaveText("topic-2");
  });

  await test.step("Enter on the Current row closes the panel and keeps the branch", async () => {
    await page.getByTestId("viewer-publication").click();
    await expect(panel).toBeVisible();
    await expect(row(panel, "topic-2")).toContainText("Current");
    await expectActiveRow(panel, search, "topic-2");
    await page.keyboard.press("Enter");
    await expect(panel).toHaveCount(0);
    await expect(publicationReference(page)).toHaveText("topic-2");
  });

  await test.step("modified arrows keep the same search result active", async () => {
    await page.getByTestId("viewer-publication").click();
    await expect(search).toBeFocused();
    await search.fill("topic");
    await expectActiveRow(panel, search, "topic-1", scrollingTopics);
    await page.keyboard.press("ArrowDown");
    await expectActiveRow(panel, search, "topic-2", scrollingTopics);

    for (const key of ["Shift+ArrowDown", "Control+ArrowUp", "Alt+ArrowDown"]) {
      await test.step(`${key} leaves topic-2 active`, async () => {
        await page.keyboard.press(key);
        await expectActiveRow(panel, search, "topic-2", scrollingTopics);
      });
    }
  });
});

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
  const current = row(panel, "topic-2");
  const search = panel.getByRole("combobox", { name: searchName, exact: true });

  try {
    await open(page, `${made.publicationPath}?panel=switcher`);
    await expect(current).toBeVisible();
    await expect(current).not.toContainText("Current");
  } finally {
    publication.release();
  }

  await expect(current).toContainText("Current");
  await expectActiveRow(panel, search, "topic-2", ["main", "topic-2"]);

  await test.step("arrows cross into the Pull requests group and Enter opens the pull request", async () => {
    const pullName = "#613 Review the viewer";
    const listedNames = ["main", "topic-2", pullName];
    await expect(row(panel, pullName).getByRole("link")).toBeVisible();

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

test("the desktop switcher ends with Move, Open and Close keys and hides them on the compact sheet", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const panel = await openSwitcher(page, "switcher-key-footer");
  const footer = panel.getByTestId("panel-keys");

  await test.step("the desktop key strip stays in view while the rows scroll", async () => {
    const last = row(panel, "topic-extra-12");
    const first = row(panel, "main");
    await expect(last).not.toBeInViewport();
    await expect(footer).toBeInViewport({ ratio: 1 });
    await expect(first).toBeInViewport();
    const before = await footer.boundingBox();
    const firstBox = await first.boundingBox();
    if (!before || !firstBox) {
      throw new Error("The key strip and the first row must have bounds");
    }
    await page.mouse.move(
      firstBox.x + firstBox.width / 2,
      firstBox.y + firstBox.height / 2,
    );
    await page.mouse.wheel(0, 100_000);
    await expect(last).toBeInViewport();
    await expect(footer).toBeInViewport({ ratio: 1 });
    await expect
      .poll(() => footer.boundingBox(), "the key strip keeps its position")
      .toEqual(before);
  });

  await test.step("the desktop panel puts its key footer after the rows", async () => {
    await expect(footer).toBeVisible();
    await expect(footer).toHaveAttribute("aria-hidden", "true");
    await expect(footer).toHaveText(/Move[\s\S]*Open[\s\S]*Close/);
    const branches = panel.getByRole("list", { name: "Branches", exact: true });
    await expect
      .poll(async () => {
        const listBox = await branches.boundingBox();
        const footerBox = await footer.boundingBox();
        return listBox && footerBox
          ? footerBox.y >= listBox.y + listBox.height
          : false;
      }, "the key footer sits below the branch list")
      .toBe(true);
  });

  await test.step("the compact bottom sheet hides its key footer", async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(panel).toBeVisible();
    await expect(panel.getByTestId("panel-keys")).toBeHidden();
  });
});
