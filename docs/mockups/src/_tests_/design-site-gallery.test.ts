/**
 * The gallery page: each listed project is one link that opens the
 * project's page in the application, named for the project and described by
 * what it is; each shows the picture of the page's scheme from the files
 * that the site serves; the first frame is selected; and the page closes
 * with the address that an owner writes to. The home's Browse module links
 * the page.
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

import { outputRoot } from "./catalogue-paths";
import {
  assertHoverChangesMoreThanColor,
  attribute,
  byClass,
  cssRules,
  elements,
  label,
  repositoryRoot,
  siteDocument,
  siteStyles,
  type Element,
} from "./design-site-test-helpers";

const gallery = "marketing-site/gallery";

/** The listed projects in the page's order, as the approved copy gives them. */
const PROJECTS = [
  [
    "firna/mokly",
    "Open Mokly",
    "The design tool itself: the app, this website and the emails.",
  ],
  [
    "firna/conductive",
    "Open Conductive",
    "A coding tool for the browser and the Mac, where agents work on their own branch.",
  ],
] as const;

/** The elements of one tag name under a node, in document order. */
function tags(node: Parameters<typeof elements>[0], name: string): Element[] {
  return elements(node, (element) => element.tagName === name);
}

/** The text of the elements that an ARIA id reference list names. */
function referenced(root: Element, ids: string | undefined): string {
  return (ids ?? "")
    .split(" ")
    .map((id) => {
      const [target] = elements(root, (node) => attribute(node, "id") === id);
      assert.ok(target, `no element has the id ${id}`);
      return label(target);
    })
    .join(" ");
}

/** The gallery document's `main` and its route in one view. */
function galleryMain(
  viewport: "mobile" | "desktop",
  scheme: "light" | "dark" = "light",
) {
  const { document, route } = siteDocument(gallery, viewport, scheme);
  const main = tags(document, "main")[0];
  assert.ok(main, "gallery main");
  return { main, route };
}

for (const viewport of ["mobile", "desktop"] as const) {
  test(`${viewport}: each project is one link to its page for a reader with no account`, () => {
    const { main } = galleryMain(viewport);
    assert.equal(
      label(tags(main, "h1")[0]!),
      "Made with Mokly. Open any project.",
    );
    const cards = byClass(main, "site-gallery-card");
    assert.deepEqual(
      cards.map((card) => [
        label(byClass(card, "site-frame-name")[0]!),
        referenced(main, attribute(card, "aria-labelledby")),
        referenced(main, attribute(card, "aria-describedby")),
      ]),
      PROJECTS,
    );
    for (const card of cards) {
      assert.equal(card.tagName, "a");
      assert.equal(
        attribute(card, "data-mokly-link"),
        "app/viewer/branch/signed-out",
      );
      assert.deepEqual(tags(card, "a"), [card], "Open is drawn, not a link");
    }
    assert.deepEqual(
      cards.map((card) => [
        byClass(card, "site-frame-name--selected").length,
        byClass(card, "site-sel-handle").length,
      ]),
      [
        [1, 4],
        [0, 0],
      ],
      "the first frame is selected with its corner handles",
    );
  });

  for (const scheme of ["light", "dark"] as const)
    test(`${viewport} ${scheme}: each project holds a decorative picture for each scheme from the site's files`, () => {
      const { main, route } = galleryMain(viewport, scheme);
      for (const [card, [address]] of byClass(main, "site-gallery-card").map(
        (node, index) => [node, PROJECTS[index]!] as const,
      )) {
        const pictures = tags(card, "img");
        assert.deepEqual(
          pictures.map((image) => [
            attribute(image, "class"),
            attribute(image, "alt"),
          ]),
          [
            ["site-gallery-image site-gallery-image--light", ""],
            ["site-gallery-image site-gallery-image--dark", ""],
          ],
        );
        for (const [image, picture] of pictures.map(
          (node, index) => [node, index === 0 ? "light" : "dark"] as const,
        )) {
          const file = new URL(
            attribute(image, "src") ?? "",
            `https://catalogue.test/${route}`,
          ).pathname;
          const source = `apps/site/gallery/${address.replace("/", "-")}-${picture}.webp`;
          assert.equal(file, `/static/${source}`);
          assert.ok(existsSync(resolve(repositoryRoot, source)), source);
          assert.ok(existsSync(resolve(outputRoot, file.slice(1))), file);
        }
      }
    });

  test(`${viewport}: the page closes with the address that an owner writes to`, () => {
    const { main } = galleryMain(viewport);
    const closing = byClass(main, "site-gallery-add")[0]!;
    assert.equal(label(tags(closing, "h2")[0]!), "Add your project.");
    assert.equal(
      label(tags(closing, "p")[0]!),
      "Is your Mokly project public? Send its link to hello@mokly.ai.",
    );
    assert.deepEqual(
      tags(closing, "a").map((link) => attribute(link, "href")),
      ["mailto:hello@mokly.ai"],
    );
  });

  test(`${viewport}: the home's Browse module opens the gallery under its copy`, () => {
    const { document } = siteDocument("marketing-site/home", viewport);
    const text = byClass(
      byClass(document, "site-module--browse")[0]!,
      "site-module-text",
    )[0]!;
    assert.deepEqual(
      tags(text, "a").map((link) => [
        label(link),
        attribute(link, "class"),
        attribute(link, "data-mokly-link"),
      ]),
      [
        [
          "See real projects →",
          "site-button site-button--secondary",
          "marketing-site/gallery",
        ],
      ],
    );
  });
}

test("the page shows only the picture of its scheme", () => {
  const rules = cssRules(siteStyles(gallery)).map((rule) => [
    rule.selector.trim().replace(/\s+/g, " "),
    rule.declarations.trim(),
  ]);
  const hidden = (selector: string) =>
    rules.some(
      ([selectors, declarations]) =>
        selectors!.split(",").some((part) => part.trim() === selector) &&
        /display: none/.test(declarations!),
    );
  assert.ok(hidden(".site-gallery-image--dark"), "light page hides dark");
  assert.ok(
    hidden('[data-color-scheme="dark"] .site-gallery-image--light'),
    "dark page hides light",
  );
  assert.ok(
    rules.some(
      ([selector, declarations]) =>
        selector === '[data-color-scheme="dark"] .site-gallery-image--dark' &&
        /display: block/.test(declarations!),
    ),
    "dark page shows dark",
  );
});

test("a project frame and the address change more than color on hover", () => {
  assertHoverChangesMoreThanColor(
    ["site-gallery-card", "site-gallery-mail"],
    gallery,
  );
});
