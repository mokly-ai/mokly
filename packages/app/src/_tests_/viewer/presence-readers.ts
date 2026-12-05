import type { Browser, Page } from "@playwright/test";

import { freshEmail, open, signIn } from "../harness";
import { currentUserId, grantProject } from "../members";
import { apiOrigin } from "../origins";

import { publishedProject, publishedViewerReady } from "./support";

/** Name the signed-in account, as the account pane does. */
async function nameAccount(page: Page, name: string): Promise<void> {
  await page.evaluate(
    async ([origin, given]) => {
      const session = await fetch(`${origin}/v1/session`, {
        credentials: "include",
      });
      const { csrfToken } = (await session.json()) as { csrfToken: string };
      const answer = await fetch(`${origin}/v1/account`, {
        method: "PATCH",
        credentials: "include",
        headers: {
          "content-type": "application/json",
          "x-csrf-token": csrfToken,
        },
        body: JSON.stringify({ name: given }),
      });
      if (!answer.ok) throw new Error(`account name failed: ${answer.status}`);
    },
    [apiOrigin, name] as const,
  );
}

/**
 * Another person with a direct grant to the project, in a browser of their
 * own, so they have member access and a socket. A new account's display name
 * is its address, so presence names the person by the part before the `@`,
 * unless `name` names the account.
 */
export async function member(
  owner: Page,
  browser: Browser,
  projectId: string,
  name?: string,
): Promise<{ tab: Page; name: string }> {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const tab = await context.newPage();
  const email = freshEmail("presence guest");
  await signIn(tab, email);
  if (name !== undefined) await nameAccount(tab, name);
  await grantProject(owner, projectId, await currentUserId(tab));
  return { tab, name: name ?? email.split("@")[0] ?? email };
}

/**
 * Two members of one private project, each in their own browser: the owner,
 * who published it, and a second person with a direct grant.
 */
export async function twoReaders(page: Page, browser: Browser) {
  const made = await publishedProject(page, "presence");
  const guest = await member(page, browser, made.projectId);
  return {
    made,
    guest: guest.tab,
    ownerName: made.email.split("@")[0] ?? made.email,
    guestName: guest.name,
  };
}

export async function openScreen(page: Page, path: string, screen: string) {
  await open(page, `${path}?catalogueScreen=${screen}`);
  await publishedViewerReady(page);
}

export function screenOf(page: Page): string | null {
  return new URL(page.url()).searchParams.get("catalogueScreen");
}
