import { createHash, randomBytes } from "node:crypto";

import type { Locator, Page } from "@playwright/test";

import { desktopVerifierKey } from "../navigation/desktop-sign-in";

import { apiOrigin } from "./origins";

/**
 * A verifier of the window's own form, made here rather than by the entry
 * screen, which only the desktop shell draws, and its S256 challenge.
 */
export function freshVerifier(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString("hex");
  return {
    verifier,
    challenge: createHash("sha256").update(verifier).digest("base64url"),
  };
}

/**
 * Keep a verifier in this tab, where the window's entry screen keeps it. Only
 * the desktop shell draws that screen, so a browser tab has to be given the
 * state the screen would have left.
 */
export async function keepVerifier(
  page: Page,
  verifier: string,
  returnTo = "/dashboard",
): Promise<void> {
  await page.evaluate(
    ([key, attempt]) =>
      window.sessionStorage.setItem(key, JSON.stringify(attempt)),
    [desktopVerifierKey, { verifier, returnTo }] as const,
  );
}

/** The verifier this tab still keeps, if any. */
export async function keptVerifier(page: Page): Promise<string | null> {
  return page.evaluate((key) => {
    const raw = window.sessionStorage.getItem(key);
    if (raw === null) return null;
    const attempt: unknown = JSON.parse(raw);
    if (
      typeof attempt !== "object" ||
      attempt === null ||
      !("verifier" in attempt) ||
      typeof attempt.verifier !== "string"
    )
      throw new Error("The desktop sign-in record has no verifier.");
    return attempt.verifier;
  }, desktopVerifierKey);
}

/** Whom this page's browser is signed in as, read from the API itself. */
export async function signedInAs(page: Page): Promise<string | number> {
  return page.evaluate(async (origin) => {
    const response = await fetch(origin + "/v1/session", {
      credentials: "include",
    });
    if (!response.ok) return response.status;
    return ((await response.json()) as { user: { email: string } }).user.email;
  }, apiOrigin);
}

/** The page's own controls, in order. */
export function controls(page: Page) {
  return page.locator("main").getByRole("button");
}

/** Lucide's arrow-up-right in one control, the glyph of a control that leaves. */
export function externalGlyphIn(control: Locator) {
  return control.locator('svg path[d="M7 17 17 7"]');
}
