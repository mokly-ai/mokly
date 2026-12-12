import type { Page } from "@playwright/test";

import { sql } from "../database-fixture";

/** Whose Claude login a test marks: a person's own, or a workspace's. */
export type LoginOwner = { userId: string } | { workspaceId: string };

/**
 * Mark one owner's stored Claude login as refused, as the gateway's report of
 * a refusal that lasts until its owner acts does. No route marks a login,
 * because the report comes from the gateway, so a test puts the mark where
 * that report would; the API reads it back, so nothing the reader sees is
 * invented.
 */
export function refuseLogin(owner: LoginOwner): void {
  const [kind, id] =
    "userId" in owner
      ? ["user", owner.userId]
      : ["organization", owner.workspaceId];
  sql(`
    UPDATE agent_logins
    SET refused_at = now(), refusal = 'unauthorized'
    WHERE subject_kind = '${kind}' AND subject_id = '${id}'
      AND agent = 'claude';
  `);
}

/** Claude's row in the open Agents pane, in the dialog or in the layer. */
export function claudeRow(page: Page) {
  return page.getByTestId("agent-login-claude");
}

/** The Connect modal, over whichever Agents pane opened it. */
export function connectModal(page: Page) {
  return page.getByRole("dialog", { name: "Connect Claude" });
}
