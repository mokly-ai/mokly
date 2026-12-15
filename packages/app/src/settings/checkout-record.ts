import {
  accountOwner,
  readTabRecord,
  removeTabRecord,
  writeTabRecord,
} from "../navigation/tab-storage";

import {
  billingRecordLifeMs,
  isFields,
  parseRecordedPage,
} from "./billing-return";
import type { RecordedPage } from "./billing-return";

/**
 * The tab's record of one Checkout, which its landing returns through. The
 * Billing pane makes it in the same step as it sends the reader to Checkout,
 * with the page that this visit of the pane was opened over, or with no page
 * for a visit opened over none, such as one from the compact settings index.
 * A later Checkout's record replaces it, and a landing never makes one. A
 * landing for the record's workspace keeps it until its return ends, so a
 * reload or a change of width during the confirmation keeps the page. The
 * record is the account's that started the Checkout, and it serves no other
 * account in the tab.
 */

/** The name of each account's one Checkout record in the tab. */
const checkoutName = "billing-checkout";

/** The workspace a Checkout is for: its id, and the slug its landing names. */
export interface CheckoutWorkspace {
  id: string;
  slug: string;
}

/**
 * The visit that starts one Checkout: the signed-in account that it serves,
 * and the page that it was opened over, if it was.
 */
export interface CheckoutVisit {
  /** The account that starts the Checkout, by its user ID. */
  userId: string;
  /** The page the Checkout returns to, if the visit was opened over one. */
  page: RecordedPage | undefined;
}

/** One Checkout's record: whose it is, where it returns, and until when. */
export interface CheckoutRecord {
  workspaceId: string;
  workspaceSlug: string;
  /** The page this visit of the pane was opened over, if it was. */
  openedOver?: RecordedPage;
  expiresAt: number;
}

/**
 * The record a stored value describes. The tab removes a record once it
 * lapsed, so a record must carry its lapse time.
 */
function parseCheckout(value: unknown): CheckoutRecord | undefined {
  if (!isFields(value)) return undefined;
  const { workspaceId, workspaceSlug, openedOver, expiresAt } = value;
  const page = isFields(openedOver) ? parseRecordedPage(openedOver) : undefined;
  if (
    typeof workspaceId !== "string" ||
    typeof workspaceSlug !== "string" ||
    (openedOver !== null && page === undefined) ||
    typeof expiresAt !== "number" ||
    !Number.isFinite(expiresAt)
  ) {
    return undefined;
  }
  return page === undefined
    ? { workspaceId, workspaceSlug, expiresAt }
    : { workspaceId, workspaceSlug, openedOver: page, expiresAt };
}

/**
 * Record one Checkout of a workspace for the account of the visit that
 * starts it, at `now`, in milliseconds since the epoch, with the page that
 * the visit was opened over, in place of the account's earlier Checkout
 * record.
 */
export function recordCheckout(
  workspace: CheckoutWorkspace,
  visit: CheckoutVisit,
  now: number,
): void {
  const { page } = visit;
  writeTabRecord(accountOwner(visit.userId), checkoutName, {
    workspaceId: workspace.id,
    workspaceSlug: workspace.slug,
    openedOver:
      page === undefined
        ? null
        : { page: page.page, dialog: page.dialog, title: page.title },
    expiresAt: now + billingRecordLifeMs,
  });
}

/**
 * The Checkout record of the signed-in account `userId` while it lives at
 * `now`. Reading keeps it.
 */
export function checkoutRecord(
  userId: string,
  now: number,
): CheckoutRecord | undefined {
  return parseCheckout(readTabRecord(accountOwner(userId), checkoutName, now));
}

/**
 * The workspace a Checkout landing is for: its id once the landing has read
 * it, and before that the slug its address names.
 */
export type LandingWorkspace = { id: string } | { slug: string };

/**
 * The page a Checkout landing returns to, from the record it arrived with:
 * the record's page when the landing is for the record's workspace. A landing
 * for another workspace, or a Checkout whose visit was opened over no page,
 * returns nowhere.
 */
export function checkoutPage(
  record: CheckoutRecord | undefined,
  landing: LandingWorkspace,
): RecordedPage | undefined {
  if (record === undefined) return undefined;
  const ours =
    "id" in landing
      ? record.workspaceId === landing.id
      : record.workspaceSlug === landing.slug;
  return ours ? record.openedOver : undefined;
}

/**
 * End the Checkout return of one workspace for the signed-in account
 * `userId` at `now`, so no later landing returns through its record. The
 * record of another workspace's Checkout stays for that workspace's landing,
 * and a record the tab holds in another shape goes.
 */
export function endCheckoutReturn(
  userId: string,
  workspaceId: string,
  now: number,
): void {
  const owner = accountOwner(userId);
  const record = parseCheckout(readTabRecord(owner, checkoutName, now));
  if (record !== undefined && record.workspaceId !== workspaceId) return;
  removeTabRecord(owner, checkoutName);
}
