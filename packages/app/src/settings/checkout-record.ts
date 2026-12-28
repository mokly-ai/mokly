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

/** The workspace a Checkout is for, by its id. */
export interface CheckoutWorkspace {
  id: string;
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
  const { workspaceId, openedOver, expiresAt } = value;
  const page = isFields(openedOver) ? parseRecordedPage(openedOver) : undefined;
  if (
    typeof workspaceId !== "string" ||
    (openedOver !== null && page === undefined) ||
    typeof expiresAt !== "number" ||
    !Number.isFinite(expiresAt)
  ) {
    return undefined;
  }
  return page === undefined
    ? { workspaceId, expiresAt }
    : { workspaceId, openedOver: page, expiresAt };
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
 * The page that a Checkout landing of one workspace returns to, from the
 * record it arrived with: the record's page when the record is that
 * workspace's. A landing for another workspace, or a Checkout whose visit was
 * opened over no page, returns nowhere.
 */
export function checkoutPage(
  record: CheckoutRecord | undefined,
  landing: CheckoutWorkspace,
): RecordedPage | undefined {
  return record?.workspaceId === landing.id ? record.openedOver : undefined;
}

/**
 * End the Checkout return of one workspace for the signed-in account
 * `userId` at `now`, so no later landing returns through its record. The
 * record of another workspace's Checkout stays for that workspace's landing,
 * and a record the tab holds in another shape goes. Without a `workspaceId`,
 * the account's record goes whatever its workspace.
 */
export function endCheckoutReturn(
  userId: string,
  workspaceId: string | undefined,
  now: number,
): void {
  const owner = accountOwner(userId);
  const record = parseCheckout(readTabRecord(owner, checkoutName, now));
  if (workspaceId !== undefined && record && record.workspaceId !== workspaceId)
    return;
  removeTabRecord(owner, checkoutName);
}
