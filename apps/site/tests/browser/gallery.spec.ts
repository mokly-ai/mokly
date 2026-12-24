import { type Page, expect, test } from "@playwright/test";

import {
  GALLERY_PROJECTS,
  type GalleryScheme,
  pictureName,
} from "../../src/gallery.js";
import { SITE_PATHS } from "../../src/navigation.js";

import { NARROW_WIDTH, openLargeText, scrollWidth } from "./large-text.js";
import { narrow } from "./menu.js";

/**
 * The gallery page in a browser: the picture that each scheme shows and
 * loads, the frames as assistive technology reads them, the columns of each
 * composition, and the page at 200% text. The built-output tests check the
 * addresses and the files of the pictures.
 */

/** The file name of a picture that a request asks for, without its hash. */
function requestedPicture(url: string): string | undefined {
  const match = /\/_astro\/([\w-]+)\.[\w-]+\.webp$/.exec(new URL(url).pathname);
  return match ? `${match[1]}.webp` : undefined;
}

/**
 * Open the gallery, scroll through it so that each shown picture loads, and
 * check that every frame shows the loaded picture of `scheme`. Return the
 * pictures that the page asked for.
 */
async function shownPictures(
  page: Page,
  route: string,
  scheme: GalleryScheme,
): Promise<string[]> {
  const requested = new Set<string>();
  page.on("request", (request) => {
    const name = requestedPicture(request.url());
    if (name) requested.add(name);
  });
  await page.goto(route);
  const cards = page.locator(".site-gallery-card");
  await expect(cards).toHaveCount(GALLERY_PROJECTS.length);
  for (const [index, project] of GALLERY_PROJECTS.entries()) {
    const card = cards.nth(index);
    await card.scrollIntoViewIfNeeded();
    const shown = card.locator("img").filter({ visible: true });
    await expect(shown, project.name).toHaveCount(1);
    await expect(shown).toHaveClass(new RegExp(`--${scheme}$`));
    await expect
      .poll(() =>
        shown.evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBe(1200);
  }
  return [...requested].sort();
}

/** The pictures of every listed project in one scheme. */
function picturesOf(scheme: GalleryScheme): string[] {
  return GALLERY_PROJECTS.map((project) => pictureName(project, scheme)).sort();
}

test(
  "each frame shows and loads only the picture of the page's scheme",
  { tag: "@scheme" },
  async ({ browser, page }, testInfo) => {
    const system =
      testInfo.project.use.colorScheme === "dark" ? "dark" : "light";
    const other = system === "dark" ? "light" : "dark";
    // The system scheme, then the reader's choice over it, each in a page
    // with an empty cache.
    expect(await shownPictures(page, SITE_PATHS.gallery, system)).toEqual(
      picturesOf(system),
    );
    const chosen = await browser.newPage({ colorScheme: system });
    expect(
      await shownPictures(
        chosen,
        `${SITE_PATHS.gallery}?scheme=${other}`,
        other,
      ),
    ).toEqual(picturesOf(other));
    await chosen.close();
    // With no script the page follows the system scheme. The browser then
    // loads each lazy picture at once, as the HTML standard says, so only
    // the shown picture is checked.
    const scriptless = await browser.newPage({
      colorScheme: system,
      javaScriptEnabled: false,
    });
    await shownPictures(scriptless, SITE_PATHS.gallery, system);
    await scriptless.close();
  },
);

test("each frame is one link named for its project, and its depictions stay hidden", async ({
  page,
}) => {
  await page.goto(SITE_PATHS.gallery);
  // The frame label and the selection are depictions; the drawn Open is
  // text in the link.
  const items = GALLERY_PROJECTS.map(
    (project) => `
      - listitem:
        - link "Open ${project.name}":
          - /children: equal
          - /url: /${project.workspace}/${project.project}
          - heading "${project.name}" [level=2]
          - text: ${JSON.stringify(`${project.summary} Open`)}`,
  );
  await expect(page.getByRole("main").getByRole("list")).toMatchAriaSnapshot(`
    - list:
      - /children: equal${items.join("")}
  `);
});

test("the frames take two columns on a desktop and one on a phone", async ({
  page,
}) => {
  await page.goto(SITE_PATHS.gallery);
  // The grid's tracks give the columns also when the list has one project.
  const columns = await page
    .locator(".site-gallery-grid")
    .evaluate(
      (grid) => getComputedStyle(grid).gridTemplateColumns.split(" ").length,
    );
  expect(columns).toBe(narrow(page) ? 1 : 2);
});

test(
  "at 200% text in a 320px window the gallery does not scroll sideways",
  { tag: "@mobile" },
  async ({ page }) => {
    await openLargeText(page, SITE_PATHS.gallery);
    await expect
      .poll(() => scrollWidth(page))
      .toBeLessThanOrEqual(NARROW_WIDTH);
  },
);
