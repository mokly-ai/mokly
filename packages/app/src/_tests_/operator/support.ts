import { createHash, randomUUID } from "node:crypto";

import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { sql } from "../database-fixture";
import { readyScreen, signIn } from "../harness";

import { operatorEmail } from "./identity";

/**
 * Reopen the operator address's own link admission window. The API admits
 * one link request per address per minute, and every operator test signs in
 * with the suite's one operator address, so each would otherwise wait out the
 * window of the test before it. This clears the row the limit keeps, keyed as
 * `mkc-auth` keys it: the SHA-256 of `email:` and the address. The request
 * still goes through the real admission.
 */
function reopenOperatorWindow(): void {
  const key = createHash("sha256")
    .update(`email:${operatorEmail}`)
    .digest("hex");
  sql(`DELETE FROM auth_rate_limits WHERE key = '${key}'`);
}

/** Sign the operator in through the real magic link, then open `address`. */
export async function signInAsOperator(
  page: Page,
  address?: string,
): Promise<void> {
  reopenOperatorWindow();
  await signIn(page, operatorEmail, address);
}

/** Sign the operator in and open one address of the section. */
export async function signInOperator(
  page: Page,
  address: string,
  screen: string,
): Promise<void> {
  await signInAsOperator(page, address);
  await readyScreen(page, screen);
}

/**
 * Store `count` accounts whose addresses start with `prefix`, each created a
 * second after the one before, as sign-up stores them. Only an account's
 * record is needed, and no sign-in process makes dozens of them quickly, so
 * they are written where sign-up would write them; the API reads them back.
 * None has used a session, so none has a last-active date.
 */
export function fillUsers(prefix: string, count: number): void {
  sql(`
    INSERT INTO users (id, email, name, created_at)
    SELECT gen_random_uuid(),
           '${prefix}' || lpad(step::text, 3, '0') || '@example.com',
           '${prefix}' || lpad(step::text, 3, '0') || '@example.com',
           now() - interval '1 day' + (step * interval '1 second')
    FROM generate_series(1, ${count}) AS step;
  `);
}

/** An ID that no record has. */
export function unknownId(): string {
  return randomUUID();
}

/** The record rows of a list that lead to one kind of record. */
export function recordLinks(page: Page, path: string): Locator {
  return page.locator(`main a[href^="${path}/"]`);
}

/** Wait until no region of the page waits for a read. */
export async function settled(page: Page): Promise<void> {
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}
