/** The list of the public paths, one glob a line. */
export const PUBLIC_PATHS: "scripts/split/public-paths.txt";

/** The globs of the public list that may match no file yet. */
export const EXPECTED_EMPTY_GLOBS: "scripts/split/expected-empty-globs.txt";

/** The globs of both lists, and each problem of their lines. */
export interface GlobLists {
  readonly globs: readonly string[];
  readonly expectedEmpty: readonly string[];
  readonly problems: readonly string[];
}

/** The commit that a copy reads its lists from. */
export interface ListSource {
  /** The short ID of the commit. */
  readonly short: string;
  /** The text of a file of the commit, or undefined when it holds none. */
  read(file: string): Promise<string | undefined>;
}

/** Read both glob lists from the commit that the copy holds. */
export function readGlobLists(source: ListSource): Promise<GlobLists>;

/** Match each glob with Git against the index that the environment names. */
export function matchGlobs(
  source: string,
  globs: readonly string[],
  env: NodeJS.ProcessEnv,
): Promise<Map<string, string[]>>;

/** The problems and the warnings of the globs that match no file. */
export function emptyGlobFindings(
  matches: ReadonlyMap<string, readonly string[]>,
  lists: Pick<GlobLists, "globs" | "expectedEmpty">,
): { readonly problems: string[]; readonly warnings: string[] };
