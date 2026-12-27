import { removeQueryKeys } from "../navigation/query";
import { validateReturnTo } from "../navigation/return-to";
import {
  accountOwner,
  readTabRecord,
  writeTabRecord,
} from "../navigation/tab-storage";

import type { SurfaceId } from "./panes";
import {
  carrySettings,
  checkoutKeys,
  paneQuery,
  splitDialogQuery,
} from "./routes";

/**
 * The page beneath the Billing pane, which the pane's ways back return to. The
 * API builds every Checkout return address, and it names only the pane, so
 * the tab remembers the page: each time the pane opens over a product page,
 * the opening record of that page replaces the one before, and each Checkout
 * that the pane starts keeps the page of its own visit in a Checkout record,
 * which `checkout-record.ts` holds. The dialog's own keys, such as the project
 * that gives the pane its workspace, are kept beside the page, because they
 * address the dialog, not the page. The page's title is the one that the
 * control which opened the dialog over it gave, because the full-screen
 * route names the page it goes back to. Both records are the signed-in
 * account's, so they serve no other account in the tab.
 */

/** The name of each account's one opening record in the tab. */
const openingName = "billing-opening";

/** How long a record lives: an hour, the life of a stored Checkout request. */
export const billingRecordLifeMs = 60 * 60 * 1000;

/** A page that the Billing pane was opened over, and the dialog over it. */
export interface RecordedPage {
  /** The page's path, and its own query without `checkout`. */
  page: string;
  /** The dialog's pairs of the recorded address, such as its project. */
  dialog: string;
  /** The page's title, when the control that opened the dialog gave one. */
  title?: string;
}

/** The opening record: the page, whose pane it was, and until when. */
export interface OpeningRecord extends RecordedPage {
  workspaceId: string;
  /** The history entry the dialog was drawn on, which its route takes over. */
  entry?: string;
  expiresAt: number;
}

/** The fields of a stored value of some shape. */
export type Fields = Readonly<Record<string, unknown>>;

/** Whether a stored value has fields at all. */
export function isFields(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Whether the application may return a reader to an address as it is. */
function returnable(address: string): boolean {
  return validateReturnTo(address) === address;
}

/** The path of a recorded page, without its query. */
export function pathOf(page: string): string {
  const split = page.indexOf("?");
  return split === -1 ? page : page.slice(0, split);
}

/**
 * The page an address is beneath the dialog, and the dialog over it: the
 * path with the page's own query without the Checkout landing's key, and the
 * dialog's pairs, each kept byte for byte, with the page's title.
 */
export function recordedPage(
  pathname: string,
  search: string,
  title: string | undefined,
): RecordedPage {
  const { page: query, dialog } = splitDialogQuery(search);
  const own = removeQueryKeys(query, checkoutKeys);
  const page = own.length > 0 ? `${pathname}?${own}` : pathname;
  return title === undefined ? { page, dialog } : { page, dialog, title };
}

/**
 * The recorded page that stored fields describe, or nothing for fields of
 * another shape. The page, and the page with the dialog's keys back on it,
 * must each be an address the application may return a reader to, so a
 * record changed outside the application never leads anywhere else.
 */
export function parseRecordedPage(value: Fields): RecordedPage | undefined {
  const { page, dialog, title } = value;
  if (
    typeof page !== "string" ||
    typeof dialog !== "string" ||
    (title !== undefined && typeof title !== "string") ||
    !returnable(page) ||
    !returnable(carrySettings(page, dialog))
  ) {
    return undefined;
  }
  return title === undefined ? { page, dialog } : { page, dialog, title };
}

/**
 * The opening record a stored value describes. The tab removes a record once
 * it lapsed, so a record must carry its lapse time.
 */
function parseOpening(value: unknown): OpeningRecord | undefined {
  if (!isFields(value)) return undefined;
  const recorded = parseRecordedPage(value);
  const { workspaceId, entry, expiresAt } = value;
  if (
    recorded === undefined ||
    typeof workspaceId !== "string" ||
    (entry !== undefined && typeof entry !== "string") ||
    typeof expiresAt !== "number" ||
    !Number.isFinite(expiresAt)
  ) {
    return undefined;
  }
  return entry === undefined
    ? { ...recorded, workspaceId, expiresAt }
    : { ...recorded, workspaceId, entry, expiresAt };
}

/**
 * Record the page beneath the Billing pane for the signed-in account
 * `userId` and the pane's workspace, at `now` in milliseconds since the
 * epoch, in place of the account's earlier opening record. `entry` is the
 * history entry the dialog is drawn on.
 */
export function recordOpening(
  userId: string,
  workspaceId: string,
  opened: RecordedPage,
  entry: string | undefined,
  now: number,
): void {
  const record: OpeningRecord = {
    ...opened,
    workspaceId,
    ...(entry === undefined ? {} : { entry }),
    expiresAt: now + billingRecordLifeMs,
  };
  writeTabRecord(accountOwner(userId), openingName, record);
}

/**
 * The opening record of the signed-in account `userId` while it lives at
 * `now`. Reading keeps it.
 */
export function openingRecord(
  userId: string,
  now: number,
): OpeningRecord | undefined {
  return parseOpening(readTabRecord(accountOwner(userId), openingName, now));
}

/** Where the reader is: the history entry, and the address's path. */
export interface VisitPlace {
  entry: string | undefined;
  pathname: string;
  /** The path of the full-screen Billing route the reader is on. */
  route: string;
}

/**
 * The page that an opening record names for the visit the reader is on: the
 * page that the dialog handed this full-screen route over from. That visit is
 * on the history entry the record names, at the route's address or, while the
 * router still moves there from the page it replaces, at that page's address.
 * Any other visit, such as one from the settings index, gets nothing.
 */
export function visitOpening(
  record: OpeningRecord | undefined,
  at: VisitPlace,
): OpeningRecord | undefined {
  if (record?.entry === undefined || record.entry !== at.entry) {
    return undefined;
  }
  return at.pathname === at.route || at.pathname === pathOf(record.page)
    ? record
    : undefined;
}

/** Each page's title, as the control that opened settings over it named it. */
const namedTitles = new Map<string, string>();

/**
 * Name the page at `pathname` by `title`, for the opening records of this
 * document. The control that opens the settings dialog over a page knows the
 * page's title, so it names the page as it opens the dialog.
 */
export function namePage(pathname: string, title: string): void {
  namedTitles.set(pathname, title);
}

/**
 * The title of the page at `pathname`: the one that its control named in
 * this document, or else the one that the opening record of the signed-in
 * account `userId` keeps for the same page while it lives at `now`, such as
 * after a reload. With a `workspaceId`, only a record of that workspace counts.
 */
export function pageTitle(
  userId: string,
  pathname: string,
  now: number,
  workspaceId?: string,
): string | undefined {
  const named = namedTitles.get(pathname);
  if (named !== undefined) return named;
  const stored = openingRecord(userId, now);
  if (workspaceId !== undefined && stored?.workspaceId !== workspaceId)
    return undefined;
  return stored !== undefined && pathOf(stored.page) === pathname
    ? stored.title
    : undefined;
}

/**
 * The address a wide surface reopens the dialog at over a recorded page, for
 * a Checkout landing or a Billing route that came from the page: the page
 * with the dialog's recorded keys back on it, so the pane reads the workspace
 * that it read over the page, such as the one whose Checkout ended, then the
 * route's pane and query.
 */
export function reopenAddress(
  recorded: RecordedPage,
  pane: SurfaceId,
  search: string,
): string {
  return paneQuery(carrySettings(recorded.page, recorded.dialog), pane, search);
}
