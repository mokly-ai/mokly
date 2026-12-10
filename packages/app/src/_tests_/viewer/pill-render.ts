/**
 * Draws the publication pill as static markup for the pill tests, with the
 * press doubles in place of Expo Router. The package Button stays the real one,
 * because the pill's parts are drawn inside it.
 */
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { createElement } from "react";
import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { PublicationTrigger } from "../../viewer/pill";

// Expo Router cannot load outside its runtime, so the router resolves to the
// press doubles. The package Button stays the real one, because the pill's
// parts are drawn inside it. The hook belongs to this file's own process.
const doubles = new URL("../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return { url: doubles, shortCircuit: true };
    return next(specifier, context);
  },
});

export const theme = paletteUiTheme("light");

export type Pill = Omit<
  ComponentProps<typeof PublicationTrigger>,
  "open" | "onOpen"
>;

/** One publication pill in one composition of the bar, as static markup. */
export async function drawn(props: Pill, compact: boolean): Promise<string> {
  const { PublicationTrigger } = await import("../../viewer/pill");
  const { CompactBarProvider } = await import("../../viewer/bar-width");
  return renderToStaticMarkup(
    createElement(SharedUiThemeProvider, {
      theme,
      children: createElement(CompactBarProvider, {
        compact,
        labels: true,
        children: createElement(PublicationTrigger, {
          ...props,
          open: false,
          onOpen: () => {},
        }),
      }),
    }),
  );
}

/** The one Button's accessible name, and the markup inside the Button. */
export function control(html: string): { name: string; inside: string } {
  const buttons = [
    ...html.matchAll(
      /<button[^>]*aria-label="([^"]*)"[^>]*>([\s\S]*)<\/button>/g,
    ),
  ];
  assert.equal(buttons.length, 1);
  return { name: buttons[0]?.[1] ?? "", inside: buttons[0]?.[2] ?? "" };
}

/**
 * The text of the one element whose whole class is this, inside some markup:
 * every text up to the tag that closes it, through the elements it holds.
 */
export function textOf(markup: string, className: string): string {
  const starts = [
    ...markup.matchAll(new RegExp(`<[a-z]+ class="${className}"[^>]*>`, "g")),
  ];
  assert.equal(starts.length, 1, className);
  const start = starts[0];
  const rest = markup.slice((start?.index ?? 0) + (start?.[0].length ?? 0));
  let depth = 1;
  let text = "";
  for (const piece of rest.matchAll(/<(\/?)[a-z][^>]*>|[^<]+/g)) {
    if (!piece[0].startsWith("<")) {
      text += piece[0];
      continue;
    }
    depth += piece[1] === "/" ? -1 : 1;
    if (depth === 0) break;
  }
  return text;
}

/**
 * The markup of the one element whose class list holds this class, through
 * the tag that closes it. It fails when no element or more than one has it,
 * so a check never reads a copy of the part.
 */
export function partOf(markup: string, className: string): string {
  const starts = [
    ...markup.matchAll(
      new RegExp(
        `<([a-z]+) class="(?:[^"]* )?${className}(?: [^"]*)?"[^>]*>`,
        "g",
      ),
    ),
  ];
  assert.equal(starts.length, 1, className);
  const start = starts[0];
  const from = start?.index ?? 0;
  let depth = 0;
  for (const piece of markup.slice(from).matchAll(/<(\/?)[a-z][^>]*?(\/?)>/g)) {
    if (piece[2] === "/") continue;
    depth += piece[1] === "/" ? -1 : 1;
    if (depth === 0)
      return markup.slice(from, from + (piece.index ?? 0) + piece[0].length);
  }
  return markup.slice(from);
}
