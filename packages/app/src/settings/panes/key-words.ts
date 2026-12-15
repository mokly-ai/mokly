import { dayFrom } from "../../api/labels";
import type { ApiKey } from "../../api/types";

/**
 * The lines a credential's row reads beside its name: how long it lasts,
 * when it was last used, and the projects that limit a personal key.
 */

/** Whether a key still works: not revoked, and not past its end. */
function active(key: ApiKey, now: Date): boolean {
  return (
    key.revokedAt === null &&
    (key.expiresAt === null || Date.parse(key.expiresAt) > now.getTime())
  );
}

/** The keys that still work, in the order the API listed them. */
export function activeKeys(keys: readonly ApiKey[], now: Date): ApiKey[] {
  return keys.filter((key) => active(key, now));
}

/** How long a key lasts: `Never expires`, or the day it ends. */
export function endsLine(expiresAt: string | null, now: Date): string {
  const ends = expiresAt === null ? undefined : dayFrom(expiresAt, now);
  return ends === undefined ? "Never expires" : "Expires " + ends;
}

/** When a credential was last used, or that it has not been used yet. */
export function usedLine(lastUsedAt: string | null, now: Date): string {
  const used = lastUsedAt === null ? undefined : dayFrom(lastUsedAt, now);
  return used === undefined ? "Not used yet" : "Last used " + used;
}

/**
 * The projects that limit a personal key, by the names the reader can read,
 * or nothing for a key that reaches every project. A project the reader can
 * no longer open is counted rather than named.
 */
export function projectsLine(
  projectIds: readonly string[] | null,
  names: ReadonlyMap<string, string>,
): string | undefined {
  if (projectIds === null) return undefined;
  if (projectIds.length === 0) return "No projects";
  const named = projectIds.flatMap((id) => names.get(id) ?? []);
  const unnamed = projectIds.length - named.length;
  if (named.length === 0)
    return unnamed === 1 ? "1 project only" : unnamed + " projects only";
  if (unnamed === 0) return named.join(", ") + " only";
  return (
    named.join(", ") +
    (unnamed === 1
      ? " and 1 other project"
      : ` and ${unnamed} other projects`) +
    " only"
  );
}
