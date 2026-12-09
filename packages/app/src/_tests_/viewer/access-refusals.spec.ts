import { expect, open, test } from "../harness";

import { publishedProject } from "./support";

/*
 * Each way the publication host can keep a private catalogue, or one of its
 * files, out leaves the reader a way on rather than a blank stage. Each step
 * opens the same publication with only its own refusal in place.
 */
test("a refused private catalogue leaves a retry, its own tab, or the comparison's own Try again", async ({
  page,
}) => {
  const made = await publishedProject(page, "refused-grant");
  const catalogueUrl = made.catalogueUrl as string;
  const publicationHost = new URL(catalogueUrl).host;

  await test.step("an expired credential leaves a retry rather than a blank stage", async () => {
    // The publication host refuses the exchange the way an expired grant is
    // refused; the app has to say so and offer the way back.
    await page.route("**/_access", (route) =>
      route.fulfill({ status: 401, body: "" }),
    );
    await open(page, made.publicationPath);
    await expect(
      page.getByText("This publication couldn’t open"),
    ).toBeVisible();
    await expect(page.getByTestId("access-retry")).toBeVisible();
    await page.unrouteAll({ behavior: "wait" });
  });

  await test.step("a browser that keeps the cookie out offers the catalogue its own tab", async () => {
    // The exchange succeeds and the cookie is dropped, which is what a blocked
    // third-party cookie looks like from this page: the catalogue answers 401.
    await page.route(
      (url) => url.host === publicationHost && url.pathname === "/",
      (route) => route.fulfill({ status: 401, body: "" }),
    );
    await open(page, made.publicationPath);
    await expect(
      page.getByText("Open the catalogue in its own tab"),
    ).toBeVisible();
    await expect(page.getByTestId("open-catalogue-tab")).toBeVisible();
    await page.unrouteAll({ behavior: "wait" });
  });

  await test.step("a comparison document that stays refused leaves the comparison's own Try again", async () => {
    // The host refuses the first comparison document that the package reads
    // itself on every attempt, also after the transport renews access, until
    // the step lifts the refusal. The frames' own reads of the documents'
    // styles are not the package's reads.
    let refused: string | undefined;
    await page.route(
      (url) =>
        url.host === publicationHost &&
        url.pathname.startsWith("/mokly-viewer/diffs/"),
      (route) => {
        const request = route.request();
        if (request.resourceType() !== "fetch") return route.fallback();
        refused ??= request.url();
        return request.url() === refused
          ? route.fulfill({ status: 401, body: "" })
          : route.fallback();
      },
    );
    await open(
      page,
      made.publicationPath + "?view=changes&catalogueScreen=start",
    );
    await expect(
      page.getByRole("heading", { level: 2, name: "Start" }),
    ).toBeVisible();
    // The compare modes stand in the Changes tab of the right panel.
    await page.getByRole("tab", { name: "Changes", exact: true }).click();
    await page
      .getByRole("button", { name: "Side by side", exact: true })
      .click();
    // The package names the failure and offers its own Try again, which no
    // host chrome covers.
    const failure = page.getByText("The comparison could not be loaded.");
    await expect(failure).toBeVisible();
    const retry = failure.getByRole("button", {
      name: "Try again",
      exact: true,
    });
    await expect(retry).toBeVisible();
    await page.unrouteAll({ behavior: "wait" });
    await retry.click();
    await expect(
      page.getByRole("figure", { name: /^Before Desktop · / }),
    ).toBeVisible();
    await expect(
      page.getByRole("figure", { name: /^Current Desktop · / }),
    ).toBeVisible();
  });
});
