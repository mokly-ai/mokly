import { registerHooks } from "node:module";
import { afterEach, beforeEach } from "node:test";
import { setImmediate } from "node:timers/promises";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";

import { settle } from "./oauth-authorize-doubles";

/**
 * The approval page in a DOM, signed in: where each answer sends the
 * browser. Expo Router resolves to the press doubles, and the session and the
 * authorization request to `oauth-authorize-doubles.ts`. The page's own
 * `window.location` records each address it is sent to. The hooks belong to
 * the test process of the file that imports this module.
 */
const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
const doubles = new URL("./oauth-authorize-doubles.ts", import.meta.url).href;
const doubled = ["/src/session/context.tsx", "/src/data/oauth.ts"];
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return { url: pressDoubles, shortCircuit: true };
    const resolved = next(specifier, context);
    if (
      context.parentURL !== doubles &&
      doubled.some((path) => resolved.url.endsWith(path))
    )
      return { url: doubles, shortCircuit: true };
    return resolved;
  },
});

/** Every address the page assigned itself, and every one it replaced itself with. */
export const sent = { assigned: [] as string[], replaced: [] as string[] };

/**
 * A reader who prefers reduced motion, so a busy control's spinner holds
 * still: a spinning one schedules frames for as long as its write runs, and
 * React would never settle while a test holds a write in flight.
 */
function preferReducedMotion(): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  });
}

beforeEach(() => {
  preferReducedMotion();
  sent.assigned.length = 0;
  sent.replaced.length = 0;
  for (const [method, list] of [
    ["assign", sent.assigned],
    ["replace", sent.replaced],
  ] as const)
    Object.defineProperty(window.location, method, {
      configurable: true,
      value: (address: string) => list.push(address),
    });
  // A page still leaving when its screen goes calls the trip off; the test's
  // page never leaves, so the call has nothing to stop.
  Object.defineProperty(window, "stop", {
    configurable: true,
    value: () => undefined,
  });
});

afterEach(settle);

/** The page for one address, drawn in the DOM. */
export async function drawPage(search: string): Promise<void> {
  const { OAuthAuthorizeScreen } =
    await import("../../../screens/account/oauth-authorize-screen");
  await act(async () => {
    render(
      createElement(SharedUiThemeProvider, {
        theme: paletteUiTheme("light"),
        children: createElement(OAuthAuthorizeScreen, { search }),
      }),
    );
    await setImmediate();
  });
}

/** Press one control, and let what it started settle. */
export async function press(control: string): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByTestId(control));
    await setImmediate();
  });
}

/** The page's one heading. */
export function heading(): string | null {
  return screen.getByRole("heading", { level: 1 }).textContent;
}
