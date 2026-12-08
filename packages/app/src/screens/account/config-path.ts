import type { ConfigPaths } from "../../api/types";
import type { Resource } from "../../data/use-resource";

/** What the field holds when the chosen repository names no configuration. */
export const defaultConfigPath = "mokly.config.json";

/**
 * The Config path field of the repository step and what fills it. A fill is
 * the chosen repository's detected path, or a path the reader pressed among
 * the offered ones. An edit is what the reader typed. A result fills the field
 * only when the reader has not edited it since the last fill.
 */
export interface ConfigPathState {
  /** What the field holds. */
  value: string;
  /** Whether the reader typed in the field since the last fill. */
  edited: boolean;
  /** The chosen repository, the only one whose result may fill the field. */
  repositoryId: string;
  /**
   * The chosen repository's detected paths once its read has settled. A
   * failed read settles with none.
   */
  found?: readonly string[];
}

/** The field before any repository is chosen: the default, untouched. */
export function initialConfigPath(): ConfigPathState {
  return { value: defaultConfigPath, edited: false, repositoryId: "" };
}

/**
 * A repository was chosen. Its read has not answered, so nothing is offered.
 * A field the reader has not edited goes back to the default at once, so a
 * path detected in the repository left behind is never sent for this one.
 */
export function chooseConfigRepository(
  state: ConfigPathState,
  repositoryId: string,
): ConfigPathState {
  if (repositoryId === state.repositoryId) return state;
  return {
    value: state.edited ? state.value : defaultConfigPath,
    edited: state.edited,
    repositoryId,
  };
}

/**
 * The read of one repository settled with `paths`. Only the first answer for
 * the chosen repository counts: an answer for a repository the reader has
 * since left, or a second answer for this one, changes nothing. An unedited
 * field takes the first path, or the default when there is none.
 */
export function settleConfigPaths(
  state: ConfigPathState,
  repositoryId: string,
  paths: readonly string[],
): ConfigPathState {
  if (repositoryId !== state.repositoryId || state.found !== undefined)
    return state;
  return {
    ...state,
    found: paths,
    value: state.edited ? state.value : (paths[0] ?? defaultConfigPath),
  };
}

/** The reader typed `value`, which no later result replaces. */
export function editConfigPath(
  state: ConfigPathState,
  value: string,
): ConfigPathState {
  return { ...state, value, edited: true };
}

/**
 * The reader pressed one offered path. It is a fill, not an edit, so the next
 * repository the reader chooses fills the field again.
 */
export function pickConfigPath(
  state: ConfigPathState,
  path: string,
): ConfigPathState {
  return { ...state, value: path, edited: false };
}

/**
 * The detected paths offered under the field: with two or more, each one the
 * field does not hold, in the order of the result. One path offers nothing,
 * because the field already holds it or the reader chose to replace it.
 */
export function offeredConfigPaths(state: ConfigPathState): readonly string[] {
  const found = state.found ?? [];
  if (found.length < 2) return [];
  const held = state.value.trim();
  return found.filter((path) => path !== held);
}

/**
 * The paths one read settled with, or nothing while it runs. A failed read
 * settles with none and says nothing, because the field's default still
 * serves: the repository may get its configuration later.
 */
export function detectedConfigPaths(
  read: Resource<ConfigPaths>,
): readonly string[] | undefined {
  if (read.status === "loading") return undefined;
  return read.status === "error" ? [] : read.value.paths;
}
