import { tokens } from "@mokly-cloud/tokens/tokens";
import { expect, test } from "@playwright/test";

import { onboarding } from "../fixtures/product-states";
import { site } from "../fixtures/site";

import { rgb } from "./color-metrics";
import { providerToasts } from "./drawn-toasts";
import { productRun, productSchemes, productViewports } from "./product-runs";

/**
 * The account family's shared panel and header, and what its entry screens
 * offer: links to the public site, and the toast that says a refused start
 * or a way in that is not open yet of GitHub or Google.
 */

/** Every account screen, the identity its header names and the step it reports. */
const accountFrame = [
  ["sign-up", "none", 0],
  ["sign-in", "none", 0],
  ["sign-in/preview-password", "none", 0],
  ["magic-link", "link", 0],
  ["sign-in/desktop", "none", 0],
  ["oauth-authorize", "signed-in", 0],
  ["oauth-authorize/desktop", "signed-in", 0],
  ["oauth-code", "none", 0],
  ["callback/desktop-expired", "none", 0],
  ["create-workspace", "signed-in", 1],
  ["install-app", "signed-in", 2],
  ["install-app/member", "signed-in", 2],
  ["install-app/reviewer", "signed-in", 2],
  ["install-app/connect", "signed-in", 2],
  ["choose-repository", "signed-in", 3],
  ["choose-repository/cli", "signed-in", 3],
  ["callback/install-requested", "signed-in", 0],
  ["callback/install-conflict", "signed-in", 0],
  ["callback/install-denied", "signed-in", 0],
  ["project-created", "signed-in", 0],
] as const;

/** The three setup steps, in the order the progress strip reports them. */
const stepLabels = ["Workspace", "Install", "Repository"] as const;

/** Elements painted with the one solid accent a screen is allowed to spend. */
function accentFills(fill: string) {
  return [...document.querySelectorAll("*")].filter(
    (node) => getComputedStyle(node).backgroundColor === fill,
  ).length;
}

