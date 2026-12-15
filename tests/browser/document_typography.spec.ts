import { expect, type Locator } from "@playwright/test";

import { test } from "./browser_test.js";
import { serveCatalogue } from "./catalogue_fixture.js";
import { documentFavicon } from "./document_error_allowance.js";
import { documentFaces, loadedViewerFaces } from "./document_faces.js";

let fixture: Awaited<ReturnType<typeof serveCatalogue>>;
test.beforeEach(({ allowBrowserError }) => {
  documentFavicon(allowBrowserError, fixture.url);
});
test.beforeAll(async () => {
  fixture = await serveCatalogue({
    "specs/payment.md": `---
title: Payment terms
---
# Payment terms

When an invoice is due, and what a customer sees once it is late.

## Due dates

Every invoice is due 30 days after it is issued, and invoice numbers keep the form \`INV-1042\`.

## Overdue invoices

An overdue invoice shows a reminder, as the [overdue invoice](#overdue-invoices) shows.

| Days overdue | Reminder |
| --- | --- |
| 1 | Reminder email |
| 7 | Second email |

## Payment methods

- Card
- Bank transfer
`,
  });
});
test.afterAll(async () => fixture?.close());

const DESKTOP = {
  body: {
    fontSize: "14.5px",
    lineHeight: "23.925px",
    fontFamily:
      'Geist, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
    color: "rgb(13, 20, 16)",
    backgroundColor: "rgb(255, 255, 255)",
    paddingTop: "36px",
    paddingRight: "44px",
    paddingBottom: "44px",
    paddingLeft: "44px",
  },
  measure: {
    maxWidth: "720px",
  },
  h1: {
    fontSize: "26px",
    fontWeight: "700",
    lineHeight: "32.5px",
    letterSpacing: "-0.39px",
    marginTop: "0px",
    marginBottom: "12px",
  },
  h2: {
    fontSize: "17px",
    fontWeight: "700",
    lineHeight: "22.95px",
    letterSpacing: "-0.17px",
    marginTop: "28px",
    marginBottom: "8px",
  },
  p: {
    fontSize: "14.5px",
    lineHeight: "23.925px",
    marginTop: "0px",
    marginBottom: "14px",
  },
  link: {
    color: "rgb(6, 122, 69)",
    fontWeight: "600",
    textDecorationLine: "underline",
    textDecorationThickness: "1px",
    textUnderlineOffset: "3px",
  },
  code: {
    fontSize: "12.5px",
    fontFamily: '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    paddingTop: "1px",
    paddingLeft: "5px",
    borderTopWidth: "1px",
    borderTopColor: "rgb(225, 228, 222)",
    borderTopLeftRadius: "5px",
    backgroundColor: "rgb(241, 242, 238)",
  },
  table: {
    fontSize: "13.5px",
    borderCollapse: "collapse",
    marginBottom: "14px",
  },
  th: {
    fontWeight: "650",
    paddingTop: "7px",
    paddingLeft: "12px",
    backgroundColor: "rgb(241, 242, 238)",
    borderTopWidth: "1px",
    borderTopColor: "rgb(225, 228, 222)",
    textAlign: "left",
    verticalAlign: "top",
  },
  td: {
    paddingTop: "7px",
    paddingLeft: "12px",
    borderTopColor: "rgb(225, 228, 222)",
    textAlign: "left",
  },
  ul: {
    paddingLeft: "22px",
    marginTop: "0px",
    marginBottom: "14px",
  },
  secondItem: {
    marginTop: "4px",
  },
  tableFillsMeasure: true,
};

const MOBILE = {
  ...DESKTOP,
  body: {
    ...DESKTOP.body,
    fontSize: "14px",
    lineHeight: "23.1px",
    paddingTop: "22px",
    paddingRight: "18px",
    paddingBottom: "28px",
    paddingLeft: "18px",
  },
  h1: {
    ...DESKTOP.h1,
    fontSize: "22px",
    lineHeight: "27.5px",
    letterSpacing: "-0.33px",
  },
  p: { ...DESKTOP.p, fontSize: "14px", lineHeight: "23.1px" },
};

const TEMPLATE = {
  body: "body",
  measure: "main",
  h1: "h1",
  h2: "h2",
  p: "p",
  link: "a",
  code: "code",
  table: "table",
  th: "th",
  td: "td",
  ul: "ul",
  secondItem: "li + li",
};

/** Read every compared property, and whether the table fills its measure. */
function computedParts(root: Locator) {
  return root.evaluate(
    (_element, input) => {
      const read = (selector: string, names: readonly string[]) => {
        const element = document.querySelector(selector);
        if (!element) return `missing ${selector}`;
        const style = getComputedStyle(element);
        let surface = element;
        // Native documents paint the canvas on html; transparent descendants show that same surface.
        while (
          getComputedStyle(surface).backgroundColor === "rgba(0, 0, 0, 0)" &&
          surface.parentElement
        )
          surface = surface.parentElement;
        return Object.fromEntries(
          names.map((name) => [
            name,
            name === "backgroundColor"
              ? getComputedStyle(surface).backgroundColor
              : style.getPropertyValue(
                  name.replace(
                    /[A-Z]/g,
                    (letter) => `-${letter.toLowerCase()}`,
                  ),
                ),
          ]),
        );
      };
      const table = document.querySelector<HTMLElement>(input.selectors.table);
      const parent = table?.parentElement;
      return {
        ...Object.fromEntries(
          Object.entries(input.properties).map(([part, names]) => [
            part,
            read(input.selectors[part as keyof typeof TEMPLATE], names),
          ]),
        ),
        tableFillsMeasure:
          table && parent
            ? Math.round(table.getBoundingClientRect().width) ===
              Math.round(
                parent.clientWidth -
                  parseFloat(getComputedStyle(parent).paddingLeft) -
                  parseFloat(getComputedStyle(parent).paddingRight),
              )
            : false,
      };
    },
    {
      properties: Object.fromEntries(
        Object.entries(DESKTOP).flatMap(([part, values]) =>
          typeof values === "object" ? [[part, Object.keys(values)]] : [],
        ),
      ),
      selectors: TEMPLATE,
    },
  );
}

for (const [viewport, width, expected] of [
  ["desktop", 1200, DESKTOP],
  ["mobile", 390, MOBILE],
] as const)
  test(`${viewport}: rendered documents keep the Markdown typography`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${fixture.url}/static/mokly-generated/payment/index.html`);
    await expect(
      page.getByRole("heading", { name: "Payment terms", level: 1 }),
    ).toHaveText("Payment terms");
    const rendered = await computedParts(page.locator("html"));
    expect(rendered).toEqual(expected);
    expect(rendered.tableFillsMeasure).toBe(true);
  });

test("a rendered document loads Geist and Geist Mono from the viewer", async ({
  page,
}) => {
  await page.goto(`${fixture.url}/static/mokly-generated/payment/index.html`);
  await expect
    .poll(() => documentFaces(page.locator("html")))
    .toEqual(loadedViewerFaces(`${fixture.url}/mokly-viewer/fonts/`));
});
