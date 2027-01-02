import { settingsPath } from "../navigation/paths";
import {
  keepQueryKeys,
  removeQueryKeys,
  setQueryValue,
} from "../navigation/query";

import type { SurfaceId } from "./panes";

/** The key that names a section of the open pane to scroll to. */
export const sectionKey = "settingsSection";

/**
 * The key that names the settings surface's project, by its id, where the
 * address's own page or pane names none.
 */
const projectKey = "settingsProject";

/** The sections a pane can be opened at: Billing's agent pool. */
export type SettingsSection = "pool";

const settingsKeys = new Set(["settings"]);

/** The Checkout landing's key, which is never the page's own. */
export const checkoutKeys: ReadonlySet<string> = new Set(["checkout"]);

const noKeys: ReadonlySet<string> = new Set();

/** The keys that the page beneath the dialog does not keep. */
const closedKeys = new Set(["settings", sectionKey, ...checkoutKeys]);

/**
 * The keys that address the open dialog: its pane, the section of the pane,
 * and its project.
 */
const dialogKeys = new Set(["settings", sectionKey, projectKey]);

/** The section that an address names, which only Billing reads. */
export function addressedSection(search: string): SettingsSection | undefined {
  return new URLSearchParams(search).get(sectionKey) === "pool"
    ? "pool"
    : undefined;
}

/** The project that an address names beside its own page or pane, by its id. */
export function addressedProject(search: string): string | undefined {
  return new URLSearchParams(search).get(projectKey) || undefined;
}

/** The workspace and project a settings surface is opened against. */
export interface SettingsScopeSlugs {
  workspaceSlug?: string;
  projectSlug?: string;
}

/** Whether a path is one of the durable settings routes. */
export function onSettingsRoute(pathname: string): boolean {
  return /^(?:\/[^/]+\/[^/]+)?\/settings(?:\/|$)/.test(pathname);
}

/**
 * The durable route form of one pane. Share and help links use it because it
 * works on every surface; the desktop dialog turns it into `?settings=`. A
 * pane whose scope lacks a slug that it needs has no address yet, and the
 * caller says what stands in: a rail entry waits disabled, with no link, and a
 * redirect names the page it lands on instead.
 */
export function paneRoute(
  pane: SurfaceId,
  scope: SettingsScopeSlugs,
): string | undefined {
  if (
    pane === "sections" ||
    pane === "account" ||
    pane === "personal-keys" ||
    pane === "signed-in-apps" ||
    pane === "agents"
  )
    return settingsPath({ pane });
  const { workspaceSlug, projectSlug } = scope;
  if (!workspaceSlug) return undefined;
  if (
    pane === "workspace" ||
    pane === "github" ||
    pane === "members" ||
    pane === "workspace-agents" ||
    pane === "billing"
  ) {
    return settingsPath({ pane, workspaceSlug });
  }
  return projectSlug
    ? settingsPath({ pane, workspaceSlug, projectSlug })
    : undefined;
}

/**
 * Whether a pane's route names no workspace and no project: the settings index
 * and the reader's own panes.
 */
export function namesNoScope(pane: SurfaceId): boolean {
  return paneRoute(pane, {}) !== undefined;
}

/**
 * `paneRoute` on the full-screen layer, which reaches each pane from the
 * settings index and goes back there. `projectId` stays beside each route, so
 * the index still lists that project's panes after any step back, also from a
 * pane whose own read still runs or failed. `query` is the rest of the route's
 * query.
 */
export function layerRoute(
  pane: SurfaceId,
  scope: SettingsScopeSlugs,
  projectId: string | undefined,
  query = "",
): string | undefined {
  const route = paneRoute(pane, scope);
  if (route === undefined) return undefined;
  const kept =
    projectId === undefined
      ? query
      : setQueryValue(query, projectKey, projectId);
  return kept.length > 0 ? `${route}?${kept}` : route;
}

/**
 * The query form the desktop dialog is addressed with, over the page beneath.
 * The page's own keys are kept: the dialog is drawn over the viewer rather than
 * instead of it, so opening settings must not quietly discard the selection the
 * reader is looking at. An address that already carries a query, such as the
 * install step's workspace, keeps it, and its keys win over carried ones.
 *
 * `section` opens Billing at its agent pool. A section that the address
 * carries stays with Billing, which reads it, and goes with any other pane.
 */
