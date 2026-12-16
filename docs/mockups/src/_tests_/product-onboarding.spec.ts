import { expect, test } from "@playwright/test";

import { addresses, workspace, sample } from "../fixtures/product";
import { billing, onboarding } from "../fixtures/product-states";
import { visibilityLines } from "../fixtures/project-visibility";

import { productRun, productSchemes, productViewports } from "./product-runs";

/**
 * Onboarding from the emailed sign-in link: the page that waits for the link,
 * the workspace, install and repository steps, and the address suggestion
 * that keeps each form filled.
 */

for (const viewport of productViewports)
  for (const scheme of productSchemes) {
    const { url, label, size } = productRun(viewport, scheme);

    test(
      "onboarding keeps email entry unauthenticated: " + label,
      async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto(url("product/account/magic-link"));
        await expect(
          page.getByRole("heading", { name: "Check your email" }),
        ).toBeVisible();
        await expect(
          page.locator(
            ".review-account, .fo-stage, [aria-label='Settings sections']",
          ),
        ).toHaveCount(0);
        await expect(
          page.getByText("Open the sign-in link sent to cal@example.com."),
        ).toBeVisible();
        await page.goto(url("product/account/create-workspace/empty"));
        await expect(
          page.getByRole("textbox", { name: "Workspace name" }),
        ).toHaveValue("");
        await expect(
          page.getByRole("button", {
            name: "Create workspace",
            exact: true,
          }),
        ).toBeDisabled();
        await page.goto(url("product/account/choose-repository/loading"));
        await expect(
          page.getByText("mokly-ai/mokly-cloud", { exact: true }),
        ).toHaveCount(0);
        await expect(page.locator("[aria-busy=true]").first()).toBeVisible();
      },
    );

    test(
      "the install step offers one way on and names only a suspension: " +
        label,
      async ({ page }) => {
        await page.setViewportSize(size);
        for (const state of [undefined, "empty", "error"] as const) {
          const where = "install-app/" + (state ?? "default");
          await page.goto(
            url("product/account/install-app" + (state ? "/" + state : "")),
          );
          // A control that navigates is an anchor, so the way on is found by
          // its test id exactly as the refusal fragment's own read does.
          const install = page.getByTestId("firna-button-primary");
          await expect(install, where).toHaveCount(1);
          await expect(install, where).toHaveText("Install on GitHub");
          await expect(
            page.getByTestId("firna-button-secondary"),
            where,
          ).toHaveCount(0);
          // The workspace's GitHub account is what the step exists to bind,
          // so no row may name the absence the one action removes.
          for (const absent of ["Not connected", "GitHub account"])
            await expect(
              page.getByText(absent),
              where + " " + absent,
            ).toHaveCount(0);
          // The only fact the step draws is the one state it cannot clear.
          const suspended = state === "error";
          const facts = page.locator(".fo-facts");
          await expect(facts, where).toHaveCount(suspended ? 1 : 0);
          const resume = page.getByRole("link", { name: "Resume on GitHub" });
          await expect(resume, where).toHaveCount(suspended ? 1 : 0);
          if (!suspended) continue;
          await expect(facts.locator("dt"), where).toHaveText("App");
          await expect(facts.locator("dd"), where).toContainText(
            workspace.installationSuspended,
          );
          await expect(resume, where).toHaveAttribute(
            "href",
            workspace.manageUrl,
          );
          await expect(resume, where).toHaveAttribute("target", "_blank");
        }
      },
    );

    test(
      "the repository step is one field over one link: " + label,
      async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto(url("product/account/choose-repository"));
        const selectors = page.getByTestId("firna-selector");
        await expect(selectors).toHaveCount(2);
        const field = selectors.filter({ hasText: "Repository" });
        await expect(field).toHaveCount(1);
        await expect(field).toContainText(sample.repository);
        // The closed field is what the reader opens; nothing is drawn open.
        await expect(page.getByTestId("firna-options-list")).toHaveCount(0);
        // Two connected accounts have two pages on GitHub, so the line opens
        // the pane that holds both rather than leaving for either.
        const manage = page.getByRole("link", {
          name: "Manage repository access",
        });
        await expect(manage).toHaveAttribute(
          "data-mokly-link",
          "product/settings/github",
        );
        await expect(manage).not.toHaveAttribute("target", "_blank");
        // The config path select holds the one path found in the chosen
        // repository, so no custom field is drawn.
        await expect(
          selectors.filter({ hasText: "Config path" }),
        ).toContainText(onboarding.configPaths[0]);
        await expect(
          page.getByRole("textbox", { name: "Custom path" }),
        ).toHaveCount(0);
        // The project's address follows the repository: the slug suggested
        // for it and the address that slug gives. Who can open the project's
        // publications is chosen beneath, at the free plan's Public, and the
        // choice says it in place of the free plan's sentence.
        await expect(
          page.getByRole("textbox", { name: "Project slug" }),
        ).toHaveValue(onboarding.projectSlug);
        await expect(page.locator(".fo-address-preview code")).toHaveText(
          addresses.project,
        );
        const visibility = page.getByRole("radiogroup", { name: "Visibility" });
        await expect(
          visibility.getByRole("radio", { name: "Public" }),
        ).toBeChecked();
        await expect(
          visibility.getByRole("radio", { name: "Private" }),
        ).not.toBeChecked();
        await expect(page.getByText(visibilityLines.public)).toBeVisible();
        await expect(page.getByText(billing.publicProjects)).toHaveCount(0);
        const create = page.getByTestId("firna-button-primary");
        await expect(create).toHaveCount(1);
        await expect(create).toHaveText("Create project");
        await expect(page.getByTestId("firna-button-secondary")).toHaveCount(0);

        await page.goto(url("product/account/choose-repository/empty"));
        const empty = page
          .getByTestId("firna-selector")
          .filter({ hasText: "Repository" });
        await expect(empty).toContainText("No repositories yet");
        await expect(empty.getByRole("button")).toHaveCount(0);
        await expect(
          page.getByRole("link", { name: "Manage repository access" }),
        ).toHaveAttribute("data-mokly-link", "product/settings/github");
        // With nothing to choose nothing is found, so the select holds Custom
        // path and its field holds the default name.
        await expect(
          page.getByTestId("firna-selector").filter({ hasText: "Config path" }),
        ).toContainText("Custom path");
        await expect(
          page.getByRole("textbox", { name: "Custom path" }),
        ).toHaveValue(onboarding.config);
        // With nothing to choose there is nothing to suggest an address from.
        await expect(
          page.getByRole("textbox", { name: "Project slug" }),
        ).toHaveValue("");
        await expect(
          page.getByRole("button", { name: "Create project", exact: true }),
        ).toBeDisabled();

        await page.goto(url("product/account/choose-repository/error"));
        await expect(
          page.getByRole("heading", { name: "Repositories couldn’t load" }),
        ).toBeVisible();
        await expect(page.getByTestId("firna-selector")).toHaveCount(0);
        const retry = page.getByTestId("firna-button-primary");
        await expect(retry).toHaveCount(1);
        await expect(retry).toHaveText("Try again");
        await expect(page.getByTestId("firna-button-secondary")).toHaveCount(0);
      },
    );

    test(
      "the config path select holds the path chosen: " + label,
      async ({ page }) => {
        await page.setViewportSize(size);
        const paths = onboarding.configPaths;
        // The first path found is chosen, or the one the reader picked. A
        // found path draws no custom field, and Create project leads on.
        for (const [slug, held] of [
          ["", paths[0]],
          ["/picked", paths[2]],
        ] as const) {
          await page.goto(
            url("product/account/choose-repository/config-paths" + slug),
          );
          await expect(
            page
              .getByTestId("firna-selector")
              .filter({ hasText: "Config path" }),
          ).toContainText(held);
          await expect(
            page.getByRole("textbox", { name: "Custom path" }),
          ).toHaveCount(0);
          await expect(
            page.getByRole("textbox", { name: "Project slug" }),
          ).toHaveValue(onboarding.projectSlug);
          await expect(
            page.getByRole("link", { name: "Create project", exact: true }),
          ).toHaveCount(1);
        }
        // Custom path draws its field beneath the select: the path the
        // select held, or the default name when nothing was found.
        for (const [slug, typed] of [
          ["/custom", paths[0]],
          ["/none", onboarding.config],
        ] as const) {
          await page.goto(
            url("product/account/choose-repository/config-paths" + slug),
          );
          await expect(
            page
              .getByTestId("firna-selector")
              .filter({ hasText: "Config path" }),
          ).toContainText("Custom path");
          const custom = page.getByRole("textbox", { name: "Custom path" });
          await expect(custom).toHaveValue(typed);
          await expect(custom).toBeEditable();
          await expect(
            page.getByRole("link", { name: "Create project", exact: true }),
          ).toHaveCount(1);
        }
      },
    );

    test(
      "the config path read holds the select and Create project: " + label,
      async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto(
          url("product/account/choose-repository/config-paths/loading"),
        );
        // The select's waiting form holds the read's name.
        await expect(
          page.locator(".fo-wait-field").filter({ hasText: "Config path" }),
        ).toContainText("Finding config files");
        await expect(
          page.getByRole("textbox", { name: "Custom path" }),
        ).toHaveCount(0);
        await expect(
          page.getByRole("button", { name: "Create project", exact: true }),
        ).toBeDisabled();
        await expect(
          page.getByRole("textbox", { name: "Project slug" }),
        ).toHaveValue(onboarding.projectSlug);
      },
    );

    test(
      "address suggestion progress keeps each populated form: " + label,
      async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto(
          url("product/account/create-workspace/suggestion-loading"),
        );
        await expect(
          page.getByRole("textbox", { name: "Workspace name" }),
        ).toHaveValue(onboarding.workspace);
        await expect(
          page.getByRole("textbox", { name: "Workspace slug" }),
        ).toHaveValue(onboarding.workspaceSlug);
        await expect(
          page.getByText("Finding an available address…"),
        ).toBeVisible();

        await page.goto(
          url("product/account/choose-repository/suggestion-loading"),
        );
        await expect(
          page.getByText("mokly-ai/mokly-cloud", { exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("textbox", { name: "Project slug" }),
        ).toHaveValue(onboarding.projectSlug);
        await expect(
          page.getByText("Finding an available address…"),
        ).toBeVisible();
      },
    );
  }
