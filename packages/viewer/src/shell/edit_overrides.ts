/** The valid overrides of temporary prop edits, as one render takes them. */

import type {
  ComponentOverride,
  ComponentRenderRequest,
} from "../components/render_types.js";

/** The key of the shown entry's own edit; an instance has its own key. */
export const ENTRY_EDIT = "";

/** The valid overrides of one target, with the path of its component or entry. */
export interface TargetOverrides {
  path: string;
  overrides: Readonly<Record<string, ComponentOverride>>;
}

/** The overrides that one render takes, by target; a target without one is absent. */
export type EditOverrides = ReadonlyMap<string, TargetOverrides>;

/** The overrides that the next render takes. */
export function wantedOverrides(targets: EditOverrides): EditOverrides {
  return new Map(
    [...targets].flatMap(([key, { overrides, path }]) =>
      Object.keys(overrides).length ? [[key, { overrides, path }]] : [],
    ),
  );
}

/** Whether two renders take the same overrides. */
export function sameOverrides(
  left: EditOverrides,
  right: EditOverrides,
): boolean {
  return canonical(left) === canonical(right);
}

function canonical(overrides: EditOverrides): string {
  const sorted = (entries: Iterable<readonly [string, unknown]>) =>
    [...entries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return JSON.stringify(
    sorted(overrides).map(([key]) => [
      key,
      sorted(Object.entries(overrides.get(key)?.overrides ?? {})),
    ]),
  );
}

/** The overrides of a render request: the entry's, and those of each instance. */
export function requestOverrides(
  wanted: EditOverrides,
): Pick<ComponentRenderRequest, "instances" | "overrides"> {
  const instances = [...wanted].filter(([key]) => key !== ENTRY_EDIT);
  return {
    overrides: wanted.get(ENTRY_EDIT)?.overrides ?? {},
    ...(instances.length
      ? {
          instances: Object.fromEntries(
            instances.map(([key, { overrides, path }]) => [
              key,
              { componentPath: path, overrides },
            ]),
          ),
        }
      : {}),
  };
}
