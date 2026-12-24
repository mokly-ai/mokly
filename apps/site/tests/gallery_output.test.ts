import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";

import {
  GALLERY_PROJECTS,
  GALLERY_SCHEMES,
  pictureName,
} from "../src/gallery.js";
import { SITE_PATHS } from "../src/navigation.js";
import { sitePath } from "../src/workspace.js";

import {
  attribute,
  byClass,
  byTag,
  one,
  referencedLabel,
} from "./helpers/html.js";
import { anchors, builtPage, byId, namedLinks } from "./helpers/site-output.js";

/** The gallery page's `main`. */
function galleryMain() {
  const [main] = byTag(builtPage(SITE_PATHS.gallery), "main");
  assert.ok(main, "gallery main");
  return main;
}

/** The text of the elements that an ARIA id reference list names. */
function referenced(root: ReturnType<typeof galleryMain>, ids: string) {
  return ids
    .split(" ")
    .map((id) => referencedLabel(byId(root, id)))
    .join(" ");
}

test("each listed project is one link to its address in the application, in the list's order", () => {
  const main = galleryMain();
  const cards = byClass(main, "site-gallery-card");
  assert.deepEqual(
    cards.map((card) => [
      card.tagName,
      attribute(card, "href"),
      referenced(main, attribute(card, "aria-labelledby") ?? ""),
      referenced(main, attribute(card, "aria-describedby") ?? ""),
      anchors(card).length,
    ]),
    GALLERY_PROJECTS.map((project) => [
      "a",
      `/${project.workspace}/${project.project}`,
      `Open ${project.name}`,
      project.summary,
      1,
    ]),
  );
  assert.deepEqual(
    cards.map((card) => [
      byClass(card, "site-frame-name--selected").length,
      byClass(card, "site-sel").length,
    ]),
    GALLERY_PROJECTS.map(() => [0, 0]),
    "no frame is selected at rest",
  );
  assert.deepEqual(namedLinks(one(main, "site-gallery-add")), [
    ["hello@mokly.ai", "mailto:hello@mokly.ai"],
  ]);
});

test("each project holds a decorative, lazy picture of each scheme from the site's own files", () => {
  const cards = byClass(galleryMain(), "site-gallery-card");
  for (const [index, project] of GALLERY_PROJECTS.entries()) {
    const card = cards[index];
    assert.ok(card, `${project.project} card`);
    const pictures = byTag(card, "img");
    assert.deepEqual(
      pictures.map((image) => [
        attribute(image, "class"),
        attribute(image, "alt"),
        attribute(image, "loading"),
        attribute(image, "width"),
        attribute(image, "height"),
      ]),
      GALLERY_SCHEMES.map((scheme) => [
        `site-gallery-image site-gallery-image--${scheme}`,
        "",
        "lazy",
        "1200",
        "750",
      ]),
    );
    for (const [place, scheme] of GALLERY_SCHEMES.entries()) {
      const source = attribute(pictures[place]!, "src") ?? "";
      const name = pictureName(project, scheme).replace(/\.webp$/, "");
      assert.match(source, new RegExp(`^/_astro/${name}\\.[\\w-]+\\.webp$`));
      assert.ok(existsSync(sitePath("dist", source)), source);
    }
  }
});

test("the home's Browse module opens the gallery under its copy", () => {
  const browse = byId(builtPage(SITE_PATHS.home), "browse");
  assert.deepEqual(namedLinks(one(browse, "site-module-text")), [
    ["See real projects", "/gallery/"],
  ]);
});