export function paneQuery(
  address: string,
  pane: SurfaceId,
  search = "",
  section?: SettingsSection,
): string {
  const split = address.indexOf("?");
  const pathname = split === -1 ? address : address.slice(0, split);
  const own = split === -1 ? "" : address.slice(split + 1);
  const carried = removeQueryKeys(
    search,
    new Set(new URLSearchParams(own).keys()),
  );
  const query = setQueryValue(
    [own, carried].filter((part) => part.length > 0).join("&"),
    "settings",
    pane === "sections" ? "" : pane,
  );
  if (section !== undefined && pane === "billing")
    return `${pathname}?${setQueryValue(query, sectionKey, section)}`;
  if (pane === "billing") return `${pathname}?${query}`;
  const rest = removeQueryKeys(query, new Set([sectionKey]));
  return `${pathname}?${rest}`;
}

/**
 * Carry the open dialog onto the address a page hands the reader on to, so
 * the pane stays open over the next page. Only the dialog's own keys travel,
 * byte for byte, and the address's own keys win: the next page does not
 * inherit the rest of this page's query.
 */
export function carrySettings(address: string, search: string): string {
  return carryKeys(address, search, dialogKeys);
}

function carryKeys(
  address: string,
  search: string,
  keys: ReadonlySet<string>,
): string {
  const split = address.indexOf("?");
  const own = split === -1 ? "" : address.slice(split + 1);
  const taken = new Set(new URLSearchParams(own).keys());
  const left = new Set(
    [...new URLSearchParams(search).keys()].filter(
      (key) => !keys.has(key) || taken.has(key),
    ),
  );
  const carried = removeQueryKeys(search, left);
  if (carried.length === 0) return address;
  const joiner = split === -1 ? "?" : own.length > 0 ? "&" : "";
  return address + joiner + carried;
}

/**
 * The workspaces, by their ids, that the open dialog leaves and reaches with a
 * move to another page. Either is missing while the reader cannot open it.
 */
export interface DialogMove {
  from: string | undefined;
  to: string | undefined;
}

/**
 * Whether a Checkout landing goes along with a move of the dialog. A landing is
 * for one workspace, so it goes only to a page of that same workspace: another
 * workspace has no payment to confirm.
 */
function keepsLanding({ from, to }: DialogMove): boolean {
  return from !== undefined && from === to;
}

/**
 * `paneQuery` for a page that a settings address moves to, with the address's
 * whole query, and its Checkout landing only inside one workspace.
 */
export function movedPane(
  address: string,
  pane: SurfaceId,
  search: string,
  move: DialogMove,
): string {
  return paneQuery(address, pane, movedQuery(search, move));
}

/** A settings address's query for a move, as `movedPane` carries it. */
export function movedQuery(search: string, move: DialogMove): string {
  return removeQueryKeys(search, keepsLanding(move) ? noKeys : checkoutKeys);
}

/**
 * `carrySettings` for a page that the page beneath moves to, with the
 * dialog's Checkout landing too, inside one workspace. A project of the
 * dialog's own can put the landing in another workspace than the page's, so
 * the landing then stays behind.
 */
export function movedDialog(
  address: string,
  search: string,
  move: DialogMove,
): string {
  const ownProject = new URLSearchParams(search).has(projectKey);
  const keys =
    keepsLanding(move) && !ownProject
      ? new Set([...dialogKeys, ...checkoutKeys])
      : dialogKeys;
  return carryKeys(address, search, keys);
}

/**
 * A query split into the page's own pairs and the open dialog's, its pane and
 * its project. Each part keeps its pairs byte for byte and in their order, so
 * `carrySettings` can put the dialog back over the page as it was.
 */
export function splitDialogQuery(search: string): {
  page: string;
  dialog: string;
} {
  return {
    page: removeQueryKeys(search, dialogKeys),
    dialog: keepQueryKeys(search, dialogKeys),
  };
}

/**
 * The address the dialog is drawn over: this page without the dialog on it, and
 * without a Checkout landing, whose return ends when the dialog closes.
 */
export function pageBeneath(pathname: string, search = ""): string {
  const rest = removeQueryKeys(search, closedKeys);
  return rest.length > 0 ? `${pathname}?${rest}` : pathname;
}

/** A query without the project that it names for the settings surface. */
export function queryWithoutProject(search: string): string {
  return removeQueryKeys(search, new Set([projectKey]));
}

/**
 * The query a compact settings route carries without the desktop dialog key.
 * The section stays, because the route form takes it too.
 */
export function queryWithoutSettings(search: string): string {
  return removeQueryKeys(search, settingsKeys);
}
