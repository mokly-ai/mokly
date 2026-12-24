import type { Visibility } from "../../api/types";
import {
  accountOwner,
  readTabRecord,
  removeTabRecord,
  writeTabRecord,
} from "../../navigation/tab-storage";

import type { ConfigPathMode } from "./config-path";

/** The two forms of setup's third step, which each keep a draft. */
export type SetupForm = "repository" | "cli";

/**
 * Which answers a draft holds: one form's, in one workspace. Each draft is
 * the tab record of the account that gave the answers, so a reader who signs
 * in to another account in the same tab never opens the first reader's
 * answers.
 */
export interface SetupDraftKey {
  form: SetupForm;
  workspaceId: string;
}

/**
 * The reader's answers on one setup form, kept in the tab until the form
 * creates the project, so that a reload, the full-screen Billing route or
 * Checkout does not lose them. The repository is what the form takes: the
 * repository step's API identifier, or the identity the CLI form's reader
 * typed. The slug is kept only once the reader edited it, so an untouched
 * slug is suggested again. The visibility is the one the form shows, whether
 * the reader chose it or the form opened at the plan's default.
 */
export interface SetupDraft {
  repository: string;
  configPath: string;
  configPathMode?: ConfigPathMode;
  slug?: string;
  visibility: Visibility;
}

/**
 * A draft as the tab holds it. One that names no visibility still restores
 * its other answers, and its form opens at the plan's default.
 */
export interface StoredSetupDraft extends Omit<SetupDraft, "visibility"> {
  visibility?: Visibility;
}

/** The name of one draft among an account's tab records. */
function recordName({ form, workspaceId }: SetupDraftKey): string {
  return `setup-draft:${form}:${workspaceId}`;
}

type Fields = Readonly<Record<string, unknown>>;

function isFields(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isVisibility(value: unknown): value is Visibility {
  return value === "public" || value === "private";
}

/** The draft a stored value describes, or nothing for a value of any other shape. */
function parseDraft(value: unknown): StoredSetupDraft | undefined {
  if (!isFields(value)) return undefined;
  const { repository, configPath, configPathMode, slug, visibility } = value;
  if (typeof repository !== "string" || typeof configPath !== "string") {
    return undefined;
  }
  if (slug !== undefined && typeof slug !== "string") return undefined;
  if (visibility !== undefined && !isVisibility(visibility)) return undefined;
  return {
    repository,
    configPath,
    ...(configPathMode === "automatic" ||
    configPathMode === "picked" ||
    configPathMode === "manual"
      ? { configPathMode }
      : {}),
    ...(slug === undefined ? {} : { slug }),
    ...(visibility === undefined ? {} : { visibility }),
  };
}

/**
 * Whether two drafts hold the same answers of the reader. How the form holds a
 * config path is not an answer. An automatic path is the form's own, and it
 * reads the default while a form that opened again detects the paths, so two
 * automatic paths of one repository are the same answer.
 */
function sameAnswers(
  one: StoredSetupDraft | undefined,
  other: StoredSetupDraft | undefined,
): boolean {
  const automatic =
    one?.configPathMode === "automatic" &&
    other?.configPathMode === "automatic";
  return (
    one?.repository === other?.repository &&
    (automatic || one?.configPath === other?.configPath) &&
    one?.slug === other?.slug &&
    one?.visibility === other?.visibility
  );
}

/**
 * The answers one form kept in this tab for the signed-in account `userId`
 * in one workspace. A draft never lapses.
 */
export function readSetupDraft(
  userId: string,
  key: SetupDraftKey,
): StoredSetupDraft | undefined {
  return parseDraft(
    readTabRecord(accountOwner(userId), recordName(key), Date.now()),
  );
}

/** Keep one form's answers for the account, in place of the earlier ones. */
export function keepSetupDraft(
  userId: string,
  key: SetupDraftKey,
  draft: SetupDraft,
): void {
  writeTabRecord(accountOwner(userId), recordName(key), draft);
}

/**
 * Forget the answers that one form created its project from. `sent` is the
 * account's draft as the tab held it when the form sent the create. The tab
 * can hold newer answers by the time the project is created, because the
 * reader can leave the form and open it again meanwhile, and those stay.
 */
export function forgetSetupDraft(
  userId: string,
  key: SetupDraftKey,
  sent: StoredSetupDraft | undefined,
): void {
  if (!sameAnswers(readSetupDraft(userId, key), sent)) return;
  removeTabRecord(accountOwner(userId), recordName(key));
}
