import type { Visibility } from "../../api/types";
import {
  readTabRecord,
  removeTabRecord,
  writeTabRecord,
} from "../../navigation/tab-storage";

import type { ConfigPathMode } from "./config-path";

/** The two forms of setup's third step, which each keep a draft. */
export type SetupForm = "repository" | "cli";

/**
 * Whose answers a draft holds: one form's, for one account in one workspace.
 * The account is part of it, so a reader who signs in to another account in
 * the same tab never opens the first reader's answers.
 */
export interface SetupDraftKey {
  form: SetupForm;
  userId: string;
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

/** The tab's key for one draft. */
function recordKey({ form, userId, workspaceId }: SetupDraftKey): string {
  return `mkc:setup-draft:${form}:${userId}:${workspaceId}`;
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

/** The answers one form kept in this tab for an account and workspace. */
export function readSetupDraft(
  key: SetupDraftKey,
): StoredSetupDraft | undefined {
  return parseDraft(readTabRecord(recordKey(key)));
}

/** Keep one form's answers, in place of the earlier ones. */
export function keepSetupDraft(key: SetupDraftKey, draft: SetupDraft): void {
  writeTabRecord(recordKey(key), draft);
}

/** Forget one form's answers, once it created the project. */
export function forgetSetupDraft(key: SetupDraftKey): void {
  removeTabRecord(recordKey(key));
}
