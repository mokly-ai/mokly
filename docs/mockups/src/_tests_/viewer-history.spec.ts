import { pathToFileURL } from "node:url";

import { expect, test } from "@playwright/test";
import type { Locator } from "@playwright/test";

import {
  commits,
  currentCommit,
  failedCommit,
  historyBranch,
  historyDays,
  newestCommit,
} from "../fixtures/commit-history";
import { sydneyThread } from "../fixtures/threads";

import { screenFile } from "./catalogue-paths";

/**
 * History in the command palette: its rows by day, where each row and Close
 * lead, the two targets of the row whose build failed, and the rule under a
 * pinned commit.
 */

/** The box of a rendered element, which the test needs to measure. */
async function measured(locator: Locator) {
  const box = await locator.boundingBox();
  if (box === null) throw new Error("the element is not rendered");
  return box;
}

for (const viewport of ["desktop", "mobile"] as const)
  for (const scheme of ["light", "dark"] as const) {
    const url = (screen: string, state?: string) =>
      pathToFileURL(
        screenFile(
          "app/viewer/" + screen + (state ? "/" + state : ""),
          viewport,
          scheme,
        ),
      ).href;
    const label = viewport + " " + scheme;
    const size = {
      width: viewport === "mobile" ? 390 : 1440,
      height: viewport === "mobile" ? 844 : 900,
    };

    test(
      "history lists the commits by day, each opening its own commit: " + label,
      async ({ page }) => {
        await page.setViewportSize(size);
        const history = url("menus/command-palette/history");
        await page.goto(history);
        const rows = page.locator(".content-list-row");
        await expect(rows).toHaveCount(commits.length);
        await expect(
          page.locator(".fo-palette-results .fo-group-label"),
        ).toHaveText([...historyDays]);
        const targets = async (text: string) =>
          rows
            .filter({ hasText: text })
            .getByRole("link")
            .evaluateAll((links) =>
              links.map((link) => link.getAttribute("data-mokly-link")),
            );
        // Only the commits that a drawing shows are links: the current one
        // and the one whose build failed, which also keeps Build failed, a
        // link of its own beside the row's link, never inside it.
        const opened: [string, string][] = [];
        for (const commit of commits) {
          const [to, ...rest] = await targets(commit.title);
          if (to) opened.push([commit.sha, to]);
          expect(rest, commit.title).toEqual(
            commit.buildFailed ? ["app/viewer/branch/build/failed"] : [],
          );
        }
        expect(opened.map(([sha]) => sha)).toEqual([
          currentCommit.sha,
          failedCommit.sha,
        ]);
        await expect(rows.filter({ hasText: "Current" })).toHaveCount(1);
        const failed = rows.filter({ hasText: "Build failed" });
        await expect(failed).toHaveCount(1);
        await expect(failed.locator("a a")).toHaveCount(0);
        // The bar beneath offers the newest commit, which the list holds
        // above the commit on the stage.
        await expect(
          page.locator(".fo-latest-words").filter({ visible: true }),
        ).toContainText(newestCommit.sha + " getting ready");
        // Each row's link, and Close, open the drawing of the same branch
        // at the same commit, which the pill names.
        const close = await page
          .getByRole("link", { name: "Close", exact: true })
          .getAttribute("data-mokly-link");
        for (const [sha, to] of [...opened, [currentCommit.sha, close]]) {
          await page.goto(
            pathToFileURL(screenFile(to ?? "", viewport, scheme)).href,
          );
          await expect(
            page.locator(".fo-canvas-pill").filter({ visible: true }),
            to ?? "",
          ).toHaveAttribute(
            "title",
            [sydneyThread.title, historyBranch.reference, sha].join(", "),
          );
        }
      },
    );

    test(
      "Build failed and its row each take a press near their boundary: " +
        label,
      async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto(url("menus/command-palette/history"));
        const rows = page.locator(".fo-palette-results li");
        const failed = rows.filter({ hasText: "Build failed" });
        const flag = await measured(failed.getByRole("link").nth(1));
        const row = await measured(failed);
        // The flag's target leaves the row's height alone: without its
        // band, the row measures the same.
        await page.addStyleTag({
          content: "a.fo-canvas-row-flag::before { display: none }",
        });
        expect((await measured(failed)).height).toBe(row.height);
        await page.reload();
        // A pointer gets 8px of slop round the words; a phone gets the
        // 44px touch target. Both stay inside the row.
        const reach = viewport === "mobile" ? 22 : flag.height / 2 + 8;
        const middle = flag.y + flag.height / 2;
        expect(middle - reach).toBeGreaterThanOrEqual(row.y);
        expect(middle + reach).toBeLessThanOrEqual(row.y + row.height);
        const opens = (x: number, y: number) =>
          page.evaluate(
            ([px, py]) =>
              document
                .elementFromPoint(px ?? 0, py ?? 0)
                ?.closest("a")
                ?.getAttribute("data-mokly-link") ?? null,
            [x, y],
          );
        const across = flag.x + flag.width / 2;
        for (const y of [middle - reach + 2, middle + reach - 2])
          expect(await opens(across, y)).toBe("app/viewer/branch/build/failed");
        for (const y of [middle - reach - 2, middle + reach + 2])
          expect(await opens(across, y)).toBe("app/viewer/branch/live/commit");
        expect(await opens(flag.x - 6, middle)).toBe(
          "app/viewer/branch/build/failed",
        );
        expect(await opens(flag.x - 10, middle)).toBe(
          "app/viewer/branch/live/commit",
        );
      },
    );

    test(
      "history draws one rule under its pinned commit: " + label,
      async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto(url("menus/command-palette/history", "older"));
        const rules = await page
          .locator(".fo-palette-results li")
          .evaluateAll((items) =>
            items.map((item) => {
              const after = getComputedStyle(item, "::after");
              return after.content !== "none" &&
                after.borderTopStyle === "solid"
                ? after.borderTopWidth
                : "none";
            }),
          );
        expect(rules.filter((rule) => rule !== "none")).toEqual(["1px"]);
        expect(rules[0]).toBe("1px");
      },
    );
  }
