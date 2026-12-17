import { expect, test } from "@playwright/test";

import { exampleKey, projectKeys } from "../fixtures/api-keys";

import { productRun, productSchemes, productViewports } from "./product-runs";
import { settingsDocumentViolations } from "./settings-document-policy";

/**
 * The settings dialog over its blank stage, the one heading of each pane, the
 * confirmations over a pane with a key's secret shown once, and the members
 * pane. A key row's menu is checked in `product-row-menu.spec.ts`.
 */

for (const viewport of productViewports)
  for (const scheme of productSchemes) {
    const { url, label, size } = productRun(viewport, scheme);

    test(
      "settings opens over a blank stage and returns to its index: " + label,
      async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto(url("product/settings/project"));
        await expect(page.locator("[data-mkc-screen]")).toHaveAttribute(
          "data-mkc-screen",
          "product/settings/project",
        );
        expect(await page.evaluate(settingsDocumentViolations)).toEqual([]);
        if (viewport === "desktop") {
          await expect(page.locator("[role=dialog]")).toHaveCount(1);
          const stage = page.locator(".fo-settings-backdrop");
          await expect(stage.locator(".fo-stage-canvas")).toBeVisible();
          expect((await stage.innerText()).trim()).toBe("");
          await expect(stage.locator("a, button, main, h1")).toHaveCount(0);
          await page
            .getByRole("navigation", { name: "Settings sections" })
            .getByRole("link", { name: "Project API keys", exact: true })
            .click();
          await expect(page.locator("[data-mkc-screen]")).toHaveAttribute(
            "data-mkc-screen",
            "product/settings/project-keys",
          );
        } else {
          await expect(page.locator("[role=dialog]")).toHaveCount(0);
          await expect(page.locator(".fo-settings-backdrop")).toHaveCount(0);
          await page
            .getByRole("link", { name: "Settings", exact: true })
            .click();
          await expect(page.locator("[data-mkc-screen]")).toHaveAttribute(
            "data-mkc-screen",
            "product/settings/sections",
          );
          await page
            .locator(".content-list-row")
            .filter({ hasText: "Project API keys" })
            .getByRole("link")
            .click();
          await expect(page.locator("[data-mkc-screen]")).toHaveAttribute(
            "data-mkc-screen",
            "product/settings/project-keys",
          );
        }
      },
    );

    test(
      "each settings pane keeps one heading inside one frame: " + label,
      async ({ page }) => {
        await page.setViewportSize(size);
        for (const [pane, heading] of [
          ["sections", "Settings"],
          ["account", "Account"],
          ["personal-keys", "Personal API keys"],
          ["signed-in-apps", "Signed-in apps"],
          ["agents", "Agents"],
          ["workspace", "Workspace"],
          ["github", "GitHub accounts"],
          ["members", "Members"],
          ["workspace-agents", "Agents"],
          ["billing", "Billing"],
          ["project", "Project"],
          ["project-keys", "Project API keys"],
          ["access", "Access"],
        ] as const) {
          await page.goto(url("product/settings/" + pane));
          expect(await page.evaluate(settingsDocumentViolations)).toEqual([]);
          await expect(
            page.getByRole("heading", { level: 1, name: heading }),
          ).toBeVisible();
          await expect(page.locator("main")).toHaveCount(1);
        }
      },
    );

    test(
      "settings confirmations open over the pane and the secret is revealed once: " +
        label,
      async ({ page }) => {
        await page.setViewportSize(size);
        // Deleting the project is asked in a modal over the Project pane, and
        // Delete project sends nothing until the field holds the name.
        const deletion = page.getByRole("dialog", {
          name: "Delete Mokly Cloud?",
        });
        await page.goto(url("product/settings/project/delete/empty"));
        await expect(
          deletion.getByRole("button", { name: "Delete project", exact: true }),
        ).toBeDisabled();
        await page.goto(url("product/settings/project/delete"));
        await expect(
          deletion.getByRole("textbox", {
            name: "Type Mokly Cloud to confirm",
          }),
        ).toHaveValue("Mokly Cloud");
        await expect(
          deletion.getByRole("button", { name: "Delete project", exact: true }),
        ).toBeEnabled();
        await expect(
          deletion.getByText(
            /All publications in this project become unavailable/,
          ),
        ).toBeVisible();
        const frames = viewport === "desktop" ? 1 : 0;
        await page.goto(url("product/settings/project"));
        await expect(page.locator("[role=dialog]")).toHaveCount(frames);
        await page.goto(url("product/settings/project/visibility"));
        await expect(
          page.getByText("Make Mokly Cloud public?", { exact: true }),
        ).toBeVisible();
        await expect(page.locator("[role=dialog]")).toHaveCount(frames + 1);
        expect(await page.evaluate(settingsDocumentViolations)).toEqual([]);
        // The list itself never holds the secret; only the modal that made it.
        await page.goto(url("product/settings/project-keys"));
        await expect(
          page.getByText(projectKeys[0].prefix, { exact: true }),
        ).toBeVisible();
        for (const pane of ["project-keys", "personal-keys"])
          for (const state of ["", "empty", "loading", "error"]) {
            await page.goto(
              url("product/settings/" + pane + (state ? "/" + state : "")),
            );
            await expect(
              page.getByText(exampleKey, { exact: true }),
            ).toHaveCount(0);
          }
        for (const path of [
          "project-keys/create/reveal",
          "project-keys/create/copy",
          "personal-keys/create/reveal",
        ]) {
          await page.goto(url("product/settings/" + path));
          await expect(page.getByText(exampleKey, { exact: true })).toHaveCount(
            1,
          );
          expect(await page.evaluate(settingsDocumentViolations)).toEqual([]);
        }
      },
    );

    test(
      "member management keeps each person's actions on their row: " + label,
      async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto(url("product/settings/members"));
        await expect(page.getByText("sam@example.com")).toBeVisible();
        await expect(
          page.getByRole("heading", { name: "People", exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("link", { name: "Invite", exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("button", { name: "Actions for Alex", exact: true }),
        ).toBeVisible();
        await page.goto(url("product/settings/members/remove"));
        await expect(
          page.getByText("Remove Alex?", { exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("button", { name: "Remove Alex", exact: true }),
        ).toBeEnabled();
        expect(await page.evaluate(settingsDocumentViolations)).toEqual([]);
        await page.goto(url("product/settings/members/empty"));
        await expect(page.getByText("cal@example.com")).toBeVisible();
        await expect(page.getByText("sam@example.com")).toHaveCount(0);
        await page.goto(url("product/settings/members/loading"));
        await expect(page.locator("[aria-busy=true]").first()).toBeVisible();
        await page.goto(url("product/settings/members/error"));
        await expect(
          page.getByRole("heading", { name: "Members couldn’t load" }),
        ).toBeVisible();
      },
    );
  }

test("the rail of a drawing that a member or a reviewer reads leaves out Billing", async ({
  page,
}) => {
  const { url, size } = productRun("desktop", "light");
  await page.setViewportSize(size);
  const rail = page.getByRole("navigation", { name: "Settings sections" });
  const link = (name: string) => rail.getByRole("link", { name, exact: true });
  // An owner's drawing of the same pane keeps Billing, so the rule is the
  // reader's and not the pane's.
  for (const [screen, billing] of [
    ["product/settings/github", 1],
    ["product/settings/github/member", 0],
    ["product/settings/workspace-agents/member", 0],
    ["product/settings/workspace/plan-member", 0],
  ] as const) {
    await page.goto(url(screen));
    await expect(link("Billing"), screen).toHaveCount(billing);
    await expect(link("Members"), screen).toHaveCount(1);
  }
});
