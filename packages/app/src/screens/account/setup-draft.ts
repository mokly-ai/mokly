import type { Visibility } from "../../api/types";
import {
  readTabRecord,
  removeTabRecord,
  writeTabRecord,
} from "../../navigation/tab-storage";

/** The two forms of setup's third step, which each keep a draft. */
export type SetupForm = "repository" | "cli";

/**
 * The reader's answers on one setup form, kept in the tab until the form
 * creates the project, so that a reload, the full-screen Billing route or
 * Checkout does not lose them. The repository is what the form takes: the
 * repository step's API identifier, or the identity the CLI form's reader
 * typed. The slug is kept only once the reader edited it, and the visibility
 * only once the reader chose it, so an untouched slug is suggested again and
 * an untouched choice starts at the plan's default again.
 */
export interface SetupDraft {
  repository: string;
  configPath: string;
  slug?: string;
  visibility?: Visibility;
}

/** The config path both forms start with. */
export const startingConfigPath = "mokly.config.json";

function draftKey(form: SetupForm, workspaceId: string): string {
  return `mkc:setup-draft:${form}:${workspaceId}`;
}

type Fields = Readonly<Record<string, unknown>>;

function isFields(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isVisibility(value: unknown): value is Visibility {
  return value === "public" || value === "private";
}

/** The draft a stored value describes, or nothing for a value of any other shape. */
function parseDraft(value: unknown): SetupDraft | undefined {
  if (!isFields(value)) return undefined;
  const { repository, configPath, slug, visibility } = value;
  if (typeof repository !== "string" || typeof configPath !== "string") {
    return undefined;
  }
  if (slug !== undefined && typeof slug !== "string") return undefined;
  if (visibility !== undefined && !isVisibility(visibility)) return undefined;
  return {
    repository,
    configPath,
    ...(slug === undefined ? {} : { slug }),
    ...(visibility === undefined ? {} : { visibility }),
  };
}

/** The answers one form kept in this tab for one workspace, if any. */
export function readSetupDraft(
  form: SetupForm,
  workspaceId: string,
): SetupDraft | undefined {
  return parseDraft(readTabRecord(draftKey(form, workspaceId)));
}

/** Keep one form's answers for one workspace, in place of the earlier ones. */
export function keepSetupDraft(
  form: SetupForm,
  workspaceId: string,
  draft: SetupDraft,
): void {
  writeTabRecord(draftKey(form, workspaceId), draft);
}

/** Forget one form's answers for one workspace, once it created the project. */
export function forgetSetupDraft(form: SetupForm, workspaceId: string): void {
  removeTabRecord(draftKey(form, workspaceId));
}
