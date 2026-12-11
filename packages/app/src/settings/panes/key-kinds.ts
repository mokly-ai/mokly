import { areas, everyScope } from "../../api/scopes";
import type { Area } from "../../api/scopes";
import type {
  CreatePersonalApiKey,
  CreateProjectApiKey,
  KeyEnd,
  Scope,
} from "../../api/types";

/** A scope that a project key may hold. */
export type ProjectKeyScope = CreateProjectApiKey["scopes"][number];

/** A scope that a personal key may hold. */
export type PersonalKeyScope = CreatePersonalApiKey["scopes"][number];

/** What a project key may hold: publishing, and reading its own project. */
const projectKeyScopes = [
  "projects:read",
  "publications:read",
  "publish",
  "builds:read",
  "builds:write",
] as const satisfies readonly ProjectKeyScope[];

/** Whether a project key may hold one scope. */
export function isProjectKeyScope(scope: Scope): scope is ProjectKeyScope {
  return projectKeyScopes.some((allowed) => allowed === scope);
}

/** Whether a personal key may hold one scope: every scope but making keys. */
export function isPersonalKeyScope(scope: Scope): scope is PersonalKeyScope {
  return scope !== "keys:write";
}

/** What the Mokly CLI asks for when `--scope` asks for nothing more. */
const cliScopes = [
  "projects:read",
  "publications:read",
  "publish",
] as const satisfies readonly Scope[];

/** What one kind of key asks its creator for, and how its form starts. */
export interface KeyKind {
  /** The create modal's title. */
  title: string;
  /** The shape of a name, shown in the empty field. */
  placeholder: string;
  /** The areas the kind reaches, in the words its rows and fields use. */
  areas: readonly Area[];
  /** The scopes this kind of key may hold. */
  allowed: readonly Scope[];
  /** The scopes the form starts with. */
  chosen: readonly Scope[];
}

/**
 * A project key: it reads its own project only, so its projects area is named
 * for one project, and it starts as the publishing key that CI needs.
 */
export const projectKey: KeyKind = {
  title: "Create a project key",
  placeholder: "GitHub Actions",
  areas: areas
    .filter((area) => projectKeyScopes.some((scope) => scope === area.read))
    .map((area) =>
      area.read === "projects:read" ? { ...area, label: "Project" } : area,
    ),
  allowed: everyScope.filter(isProjectKeyScope),
  chosen: ["publish"],
};

/**
 * A personal key: every scope but making keys, in every project or only some,
 * and it starts with what the Mokly CLI asks for.
 */
export const personalKey: KeyKind = {
  title: "Create a personal key",
  placeholder: "Release script",
  areas,
  allowed: everyScope.filter(isPersonalKeyScope),
  chosen: cliScopes,
};

/** The ends a key's creator chooses from, in the words the field shows. */
export const keyEnds = [
  { value: "30-days", label: "30 days" },
  { value: "90-days", label: "90 days" },
  { value: "365-days", label: "365 days" },
  { value: "never", label: "Never" },
] as const satisfies readonly { value: KeyEnd; label: string }[];

/** The end the form starts with. */
export const defaultKeyEnd: KeyEnd = "90-days";

/** The end that one field value names, or nothing for another value. */
export function keyEndOf(value: string): KeyEnd | undefined {
  return keyEnds.find((end) => end.value === value)?.value;
}
