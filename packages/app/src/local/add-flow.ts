import type {
  AddRepositoryResult,
  FolderRead,
  LocalFailure,
  LocalRepository,
} from "../../../desktop/src/local-bridge";

/**
 * Why an add that Open sent did not add the repository: the app could not
 * save it, or the checkout does not track `path`, the path that Open sent.
 */
export type AddRefusal =
  { kind: "unsaved" } | { kind: "untracked"; path: string };

/**
 * One step of an add, which the account panel at `/local` draws: the
 * configuration to open, a folder with no configuration, a folder in no Git
 * repository, and a folder that the app could not read. `reading` is the
 * configuration step while the app reads the folder again. A refused add
 * keeps the configuration step, with the cause in `refusal`.
 */
export type AddStep =
  | { kind: "reading"; folder: string }
  | {
      kind: "configurations";
      folder: string;
      repositoryFolder: string;
      configurations: readonly string[];
      /** The text that the Config path field holds. */
      chosen: string;
      refusal: AddRefusal | null;
    }
  | { kind: "no-configuration"; folder: string }
  | { kind: "not-repository"; folder: string }
  | { kind: "unreadable"; folder: string | null };

/**
 * What comes after a read of a folder: nothing after a cancelled dialog, an
 * add with the one configuration, or with the configuration path that an
 * added repository keeps, or a step.
 */
export type AfterRead =
  | { kind: "nothing" }
  | { kind: "add"; attempt: AddAttempt }
  | { kind: "step"; step: AddStep };

/** What comes after an add: the checkout to open, or a step. */
export type AfterAdd =
  { kind: "open"; checkoutId: string } | { kind: "step"; step: AddStep };

/**
 * What a folder read leads to. `folder` is the folder that a read of a known
 * folder read, so a failed read can read it again; a failed dialog gives none.
 */
export function afterRead(
  read: FolderRead | LocalFailure,
  repositories: readonly LocalRepository[],
  folder: string | null,
): AfterRead {
  switch (read.status) {
    case "cancelled":
      return { kind: "nothing" };
    case "invalid-arguments":
    case "unavailable":
      return { kind: "step", step: { kind: "unreadable", folder } };
    case "not-repository":
      return {
        kind: "step",
        step: { kind: "not-repository", folder: read.folder },
      };
    case "read":
      break;
  }
  const known = repositories.find(
    (repository) => repository.folder === read.repositoryFolder,
  );
  const attempt = (configPath: string): AfterRead => ({
    kind: "add",
    attempt: {
      folder: read.folder,
      repositoryFolder: read.repositoryFolder,
      configurations: [configPath],
      chosen: configPath,
      configPath,
    },
  });
  if (known) return attempt(known.configPath);
  const [only, ...others] = read.configurations;
  if (only !== undefined && others.length === 0) return attempt(only);
  if (only === undefined)
    return {
      kind: "step",
      step: { kind: "no-configuration", folder: read.folder },
    };
  return {
    kind: "step",
    step: {
      kind: "configurations",
      folder: read.folder,
      repositoryFolder: read.repositoryFolder,
      configurations: read.configurations,
      chosen: only,
      refusal: null,
    },
  };
}

/** One add: the folder, its repository and the configuration it sends. */
export interface AddAttempt {
  folder: string;
  repositoryFolder: string;
  /** The configurations that the step offered, or the one that was sent. */
  configurations: readonly string[];
  /** The text of the Config path field, or the sent path with no step. */
  chosen: string;
  /** The path that the add sends. */
  configPath: string;
}

/**
 * What an add leads to. `added` opens the chosen folder's checkout, else the
 * main worktree. A refused add keeps the configuration step with the text of
 * its field, and the cause. A path that the checkout does not track keeps
 * the step with the configurations that the shell found, and with none, the
 * step that asks for a configuration shows.
 */
export function afterAdd(
  result: AddRepositoryResult,
  attempt: AddAttempt,
): AfterAdd | { kind: "nothing" } {
  switch (result.status) {
    case "added": {
      const checkoutId =
        result.checkoutId ?? result.repository.checkouts[0]?.id;
      return checkoutId === undefined
        ? { kind: "nothing" }
        : { kind: "open", checkoutId };
    }
    case "not-repository":
      return {
        kind: "step",
        step: { kind: "not-repository", folder: result.folder },
      };
    case "configuration-missing":
      return {
        kind: "step",
        step: refusedStep(attempt, result.configurations, {
          kind: "untracked",
          path: attempt.configPath,
        }),
      };
    case "invalid-arguments":
    case "unavailable":
      return {
        kind: "step",
        step: refusedStep(attempt, attempt.configurations, {
          kind: "unsaved",
        }),
      };
  }
}

/**
 * The configuration step of a refused attempt, with the text of its field
 * and the cause, or the step that asks for a configuration when none is
 * offered.
 */
function refusedStep(
  attempt: AddAttempt,
  configurations: readonly string[],
  refusal: AddRefusal,
): AddStep {
  if (configurations.length === 0)
    return { kind: "no-configuration", folder: attempt.folder };
  return {
    kind: "configurations",
    folder: attempt.folder,
    repositoryFolder: attempt.repositoryFolder,
    configurations,
    chosen: attempt.chosen,
    refusal,
  };
}
