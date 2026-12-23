import { expect, test } from "@playwright/test";

import { failureReference, onboarding } from "../fixtures/product-states";

import { refusals } from "./drawn-refusals";
import { productRun, productSchemes, productViewports } from "./product-runs";

/**
 * Every refused write that a product page draws: the cause, the way back and
 * the reference of the write-failure fragment, beside the control that sent
 * the request. `drawn-refusals.ts` holds the table of those pages.
 */

/**
 * Where the drawn fragment put the cause and the reference, read back from the
 * document: what a screen meant to compose is what drifts. The way back is
 * found by its test id rather than its tag, because a control that navigates
 * is an anchor and one that submits is a button, and a screen may wrap either.
 */
function failureOrder() {
  const fragment = document.querySelector(".fo-write-failure");
  const precedes = (first: Element | null, second: Element | null) =>
    first !== null &&
    second !== null &&
    (first.compareDocumentPosition(second) &
      Node.DOCUMENT_POSITION_FOLLOWING) !==
      0;
  const control =
    fragment?.querySelector('[data-testid^="firna-button"]') ?? null;
  return {
    fragments: document.querySelectorAll(".fo-write-failure").length,
    causeAbove: precedes(
      fragment?.querySelector('[role="alert"]') ?? null,
      control,
    ),
    references: fragment?.querySelectorAll("details").length ?? 0,
    detailsBelow: precedes(control, fragment?.querySelector("details") ?? null),
  };
}

for (const viewport of productViewports)
  for (const scheme of productSchemes) {
    const { url, label, size } = productRun(viewport, scheme);

    test(
      "every drawn refusal stands beside the control that made it: " + label,
      async ({ page }) => {
        await page.setViewportSize(size);
        for (const refusal of refusals) {
          // Several drawings of one screen draw a refusal now, so the subject a
          // failure names has to be the drawing rather than the screen.
          const where = refusal.id;
          await page.goto(url(refusal.id));
          const fragment = page.locator(".fo-write-failure");
          await expect(fragment.getByRole("alert"), where).toHaveCount(
            refusal.cause ? 1 : 0,
          );
          if (refusal.cause !== undefined)
            await expect(fragment.getByRole("alert"), where).toHaveText(
              refusal.cause,
            );
          await expect(
            fragment.locator('[data-testid^="firna-button"]').first(),
            where,
          ).toHaveText(refusal.back);
          await expect(fragment.getByText(failureReference), where).toHaveCount(
            refusal.reference ? 1 : 0,
          );
          expect(await page.evaluate(failureOrder), where).toEqual({
            fragments: 1,
            causeAbove: refusal.cause !== undefined,
            references: refusal.reference ? 1 : 0,
            detailsBelow: refusal.reference,
          });
          if (refusal.resting)
            await expect(
              page.getByRole("button", {
                name: refusal.resting,
                exact: true,
              }),
              where,
            ).toBeVisible();
          if (refusal.marks !== undefined) {
            const marked = page.getByRole("textbox", {
              name: "Email",
              exact: true,
            });
            await expect(marked, where).toHaveAttribute("aria-invalid", "true");
            await expect(marked, where).toHaveValue(onboarding.incompleteEmail);
            await expect(page.getByText(refusal.marks), where).toHaveCount(1);
            // Nothing about the reader's address reaches the other controls.
            await expect(
              page.locator('[data-testid="firna-button-secondary"]'),
              where,
            ).toHaveText(["Continue with GitHub", "Continue with Google"]);
          }
          if (refusal.password !== undefined) {
            // A password field has no textbox role, so its label finds it.
            const field = page.getByLabel("Password", { exact: true });
            await expect(field, where).toHaveValue(refusal.password.kept);
            if (refusal.password.marks === undefined)
              await expect(field, where).not.toHaveAttribute(
                "aria-invalid",
                "true",
              );
            else {
              await expect(field, where).toHaveAttribute(
                "aria-invalid",
                "true",
              );
              await expect(
                page.getByText(refusal.password.marks),
                where,
              ).toHaveCount(1);
            }
          }
          if (!refusal.address) continue;
          // The address is not what this refusal was about, so it is neither
          // marked as the cause nor taken away from the reader.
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
  }
