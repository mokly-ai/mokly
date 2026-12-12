import { useCallback, useEffect, useState } from "react";

import { listConfigPaths } from "../../data/installations";
import { useResource } from "../../data/use-resource";

import {
  blurConfigPath,
  chooseConfigRepository,
  configPathMode,
  configPathValue,
  detectedConfigPaths,
  editConfigPath,
  focusConfigPath,
  foundConfigPaths,
  initialConfigPath,
  pickConfigPath,
  readingConfigPaths,
  selectedConfigPath,
  settleConfigPaths,
} from "./config-path";

/**
 * The repository step's Config path for the chosen repository: what the field
 * holds, the paths found and the one it holds, whether the read runs, and
 * what the reader does to it. Each repository the screen passes is read for
 * its config paths. The field stays editable while the read runs, and the
 * read fills it under the rule of `config-path.ts`, which waits for the blur
 * while the reader is in the field. The read has no invalidation scope: a settings
 * write that reads the workspace again must not fill the field a second time.
 */
export function useConfigPath(
  chosen: string,
  draft?: Parameters<typeof initialConfigPath>[1],
) {
  const [state, setState] = useState(() => initialConfigPath(chosen, draft));
  // A new choice adjusts the state during this render, so an unedited field
  // goes back to the default before the screen can send it with the new
  // repository. React renders again at once with the adjusted state; the
  // guard ends the loop, because the adjusted state holds `chosen`.
  if (state.repositoryId !== chosen)
    setState(chooseConfigRepository(state, chosen));
  const { repositoryId } = state;
  const read = useResource(
    () => listConfigPaths(repositoryId),
    "config-paths:" + repositoryId,
    repositoryId !== "",
  );
  // The hook answers loading for a state another key holds, so a settled
  // state here is always the read of `repositoryId`.
  const settled = read.state;
  useEffect(() => {
    const paths = detectedConfigPaths(settled);
    if (paths !== undefined)
      setState((current) => settleConfigPaths(current, repositoryId, paths));
  }, [settled, repositoryId]);

  const edit = useCallback(
    (value: string) => setState((current) => editConfigPath(current, value)),
    [],
  );
  const focus = useCallback(
    (shown: string) => setState((current) => focusConfigPath(current, shown)),
    [],
  );
  const blur = useCallback(
    () => setState((current) => blurConfigPath(current)),
    [],
  );
  const pick = useCallback(
    (path: string) => setState((current) => pickConfigPath(current, path)),
    [],
  );
  return {
    value: configPathValue(state),
    mode: configPathMode(state),
    found: foundConfigPaths(state),
    selected: selectedConfigPath(state),
    reading: readingConfigPaths(state),
    edit,
    focus,
    blur,
    pick,
  };
}
