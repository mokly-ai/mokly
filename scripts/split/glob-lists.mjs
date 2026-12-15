import { git, nulRecords } from "./processes.mjs";

/** The list of the public paths, one glob a line. */
export const PUBLIC_PATHS = "scripts/split/public-paths.txt";

/** The globs of the public list that may match no file yet. */
export const EXPECTED_EMPTY_GLOBS = "scripts/split/expected-empty-globs.txt";

/**
 * Read both glob lists from the commit that the copy holds. The commit must
 * hold the public list. The expected-empty list is optional.
 */
export async function readGlobLists(snapshot) {
  const publicText = await snapshot.read(PUBLIC_PATHS);
  const expectedText = await snapshot.read(EXPECTED_EMPTY_GLOBS);
  const list = parseGlobList(publicText ?? "", PUBLIC_PATHS);
  const expected = parseGlobList(expectedText ?? "", EXPECTED_EMPTY_GLOBS);
  const missing =
    publicText === undefined
      ? [`commit ${snapshot.short} of the source holds no ${PUBLIC_PATHS}`]
      : [];
  return {
    globs: list.globs,
    expectedEmpty: expected.globs,
    problems: [...missing, ...list.problems, ...expected.problems],
  };
}

/**
 * The globs of a list: one glob a line, trimmed. A blank line and a line that
 * starts with `#` name no path. A line that Git would not read as a plain
 * glob is a problem.
 */
function parseGlobList(text, file) {
  const globs = [];
  const problems = [];
  text.split("\n").forEach((raw, index) => {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) return;
    const reason = notPlainReason(line);
    if (reason === undefined) globs.push(line);
    else
      problems.push(
        `${file} line ${index + 1}: ${line} is not a plain glob, because ${reason}`,
      );
  });
  return { globs, problems };
}

function notPlainReason(glob) {
  if (/^[/!:]/.test(glob)) return `it starts with ${glob[0]}`;
  if (glob.includes("\\")) return "it holds a backslash";
  if (glob.split("/").some((segment) => segment === "." || segment === ".."))
    return "it holds a . or .. segment";
  return undefined;
}

/**
 * Match each glob with Git, in the glob form of git pathspecs, against the
 * index that the environment names. Resolve the files of each glob.
 */
export async function matchGlobs(source, globs, env) {
  const matches = new Map();
  for (const glob of globs) {
    if (matches.has(glob)) continue;
    const args = ["ls-files", "-z", "--", `:(glob)${glob}`];
    const files = nulRecords(await git(source, args, { env }));
    matches.set(glob, [...new Set(files)]);
  }
  return matches;
}

/**
 * A glob that matches no file is a problem, unless the expected-empty list
 * names it. A glob of that list that matches files, or that is not a line of
 * the public list, gives a warning.
 */
export function emptyGlobFindings(matches, { globs, expectedEmpty }) {
  const listed = new Set(globs);
  const expected = new Set(expectedEmpty);
  const empty = [];
  const warnings = [];
  for (const [glob, files] of matches)
    if (files.length === 0 && expected.has(glob))
      warnings.push(
        `${glob} matches no tracked file; ${EXPECTED_EMPTY_GLOBS} lists it`,
      );
    else if (files.length === 0) empty.push(glob);
  for (const glob of expected)
    if (!listed.has(glob))
      warnings.push(
        `${EXPECTED_EMPTY_GLOBS} lists ${glob}, which is not a line of ${PUBLIC_PATHS}`,
      );
    else if (matches.get(glob).length > 0)
      warnings.push(
        `${EXPECTED_EMPTY_GLOBS} lists ${glob}, which matches tracked files now; remove it from the list`,
      );
  const problems =
    empty.length === 0
      ? []
      : [
          `these globs of ${PUBLIC_PATHS} match no tracked file: ${empty.join(", ")}. Fix each glob, or list it in ${EXPECTED_EMPTY_GLOBS} with a comment that names the change that creates its path.`,
        ];
  return { problems, warnings };
}
