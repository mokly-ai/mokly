import type { Browser, Locator, Page } from "@playwright/test";

import { settingsPath } from "../../navigation/paths";
import { publicationPathFor } from "../addresses";
import { expect, freshEmail, open, signIn, test } from "../harness";
import { currentUserId, grantProject } from "../members";
import { publish } from "../publish";

import { canvasFrame, publishedProject, publishedViewerReady } from "./support";

/**
 * Two members of one private project, each in their own browser: the owner,
 * who published it, and a second person with a direct grant, so both have
 * member access and a socket. A new account's display name is its address, so
 * presence names each by the part before the `@`.
 */
async function twoReaders(page: Page, browser: Browser) {
  const made = await publishedProject(page, "presence");
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const guest = await context.newPage();
  const email = freshEmail("presence guest");
  await signIn(guest, email);
  await grantProject(page, made.projectId, await currentUserId(guest));
  return {
    made,
    guest,
    ownerName: made.email.split("@")[0] ?? made.email,
    guestName: email.split("@")[0] ?? email,
  };
}

async function openScreen(page: Page, path: string, screen: string) {
  await open(page, `${path}?catalogueScreen=${screen}`);
  await publishedViewerReady(page);
}

function screenOf(page: Page): string | null {
  return new URL(page.url()).searchParams.get("catalogueScreen");
}

/**
 * Open a screen by its catalogue row, as a reader moves inside the viewer. A
 * page load would close the reader's socket, and the others would see them
 * leave.
 */
async function choose(page: Page, title: "Start" | "Notice") {
  await page
    .locator("[data-mokly-shell]")
    .getByRole("navigation", { name: "Catalogue" })
    .getByRole("link", { name: new RegExp(`^${title}( Changed)?$`) })
    .click();
  await expect.poll(() => screenOf(page)).toBe(title.toLowerCase());
}

test("two members see each other in the bar and on the canvas, and History draws its clock alone below 86rem while they show", async ({
  page,
  browser,
}) => {
  const { made, guest, ownerName, guestName } = await twoReaders(page, browser);
  await page.setViewportSize({ width: 1280, height: 900 });
  await openScreen(page, made.publicationPath, "start");
  const history = page.getByTestId("viewer-history");
  await expect(history).toHaveText("History");

  await openScreen(guest, made.publicationPath, "start");
  const avatar = page.getByRole("button", { name: guestName + ", Start" });
  await expect(avatar).toBeVisible();
  await expect(
    guest.getByRole("button", { name: ownerName + ", Start" }),
  ).toBeVisible();
  await expect(history).toHaveText("");
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(history).toHaveText("History");

  const frame = await canvasFrame(guest, "Start").first().boundingBox();
  if (!frame) throw new Error("the guest's canvas shows no Start frame");
  await guest.mouse.move(frame.x + frame.width / 2, frame.y + 40);
  await guest.mouse.move(frame.x + frame.width / 2, frame.y + 60);
  await expect(
    page.locator(".mbk-canvas-cursor").filter({ hasText: guestName }),
  ).toBeVisible();

  await guest.context().close();
  await expect(avatar).toBeHidden();
});

test("a member goes to another once, follows them onto each screen, and Stop ends following", async ({
  page,
  browser,
}) => {
  const { made, guest, guestName } = await twoReaders(page, browser);
  await openScreen(page, made.publicationPath, "start");
  await openScreen(guest, made.publicationPath, "notice");
  const menu = async (item: "Go to" | "Follow") => {
    await page.getByRole("button", { name: guestName + ", Notice" }).click();
    await page.getByRole("menuitem", { name: item }).click();
  };

  await menu("Go to");
  await expect.poll(() => screenOf(page)).toBe("notice");
  await choose(guest, "Start");
  await expect(
    page.getByRole("button", { name: guestName + ", Start" }),
  ).toBeVisible();
  expect(screenOf(page)).toBe("notice");

  await page.getByRole("button", { name: guestName + ", Start" }).click();
  await page.getByRole("menuitem", { name: "Follow" }).click();
  await expect.poll(() => screenOf(page)).toBe("start");
  const stop = page.getByRole("button", {
    name: "Stop following " + guestName,
  });
  await expect(stop).toBeVisible();
  await expect(page.getByText("Following " + guestName)).toBeVisible();

  await choose(guest, "Notice");
  await expect.poll(() => screenOf(page)).toBe("notice");

  await stop.click();
  await expect(stop).toBeHidden();
  await choose(guest, "Start");
  await expect(
    page.getByRole("button", { name: guestName + ", Start" }),
  ).toBeVisible();
  expect(screenOf(page)).toBe("notice");
  await guest.context().close();
});

/** The zoom that a zoom pill shows, such as `63%`, once it shows one. */
async function zoomOf(pill: Locator): Promise<string> {
  await expect(pill).toContainText(/\d+%/);
  return /\d+%/.exec((await pill.textContent()) ?? "")?.[0] ?? "";
}

test("Go to on the same screen of another publication keeps the reader's own zoom and pan", async ({
  page,
  browser,
}) => {
  const { made, guest, guestName } = await twoReaders(page, browser);
  const other = await publish(made.token, made.projectId, {
    branch: "feature/presence",
  });
  await openScreen(
    guest,
    await publicationPathFor(page, made.projectId, other.id),
    "start",
  );
  await openScreen(page, made.publicationPath, "start");
  const pill = page.getByRole("group", { name: "Zoom" });
  let zoom = await zoomOf(pill);
  for (const step of [1, 2]) {
    await pill.getByRole("button", { name: "Zoom in" }).click();
    await expect(pill, "zoom step " + step).not.toContainText(zoom);
    zoom = await zoomOf(pill);
  }
  const frame = canvasFrame(page, "Start — desktop");
  const before = await frame.boundingBox();
  if (!before) throw new Error("the reader's canvas shows no Start frame");

  await page
    .getByRole("button", { name: guestName + ", Start · presence" })
    .click();
  await page.getByRole("menuitem", { name: "Go to" }).click();
  await expect(page).toHaveURL(new RegExp(`publications/${other.id}`));
  await publishedViewerReady(page);
  await expect(pill).toContainText(zoom);
  const offset = async () => {
    const after = await frame.boundingBox();
    return after
      ? Math.max(Math.abs(after.x - before.x), Math.abs(after.y - before.y))
      : Number.POSITIVE_INFINITY;
  };
  await expect.poll(offset).toBeLessThan(2);
  await guest.context().close();
});

test("a member on a project page without a viewer shows in the others' bar with no place", async ({
  page,
  browser,
}) => {
  const { made, guest, ownerName } = await twoReaders(page, browser);
  await openScreen(guest, made.publicationPath, "start");
  await openScreen(page, made.publicationPath, "start");
  await expect(
    guest.getByRole("button", { name: ownerName + ", Start" }),
  ).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  const { workspaceSlug, projectSlug } = made;
  await open(
    page,
    settingsPath({ pane: "project", workspaceSlug, projectSlug }),
  );
  await expect(
    page.getByRole("heading", { level: 1, name: "Project", exact: true }),
  ).toBeVisible();
  await expect(
    guest.getByRole("button", { name: ownerName, exact: true }),
  ).toBeVisible();
  await guest.context().close();
});