for (const viewport of productViewports)
  for (const scheme of productSchemes) {
    const { url, label, size } = productRun(viewport, scheme);

    test(
      "account entry leaves for the public site: " + label,
      async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto(url("app/account/sign-up"));
        await expect(
          page.getByRole("link", { name: "Mokly home" }),
        ).toHaveAttribute("href", site.home);
        for (const [name, href] of [
          ["Terms", site.terms],
          ["Privacy", site.privacy],
        ] as const)
          await expect(
            page.getByRole("link", { name, exact: true }).first(),
          ).toHaveAttribute("href", href);
        await page
          .locator(".fo-account-switch")
          .getByRole("link", { name: "Sign in" })
          .click();
        await expect(page.locator("[data-mkc-screen]")).toHaveAttribute(
          "data-mkc-screen",
          "app/account/sign-in",
        );
        await page.goto(url("app/account/sign-up/empty"));
        await expect(
          page.getByRole("textbox", { name: "Email", exact: true }),
        ).toHaveValue("");
        await expect(
          page.getByRole("button", { name: "Continue with email" }),
        ).toBeDisabled();
      },
    );

    test(
      "the entry screens say a provider's message in the toast at the bottom centre: " +
        label,
      async ({ page }) => {
        await page.setViewportSize(size);
        for (const drawn of providerToasts) {
          const where = drawn.id;
          await page.goto(url(where));
          // One message, in the one toast, announced by its own role: an
          // alert for a refused start and a status for a way in that is not
          // open yet. Nothing else on the page announces it.
          const region = page.getByRole("region", { name: "Notifications" });
          const toast = region.getByTestId("firna-toast");
          await expect(toast, where).toHaveCount(1);
          await expect(toast, where).toHaveAttribute("role", drawn.role);
          await expect(page.getByRole("alert"), where).toHaveCount(
            drawn.role === "alert" ? 1 : 0,
          );
          await expect(page.getByRole("status"), where).toHaveCount(
            drawn.role === "status" ? 1 : 0,
          );
          await expect(toast, where).toHaveText(
            drawn.title + drawn.description,
          );
          // The card's own tone icon, and its close control in the tab order.
          await expect(
            toast.locator('[aria-hidden="true"] svg'),
            where,
          ).toHaveCount(1);
          const close = toast.getByRole("button", {
            name: "Dismiss " + drawn.title,
            exact: true,
          });
          await expect(close, where).toHaveAttribute("tabindex", "0");
          // Settled: the live regions spoke and cleared, so they hold nothing.
          expect(
            await page.evaluate(() =>
              [
                ...document.querySelectorAll(
                  "[aria-live=polite], [aria-live=assertive]",
                ),
              ].map((live) => live.textContent),
            ),
            where,
          ).toEqual(["", ""]);
          // The card stands at the bottom centre of the viewport, 16px above
          // its edge, whatever the panel above it holds.
          const box = (await toast.boundingBox())!;
          expect(
            Math.abs(box.x + box.width / 2 - size.width / 2),
            where,
          ).toBeLessThanOrEqual(1);
          expect(size.height - (box.y + box.height), where).toBe(16);
          // Nothing is said beside a control: no fragment, no notice line and
          // no reference.
          for (const beside of [
            ".fo-write-failure",
            ".fo-error-details",
            ".fo-notice",
          ])
            await expect(page.locator(beside), where).toHaveCount(0);
          // Every control is at rest with its own label, the closed way in
          // opens nothing and every other way in leads on. The provider
          // controls are found by their test id because a control that
          // navigates is an anchor.
          const providers = page.locator(
            '[data-testid="firna-button-secondary"]',
          );
          await expect(providers, where).toHaveText([
            "Continue with GitHub",
            "Continue with Google",
          ]);
          for (const name of ["Continue with GitHub", "Continue with Google"])
            if (name === drawn.closed)
              await expect(
                providers.filter({ hasText: name }),
                where + ": the closed way in opens nothing",
              ).not.toHaveAttribute("data-mokly-link", /.*/);
            else
              await expect(
                providers.filter({ hasText: name }),
                where + ": " + name + " leads on",
              ).toHaveAttribute("data-mokly-link", /.+/);
          await expect(
            page.getByRole("button", {
              name: "Continue with email",
              exact: true,
            }),
            where,
          ).toBeVisible();
          // The address is not what the message is about, so it is neither
          // marked nor taken away from the reader.
          const field = page.getByRole("textbox", {
            name: "Email",
            exact: true,
          });
          await expect(field, where).toHaveValue(onboarding.email);
          await expect(field, where).not.toHaveAttribute(
            "aria-invalid",
            "true",
          );
        }
      },
    );

    test(
      "the account family shares one panel and one header: " + label,
      async ({ page }) => {
        await page.setViewportSize(size);
        const fill = rgb(tokens.color[scheme].accentSolid);
        const heights = new Set<number>();
        for (const [screen, identity, step] of accountFrame) {
          await page.goto(url("app/account/" + screen));
          const panel = page.locator(".fo-account-panel");
          const header = page.locator(".fo-account-header");
          await expect(panel).toBeVisible();
          expect((await panel.boundingBox())!.width).toBe(
            viewport === "desktop" ? 440 : 350,
          );
          await expect(panel.locator(".review-brand")).toHaveCount(1);
          await expect(header.locator(".review-brand")).toHaveCount(0);
          await expect(header.locator(":scope > *")).toHaveCount(
            identity === "none" ? 0 : 1,
          );
          const named = header.locator(".review-account");
          await expect(named).toHaveCount(identity === "signed-in" ? 1 : 0);
          if (identity === "signed-in") {
            // The fixture reader has set a display name, so the name is the
            // label and the email is the tooltip behind it.
            await expect(named, screen).toContainText("Cal");
            await expect(named, screen).toHaveAttribute(
              "title",
              onboarding.email,
            );
          }
          expect((await header.boundingBox())!.height).toBe(48);
          heights.add((await header.boundingBox())!.height);
          const progress = panel.locator(".fo-account-progress");
          await expect(progress).toHaveCount(step ? 1 : 0);
          if (step) {
            const strip = progress.locator(".fo-steps");
            const count = progress.locator(".fo-step-count");
            await expect(count.locator(".fo-step-count-label")).toHaveText(
              stepLabels[step - 1] +
                "Step " +
                step +
                " of " +
                stepLabels.length,
            );
            await expect(
              count.locator(".fo-step-track > [aria-current=step]"),
            ).toHaveCount(1);
            await expect(
              count.locator(".fo-step-track > [data-complete]"),
            ).toHaveCount(step - 1);
            if (viewport === "desktop") {
              await expect(strip).toBeVisible();
              await expect(count).toBeHidden();
              await expect(strip.locator("[aria-current=step]")).toHaveText(
                String(step) + stepLabels[step - 1],
              );
            } else {
              await expect(strip).toBeHidden();
              await expect(count).toBeVisible();
            }
          }
          const primaries = await page
            .getByTestId("firna-button-primary")
            .count();
          expect(primaries).toBeLessThanOrEqual(1);
          expect(await page.evaluate(accentFills, fill)).toBe(primaries);
        }
        expect(heights.size).toBe(1);
      },
    );
  }
