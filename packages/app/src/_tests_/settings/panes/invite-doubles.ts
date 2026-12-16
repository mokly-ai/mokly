import type { ReactNode } from "react";

import { createDrafts } from "../../../settings/drafts";

/**
 * The stand-ins of `members-pane.test.ts`, which resolves `@firna/ui/modal`,
 * `settings/dirty.tsx` and `data/workspaces.ts` to this module. A server
 * render runs no effect and keeps no provider between renders, so these keep
 * what the invite modal needs across them:
 *
 * - the settings drafts are one real drafts store that every render shares,
 *   so a modal drawn again reads what the last one held;
 * - the modal frame draws its content in place and records the close that
 *   Escape and a press outside call;
 * - inviting records the request and answers at once.
 *
 * Everything else is the real module.
 */
export * from "../../../settings/dirty";
export * from "../../../data/workspaces";

/** The settings drafts that every render reads and writes. */
export const drafts = createDrafts();

/** `useDraft` over the shared store: the held text, or the saved one. */
export function useDraft(
  field: string,
  saved: string,
): [string, (next: string) => void] {
  return [drafts.held(field) ?? saved, (next) => drafts.hold(field, next)];
}

/** The close each drawn modal frame was given, newest last. */
export const modalCloses: (() => void)[] = [];

/** The package modal frame, drawing its content in place. */
export function WebModalFrame({
  onClose,
  children,
}: {
  onClose: () => void;
  children: ReactNode;
}) {
  modalCloses.push(onClose);
  return children;
}

/** Each invitation sent, in order. */
export const invited: { workspaceId: string; email: string; role: string }[] =
  [];

/** Inviting, recorded and answered at once. */
export async function inviteMember(
  workspaceId: string,
  input: { email: string; role: string },
): Promise<void> {
  invited.push({ workspaceId, ...input });
}
