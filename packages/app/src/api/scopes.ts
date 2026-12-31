import type { Scope } from "./types";

/**
 * The scopes a credential holds, the areas of the product they read and
 * change, and the words a person reads for them. The approval page, the API
 * key panes and Signed-in apps say what a credential holds area by area in
 * these words, never by the scope names, as `scopes.md` requires.
 */

/**
 * One area of the product: the scope that reads it and the scope that changes
 * it. Publishing is the one change of publications, so holding it reads as
 * publishing rather than writing.
 */
export interface Area {
  label: string;
  read: Scope;
  write: Scope;
}

/** Every area, in the order of the scope list. */
export const areas = [
  { label: "Account", read: "account:read", write: "account:write" },
  { label: "Workspaces", read: "workspaces:read", write: "workspaces:write" },
  { label: "Members", read: "members:read", write: "members:write" },
  { label: "Projects", read: "projects:read", write: "projects:write" },
  { label: "Publications", read: "publications:read", write: "publish" },
  { label: "Builds", read: "builds:read", write: "builds:write" },
  { label: "Reviews", read: "reviews:read", write: "reviews:write" },
  { label: "GitHub", read: "github:read", write: "github:write" },
  { label: "Billing", read: "billing:read", write: "billing:write" },
  { label: "API keys", read: "keys:read", write: "keys:write" },
  { label: "Agents", read: "agents:read", write: "agents:write" },
  { label: "Threads", read: "threads:read", write: "threads:write" },
] as const satisfies readonly Area[];

/** Every scope, in the order of the scope list: each read before its write. */
export const everyScope: readonly Scope[] = areas.flatMap((area) => [
  area.read,
  area.write,
]);

/** Whether one value names a scope of the scope list. */
export function isScope(value: string): value is Scope {
  return everyScope.some((scope) => scope === value);
}

/**
 * The scopes that the given ones include, as `scopes.md` says: a message to
 * Claude makes the thread of its branch, so each agent scope includes the
 * thread scope of its kind.
 */
export function includedScopes(held: readonly Scope[]): Scope[] {
  const included: Scope[] = [];
  if (held.includes("agents:read")) included.push("threads:read");
  if (held.includes("agents:write")) included.push("threads:write");
  return included;
}

/** What a credential may do in one area. */
export type Level = "none" | "read" | "write" | "both";

/** The level that a set of scopes gives one area. */
export function levelOf(area: Area, held: readonly Scope[]): Level {
  const reads = held.includes(area.read);
  const writes = held.includes(area.write);
  if (reads && writes) return "both";
  if (reads) return "read";
  return writes ? "write" : "none";
}

/** The scopes that one level of one area holds. */
export function scopesOf(area: Area, level: Level): Scope[] {
  switch (level) {
    case "none":
      return [];
    case "read":
      return [area.read];
    case "write":
      return [area.write];
    case "both":
      return [area.read, area.write];
  }
}

/** The words of one level of one area, as a choice and in a summary. */
export function levelWords(area: Area, level: Level): string {
  const publishes = area.write === "publish";
  switch (level) {
    case "none":
      return "No access";
    case "read":
      return "Read";
    case "write":
      return publishes ? "Publish" : "Write";
    case "both":
      return publishes ? "Read and publish" : "Read and write";
  }
}

/**
 * The levels a creator chooses from for one area, within the scopes that the
 * kind of key may hold. A change without reading is offered only as
 * publishing, the one change that a key for CI holds alone.
 */
export function levelChoices(area: Area, allowed: readonly Scope[]): Level[] {
  const reads = allowed.includes(area.read);
  const writes = allowed.includes(area.write);
  const choices: Level[] = ["none"];
  if (reads) choices.push("read");
  if (writes && area.write === "publish") choices.push("write");
  if (reads && writes) choices.push("both");
  return choices;
}

/** What a credential that holds every scope may do. */
export const everything = "Everything you can do in Mokly";

/**
 * What a credential holds: one line for each area it reaches, in the words of
 * its level, or one line for a credential that holds every scope. The scopes
 * that the held ones include count too, because an older app names only the
 * agent scopes.
 */
export function accessLines(
  held: readonly Scope[],
  within: readonly Area[] = areas,
): string[] {
  const reached = [...held, ...includedScopes(held)];
  if (everyScope.every((scope) => reached.includes(scope))) return [everything];
  return within.flatMap((area) => {
    const level = levelOf(area, reached);
    return level === "none"
      ? []
      : [area.label + ": " + levelWords(area, level).toLowerCase()];
  });
}
